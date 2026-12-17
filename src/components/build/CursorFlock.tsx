"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { BuildState } from "../../config/build";
import { CaretPos, CursorTask, TargetPoint, useBuild } from "./BuildProvider";

export type CursorState =
  | "preclick"
  | "revealing"
  | "bursting"
  | "idle"
  | "targeting"
  | "thinking"
  | "selecting"
  | "typing"
  | "hovering"
  | "clicking"
  | "flocking"
  | "exiting";

type CursorShape = "arrow" | "pointer" | "ibeam";

interface TrailPoint {
  x: number;
  y: number;
  life: number;
}

interface InternalTask extends CursorTask {
  typingDone: boolean;
}

interface CursorAgent {
  id: number;
  color: string;
  outlineColor: string;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  scale: number;
  state: CursorState;
  sectorAngle: number;
  orbitPhase: number;
  trail: TrailPoint[];
  task: InternalTask | null;
  startPos: TargetPoint;
  targetPos: TargetPoint;
  lastBounds: DOMRect | null;
  travelProgress: number;
  travelDurationMs: number;
  bendAmount: number;
  bendSign: number;
  stateElapsedMs: number;
  thinkingDurationMs: number;
  dragProgress: number;
  dragRevealed: boolean;
  dragAlpha: number;
  clickFired: boolean;
}

interface ClickRipple {
  x: number;
  y: number;
  color: string;
  outlineColor: string;
  elapsedMs: number;
  durationMs: number;
  maxRadius: number;
}

interface SparkDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLifeMs: number;
}

interface FlockExitState {
  phase: "none" | "settle" | "flocking" | "exiting" | "exited";
  elapsedMs: number;
  exitAngle: number;
  swirlSign: number;
  swirlTargetX: number;
  swirlTargetY: number;
}

const FRAME_MS_60HZ = 16.6667;
const MAX_CONCURRENT = 2;
const QUEUE_POLL_INTERVAL_MS = 140;
const EXIT_SETTLE_MS = 220;

function damp(rate60: number, dtRatio: number): number {
  return 1 - Math.pow(1 - rate60, dtRatio);
}

function randRange(min: number, max: number): number {
  return min + Math.random() * Math.max(0, max - min);
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeHumanApproach(t: number): number {
  // Smooth fast glide that settles with slightly longer human deceleration
  const inv = 1 - t;
  return 1 - inv * inv * inv * (1 + t * 0.15);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawArrowGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  outlineColor: string,
  scale: number,
  label: string,
  showLabel: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Subtle offset drop shadow without expensive ctx.shadowBlur
  ctx.beginPath();
  ctx.moveTo(1.5, 2.2);
  ctx.lineTo(1.5, 19.2);
  ctx.lineTo(6.3, 15.0);
  ctx.lineTo(9.4, 21.8);
  ctx.lineTo(11.8, 20.7);
  ctx.lineTo(8.7, 13.9);
  ctx.lineTo(15.0, 13.7);
  ctx.closePath();
  ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
  ctx.fill();

  // Crisp pure white Figma-style pointer arrow with contrast outline
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(4.8, 12.8);
  ctx.lineTo(7.9, 19.6);
  ctx.lineTo(10.3, 18.5);
  ctx.lineTo(7.2, 11.7);
  ctx.lineTo(13.5, 11.5);
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = outlineColor;
  ctx.stroke();

  if (showLabel && label) {
    ctx.font = '600 10px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
    const textWidth = ctx.measureText(label).width;
    const pillX = 13;
    const pillY = 14;
    const pillW = textWidth + 10;
    const pillH = 16;

    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 5);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = outlineColor;
    ctx.stroke();

    ctx.fillStyle = outlineColor;
    ctx.textBaseline = "middle";
    ctx.fillText(label, pillX + 5, pillY + pillH * 0.5 + 0.5);
  }

  ctx.restore();
}

function drawPointerHandGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  outlineColor: string,
  scale: number,
): void {
  ctx.save();
  ctx.translate(x - 4, y - 1);
  ctx.scale(scale, scale);

  const traceHand = (ox: number, oy: number) => {
    ctx.beginPath();
    ctx.moveTo(4 + ox, 0 + oy);
    ctx.lineTo(4 + ox, 10 + oy);
    ctx.lineTo(1.5 + ox, 8.2 + oy);
    ctx.lineTo(0 + ox, 9.8 + oy);
    ctx.lineTo(4.2 + ox, 15.5 + oy);
    ctx.lineTo(12.2 + ox, 15.5 + oy);
    ctx.lineTo(13.6 + ox, 8.2 + oy);
    ctx.lineTo(11.6 + ox, 7.6 + oy);
    ctx.lineTo(11.6 + ox, 6.2 + oy);
    ctx.lineTo(9.4 + ox, 5.8 + oy);
    ctx.lineTo(9.4 + ox, 5.2 + oy);
    ctx.lineTo(6.8 + ox, 4.9 + oy);
    ctx.lineTo(6.8 + ox, 0 + oy);
    ctx.closePath();
  };

  traceHand(1.2, 1.8);
  ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
  ctx.fill();

  traceHand(0, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.45;
  ctx.lineJoin = "round";
  ctx.strokeStyle = outlineColor;
  ctx.stroke();

  ctx.restore();
}

function drawIBeamGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  outlineColor: string,
  scale: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const halfH = 9;
  const serifW = 4;

  const traceBeam = () => {
    ctx.beginPath();
    ctx.moveTo(-serifW, -halfH);
    ctx.lineTo(serifW, -halfH);
    ctx.moveTo(0, -halfH);
    ctx.lineTo(0, halfH);
    ctx.moveTo(-serifW, halfH);
    ctx.lineTo(serifW, halfH);
  };

  ctx.lineCap = "round";
  traceBeam();
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = outlineColor;
  ctx.stroke();

  traceBeam();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.restore();
}

function getCursorShape(cursor: CursorAgent): CursorShape {
  if (cursor.state === "typing") return "ibeam";
  if (cursor.state === "hovering" || cursor.state === "clicking") return "pointer";
  if (cursor.state === "thinking" && cursor.task) {
    if (cursor.task.type === "type") return "ibeam";
    if (cursor.task.type !== "draw") return "pointer";
  }
  return "arrow";
}

