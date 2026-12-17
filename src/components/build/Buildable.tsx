"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { BuildSection, BuildType } from "../../config/build";
import { useOptionalBuild } from "./BuildProvider";
import {
  BuildableContext,
  BuildableContextValue,
  ParentDrawContext,
  useOptionalParentDrawId,
} from "./buildableContext";

const DEFAULT_EXPECTED_MS: Record<BuildType, number> = {
  type: 800,
  draw: 520,
  fade: 360,
  scale: 360,
  group: 320,
};

const TRANSITION_DURATION_MS: Record<BuildType, number> = {
  type: 0,
  draw: 280,
  fade: 320,
  scale: 300,
  group: 240,
};

const HIDDEN_TRANSFORM: Record<BuildType, string | undefined> = {
  type: undefined,
  group: undefined,
  fade: "translate3d(0, 12px, 0)",
  scale: "scale(0.94)",
  draw: "scale(0.985)",
};

const REVEAL_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

export interface BuildableProps {
  children: React.ReactNode;
  /** Logical section identifier matched against `<IOBuildSection section="...">`. */
  section: BuildSection;
  /** Sequential build order within the section (lower runs first). Default `0`. */
  order?: number;
  /** Cursor construction interaction type. Default `"fade"`. */
  type?: BuildType;
  /** Override expected animation duration (ms) used for watchdog budgeting. */
  expectedMs?: number;
  /** Optional custom wrapper element tag. Default `"div"`. */
  as?: React.ElementType;
  className?: string;
  style?: React.CSSProperties;
}

