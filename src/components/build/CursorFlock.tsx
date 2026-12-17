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
  | "selecting"
  | "typing"
  | "hovering"
  | "clicking";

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
  bendSign: number;
  stateElapsedMs: number;
  dragProgress: number;
  dragRevealed: boolean;
  dragAlpha: number;
  clickFired: boolean;
}

interface ClickRipple {
  x: number;
  y: number;
  color: string;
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

const FRAME_MS_60HZ = 16.6667;
const MAX_CONCURRENT = 2;
const QUEUE_POLL_INTERVAL_MS = 140;

function damp(rate60: number, dtRatio: number): number {
  return 1 - Math.pow(1 - rate60, dtRatio);
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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
  scale: number,
  label: string,
  showLabel: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Subtle offset shadow without expensive ctx.shadowBlur
  ctx.beginPath();
  ctx.moveTo(1.5, 2);
  ctx.lineTo(1.5, 19);
  ctx.lineTo(6.3, 14.8);
  ctx.lineTo(9.4, 21.6);
  ctx.lineTo(11.8, 20.5);
  ctx.lineTo(8.7, 13.7);
  ctx.lineTo(15, 13.5);
  ctx.closePath();
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.fill();

  // Main Figma-style pointer arrow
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
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#FFFFFF";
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
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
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
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.fill();

  traceHand(0, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  ctx.restore();
}

function drawIBeamGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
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
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  traceBeam();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.restore();
}

function getCursorShape(state: CursorState): CursorShape {
  if (state === "typing") return "ibeam";
  if (state === "hovering" || state === "clicking") return "pointer";
  return "arrow";
}

function createAgent(
  id: number,
  total: number,
  vw: number,
  vh: number,
  palette: readonly string[],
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
    color: palette[id % palette.length] ?? "#2563EB",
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
    bendSign: id % 2 === 0 ? 1 : -1,
    stateElapsedMs: 0,
    dragProgress: 0,
    dragRevealed: false,
    dragAlpha: 1,
    clickFired: false,
  };
}

export interface CursorFlockProps {
  /**
   * Keeps cursors faded out (`alpha: 0`) and pauses rAF once invisible.
   * Useful for quiet sections, open modals, or hiding after build completion.
   */
  dormant?: boolean;
  /** Automatically fade cursors out once `state === "done"`. Default `false`. */
  hideWhenDone?: boolean;
  /** Renders subtle Figma-style pill labels beside each cursor. Default `true`. */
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
  showLabels = true,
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