function createAgent(
  id: number,
  total: number,
  vw: number,
  vh: number,
  palette: readonly string[],
  outlineColor: string,
  labels: readonly string[],
  initialState: CursorState,
): CursorAgent {
  const angle = (id / Math.max(1, total)) * Math.PI * 2 + 0.35;
  const rx = vw * 0.22;
  const ry = vh * 0.2;
  const x = vw * 0.5 + Math.cos(angle) * rx;
  const y = vh * 0.5 + Math.sin(angle) * ry;

  return {
    id,
    color: palette[id % palette.length] ?? "#FFFFFF",
    outlineColor,
    label: labels[id % labels.length] ?? "",
    x,
    y,
    vx: 0,
    vy: 0,
    alpha: 0,
    scale: 1,
    state: initialState,
    sectorAngle: angle,
    orbitPhase: id * 1.65,
    trail: [],
    task: null,
    startPos: { x, y },
    targetPos: { x, y },
    lastBounds: null,
    travelProgress: 0,
    travelDurationMs: 320,
    bendAmount: 0.24,
    bendSign: id % 2 === 0 ? 1 : -1,
    stateElapsedMs: 0,
    thinkingDurationMs: 110,
    dragProgress: 0,
    dragRevealed: false,
    dragAlpha: 1,
    clickFired: false,
  };
}

export interface CursorFlockProps {
  /**
   * Keeps cursors faded out (`alpha: 0`) and pauses rAF once invisible.
   * Useful for quiet sections, open modals, or hiding dynamically.
   */
  dormant?: boolean;
  /** Automatically fade cursors out in place when `state === "done"` instead of flock exit. Default `false`. */
  hideWhenDone?: boolean;
  /** Renders optional pill labels beside each cursor (off by default for clean minimal pointers). */
  showLabels?: boolean;
  /** Updates `--reveal-r` and `--reveal-feather` CSS variables during `"revealing"`. Default `true`. */
  enableRevealWipe?: boolean;
  /** Element receiving `--reveal-r` / `--reveal-feather` CSS variables (defaults to `document.documentElement`). */
  revealTargetRef?: React.RefObject<HTMLElement | null>;
  /** Fixed overlay z-index. Default `9999`. */
  zIndex?: number;
  className?: string;
  style?: React.CSSProperties;
}

