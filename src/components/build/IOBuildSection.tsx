"use client";

import React, { useEffect, useRef } from "react";
import { BuildSection } from "../../config/build";
import { useOptionalBuild } from "./BuildProvider";

export interface IOBuildSectionProps {
  children: React.ReactNode;
  /** Logical section name matching child `<Buildable section="...">` elements. */
  section: BuildSection;
  /** IntersectionObserver threshold. Default `0.05` so tall sections still trigger reliably. */
  threshold?: number | number[];
  /** IntersectionObserver rootMargin. Default `"0px 0px -24px 0px"`. */
  rootMargin?: string;
  /** Optional local gate that pauses triggering until false (in addition to provider transitions). */
  disabled?: boolean;
  /** Wrapper element tag. Default `"div"`. */
  as?: React.ElementType;
  className?: string;
  style?: React.CSSProperties;
}

export function IOBuildSection({
  children,
  section,
  threshold = 0.05,
  rootMargin = "0px 0px -24px 0px",
  disabled = false,
  as: Component = "div",
  className,
  style,
}: IOBuildSectionProps) {
  const buildCtx = useOptionalBuild();
  const containerRef = useRef<HTMLElement | null>(null);
  const isIntersectingRef = useRef<boolean>(false);
  const hasTriggeredRef = useRef<boolean>(false);

  const state = buildCtx?.state ?? "done";
  const isTransitioning = buildCtx?.isTransitioning ?? false;
  const triggerSectionBuild = buildCtx?.triggerSectionBuild;

  // Reset local trigger flag if user explicitly resets the build system
  useEffect(() => {
    if (state === "idle") {
      hasTriggeredRef.current = false;
    }
  }, [state]);

  // Observe viewport entry
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !triggerSectionBuild) return;

    if (typeof IntersectionObserver === "undefined") {
      isIntersectingRef.current = true;
      if (!disabled && state !== "revealing" && !isTransitioning && !hasTriggeredRef.current) {
        hasTriggeredRef.current = true;
        triggerSectionBuild(section);
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target !== el) continue;
          isIntersectingRef.current = entry.isIntersecting;

          if (
            entry.isIntersecting &&
            !hasTriggeredRef.current &&
            !disabled &&
            state !== "revealing" &&
            !isTransitioning
          ) {
            hasTriggeredRef.current = true;
            triggerSectionBuild(section);
            observer.disconnect();
          }
        }
      },
      { threshold, rootMargin },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [disabled, isTransitioning, rootMargin, section, state, threshold, triggerSectionBuild]);

  // Flush if already intersecting once full-screen reveal or external transition finishes
  useEffect(() => {
    if (
      triggerSectionBuild &&
      isIntersectingRef.current &&
      !hasTriggeredRef.current &&
      !disabled &&
      state !== "revealing" &&
      !isTransitioning
    ) {
      hasTriggeredRef.current = true;
      triggerSectionBuild(section);
    }
  }, [disabled, isTransitioning, section, state, triggerSectionBuild]);

  return (
    <Component ref={containerRef} data-io-build-section={section} className={className} style={style}>
      {children}
    </Component>
  );
}
