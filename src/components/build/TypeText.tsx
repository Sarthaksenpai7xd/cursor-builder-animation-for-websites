"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { BUILD_CONFIG } from "../../config/build";
import {
  estimateTypewriterDurationMs,
  splitGraphemes,
  useTypewriter,
} from "../../hooks/useTypewriter";
import { useOptionalBuild } from "./BuildProvider";
import { useOptionalBuildableContext } from "./buildableContext";

/**
 * Visually-hidden fallback styles so `className="sr-only"` hides semantic text
 * even in websites that do not use Tailwind CSS.
 */
const SR_ONLY_STYLE: React.CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
};

interface TextSegment {
  key: string;
  kind: "word" | "space" | "newline";
  chars: string[];
  startIndex: number;
}

function tokenizeText(text: string): TextSegment[] {
  const rawParts = text.split(/(\s+)/);
  const segments: TextSegment[] = [];
  let index = 0;

  for (let i = 0; i < rawParts.length; i += 1) {
    const part = rawParts[i];
    if (!part) continue;

    if (/^\s+$/.test(part)) {
      const subParts = part.split(/(\n)/);
      for (let j = 0; j < subParts.length; j += 1) {
        const sub = subParts[j];
        if (!sub) continue;

        if (sub === "\n") {
          segments.push({
            key: `nl-${index}`,
            kind: "newline",
            chars: ["\n"],
            startIndex: index,
          });
          index += 1;
        } else {
          const chars = splitGraphemes(sub);
          segments.push({
            key: `sp-${index}`,
            kind: "space",
            chars,
            startIndex: index,
          });
          index += chars.length;
        }
      }
    } else {
      const chars = splitGraphemes(part);
      segments.push({
        key: `wd-${index}`,
        kind: "word",
        chars,
        startIndex: index,
      });
      index += chars.length;
    }
  }

  return segments;
}

interface CaretProps {
  visible: boolean;
  blinkMs: number;
  color: string;
  pulseKey: number;
}

