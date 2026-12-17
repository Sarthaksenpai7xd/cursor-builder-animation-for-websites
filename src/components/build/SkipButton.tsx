"use client";

import React from "react";
import { useOptionalBuild } from "./BuildProvider";

const DEFAULT_PILL_STYLE: React.CSSProperties = {
  position: "fixed",
  right: "20px",
  bottom: "20px",
  zIndex: 10000,
  display: "inline-flex",
  alignItems: "center",
  gap: "8px",
  minHeight: "36px",
  padding: "8px 14px",
  borderRadius: "9999px",
  border: "1px solid rgba(255, 255, 255, 0.16)",
  backgroundColor: "rgba(15, 23, 42, 0.88)",
  color: "#F8FAFC",
  fontSize: "13px",
  fontWeight: 500,
  lineHeight: 1,
  cursor: "pointer",
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.24)",
};

export interface SkipButtonProps {
  /** Visible text inside the floating pill button. Default `"Skip animation"`. */
  label?: string;
  /** Accessible button label. Defaults to `"Skip current build animation"`. */
  ariaLabel?: string;
  /** Set true to omit default inline floating pill styles and style entirely via `className`. */
  unstyled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function SkipButton({
  label = "Skip animation",
  ariaLabel = "Skip current build animation",
  unstyled = false,
  className,
  style,
}: SkipButtonProps) {
  const buildCtx = useOptionalBuild();
  if (!buildCtx) return null;

  const { state, activeSections, reducedMotion, skipCurrent } = buildCtx;
  const isActivelyBuilding =
    !reducedMotion &&
    (state === "revealing" || (state === "building" && activeSections.size > 0));

  if (!isActivelyBuilding) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={skipCurrent}
      aria-label={ariaLabel}
      className={className}
      style={unstyled ? style : { ...DEFAULT_PILL_STYLE, ...style }}
    >
      <svg
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
      >
        <path
          d="M3.5 3.5L9.5 8L3.5 12.5V3.5ZM11.5 3.5V12.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}
