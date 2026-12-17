"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUILD_CONFIG } from "../config/build";

const PUNCTUATION_RE = /^[.,?!;:]$/;
const ADAPTIVE_CHAR_THRESHOLD = 48;
const TARGET_MAX_TYPING_MS = 2200;
const MIN_CHAR_DELAY_MS = 4;

export interface UseTypewriterOptions {
  text: string;
  active?: boolean;
  fastForward?: boolean;
  reducedMotion?: boolean;
  baseCharDelayMs?: number;
  punctuationPauseMs?: number;
  jitterMs?: number;
  onComplete?: () => void;
}

export interface UseTypewriterResult {
  graphemes: string[];
  revealedCount: number;
  totalChars: number;
  isTyping: boolean;
  isComplete: boolean;
  progress: number;
  reset: () => void;
  complete: () => void;
}

/** Splits text into user-perceived grapheme clusters so emojis and accents never split mid-glyph. */
export function splitGraphemes(text: string): string[] {
  if (!text) return [];

  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }

  return Array.from(text);
}

function computeAdaptiveScale(
  graphemes: readonly string[],
  baseCharDelayMs: number,
  punctuationPauseMs: number,
): number {
  const totalChars = graphemes.length;
  if (totalChars <= ADAPTIVE_CHAR_THRESHOLD) {
    return 1;
  }

  let punctuationCount = 0;
  for (let i = 0; i < totalChars; i += 1) {
    const ch = graphemes[i];
    if (ch && PUNCTUATION_RE.test(ch)) {
      punctuationCount += 1;
    }
  }

  const unscaledMs = totalChars * baseCharDelayMs + punctuationCount * punctuationPauseMs;
  if (unscaledMs <= TARGET_MAX_TYPING_MS) {
    return 1;
  }

  return Math.max(0.14, TARGET_MAX_TYPING_MS / unscaledMs);
}

/** Estimates total typing duration (ms) for watchdog budgeting in `BuildProvider`. */
export function estimateTypewriterDurationMs(
  text: string,
  options?: Pick<UseTypewriterOptions, "baseCharDelayMs" | "punctuationPauseMs">,
): number {
  const graphemes = splitGraphemes(text);
  if (graphemes.length === 0) return 0;

  const baseCharDelayMs = options?.baseCharDelayMs ?? BUILD_CONFIG.typewriter.baseCharDelayMs;
  const punctuationPauseMs = options?.punctuationPauseMs ?? BUILD_CONFIG.typewriter.punctuationPauseMs;
  const scale = computeAdaptiveScale(graphemes, baseCharDelayMs, punctuationPauseMs);

  let total = 0;
  for (let i = 0; i < graphemes.length; i += 1) {
    const ch = graphemes[i];
    const base = Math.max(MIN_CHAR_DELAY_MS, baseCharDelayMs * scale);
    const pause = ch && PUNCTUATION_RE.test(ch) ? punctuationPauseMs * Math.max(0.35, scale) : 0;
    total += base + pause;
  }

  return Math.ceil(total);
}

function computeCharDelay(
  char: string | undefined,
  scale: number,
  baseCharDelayMs: number,
  punctuationPauseMs: number,
  jitterMs: number,
): number {
  const base = Math.max(MIN_CHAR_DELAY_MS, baseCharDelayMs * scale);
  const pause = char && PUNCTUATION_RE.test(char) ? punctuationPauseMs * Math.max(0.35, scale) : 0;
  const jitter = jitterMs > 0 ? (Math.random() * 2 - 1) * jitterMs * scale : 0;
  return Math.max(MIN_CHAR_DELAY_MS, base + pause + jitter);
}