  const assignTargetToCursor = useCallback(() => {
    if (dormantRef.current) return;
    if (buildStateRef.current !== "building") return;

    const cursors = cursorsRef.current;
    const queue = taskQueueRef.current;
    const maxConcurrent = Math.min(
      configRef.current.timing.maxConcurrentBuilders || MAX_CONCURRENT,
      cursors.length,
    );

    // Ensure no cursor remains stranded in preclick once building has started
    for (let i = 0; i < cursors.length; i += 1) {
      const c = cursors[i];
      if (c && c.state === "preclick") {
        c.state = "idle";
      }
    }

    let activeCount = 0;
    for (let i = 0; i < cursors.length; i += 1) {
      const c = cursors[i];
      if (
        c &&
        (c.state === "targeting" ||
          c.state === "selecting" ||
          c.state === "typing" ||
          c.state === "hovering" ||
          c.state === "clicking")
      ) {
        activeCount += 1;
      }
    }

    if (activeCount >= maxConcurrent || queue.length === 0) return;

    for (let qIdx = 0; qIdx < queue.length && activeCount < maxConcurrent; ) {
      const task = queue[qIdx];
      if (!task) {
        qIdx += 1;
        continue;
      }

      const targetPos = task.getTargetPos();
      if (!targetPos) {
        // Off-viewport: leave queued until scrolled into view
        qIdx += 1;
        continue;
      }

      // Pick nearest idle cursor
      let bestCursor: CursorAgent | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c || c.state !== "idle") continue;
        const d = Math.hypot(targetPos.x - c.x, targetPos.y - c.y);
        if (d < bestDist) {
          bestDist = d;
          bestCursor = c;
        }
      }

      if (!bestCursor) break;

      queue.splice(qIdx, 1);

      bestCursor.task = task;
      bestCursor.state = "targeting";
      bestCursor.startPos = { x: bestCursor.x, y: bestCursor.y };
      bestCursor.targetPos = targetPos;
      bestCursor.lastBounds = task.getBounds();
      bestCursor.travelProgress = 0;
      bestCursor.travelDurationMs = Math.max(220, Math.min(480, 170 + bestDist * 0.34));
      bestCursor.bendSign = bestCursor.id % 2 === 0 ? 1 : -1;
      bestCursor.stateElapsedMs = 0;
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
    const { vw, vh } = viewportRef.current;
    const cfg = configRef.current.cursors;
    const desiredCount = vw < cfg.mobileBreakpointPx ? cfg.countMobile : cfg.countDesktop;
    const current = cursorsRef.current;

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
          createAgent(i, desiredCount, vw, vh, cfg.palette, cfg.labels, defaultState),
        );
      }
    } else {
      // Remove idle cursors from the end first so active builders aren't interrupted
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

      // 1. Handle optional initial reveal wipe progression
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

      // 3. Update every cursor state with dt-normalized physics
      const cx = vw * 0.5;
      const cy = vh * 0.5;
      const alphaTarget = isDormant ? 0 : 1;
      const alphaRate = isDormant ? 0.14 : 0.16;

      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c) continue;

        c.alpha += (alphaTarget - c.alpha) * damp(alphaRate, dtRatio);
        if (isDormant && c.alpha < 0.002) {
          c.alpha = 0;
        }

        c.scale += (1 - c.scale) * damp(0.22, dtRatio);

        // Fade trail segments monotonically
        for (let t = c.trail.length - 1; t >= 0; t -= 1) {
          const pt = c.trail[t];
          if (!pt) continue;
          pt.life -= dt / 210;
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
            const anchorX =
              cx +
              Math.cos(c.sectorAngle) * (vw * 0.36) +
              Math.cos(t) * cfg.movement.idleOrbitRadius;
            const anchorY =
              cy +
              Math.sin(c.sectorAngle) * (vh * 0.34) +
              Math.sin(t * 0.85) * cfg.movement.idleOrbitRadius * 0.7;

            let fx = (anchorX - c.x) * 0.018;
            let fy = (anchorY - c.y) * 0.018;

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
                other.state !== "idle" && other.state !== "preclick" && other.state !== "bursting";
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
            const u = easeInOutCubic(c.travelProgress);

            const sx = c.startPos.x;
            const sy = c.startPos.y;
            const tx = c.targetPos.x;
            const ty = c.targetPos.y;
            const dx = tx - sx;
            const dy = ty - sy;
            const dist = Math.hypot(dx, dy);
            const nx = dist > 1 ? -dy / dist : 0;
            const ny = dist > 1 ? dx / dist : 0;
            const ctrlX = (sx + tx) * 0.5 + nx * dist * cfg.movement.bezierBend * c.bendSign;
            const ctrlY = (sy + ty) * 0.5 + ny * dist * cfg.movement.bezierBend * c.bendSign;

            const oneMinusU = 1 - u;
            c.x = oneMinusU * oneMinusU * sx + 2 * oneMinusU * u * ctrlX + u * u * tx;
            c.y = oneMinusU * oneMinusU * sy + 2 * oneMinusU * u * ctrlY + u * u * ty;

            c.trail.push({ x: c.x, y: c.y, life: 1 });
            if (c.trail.length > 16) c.trail.shift();

            if (c.travelProgress >= 1) {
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
              c.dragProgress = Math.min(1, c.dragProgress + dt / 400);

              if (!c.dragRevealed && c.dragProgress >= cfg.timing.drawTriggerProgress) {
                c.dragRevealed = true;
                task.onReveal();
              }

              if (bounds) {
                const eased = easeOutCubic(c.dragProgress);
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
                  r: 1.6 + Math.random() * 1.1,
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
        }
      }

      // 4. Update ripples & spark particles (dt-normalized)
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

      // 5. Render frame
      ctx.clearRect(0, 0, vw, vh);

      // Draw selection marquees beneath cursors
      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c || c.state !== "selecting" || !c.lastBounds || c.alpha <= 0.01) continue;

        const b = c.lastBounds;
        const eased = easeOutCubic(c.dragProgress);
        const w = Math.max(4, b.width * eased);
        const h = Math.max(4, b.height * eased);
        const boxAlpha = c.alpha * c.dragAlpha;

        ctx.save();
        ctx.globalAlpha = boxAlpha * 0.09;
        ctx.fillStyle = c.color;
        ctx.fillRect(b.left, b.top, w, h);

        ctx.globalAlpha = boxAlpha * 0.85;
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.5;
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
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(corner[0] - hs * 0.5, corner[1] - hs * 0.5, hs, hs);
          ctx.strokeStyle = c.color;
          ctx.lineWidth = 1.4;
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
        ctx.globalAlpha = (1 - p) * 0.72;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.75, 2.2 * (1 - p));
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
          ctx.globalAlpha = Math.max(0, s.life) * 0.28;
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

      // Draw tapered motion trails & cursors
      for (let i = 0; i < cursors.length; i += 1) {
        const c = cursors[i];
        if (!c || c.alpha <= 0.01) continue;

        // Preclick faint pointer glow
        if (c.state === "preclick" && cfg.reveal.pointerGlowPx > 0) {
          const glowR = cfg.reveal.pointerGlowPx;
          const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, glowR);
          grad.addColorStop(0, c.color);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.save();
          ctx.globalAlpha = c.alpha * 0.16;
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
          for (let t = 1; t < c.trail.length; t += 1) {
            const p0 = c.trail[t - 1];
            const p1 = c.trail[t];
            if (!p0 || !p1) continue;
            const frac = t / c.trail.length;
            ctx.globalAlpha = c.alpha * Math.max(0, p1.life) * frac * 0.42;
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
        const shape = getCursorShape(c.state);
        if (shape === "ibeam") {
          drawIBeamGlyph(ctx, c.x, c.y, c.color, c.scale);
        } else if (shape === "pointer") {
          drawPointerHandGlyph(ctx, c.x, c.y, c.color, c.scale);
        } else {
          drawArrowGlyph(
            ctx,
            c.x,
            c.y,
            c.color,
            c.scale,
            c.label,
            showLabelsRef.current && c.state !== "preclick" && c.state !== "revealing",
          );
        }
        ctx.restore();
      }

      // 6. Pause rAF when dormant and all cursors/effects have completely faded out
      const anyVisible = cursors.some((c) => c.alpha > 0.002);
      if (isDormant && !anyVisible && ripples.length === 0 && sparks.length === 0) {
        ctx.clearRect(0, 0, vw, vh);
        rafIdRef.current = null;
        lastTsRef.current = 0;
        return;
      }

      rafIdRef.current = requestAnimationFrame(stepFrame);
    },
    [applyRevealCss, assignTargetToCursor],
  );

  const ensureLoopRunning = useCallback(() => {
    if (typeof window === "undefined") return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (reducedMotion) return;
    if (rafIdRef.current !== null) return;

    const anyVisible = cursorsRef.current.some((c) => c.alpha > 0.002);
    if (
      dormantRef.current &&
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
      revealElapsedRef.current = 0;
      revealFinishedRef.current = false;
      for (const c of cursors) {
        c.state = "revealing";
        c.task = null;
      }
      ensureLoopRunning();
    } else if (buildState === "building") {
      if (prev === "revealing") {
        // Radial outward burst from center toward perimeter sector anchors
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
        // Direct idle -> building transition: flip any preclick cursors to idle immediately
        for (const c of cursors) {
          if (c.state === "preclick") {
            c.state = "idle";
          }
        }
      }
      assignTargetToCursor();
      ensureLoopRunning();
    } else if (buildState === "idle") {
      revealElapsedRef.current = 0;
      revealFinishedRef.current = false;
      applyRevealCss(null, null, false);
      for (const c of cursors) {
        c.task = null;
        c.state = "preclick";
      }
      ensureLoopRunning();
    } else if (buildState === "done") {
      ensureLoopRunning();
    }
  }, [applyRevealCss, assignTargetToCursor, buildState, ensureLoopRunning]);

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
        width: "100vw",
        height: "100vh",
        pointerEvents: "none",
        zIndex,
        ...style,
      }}
    />
  );
}
