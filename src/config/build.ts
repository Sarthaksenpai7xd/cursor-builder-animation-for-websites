export type BuildState = "idle" | "revealing" | "building" | "done";

export type BuildSection = string;

export type BuildType = "type" | "fade" | "scale" | "draw" | "group";

export interface BuildCursorsConfig {
  /** Number of autonomous cursors rendered on desktop viewports. */
  countDesktop: number;
  /** Number of autonomous cursors rendered on mobile/narrow viewports. */
  countMobile: number;
  /** Viewport width threshold (px) below which `countMobile` is used. */
  mobileBreakpointPx: number;
  /** Cursor fill palette (defaults to crisp pure white). */
  palette: readonly string[];
  /** High-contrast outline stroke around white cursors so they stay sharp on light & dark UIs. */
  outlineColor: string;
  /** Optional collaborator role labels when `showLabels` is enabled on `<CursorFlock>`. */
  labels: readonly string[];
}

export interface BuildRevealConfig {
  /** Duration (ms) for preclick cursors to contract inward at reveal start. */
  contractDurationMs: number;
  /** Duration (ms) of the expanding radial `--reveal-r` wipe. */
  circleDurationMs: number;
  /** Soft feather width (px) at the edge of the radial reveal mask. */
  featherPx: number;
  /** Radius (px) of the faint glow around preclick idle pointers. */
  pointerGlowPx: number;
  /** Opacity fade duration (ms) when `prefers-reduced-motion: reduce` is active. */
  reducedMotionFadeMs: number;
}

export interface BuildTimingConfig {
  /** Pause (ms) in `"hovering"` state (pointer hand) before click impact. */
  hoverBeforeClickMs: number;
  /** Duration (ms) of the click ripple ring & radial spark burst. */
  rippleDurationMs: number;
  /** Safety buffer (ms) added to `expectedMs` before watchdog force-reveals. */
  taskWatchdogBufferMs: number;
  /** Stagger interval (ms) between child entries after a parent `draw` reveals. */
  childStaggerMs: number;
  /** Maximum number of cursors actively building concurrently. */
  maxConcurrentBuilders: number;
  /** Drag progress ratio (0..1) at which `type="draw"` triggers reveal. */
  drawTriggerProgress: number;
  /** Viewport vertical margin (px) required before a queued target is claimable. */
  viewportEdgeMarginPx: number;
}

export interface BuildTypewriterConfig {
  /** Base delay (ms) between revealed characters for short copy. */
  baseCharDelayMs: number;
  /** Extra pause (ms) after punctuation characters (`. , ? ! ; :`). */
  punctuationPauseMs: number;
  /** Maximum random timing jitter (+/- ms) per character. */
  jitterMs: number;
  /** Caret blink half-period (ms) while typing. */
  caretBlinkMs: number;
}

export interface BuildMovementConfig {
  /** Perpendicular Bezier arc curvature ratio relative to travel distance. */
  bezierBend: number;
  /** Orbit radius (px) for cursors idling around their perimeter sector anchors. */
  idleOrbitRadius: number;
  /** Minimum human-like "thinking" hesitation (ms) upon reaching a target before acting. */
  thinkingPauseMinMs: number;
  /** Maximum human-like "thinking" hesitation (ms) upon reaching a target before acting. */
  thinkingPauseMaxMs: number;
  /** Subtle micro-drift amplitude (px) while hesitating on target. */
  humanMicroDriftPx: number;
  /** Randomize which visible queued targets the flock visits next when multiple are ready. */
  randomizeTargets: boolean;
  /** Duration (ms) cursors swirl together into a cohesive flock before exiting screen. */
  flockGatherMs: number;
  /** Preferred separation distance (px) between cursors during cohesive flock exit. */
  flockSeparationPx: number;
}

export interface BuildConfig {
  cursors: BuildCursorsConfig;
  reveal: BuildRevealConfig;
  timing: BuildTimingConfig;
  typewriter: BuildTypewriterConfig;
  movement: BuildMovementConfig;
}

export interface PartialBuildConfig {
  cursors?: Partial<BuildCursorsConfig>;
  reveal?: Partial<BuildRevealConfig>;
  timing?: Partial<BuildTimingConfig>;
  typewriter?: Partial<BuildTypewriterConfig>;
  movement?: Partial<BuildMovementConfig>;
}

export const BUILD_CONFIG: BuildConfig = {
  cursors: {
    countDesktop: 4,
    countMobile: 2,
    mobileBreakpointPx: 768,
    palette: ["#FFFFFF", "#FFFFFF", "#FFFFFF", "#FFFFFF"],
    outlineColor: "rgba(15, 23, 42, 0.88)",
    labels: ["", "", "", ""],
  },
  reveal: {
    contractDurationMs: 420,
    circleDurationMs: 680,
    featherPx: 72,
    pointerGlowPx: 44,
    reducedMotionFadeMs: 180,
  },
  timing: {
    hoverBeforeClickMs: 110,
    rippleDurationMs: 440,
    taskWatchdogBufferMs: 1500,
    childStaggerMs: 160,
    maxConcurrentBuilders: 2,
    drawTriggerProgress: 0.4,
    viewportEdgeMarginPx: 32,
  },
  typewriter: {
    baseCharDelayMs: 28,
    punctuationPauseMs: 140,
    jitterMs: 14,
    caretBlinkMs: 530,
  },
  movement: {
    bezierBend: 0.24,
    idleOrbitRadius: 18,
    thinkingPauseMinMs: 75,
    thinkingPauseMaxMs: 185,
    humanMicroDriftPx: 2.2,
    randomizeTargets: true,
    flockGatherMs: 460,
    flockSeparationPx: 36,
  },
};

/** Deep-merges partial user overrides onto `BUILD_CONFIG`. */
export function mergeBuildConfig(overrides?: PartialBuildConfig): BuildConfig {
  if (!overrides) {
    return BUILD_CONFIG;
  }

  return {
    cursors: { ...BUILD_CONFIG.cursors, ...overrides.cursors },
    reveal: { ...BUILD_CONFIG.reveal, ...overrides.reveal },
    timing: { ...BUILD_CONFIG.timing, ...overrides.timing },
    typewriter: { ...BUILD_CONFIG.typewriter, ...overrides.typewriter },
    movement: { ...BUILD_CONFIG.movement, ...overrides.movement },
  };
}