export function CursorFlock({
  dormant = false,
  hideWhenDone = false,
  showLabels = false,
  enableRevealWipe = true,
  revealTargetRef,
  zIndex = 9999,
  className,
  style,
}: CursorFlockProps) {
  const {
    state: buildState,
    config,
    reducedMotion,
    registerFlock,
    finishReveal,
  } = useBuild();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorsRef = useRef<CursorAgent[]>([]);
  const taskQueueRef = useRef<InternalTask[]>([]);
  const ripplesRef = useRef<ClickRipple[]>([]);
  const sparksRef = useRef<SparkDot[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);
  const totalTimeRef = useRef<number>(0);
  const queuePollAccRef = useRef<number>(0);
  const revealElapsedRef = useRef<number>(0);
  const revealFinishedRef = useRef<boolean>(false);

  const flockExitRef = useRef<FlockExitState>({
    phase: "none",
    elapsedMs: 0,
    exitAngle: -Math.PI * 0.22,
    swirlSign: 1,
    swirlTargetX: 0,
    swirlTargetY: 0,
  });

  const userPointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });

  const viewportRef = useRef<{ vw: number; vh: number; dpr: number }>({
    vw: 1280,
    vh: 720,
    dpr: 1,
  });

  const buildStateRef = useRef<BuildState>(buildState);
  buildStateRef.current = buildState;

  const prevBuildStateRef = useRef<BuildState>(buildState);

  const effectiveDormant = dormant || reducedMotion || (hideWhenDone && buildState === "done");
  const dormantRef = useRef<boolean>(effectiveDormant);
  dormantRef.current = effectiveDormant;

  const showLabelsRef = useRef<boolean>(showLabels);
  showLabelsRef.current = showLabels;

  const enableRevealWipeRef = useRef<boolean>(enableRevealWipe);
  enableRevealWipeRef.current = enableRevealWipe;

  const configRef = useRef(config);
  configRef.current = config;

  const finishRevealRef = useRef(finishReveal);
  finishRevealRef.current = finishReveal;

  const getRevealRoot = useCallback((): HTMLElement | null => {
    if (revealTargetRef?.current) return revealTargetRef.current;
    if (typeof document !== "undefined") return document.documentElement;
    return null;
  }, [revealTargetRef]);

  const applyRevealCss = useCallback(
    (radiusPx: number | null, featherPx: number | null, revealing: boolean) => {
      const root = getRevealRoot();
      if (!root) return;

      if (revealing && radiusPx !== null && featherPx !== null) {
        root.setAttribute("data-build-revealing", "true");
        root.style.setProperty("--reveal-r", `${radiusPx.toFixed(1)}px`);
        root.style.setProperty("--reveal-feather", `${featherPx}px`);
      } else {
        root.removeAttribute("data-build-revealing");
        root.style.removeProperty("--reveal-r");
        root.style.removeProperty("--reveal-feather");
      }
    },
    [getRevealRoot],
  );

  const beginFlockExit = useCallback(() => {
    if (flockExitRef.current.phase !== "none") return;

    const { vw, vh } = viewportRef.current;
    const cursors = cursorsRef.current;
    if (cursors.length === 0) {
      flockExitRef.current.phase = "exited";
      return;
    }

    // Pick a sweeping edge exit angle (diagonals across upper-right, upper-left, lower-right, right-up)
    const candidateAngles = [-0.42, -Math.PI + 0.42, -0.22, -Math.PI + 0.22, 0.35];
    const exitAngle =
      candidateAngles[Math.floor(Math.random() * candidateAngles.length)] ?? -0.42;

    let meanX = 0;
    let meanY = 0;
    for (let i = 0; i < cursors.length; i += 1) {
      const c = cursors[i];
      if (!c) continue;
      meanX += c.x;
      meanY += c.y;
    }
    meanX /= cursors.length;
    meanY /= cursors.length;

    // Curve staging centroid gently toward screen center/exit arc before accelerating out
    const swirlTargetX = meanX * 0.45 + vw * 0.5 * 0.55 + Math.cos(exitAngle) * 70;
    const swirlTargetY = meanY * 0.45 + vh * 0.46 * 0.55 + Math.sin(exitAngle) * 70;

    flockExitRef.current = {
      phase: "settle",
      elapsedMs: 0,
      exitAngle,
      swirlSign: Math.random() < 0.5 ? 1 : -1,
      swirlTargetX,
      swirlTargetY,
    };
  }, []);

  const assignTargetToCursor = useCallback(() => {
    if (dormantRef.current) return;
    if (buildStateRef.current !== "building") return;

    const cursors = cursorsRef.current;
    const queue = taskQueueRef.current;
    const cfg = configRef.current;
    const maxConcurrent = Math.min(
      cfg.timing.maxConcurrentBuilders || MAX_CONCURRENT,
      cursors.length,
    );

    // Ensure no cursor remains stranded in preclick once building has started
    for (let i = 0; i < cursors.length; i += 1) {
      const c = cursors[i];
      if (c && (c.state === "preclick" || c.state === "flocking" || c.state === "exiting")) {
        c.state = "idle";
      }
    }

    let activeCount = 0;
    for (let i = 0; i < cursors.length; i += 1) {
      const c = cursors[i];
      if (
        c &&
        (c.state === "targeting" ||
          c.state === "thinking" ||
          c.state === "selecting" ||
          c.state === "typing" ||
          c.state === "hovering" ||
          c.state === "clicking")
      ) {
        activeCount += 1;
      }
    }

    while (activeCount < maxConcurrent && queue.length > 0) {
      const eligibleIndices: number[] = [];
      for (let i = 0; i < queue.length; i += 1) {
        const task = queue[i];
        if (task && task.getTargetPos() !== null) {
          eligibleIndices.push(i);
        }
      }

      if (eligibleIndices.length === 0) break;

      // Pick randomly across visible eligible targets so the flock builds organically across spots
      const chosenQueueIdx = cfg.movement.randomizeTargets
        ? eligibleIndices[Math.floor(Math.random() * eligibleIndices.length)]!
        : eligibleIndices[0]!;

      const task = queue[chosenQueueIdx];
      if (!task) break;

      const targetPos = task.getTargetPos();
      if (!targetPos) break;

      // Collect idle cursors sorted by distance, picking among the closest 2 for natural variety
      const idleCandidates: Array<{ cursor: CursorAgent; dist: number }> = [];
      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c || c.state !== "idle") continue;
        idleCandidates.push({
          cursor: c,
          dist: Math.hypot(targetPos.x - c.x, targetPos.y - c.y),
        });
      }

      if (idleCandidates.length === 0) break;

      idleCandidates.sort((a, b) => a.dist - b.dist);
      const poolSize = cfg.movement.randomizeTargets ? Math.min(2, idleCandidates.length) : 1;
      const chosen = idleCandidates[Math.floor(Math.random() * poolSize)]!;
      const bestCursor = chosen.cursor;
      const bestDist = chosen.dist;

      queue.splice(chosenQueueIdx, 1);

      bestCursor.task = task;
      bestCursor.state = "targeting";
      bestCursor.startPos = { x: bestCursor.x, y: bestCursor.y };
      bestCursor.targetPos = targetPos;
      bestCursor.lastBounds = task.getBounds();
      bestCursor.travelProgress = 0;
      bestCursor.travelDurationMs =
        Math.max(210, Math.min(480, 175 + bestDist * 0.33)) * randRange(0.88, 1.16);
      bestCursor.bendAmount = cfg.movement.bezierBend * randRange(0.65, 1.3);
      bestCursor.bendSign = Math.random() < 0.5 ? 1 : -1;
      bestCursor.stateElapsedMs = 0;
      bestCursor.thinkingDurationMs = randRange(
        cfg.movement.thinkingPauseMinMs,
        cfg.movement.thinkingPauseMaxMs,
      );
      bestCursor.dragProgress = 0;
      bestCursor.dragRevealed = false;
      bestCursor.dragAlpha = 1;
      bestCursor.clickFired = false;

      if (task.waitForCompletion) {
        const capturedTask = task;
        void task.waitForCompletion.then(() => {
          capturedTask.typingDone = true;
        });
      } else {
        task.typingDone = true;
      }

      task.onClaim();
      activeCount += 1;
    }
  }, []);

  const syncCursorCount = useCallback(() => {
    // Do not respawn idle cursors on resize once flock exit has begun or finished
    if (
      flockExitRef.current.phase === "flocking" ||
      flockExitRef.current.phase === "exiting" ||
      flockExitRef.current.phase === "exited"
    ) {
      return;
    }

    const { vw, vh } = viewportRef.current;
    const cfg = configRef.current.cursors;
    const desiredCount = vw < cfg.mobileBreakpointPx ? cfg.countMobile : cfg.countDesktop;
    const current = cursorsRef.current;

    // Keep palette & outline synced with current config
    for (let i = 0; i < current.length; i += 1) {
      const c = current[i];
      if (!c) continue;
      c.color = cfg.palette[i % cfg.palette.length] ?? "#FFFFFF";
      c.outlineColor = cfg.outlineColor;
      c.label = cfg.labels[i % cfg.labels.length] ?? "";
    }

    if (current.length === desiredCount) return;

    const defaultState: CursorState =
      buildStateRef.current === "building" || buildStateRef.current === "done"
        ? "idle"
        : buildStateRef.current === "revealing"
          ? "revealing"
          : "preclick";

    if (current.length < desiredCount) {
      for (let i = current.length; i < desiredCount; i += 1) {
        current.push(
          createAgent(
            i,
            desiredCount,
            vw,
            vh,
            cfg.palette,
            cfg.outlineColor,
            cfg.labels,
            defaultState,
          ),
        );
      }
    } else {
      while (current.length > desiredCount) {
        let removeIdx = -1;
        for (let i = current.length - 1; i >= 0; i -= 1) {
          if (current[i]?.state === "idle" || current[i]?.state === "preclick") {
            removeIdx = i;
            break;
          }
        }
        if (removeIdx === -1) break;
        current.splice(removeIdx, 1);
      }
    }

    for (let i = 0; i < current.length; i += 1) {
      const c = current[i];
      if (c) {
        c.sectorAngle = (i / Math.max(1, current.length)) * Math.PI * 2 + 0.35;
      }
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastTsRef.current = 0;
  }, []);

  const stepFrame = useCallback(
    (now: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        rafIdRef.current = null;
        lastTsRef.current = 0;
        return;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) {
        rafIdRef.current = null;
        return;
      }

      const rawDt = lastTsRef.current > 0 ? now - lastTsRef.current : FRAME_MS_60HZ;
      const dt = Math.min(Math.max(rawDt, 0), 50);
      lastTsRef.current = now;
      totalTimeRef.current += dt;

      const dtRatio = dt / FRAME_MS_60HZ;
      const cfg = configRef.current;
      const { vw, vh } = viewportRef.current;
      const isDormant = dormantRef.current;
      const cursors = cursorsRef.current;
      const ripples = ripplesRef.current;
      const sparks = sparksRef.current;

      // 1. Optional initial radial reveal wipe
      if (buildStateRef.current === "revealing" && !revealFinishedRef.current) {
        revealElapsedRef.current += dt;
        const maxR = Math.hypot(vw * 0.5, vh * 0.5) + cfg.reveal.featherPx;
        const totalRevealMs = Math.max(cfg.reveal.contractDurationMs, cfg.reveal.circleDurationMs);
        const progress = Math.min(1, revealElapsedRef.current / Math.max(1, totalRevealMs));

        if (enableRevealWipeRef.current) {
          applyRevealCss(maxR * easeInOutCubic(progress), cfg.reveal.featherPx, true);
        }

        if (progress >= 1) {
          revealFinishedRef.current = true;
          applyRevealCss(null, null, false);
          finishRevealRef.current();
        }
      }

      // 2. Periodic queue re-check for elements revealed via layout/scroll shifts
      queuePollAccRef.current += dt;
      if (queuePollAccRef.current >= QUEUE_POLL_INTERVAL_MS) {
        queuePollAccRef.current = 0;
        assignTargetToCursor();
      }

      // 3. Manage cohesive Flock & Exit choreography when build completes
      const exitState = flockExitRef.current;
      if (buildStateRef.current === "done" && !isDormant) {
        if (exitState.phase === "none") {
          beginFlockExit();
        } else if (exitState.phase === "settle") {
          exitState.elapsedMs += dt;
          const allIdle = cursors.every((c) => c.state === "idle" || c.state === "preclick");
          if (allIdle && exitState.elapsedMs >= EXIT_SETTLE_MS) {
            exitState.phase = "flocking";
            exitState.elapsedMs = 0;
            for (let i = 0; i < cursors.length; i += 1) {
              const c = cursors[i];
              if (!c) continue;
              c.state = "flocking";
              c.task = null;
            }
          }
        } else if (exitState.phase === "flocking") {
          exitState.elapsedMs += dt;
          if (exitState.elapsedMs >= cfg.movement.flockGatherMs) {
            exitState.phase = "exiting";
            exitState.elapsedMs = 0;
            for (let i = 0; i < cursors.length; i += 1) {
              const c = cursors[i];
              if (c) {
                c.state = "exiting";
              }
            }
          }
        } else if (exitState.phase === "exiting") {
          exitState.elapsedMs += dt;
        }
      }

      // Compute active builder centroid & Boids flock stats once per frame
      let activeCenterX = vw * 0.5;
      let activeCenterY = vh * 0.5;
      let activeBuilderCount = 0;
      let flockMeanX = 0;
      let flockMeanY = 0;
      let flockMeanVx = 0;
      let flockMeanVy = 0;

      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c) continue;
        flockMeanX += c.x;
        flockMeanY += c.y;
        flockMeanVx += c.vx;
        flockMeanVy += c.vy;

        if (
          c.state === "targeting" ||
          c.state === "thinking" ||
          c.state === "selecting" ||
          c.state === "typing" ||
          c.state === "hovering" ||
          c.state === "clicking"
        ) {
          if (activeBuilderCount === 0) {
            activeCenterX = 0;
            activeCenterY = 0;
          }
          activeCenterX += c.x;
          activeCenterY += c.y;
          activeBuilderCount += 1;
        }
      }

      if (cursors.length > 0) {
        flockMeanX /= cursors.length;
        flockMeanY /= cursors.length;
        flockMeanVx /= cursors.length;
        flockMeanVy /= cursors.length;
      }
      if (activeBuilderCount > 0) {
        activeCenterX /= activeBuilderCount;
        activeCenterY /= activeBuilderCount;
      }

      // 4. Update every cursor state with dt-normalized physics
      const cx = vw * 0.5;
      const cy = vh * 0.5;

      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c) continue;

        if (c.state === "exiting") {
          // Stay solid white across screen, fading only once sweeping past the viewport boundary
          const pastEdgeDist = Math.max(
            -c.x,
            c.x - vw,
            -c.y,
            c.y - vh,
          );
          const alphaTarget = pastEdgeDist > 10 ? Math.max(0, 1 - (pastEdgeDist - 10) / 90) : 1;
          c.alpha += (alphaTarget - c.alpha) * damp(0.24, dtRatio);
          if ((c.alpha < 0.002 && pastEdgeDist > 90) || pastEdgeDist > 220) {
            c.alpha = 0;
          }
        } else {
          const alphaTarget = isDormant ? 0 : 1;
          const alphaRate = isDormant ? 0.14 : 0.18;
          c.alpha += (alphaTarget - c.alpha) * damp(alphaRate, dtRatio);
          if (isDormant && c.alpha < 0.002) {
            c.alpha = 0;
          }
        }

        c.scale += (1 - c.scale) * damp(0.22, dtRatio);

        // Fade trail segments monotonically
        const trailDecayMs = c.state === "flocking" || c.state === "exiting" ? 310 : 210;
        for (let t = c.trail.length - 1; t >= 0; t -= 1) {
          const pt = c.trail[t];
          if (!pt) continue;
          pt.life -= dt / trailDecayMs;
          if (pt.life <= 0) {
            c.trail.splice(t, 1);
          }
        }

        switch (c.state) {
          case "preclick": {
            const t = totalTimeRef.current * 0.0011 + c.orbitPhase;
            const targetX = cx + Math.cos(t) * (vw * 0.16);
            const targetY = cy + Math.sin(t * 0.82) * (vh * 0.14);
            c.x += (targetX - c.x) * damp(0.08, dtRatio);
            c.y += (targetY - c.y) * damp(0.08, dtRatio);
            break;
          }

          case "revealing": {
            const contractFactor = damp(0.14, dtRatio);
            const ringR = 14;
            const targetX = cx + Math.cos(c.sectorAngle) * ringR;
            const targetY = cy + Math.sin(c.sectorAngle) * ringR;
            c.x += (targetX - c.x) * contractFactor;
            c.y += (targetY - c.y) * contractFactor;
            break;
          }

          case "bursting": {
            c.stateElapsedMs += dt;
            c.x += c.vx * dtRatio;
            c.y += c.vy * dtRatio;
            c.vx *= Math.pow(0.9, dtRatio);
            c.vy *= Math.pow(0.9, dtRatio);
            c.trail.push({ x: c.x, y: c.y, life: 0.7 });
            if (c.trail.length > 14) c.trail.shift();

            if (c.stateElapsedMs >= 260) {
              c.state = "idle";
              c.stateElapsedMs = 0;
              assignTargetToCursor();
            }
            break;
          }

          case "idle": {
            const t = totalTimeRef.current * 0.0012 + c.orbitPhase;
            const baseAnchorX =
              cx +
              Math.cos(c.sectorAngle) * (vw * 0.34) +
              Math.cos(t) * cfg.movement.idleOrbitRadius;
            const baseAnchorY =
              cy +
              Math.sin(c.sectorAngle) * (vh * 0.32) +
              Math.sin(t * 0.85) * cfg.movement.idleOrbitRadius * 0.7;

            // Bias idle teammates subtly toward active construction neighborhood
            const anchorX =
              activeBuilderCount > 0
                ? baseAnchorX * 0.72 + activeCenterX * 0.28
                : baseAnchorX;
            const anchorY =
              activeBuilderCount > 0
                ? baseAnchorY * 0.72 + activeCenterY * 0.28
                : baseAnchorY;

            let fx = (anchorX - c.x) * 0.02;
            let fy = (anchorY - c.y) * 0.02;

            // Soft repulsion from user pointer
            if (userPointerRef.current.active) {
              const dx = c.x - userPointerRef.current.x;
              const dy = c.y - userPointerRef.current.y;
              const d = Math.hypot(dx, dy);
              if (d > 0.5 && d < 115) {
                const push = ((115 - d) / 115) * 2.2;
                fx += (dx / d) * push;
                fy += (dy / d) * push;
              }
            }

            // Soft repulsion from sibling cursors and active builders
            for (let j = 0; j < cursors.length; j += 1) {
              if (i === j) continue;
              const other = cursors[j];
              if (!other) continue;
              const isOtherActive =
                other.state !== "idle" &&
                other.state !== "preclick" &&
                other.state !== "bursting";
              const radius = isOtherActive ? 130 : 88;
              const dx = c.x - other.x;
              const dy = c.y - other.y;
              const d = Math.hypot(dx, dy);
              if (d > 0.5 && d < radius) {
                const push = ((radius - d) / radius) * (isOtherActive ? 2.0 : 1.1);
                fx += (dx / d) * push;
                fy += (dy / d) * push;
              }
            }

            c.vx = (c.vx + fx * dtRatio) * Math.pow(0.84, dtRatio);
            c.vy = (c.vy + fy * dtRatio) * Math.pow(0.84, dtRatio);
            c.x = Math.max(24, Math.min(vw - 24, c.x + c.vx * dtRatio));
            c.y = Math.max(24, Math.min(vh - 24, c.y + c.vy * dtRatio));
            break;
          }

          case "targeting": {
            const task = c.task;
            if (!task) {
              c.state = "idle";
              break;
            }

            const liveTarget = task.getTargetPos();
            if (liveTarget) {
              c.targetPos = liveTarget;
            }
            const liveBounds = task.getBounds();
            if (liveBounds) {
              c.lastBounds = liveBounds;
            }

            c.travelProgress = Math.min(
              1,
              c.travelProgress + dt / Math.max(1, c.travelDurationMs),
            );
            const u = easeHumanApproach(c.travelProgress);

            const sx = c.startPos.x;
            const sy = c.startPos.y;
            const tx = c.targetPos.x;
            const ty = c.targetPos.y;
            const dx = tx - sx;
            const dy = ty - sy;
            const dist = Math.hypot(dx, dy);
            const nx = dist > 1 ? -dy / dist : 0;
            const ny = dist > 1 ? dx / dist : 0;
            const ctrlX = (sx + tx) * 0.5 + nx * dist * c.bendAmount * c.bendSign;
            const ctrlY = (sy + ty) * 0.5 + ny * dist * c.bendAmount * c.bendSign;

            const oneMinusU = 1 - u;
            c.x = oneMinusU * oneMinusU * sx + 2 * oneMinusU * u * ctrlX + u * u * tx;
            c.y = oneMinusU * oneMinusU * sy + 2 * oneMinusU * u * ctrlY + u * u * ty;

            c.trail.push({ x: c.x, y: c.y, life: 1 });
            if (c.trail.length > 16) c.trail.shift();

            if (c.travelProgress >= 1) {
              c.stateElapsedMs = 0;
              // Enter human "thinking" micro-hesitation before interacting
              if (c.thinkingDurationMs > 0) {
                c.state = "thinking";
              } else if (task.type === "draw") {
                c.state = "selecting";
                c.dragProgress = 0;
                c.dragRevealed = false;
                c.dragAlpha = 1;
              } else if (task.type === "type") {
                c.state = "typing";
                task.onReveal();
              } else {
                c.state = "hovering";
              }
            }
            break;
          }

          case "thinking": {
            const task = c.task;
            if (!task) {
              c.state = "idle";
              break;
            }

            const liveTarget = task.getTargetPos();
            if (liveTarget) {
              c.targetPos = liveTarget;
            }

            c.stateElapsedMs += dt;
            const driftAmp = cfg.movement.humanMicroDriftPx;
            const phase = totalTimeRef.current * 0.012 + c.orbitPhase;
            const goalX = c.targetPos.x + Math.sin(phase) * driftAmp;
            const goalY = c.targetPos.y + Math.cos(phase * 0.78) * driftAmp * 0.75;

            c.x += (goalX - c.x) * damp(0.28, dtRatio);
            c.y += (goalY - c.y) * damp(0.28, dtRatio);

            if (c.stateElapsedMs >= c.thinkingDurationMs) {
              c.stateElapsedMs = 0;
              if (task.type === "draw") {
                c.state = "selecting";
                c.dragProgress = 0;
                c.dragRevealed = false;
                c.dragAlpha = 1;
              } else if (task.type === "type") {
                c.state = "typing";
                task.onReveal();
              } else {
                c.state = "hovering";
              }
            }
            break;
          }

          case "selecting": {
            const task = c.task;
            if (!task) {
              c.state = "idle";
              break;
            }

            const bounds = task.getBounds() ?? c.lastBounds;
            if (bounds) {
              c.lastBounds = bounds;
            }

            if (c.dragProgress < 1) {
              c.dragProgress = Math.min(1, c.dragProgress + dt / 410);

              if (!c.dragRevealed && c.dragProgress >= cfg.timing.drawTriggerProgress) {
                c.dragRevealed = true;
                task.onReveal();
              }

              if (bounds) {
                const eased = easeInOutCubic(c.dragProgress);
                const dragX = bounds.left + bounds.width * eased;
                const dragY = bounds.top + bounds.height * eased;
                c.x += (dragX - c.x) * damp(0.55, dtRatio);
                c.y += (dragY - c.y) * damp(0.55, dtRatio);
              }
            } else {
              c.dragAlpha = Math.max(0, c.dragAlpha - dt / 140);
              if (c.dragAlpha <= 0.02) {
                if (!c.dragRevealed) {
                  c.dragRevealed = true;
                  task.onReveal();
                }
                c.task = null;
                c.state = "idle";
                task.onComplete();
                assignTargetToCursor();
              }
            }
            break;
          }

          case "typing": {
            const task = c.task;
            if (!task) {
              c.state = "idle";
              break;
            }

            const caret: CaretPos | null = task.getCaretPos();
            if (caret) {
              c.x += (caret.x - c.x) * damp(0.42, dtRatio);
              c.y += (caret.y - c.y) * damp(0.42, dtRatio);
            }

            if (task.typingDone) {
              c.task = null;
              c.state = "idle";
              task.onComplete();
              assignTargetToCursor();
            }
            break;
          }

          case "hovering": {
            const task = c.task;
            if (!task) {
              c.state = "idle";
              break;
            }

            const livePos = task.getTargetPos();
            if (livePos) {
              c.targetPos = livePos;
            }
            c.x += (c.targetPos.x - c.x) * damp(0.32, dtRatio);
            c.y += (c.targetPos.y - c.y) * damp(0.32, dtRatio);

            c.stateElapsedMs += dt;
            if (c.stateElapsedMs >= cfg.timing.hoverBeforeClickMs) {
              c.state = "clicking";
              c.stateElapsedMs = 0;
              c.clickFired = false;
              c.scale = 0.8;
            }
            break;
          }

          case "clicking": {
            const task = c.task;
            if (!task) {
              c.state = "idle";
              break;
            }

            c.stateElapsedMs += dt;

            if (!c.clickFired && c.stateElapsedMs >= 32) {
              c.clickFired = true;
              task.onReveal();

              ripples.push({
                x: c.x,
                y: c.y,
                color: c.color,
                outlineColor: c.outlineColor,
                elapsedMs: 0,
                durationMs: cfg.timing.rippleDurationMs,
                maxRadius: 28,
              });

              const sparkCount = 7;
              for (let s = 0; s < sparkCount; s += 1) {
                const ang = (s / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
                const speed = 1.8 + Math.random() * 1.9;
                sparks.push({
                  x: c.x,
                  y: c.y,
                  vx: Math.cos(ang) * speed,
                  vy: Math.sin(ang) * speed,
                  r: 1.5 + Math.random() * 1.0,
                  color: c.color,
                  life: 1,
                  maxLifeMs: 280 + Math.random() * 140,
                });
              }
            }

            const clickHoldMs = Math.max(170, cfg.timing.rippleDurationMs * 0.45);
            if (c.stateElapsedMs >= clickHoldMs) {
              c.task = null;
              c.state = "idle";
              task.onComplete();
              assignTargetToCursor();
            }
            break;
          }

          case "flocking": {
            // Boids gathering phase: cohesion + separation + swirling arc before launching offscreen
            const gatherP = Math.min(
              1,
              flockExitRef.current.elapsedMs / Math.max(1, cfg.movement.flockGatherMs),
            );
            const sepDist = cfg.movement.flockSeparationPx;
            const sepX = { x: 0, y: 0 };

            for (let j = 0; j < cursors.length; j += 1) {
              if (i === j) continue;
              const other = cursors[j];
              if (!other) continue;
              const dx = c.x - other.x;
              const dy = c.y - other.y;
              const d = Math.hypot(dx, dy);
              if (d > 0.5 && d < sepDist) {
                const push = ((sepDist - d) / sepDist) * 1.9;
                sepX.x += (dx / d) * push;
                sepX.y += (dy / d) * push;
              }
            }

            const cohX = (flockMeanX - c.x) * 0.045;
            const cohY = (flockMeanY - c.y) * 0.045;
            const alignX = (flockMeanVx - c.vx) * 0.08;
            const alignY = (flockMeanVy - c.vy) * 0.08;

            // Gentle swirling curve into exit direction
            const swirlDx = flockExitRef.current.swirlTargetX - c.x;
            const swirlDy = flockExitRef.current.swirlTargetY - c.y;
            const swirlLen = Math.max(1, Math.hypot(swirlDx, swirlDy));
            const tangX = (-swirlDy / swirlLen) * flockExitRef.current.swirlSign;
            const tangY = (swirlDx / swirlLen) * flockExitRef.current.swirlSign;

            const exitThrust = gatherP * 0.85;
            const dirX = Math.cos(flockExitRef.current.exitAngle);
            const dirY = Math.sin(flockExitRef.current.exitAngle);

            const ax =
              cohX +
              sepX.x +
              alignX +
              (swirlDx / swirlLen) * 0.7 +
              tangX * 1.4 * (1 - gatherP) +
              dirX * exitThrust;
            const ay =
              cohY +
              sepX.y +
              alignY +
              (swirlDy / swirlLen) * 0.7 +
              tangY * 1.4 * (1 - gatherP) +
              dirY * exitThrust;

            c.vx = (c.vx + ax * dtRatio) * Math.pow(0.92, dtRatio);
            c.vy = (c.vy + ay * dtRatio) * Math.pow(0.92, dtRatio);
            c.x += c.vx * dtRatio;
            c.y += c.vy * dtRatio;

            c.trail.push({ x: c.x, y: c.y, life: 1 });
            if (c.trail.length > 22) c.trail.shift();
            break;
          }

          case "exiting": {
            // Sweeping raven-flock flight off the edge of the screen with separation + flutter
            const sepDist = cfg.movement.flockSeparationPx * 0.85;
            let sepFx = 0;
            let sepFy = 0;

            for (let j = 0; j < cursors.length; j += 1) {
              if (i === j) continue;
              const other = cursors[j];
              if (!other) continue;
              const dx = c.x - other.x;
              const dy = c.y - other.y;
              const d = Math.hypot(dx, dy);
              if (d > 0.5 && d < sepDist) {
                const push = ((sepDist - d) / sepDist) * 1.2;
                sepFx += (dx / d) * push;
                sepFy += (dy / d) * push;
              }
            }

            const fanOffset = (i - (cursors.length - 1) * 0.5) * 0.1;
            const angle = flockExitRef.current.exitAngle + fanOffset;
            const dirX = Math.cos(angle);
            const dirY = Math.sin(angle);
            const perpX = -dirY;
            const perpY = dirX;

            const flutter = Math.sin(totalTimeRef.current * 0.0085 + c.orbitPhase) * 0.42;
            const accel = 1.05 + (i % 3) * 0.14;

            c.vx = (c.vx + (dirX * accel + perpX * flutter + sepFx) * dtRatio) * Math.pow(0.96, dtRatio);
            c.vy = (c.vy + (dirY * accel + perpY * flutter + sepFy) * dtRatio) * Math.pow(0.96, dtRatio);
            c.x += c.vx * dtRatio;
            c.y += c.vy * dtRatio;

            c.trail.push({ x: c.x, y: c.y, life: 1 });
            if (c.trail.length > 24) c.trail.shift();
            break;
          }
        }
      }

      // 5. Update ripples & spark particles (dt-normalized)
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const r = ripples[i];
        if (!r) continue;
        r.elapsedMs += dt;
        if (r.elapsedMs >= r.durationMs) {
          ripples.splice(i, 1);
        }
      }

      const sparkDrag = Math.pow(0.89, dtRatio);
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        if (!s) continue;
        s.x += s.vx * dtRatio;
        s.y += s.vy * dtRatio;
        s.vx *= sparkDrag;
        s.vy *= sparkDrag;
        s.life -= dt / s.maxLifeMs;
        if (s.life <= 0) {
          sparks.splice(i, 1);
        }
      }

      // 6. Render frame
      ctx.clearRect(0, 0, vw, vh);

      // Draw selection marquees beneath cursors (dual-stroke crisp on dark & light websites)
      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c || c.state !== "selecting" || !c.lastBounds || c.alpha <= 0.01) continue;

        const b = c.lastBounds;
        const eased = easeOutCubic(c.dragProgress);
        const w = Math.max(4, b.width * eased);
        const h = Math.max(4, b.height * eased);
        const boxAlpha = c.alpha * c.dragAlpha;

        ctx.save();
        ctx.globalAlpha = boxAlpha * 0.08;
        ctx.fillStyle = c.color;
        ctx.fillRect(b.left, b.top, w, h);

        // Outer hairline contrast stroke + crisp white inner stroke
        ctx.globalAlpha = boxAlpha * 0.35;
        ctx.strokeStyle = c.outlineColor;
        ctx.lineWidth = 3;
        ctx.strokeRect(b.left, b.top, w, h);

        ctx.globalAlpha = boxAlpha * 0.9;
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(b.left, b.top, w, h);

        // Corner resize handles
        const corners: [number, number][] = [
          [b.left, b.top],
          [b.left + w, b.top],
          [b.left, b.top + h],
          [b.left + w, b.top + h],
        ];
        const hs = 6;
        for (let k = 0; k < corners.length; k += 1) {
          const corner = corners[k];
          if (!corner) continue;
          ctx.fillStyle = c.color;
          ctx.fillRect(corner[0] - hs * 0.5, corner[1] - hs * 0.5, hs, hs);
          ctx.strokeStyle = c.outlineColor;
          ctx.lineWidth = 1.3;
          ctx.strokeRect(corner[0] - hs * 0.5, corner[1] - hs * 0.5, hs, hs);
        }
        ctx.restore();
      }

      // Draw click ripples
      for (let i = 0; i < ripples.length; i += 1) {
        const r = ripples[i];
        if (!r) continue;
        const p = easeOutCubic(Math.min(1, r.elapsedMs / Math.max(1, r.durationMs)));
        const radius = 4 + (r.maxRadius - 4) * p;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.25;
        ctx.strokeStyle = r.outlineColor;
        ctx.lineWidth = Math.max(1.2, 3.4 * (1 - p));
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = (1 - p) * 0.78;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.75, 2.0 * (1 - p));
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw radial sparks in 2 passes without ctx.shadowBlur
      if (sparks.length > 0) {
        ctx.save();
        for (let i = 0; i < sparks.length; i += 1) {
          const s = sparks[i];
          if (!s) continue;
          ctx.globalAlpha = Math.max(0, s.life) * 0.26;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let i = 0; i < sparks.length; i += 1) {
          const s = sparks[i];
          if (!s) continue;
          ctx.globalAlpha = Math.max(0, s.life) * 0.95;
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw tapered motion trails & white cursors
      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c || c.alpha <= 0.01) continue;

        // Preclick faint pointer glow
        if (c.state === "preclick" && cfg.reveal.pointerGlowPx > 0) {
          const glowR = cfg.reveal.pointerGlowPx;
          const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, glowR);
          grad.addColorStop(0, c.color);
          grad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.save();
          ctx.globalAlpha = c.alpha * 0.14;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(c.x, c.y, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Tapered motion trail
        if (c.trail.length > 1) {
          ctx.save();
          ctx.lineCap = "round";
          ctx.strokeStyle = c.color;
          const trailIntensity = c.state === "flocking" || c.state === "exiting" ? 0.55 : 0.4;
          for (let t = 1; t < c.trail.length; t += 1) {
            const p0 = c.trail[t - 1];
            const p1 = c.trail[t];
            if (!p0 || !p1) continue;
            const frac = t / c.trail.length;
            ctx.globalAlpha = c.alpha * Math.max(0, p1.life) * frac * trailIntensity;
            ctx.lineWidth = 0.6 + frac * 2.4;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = c.alpha;
        const shape = getCursorShape(c);
        if (shape === "ibeam") {
          drawIBeamGlyph(ctx, c.x, c.y, c.color, c.outlineColor, c.scale);
        } else if (shape === "pointer") {
          drawPointerHandGlyph(ctx, c.x, c.y, c.color, c.outlineColor, c.scale);
        } else {
          drawArrowGlyph(
            ctx,
            c.x,
            c.y,
            c.color,
            c.outlineColor,
            c.scale,
            c.label,
            showLabelsRef.current &&
              c.state !== "preclick" &&
              c.state !== "revealing" &&
              c.state !== "flocking" &&
              c.state !== "exiting",
          );
        }
        ctx.restore();
      }

      // 7. Pause rAF when dormant OR once all exiting cursors have cleared the screen
      const anyVisible = cursors.some((c) => c.alpha > 0.002);
      const allExitedScreen =
        flockExitRef.current.phase === "exiting" &&
        cursors.every(
          (c) =>
            c.alpha <= 0.002 &&
            (c.x < -30 || c.x > vw + 30 || c.y < -30 || c.y > vh + 30),
        );

      if (allExitedScreen) {
        flockExitRef.current.phase = "exited";
      }

      if (
        (isDormant || flockExitRef.current.phase === "exited") &&
        !anyVisible &&
        ripples.length === 0 &&
        sparks.length === 0
      ) {
        ctx.clearRect(0, 0, vw, vh);
        rafIdRef.current = null;
        lastTsRef.current = 0;
        return;
      }

      rafIdRef.current = requestAnimationFrame(stepFrame);
    },
    [applyRevealCss, assignTargetToCursor, beginFlockExit],
  );

  const ensureLoopRunning = useCallback(() => {
    if (typeof window === "undefined") return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (reducedMotion) return;
    if (rafIdRef.current !== null) return;

    const anyVisible = cursorsRef.current.some((c) => c.alpha > 0.002);
    if (
      (dormantRef.current || flockExitRef.current.phase === "exited") &&
      !anyVisible &&
      ripplesRef.current.length === 0 &&
      sparksRef.current.length === 0
    ) {
      return;
    }

    lastTsRef.current = 0;
    rafIdRef.current = requestAnimationFrame(stepFrame);
  }, [reducedMotion, stepFrame]);

  // Register flock controller with BuildProvider
  useEffect(() => {
    return registerFlock({
      enqueueTasks: (tasks: CursorTask[]) => {
        if (flockExitRef.current.phase !== "none") {
          flockExitRef.current.phase = "none";
          for (const c of cursorsRef.current) {
            if (c.state === "flocking" || c.state === "exiting") {
              c.state = "idle";
            }
          }
        }

        for (const task of tasks) {
          if (taskQueueRef.current.some((t) => t.id === task.id)) continue;
          if (cursorsRef.current.some((c) => c.task?.id === task.id)) continue;
          taskQueueRef.current.push({ ...task, typingDone: !task.waitForCompletion });
        }
        taskQueueRef.current.sort((a, b) => a.order - b.order);
        assignTargetToCursor();
        ensureLoopRunning();
      },

      cancelTask: (taskId: string) => {
        taskQueueRef.current = taskQueueRef.current.filter((t) => t.id !== taskId);
        for (const c of cursorsRef.current) {
          if (c.task?.id === taskId) {
            c.task = null;
            c.state = "idle";
            c.dragProgress = 0;
          }
        }
      },

      cancelSection: (section: string) => {
        taskQueueRef.current = taskQueueRef.current.filter((t) => t.section !== section);
        for (const c of cursorsRef.current) {
          if (c.task?.section === section) {
            c.task = null;
            c.state = "idle";
            c.dragProgress = 0;
          }
        }
      },

      cancelAll: () => {
        taskQueueRef.current = [];
        for (const c of cursorsRef.current) {
          c.task = null;
          if (c.state !== "preclick") {
            c.state = "idle";
          }
          c.dragProgress = 0;
        }
      },

      skipReveal: () => {
        revealFinishedRef.current = true;
        applyRevealCss(null, null, false);
        for (const c of cursorsRef.current) {
          if (c.state === "revealing" || c.state === "preclick") {
            c.state = "idle";
          }
        }
      },

      handleVisibilityRestore: () => {
        lastTsRef.current = 0;
        assignTargetToCursor();
        ensureLoopRunning();
      },
    });
  }, [applyRevealCss, assignTargetToCursor, ensureLoopRunning, registerFlock]);

  // Synchronize BuildState transitions -> Cursor states
  useEffect(() => {
    const prev = prevBuildStateRef.current;
    prevBuildStateRef.current = buildState;
    const cursors = cursorsRef.current;

    if (buildState === "revealing" && prev !== "revealing") {
      flockExitRef.current.phase = "none";
      revealElapsedRef.current = 0;
      revealFinishedRef.current = false;
      for (const c of cursors) {
        c.state = "revealing";
        c.task = null;
      }
      ensureLoopRunning();
    } else if (buildState === "building") {
      flockExitRef.current.phase = "none";
      if (prev === "revealing") {
        const { vw, vh } = viewportRef.current;
        for (const c of cursors) {
          const tx = vw * 0.5 + Math.cos(c.sectorAngle) * (vw * 0.34);
          const ty = vh * 0.5 + Math.sin(c.sectorAngle) * (vh * 0.32);
          const dx = tx - c.x;
          const dy = ty - c.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          c.vx = (dx / d) * 14;
          c.vy = (dy / d) * 14;
          c.state = "bursting";
          c.stateElapsedMs = 0;
        }
      } else {
        for (const c of cursors) {
          if (c.state === "preclick" || c.state === "flocking" || c.state === "exiting") {
            c.state = "idle";
          }
        }
      }
      assignTargetToCursor();
      ensureLoopRunning();
    } else if (buildState === "idle") {
      flockExitRef.current.phase = "none";
      revealElapsedRef.current = 0;
      revealFinishedRef.current = false;
      applyRevealCss(null, null, false);
      const { vw, vh } = viewportRef.current;
      const cfgC = configRef.current.cursors;
      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c) continue;
        const fresh = createAgent(
          i,
          cursors.length,
          vw,
          vh,
          cfgC.palette,
          cfgC.outlineColor,
          cfgC.labels,
          "preclick",
        );
        c.x = fresh.x;
        c.y = fresh.y;
        c.vx = 0;
        c.vy = 0;
        c.trail = [];
        c.task = null;
        c.state = "preclick";
      }
      ensureLoopRunning();
    } else if (buildState === "done") {
      if (!dormantRef.current) {
        beginFlockExit();
      }
      ensureLoopRunning();
    }
  }, [applyRevealCss, assignTargetToCursor, beginFlockExit, buildState, ensureLoopRunning]);

  // Wake loop when dormant flips false or hideWhenDone activates
  useEffect(() => {
    if (reducedMotion) {
      stopLoop();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, viewportRef.current.vw, viewportRef.current.vh);
      }
      return;
    }

    ensureLoopRunning();
    if (!effectiveDormant) {
      assignTargetToCursor();
    }
  }, [assignTargetToCursor, effectiveDormant, ensureLoopRunning, reducedMotion, stopLoop]);

  // Setup canvas sizing, pointer repulsion tracking, scroll re-checks, and visibility pause
  useEffect(() => {
    if (typeof window === "undefined") return;

    const updateCanvasSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      viewportRef.current = { vw, vh, dpr };
      canvas.width = Math.max(1, Math.floor(vw * dpr));
      canvas.height = Math.max(1, Math.floor(vh * dpr));

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      syncCursorCount();
      assignTargetToCursor();
      ensureLoopRunning();
    };

    const handlePointerMove = (e: PointerEvent) => {
      userPointerRef.current = {
        x: e.clientX,
        y: e.clientY,
        active: true,
      };
    };

    const handlePointerLeave = () => {
      userPointerRef.current.active = false;
    };

    const handleScroll = () => {
      assignTargetToCursor();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        lastTsRef.current = 0;
        assignTargetToCursor();
        ensureLoopRunning();
      }
    };

    updateCanvasSize();
    window.addEventListener("resize", updateCanvasSize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerLeave);
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      stopLoop();
      applyRevealCss(null, null, false);
      window.removeEventListener("resize", updateCanvasSize);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", handlePointerLeave);
      window.removeEventListener("scroll", handleScroll, { capture: true });
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [applyRevealCss, assignTargetToCursor, ensureLoopRunning, stopLoop, syncCursorCount]);

  if (reducedMotion) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex,
        ...style,
      }}
    />
  );
}