export function Buildable({
  children,
  section,
  order = 0,
  type = "fade",
  expectedMs,
  as: Component = "div",
  className,
  style,
}: BuildableProps) {
  const id = useId();
  const buildCtx = useOptionalBuild();
  const parentDrawId = useOptionalParentDrawId();

  const elementRef = useRef<HTMLElement | null>(null);
  const typeSourcesRef = useRef<Map<string, { expectedMs: number; done: boolean }>>(new Map());
  const typeWaitersRef = useRef<Array<() => void>>([]);

  const startRevealed =
    !buildCtx || buildCtx.reducedMotion || buildCtx.state === "done";

  const [revealed, setRevealed] = useState<boolean>(startRevealed);
  const [typingActive, setTypingActive] = useState<boolean>(startRevealed);
  const [fastForwarded, setFastForwarded] = useState<boolean>(startRevealed);
  const [settled, setSettled] = useState<boolean>(startRevealed);

  const hasBuildCtx = Boolean(buildCtx);
  const ctxReducedMotion = buildCtx?.reducedMotion ?? false;
  const ctxState = buildCtx?.state;
  const registerBuildableFn = buildCtx?.registerBuildable;

  // Sync if BuildProvider moves straight to done or reducedMotion activates, or resets to idle
  useEffect(() => {
    if (!hasBuildCtx) {
      setRevealed(true);
      setTypingActive(true);
      setFastForwarded(true);
      setSettled(true);
      return;
    }

    if (ctxReducedMotion || ctxState === "done") {
      setFastForwarded(true);
      setRevealed(true);
      setTypingActive(true);
      setSettled(true);
    } else if (ctxState === "idle") {
      setFastForwarded(false);
      setRevealed(false);
      setTypingActive(false);
      setSettled(false);
      for (const entry of typeSourcesRef.current.values()) {
        entry.done = false;
      }
    }
  }, [ctxReducedMotion, ctxState, hasBuildCtx]);

  const flushTypeWaitersIfDone = useCallback(() => {
    const sources = Array.from(typeSourcesRef.current.values());
    if (sources.length === 0 || sources.every((s) => s.done)) {
      const waiters = typeWaitersRef.current.splice(0);
      waiters.forEach((resolve) => resolve());
    }
  }, []);

  const registerTypeSource = useCallback(
    (sourceId: string, sourceExpectedMs: number) => {
      typeSourcesRef.current.set(sourceId, {
        expectedMs: sourceExpectedMs,
        done: false,
      });

      return () => {
        typeSourcesRef.current.delete(sourceId);
        flushTypeWaitersIfDone();
      };
    },
    [flushTypeWaitersIfDone],
  );

  const markTypeSourceComplete = useCallback(
    (sourceId: string) => {
      const src = typeSourcesRef.current.get(sourceId);
      if (src) {
        src.done = true;
      }
      flushTypeWaitersIfDone();
    },
    [flushTypeWaitersIfDone],
  );

  const reveal = useCallback(
    (isFastForward = false): void | Promise<void> => {
      if (isFastForward) {
        setFastForwarded(true);
        setRevealed(true);
        setTypingActive(true);
        setSettled(true);
        for (const src of typeSourcesRef.current.values()) {
          src.done = true;
        }
        const waiters = typeWaitersRef.current.splice(0);
        waiters.forEach((resolve) => resolve());
        return;
      }

      setRevealed(true);

      if (type === "type") {
        setTypingActive(true);
        const sources = Array.from(typeSourcesRef.current.values());
        if (sources.length === 0 || sources.every((s) => s.done)) {
          return;
        }
        return new Promise<void>((resolve) => {
          typeWaitersRef.current.push(resolve);
        });
      }
    },
    [type],
  );

  // Register entry with BuildProvider
  useEffect(() => {
    if (!registerBuildableFn) return;

    let computedExpectedMs = expectedMs;
    if (computedExpectedMs === undefined) {
      if (type === "type" && typeSourcesRef.current.size > 0) {
        let maxTypeMs = 0;
        for (const src of typeSourcesRef.current.values()) {
          maxTypeMs = Math.max(maxTypeMs, src.expectedMs);
        }
        computedExpectedMs = Math.max(300, maxTypeMs);
      } else {
        computedExpectedMs = DEFAULT_EXPECTED_MS[type];
      }
    }

    return registerBuildableFn({
      id,
      section,
      order,
      type,
      parentId: parentDrawId,
      getElement: () => elementRef.current,
      reveal,
      expectedMs: computedExpectedMs,
    });
  }, [expectedMs, id, order, parentDrawId, registerBuildableFn, reveal, section, type]);

  // Clear permanent transform once reveal transition finishes so nested popovers/dropdowns
  // do not get trapped inside a transform containing block.
  const isVisible =
    revealed || !buildCtx || buildCtx.reducedMotion || buildCtx.state === "done";

  useEffect(() => {
    if (!isVisible || settled) return;

    const el = elementRef.current;
    const duration = buildCtx?.reducedMotion
      ? buildCtx.config.reveal.reducedMotionFadeMs
      : TRANSITION_DURATION_MS[type];

    // If reduced motion disabled CSS animations/transitions, settle immediately when getAnimations() is empty
    const frameCheck = window.requestAnimationFrame(() => {
      if (el && typeof el.getAnimations === "function" && el.getAnimations().length === 0) {
        setSettled(true);
      }
    });

    const fallbackTimer = window.setTimeout(() => {
      setSettled(true);
    }, duration + 60);

    return () => {
      window.cancelAnimationFrame(frameCheck);
      window.clearTimeout(fallbackTimer);
    };
  }, [buildCtx?.config.reveal.reducedMotionFadeMs, buildCtx?.reducedMotion, isVisible, settled, type]);

  const handleTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLElement>) => {
      if (e.target === elementRef.current && isVisible && !settled) {
        setSettled(true);
      }
    },
    [isVisible, settled],
  );

  const computedStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (settled) {
      return style;
    }

    const reduced = buildCtx?.reducedMotion ?? false;
    const duration = reduced
      ? (buildCtx?.config.reveal.reducedMotionFadeMs ?? 180)
      : TRANSITION_DURATION_MS[type];

    if (!isVisible) {
      const hiddenTransform = reduced ? undefined : HIDDEN_TRANSFORM[type];
      return {
        ...style,
        opacity: 0,
        ...(hiddenTransform ? { transform: hiddenTransform } : {}),
      };
    }

    const hasTransform = !reduced && Boolean(HIDDEN_TRANSFORM[type]);
    const isSpanInline = Component === "span" && hasTransform;
    const transition =
      duration <= 0
        ? undefined
        : hasTransform
          ? `opacity ${duration}ms ${REVEAL_EASING}, transform ${duration}ms ${REVEAL_EASING}`
          : `opacity ${duration}ms ease-out`;

    return {
      ...style,
      ...(isSpanInline ? { display: "inline-block" } : {}),
      opacity: 1,
      ...(hasTransform
        ? { transform: type === "fade" ? "translate3d(0, 0, 0)" : "scale(1)" }
        : {}),
      ...(transition ? { transition } : {}),
    };
  }, [Component, buildCtx?.config.reveal.reducedMotionFadeMs, buildCtx?.reducedMotion, isVisible, settled, style, type]);

  const contextValue = useMemo<BuildableContextValue>(
    () => ({
      id,
      isRevealed: isVisible,
      typingActive,
      fastForward: fastForwarded,
      registerTypeSource,
      markTypeSourceComplete,
    }),
    [fastForwarded, id, isVisible, markTypeSourceComplete, registerTypeSource, typingActive],
  );

  const content = (
    <BuildableContext.Provider value={contextValue}>
      {children}
    </BuildableContext.Provider>
  );

  return (
    <Component
      ref={elementRef}
      data-build-id={id}
      data-build-section={section}
      data-build-type={type}
      data-build-revealed={isVisible ? "true" : "false"}
      onTransitionEnd={handleTransitionEnd}
      className={className}
      style={computedStyle}
    >
      {type === "draw" ? (
        <ParentDrawContext.Provider value={id}>{content}</ParentDrawContext.Provider>
      ) : (
        content
      )}
    </Component>
  );
}