function TypeCaret({ visible, blinkMs, color, pulseKey }: CaretProps) {
  const [blinkOn, setBlinkOn] = useState(true);

  useEffect(() => {
    if (!visible) {
      setBlinkOn(false);
      return;
    }

    setBlinkOn(true);
    const timer = window.setInterval(() => {
      setBlinkOn((prev) => !prev);
    }, blinkMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [visible, blinkMs, pulseKey]);

  return (
    <span
      data-type-caret="true"
      aria-hidden="true"
      style={{
        position: "relative",
        display: "inline-block",
        width: 0,
        height: "1em",
        verticalAlign: "text-bottom",
        pointerEvents: "none",
      }}
    >
      {visible ? (
        <span
          style={{
            position: "absolute",
            left: "1px",
            top: "0.08em",
            bottom: "0.08em",
            width: "2px",
            borderRadius: "1px",
            backgroundColor: color,
            opacity: blinkOn ? 1 : 0,
            transition: "opacity 70ms linear",
          }}
        />
      ) : null}
    </span>
  );
}

export interface TypeTextProps {
  text: string;
  as?: React.ElementType;
  className?: string;
  style?: React.CSSProperties;
  active?: boolean;
  fastForward?: boolean;
  showCaret?: boolean;
  caretColor?: string;
  charTransitionMs?: number;
  baseCharDelayMs?: number;
  punctuationPauseMs?: number;
  jitterMs?: number;
  onComplete?: () => void;
}

export function TypeText({
  text,
  as: Component = "span",
  className,
  style,
  active: activeProp,
  fastForward: fastForwardProp,
  showCaret = true,
  caretColor = "currentColor",
  charTransitionMs = 70,
  baseCharDelayMs,
  punctuationPauseMs,
  jitterMs,
  onComplete,
}: TypeTextProps) {
  const sourceId = useId();
  const buildCtx = useOptionalBuild();
  const buildableCtx = useOptionalBuildableContext();

  const typewriterCfg = buildCtx?.config.typewriter ?? BUILD_CONFIG.typewriter;
  const reducedMotion = buildCtx?.reducedMotion ?? false;

  const effectiveBaseDelay = baseCharDelayMs ?? typewriterCfg.baseCharDelayMs;
  const effectivePunctuationPause = punctuationPauseMs ?? typewriterCfg.punctuationPauseMs;
  const effectiveJitter = jitterMs ?? typewriterCfg.jitterMs;
  const effectiveCaretBlink = typewriterCfg.caretBlinkMs;

  const active = activeProp ?? (buildableCtx ? buildableCtx.typingActive : true);
  const fastForward = fastForwardProp ?? (buildableCtx ? buildableCtx.fastForward : false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const registerTypeSource = buildableCtx?.registerTypeSource;
  const markTypeSourceComplete = buildableCtx?.markTypeSourceComplete;

  // Register duration & completion hook with enclosing <Buildable type="type">
  useEffect(() => {
    if (!registerTypeSource) return;
    const expected = estimateTypewriterDurationMs(text, {
      baseCharDelayMs: effectiveBaseDelay,
      punctuationPauseMs: effectivePunctuationPause,
    });
    return registerTypeSource(sourceId, expected);
  }, [registerTypeSource, sourceId, text, effectiveBaseDelay, effectivePunctuationPause]);

  const handleComplete = useCallback(() => {
    markTypeSourceComplete?.(sourceId);
    onCompleteRef.current?.();
  }, [markTypeSourceComplete, sourceId]);

  const { revealedCount, totalChars, isComplete } = useTypewriter({
    text,
    active,
    fastForward,
    reducedMotion,
    baseCharDelayMs: effectiveBaseDelay,
    punctuationPauseMs: effectivePunctuationPause,
    jitterMs: effectiveJitter,
    onComplete: handleComplete,
  });

  const segments = useMemo(() => tokenizeText(text), [text]);
  const instant = fastForward || reducedMotion;
  const charTransition = instant ? undefined : `opacity ${charTransitionMs}ms ease-out`;
  const caretVisible = showCaret && !instant && active && !isComplete;

  const caretNode = (
    <TypeCaret
      key="active-type-caret"
      visible={caretVisible}
      blinkMs={effectiveCaretBlink}
      color={caretColor}
      pulseKey={revealedCount}
    />
  );

  return (
    <Component className={className} style={style}>
      <span className="sr-only" style={SR_ONLY_STYLE}>
        {text}
      </span>

      {totalChars === 0 && showCaret ? caretNode : null}

      {segments.map((segment) => {
        if (segment.kind === "newline") {
          const isCaretAfter = showCaret && revealedCount - 1 === segment.startIndex;
          return (
            <React.Fragment key={segment.key}>
              {showCaret && segment.startIndex === 0 && revealedCount === 0 ? caretNode : null}
              <br aria-hidden="true" />
              {isCaretAfter ? caretNode : null}
            </React.Fragment>
          );
        }

        if (segment.kind === "space") {
          return (
            <span key={segment.key} aria-hidden="true">
              {segment.chars.map((ch, offset) => {
                const idx = segment.startIndex + offset;
                const isRevealed = idx < revealedCount;
                return (
                  <React.Fragment key={idx}>
                    {showCaret && idx === 0 && revealedCount === 0 ? caretNode : null}
                    <span style={{ opacity: isRevealed ? 1 : 0 }}>{ch}</span>
                    {showCaret && idx === revealedCount - 1 ? caretNode : null}
                  </React.Fragment>
                );
              })}
            </span>
          );
        }

        return (
          <span
            key={segment.key}
            aria-hidden="true"
            className="whitespace-nowrap"
            style={{ whiteSpace: "nowrap" }}
          >
            {segment.chars.map((ch, offset) => {
              const idx = segment.startIndex + offset;
              const isRevealed = idx < revealedCount;
              return (
                <React.Fragment key={idx}>
                  {showCaret && idx === 0 && revealedCount === 0 ? caretNode : null}
                  <span
                    style={{
                      opacity: isRevealed ? 1 : 0,
                      transition: charTransition,
                    }}
                  >
                    {ch}
                  </span>
                  {showCaret && idx === revealedCount - 1 ? caretNode : null}
                </React.Fragment>
              );
            })}
          </span>
        );
      })}
    </Component>
  );
}