export function useTypewriter({
  text,
  active = true,
  fastForward = false,
  reducedMotion = false,
  baseCharDelayMs = BUILD_CONFIG.typewriter.baseCharDelayMs,
  punctuationPauseMs = BUILD_CONFIG.typewriter.punctuationPauseMs,
  jitterMs = BUILD_CONFIG.typewriter.jitterMs,
  onComplete,
}: UseTypewriterOptions): UseTypewriterResult {
  const graphemes = useMemo(() => splitGraphemes(text), [text]);
  const totalChars = graphemes.length;

  const immediateReveal = fastForward || reducedMotion;
  const [revealedCount, setRevealedCount] = useState<number>(() =>
    immediateReveal ? totalChars : 0,
  );

  const revealedRef = useRef<number>(revealedCount);
  const accumulatorRef = useRef<number>(0);
  const nextDelayRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);
  const rafIdRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const scale = useMemo(
    () => computeAdaptiveScale(graphemes, baseCharDelayMs, punctuationPauseMs),
    [graphemes, baseCharDelayMs, punctuationPauseMs],
  );

  const fireCompleteOnce = useCallback(() => {
    if (!completedRef.current) {
      completedRef.current = true;
      onCompleteRef.current?.();
    }
  }, []);

  const reset = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    revealedRef.current = 0;
    accumulatorRef.current = 0;
    nextDelayRef.current = 0;
    lastTsRef.current = 0;
    completedRef.current = false;
    setRevealedCount(0);
  }, []);

  const complete = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    revealedRef.current = totalChars;
    setRevealedCount(totalChars);
    fireCompleteOnce();
  }, [fireCompleteOnce, totalChars]);

  // Reset when text changes
  useEffect(() => {
    const startCount = immediateReveal ? totalChars : 0;
    revealedRef.current = startCount;
    accumulatorRef.current = 0;
    nextDelayRef.current = 0;
    lastTsRef.current = 0;
    completedRef.current = false;
    setRevealedCount(startCount);
  }, [text, totalChars, immediateReveal]);

  useEffect(() => {
    if (totalChars === 0) {
      if (active || immediateReveal) {
        fireCompleteOnce();
      }
      return;
    }

    if (immediateReveal) {
      if (revealedRef.current < totalChars) {
        revealedRef.current = totalChars;
        setRevealedCount(totalChars);
      }
      fireCompleteOnce();
      return;
    }

    if (!active) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      lastTsRef.current = 0;
      return;
    }

    if (revealedRef.current >= totalChars) {
      fireCompleteOnce();
      return;
    }

    let cancelled = false;
    if (nextDelayRef.current <= 0) {
      nextDelayRef.current = computeCharDelay(
        graphemes[revealedRef.current],
        scale,
        baseCharDelayMs,
        punctuationPauseMs,
        jitterMs,
      );
    }

    const tick = (now: number) => {
      if (cancelled) return;

      const dt = lastTsRef.current > 0 ? Math.min(Math.max(now - lastTsRef.current, 0), 50) : 16.6667;
      lastTsRef.current = now;
      accumulatorRef.current += dt;

      let advanced = false;
      while (accumulatorRef.current >= nextDelayRef.current && revealedRef.current < totalChars) {
        accumulatorRef.current -= nextDelayRef.current;
        const justRevealed = graphemes[revealedRef.current];
        revealedRef.current += 1;
        advanced = true;

        if (revealedRef.current < totalChars) {
          nextDelayRef.current = computeCharDelay(
            justRevealed,
            scale,
            baseCharDelayMs,
            punctuationPauseMs,
            jitterMs,
          );
        }
      }

      if (advanced) {
        setRevealedCount(revealedRef.current);
      }

      if (revealedRef.current >= totalChars) {
        rafIdRef.current = null;
        fireCompleteOnce();
        return;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [
    active,
    baseCharDelayMs,
    fireCompleteOnce,
    graphemes,
    immediateReveal,
    jitterMs,
    punctuationPauseMs,
    scale,
    totalChars,
  ]);

  const isComplete = revealedCount >= totalChars;
  const isTyping = active && !immediateReveal && !isComplete;
  const progress = totalChars > 0 ? revealedCount / totalChars : 1;

  return {
    graphemes,
    revealedCount,
    totalChars,
    isTyping,
    isComplete,
    progress,
    reset,
    complete,
  };
}
