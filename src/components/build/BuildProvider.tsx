"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BUILD_CONFIG,
  BuildConfig,
  BuildSection,
  BuildState,
  BuildType,
  PartialBuildConfig,
  mergeBuildConfig,
} from "../../config/build";

const PHASE_RANK: Record<BuildState, number> = {
  idle: 0,
  revealing: 1,
  building: 2,
  done: 3,
};

export interface CaretPos {
  x: number;
  y: number;
  height: number;
}

export interface TargetPoint {
  x: number;
  y: number;
}

export interface BuildableEntry {
  id: string;
  section: BuildSection;
  order: number;
  type: BuildType;
  parentId?: string | null;
  getElement: () => HTMLElement | null;
  reveal: (fastForward?: boolean) => void | Promise<void>;
  expectedMs: number;
}

export interface CursorTask {
  id: string;
  section: BuildSection;
  order: number;
  type: BuildType;
  getTargetPos: () => TargetPoint | null;
  getBounds: () => DOMRect | null;
  getCaretPos: () => CaretPos | null;
  onClaim: () => void;
  onReveal: () => void;
  onComplete: () => void;
  waitForCompletion?: Promise<void>;
}

export interface FlockController {
  enqueueTasks: (tasks: CursorTask[]) => void;
  cancelTask: (taskId: string) => void;
  cancelSection: (section: BuildSection) => void;
  cancelAll: () => void;
  skipReveal: () => void;
  handleVisibilityRestore: () => void;
}

export interface BuildContextValue {
  state: BuildState;
  config: BuildConfig;
  reducedMotion: boolean;
  isTransitioning: boolean;
  activeSections: Set<BuildSection>;
  completedSections: Set<BuildSection>;
  registerBuildable: (entry: BuildableEntry) => () => void;
  registerFlock: (flock: FlockController) => () => void;
  startReveal: () => void;
  finishReveal: () => void;
  triggerSectionBuild: (section: BuildSection) => void;
  buildSection: (section: BuildSection, fastForward?: boolean) => Promise<void>;
  skipCurrent: () => void;
  skipAll: () => void;
  resetBuild: () => void;
}

const BuildContext = createContext<BuildContextValue | null>(null);

interface InternalEntry extends BuildableEntry {
  seq: number;
}

interface ActiveWatchdog {
  entryId: string;
  section: BuildSection;
  timerId: number;
  deadlineAt: number;
}

function isRectInViewport(rect: DOMRect, marginPx: number): boolean {
  if (typeof window === "undefined") return false;
  if (rect.width === 0 && rect.height === 0) return false;
  return rect.bottom >= marginPx && rect.top <= window.innerHeight - marginPx;
}

function isElementLaidOut(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) {
    return false;
  }
  return true;
}

export interface BuildProviderProps {
  children: React.ReactNode;
  /**
   * `"auto"` (default): starts in `"idle"` and transitions straight `"idle" -> "building"`
   * as soon as the first section triggers.
   * `"reveal"`: plays an initial `"idle" -> "revealing" -> "building"` radial wipe on mount.
   * `"manual"`: stays in `"idle"` until `startReveal()` or `triggerSectionBuild()` is called.
   */
  mode?: "auto" | "reveal" | "manual";
  /** Partial overrides merged over `BUILD_CONFIG`. */
  config?: PartialBuildConfig;
  /** External full-screen transition flag used to gate `IOBuildSection` triggers. */
  isTransitioning?: boolean;
  /** Callback fired whenever the monotonic build phase changes. */
  onStateChange?: (state: BuildState) => void;
}

export function BuildProvider({
  children,
  mode = "auto",
  config: configOverrides,
  isTransitioning = false,
  onStateChange,
}: BuildProviderProps) {
  const configKey = JSON.stringify(configOverrides ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const config = useMemo(() => mergeBuildConfig(configOverrides), [configKey]);
  const configRef = useRef<BuildConfig>(config);
  configRef.current = config;

  const [state, setState] = useState<BuildState>("idle");
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [activeSections, setActiveSections] = useState<Set<BuildSection>>(() => new Set());
  const [completedSections, setCompletedSections] = useState<Set<BuildSection>>(() => new Set());

  const phaseRef = useRef<BuildState>("idle");
  const reducedMotionRef = useRef<boolean>(false);
  const entriesRef = useRef<Map<string, InternalEntry>>(new Map());
  const seqCounterRef = useRef<number>(0);
  const flockRef = useRef<FlockController | null>(null);

  const activeSectionsRef = useRef<Set<BuildSection>>(new Set());
  const completedSectionsRef = useRef<Set<BuildSection>>(new Set());
  const pendingSectionsRef = useRef<Set<BuildSection>>(new Set());
  const sectionRemainingRef = useRef<Map<BuildSection, Set<string>>>(new Map());
  const dispatchedEntriesRef = useRef<Set<string>>(new Set());
  const completedEntriesRef = useRef<Set<string>>(new Set());

  const watchdogsRef = useRef<Map<string, ActiveWatchdog>>(new Map());
  const childTimersRef = useRef<Map<BuildSection, Set<number>>>(new Map());
  const revealHooksRef = useRef<Map<string, () => void>>(new Map());

  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  const syncSectionSets = useCallback(() => {
    setActiveSections(new Set(activeSectionsRef.current));
    setCompletedSections(new Set(completedSectionsRef.current));
  }, []);

  /**
   * Monotonic phase machine guard (`idle -> revealing -> building -> done`,
   * or `idle -> building` directly when skipping any initial wipe).
   */
  const transitionPhase = useCallback((next: BuildState): boolean => {
    if (PHASE_RANK[next] <= PHASE_RANK[phaseRef.current]) {
      return false;
    }
    phaseRef.current = next;
    setState(next);
    onStateChangeRef.current?.(next);
    return true;
  }, []);

  const clearEntryWatchdog = useCallback((entryId: string) => {
    const existing = watchdogsRef.current.get(entryId);
    if (existing) {
      window.clearTimeout(existing.timerId);
      watchdogsRef.current.delete(entryId);
    }
  }, []);

  const clearSectionTimers = useCallback((section: BuildSection) => {
    const timers = childTimersRef.current.get(section);
    if (timers) {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      childTimersRef.current.delete(section);
    }
  }, []);

  const checkAllKnownSectionsDone = useCallback(() => {
    if (phaseRef.current === "idle" || phaseRef.current === "revealing") {
      return;
    }
    if (activeSectionsRef.current.size > 0) {
      return;
    }

    for (const entry of entriesRef.current.values()) {
      if (!completedSectionsRef.current.has(entry.section)) {
        return;
      }
    }

    transitionPhase("done");
  }, [transitionPhase]);

  const markEntryDone = useCallback(
    (entryId: string, section: BuildSection) => {
      clearEntryWatchdog(entryId);
      revealHooksRef.current.delete(entryId);
      completedEntriesRef.current.add(entryId);

      const remaining = sectionRemainingRef.current.get(section);
      if (!remaining) return;

      remaining.delete(entryId);
      if (remaining.size === 0) {
        sectionRemainingRef.current.delete(section);
        clearSectionTimers(section);
        activeSectionsRef.current.delete(section);
        completedSectionsRef.current.add(section);
        syncSectionSets();
        checkAllKnownSectionsDone();
      }
    },
    [checkAllKnownSectionsDone, clearEntryWatchdog, clearSectionTimers, syncSectionSets],
  );

  const forceRevealEntry = useCallback(
    (entryId: string, section: BuildSection) => {
      clearEntryWatchdog(entryId);
      flockRef.current?.cancelTask(entryId);

      const entry = entriesRef.current.get(entryId);
      if (entry && !completedEntriesRef.current.has(entryId)) {
        try {
          void entry.reveal(true);
        } catch {
          // Ignore errors from unmounting nodes
        }
      }

      const hook = revealHooksRef.current.get(entryId);
      if (hook) {
        revealHooksRef.current.delete(entryId);
        hook();
      }

      markEntryDone(entryId, section);
    },
    [clearEntryWatchdog, markEntryDone],
  );

  const createCursorTask = useCallback(
    (
      entry: InternalEntry,
      onRevealHook?: () => void,
    ): CursorTask => {
      const margin = configRef.current.timing.viewportEdgeMarginPx;
      let completionResolver: (() => void) | null = null;
      const isTypingTask = entry.type === "type";
      let revealed = false;

      const waitForCompletion = isTypingTask
        ? new Promise<void>((resolve) => {
            completionResolver = resolve;
          })
        : undefined;

      const getBounds = (): DOMRect | null => {
        const el = entry.getElement();
        if (!el || !isElementLaidOut(el)) return null;
        const rect = el.getBoundingClientRect();
        return isRectInViewport(rect, margin) ? rect : null;
      };

      const getCaretPos = (): CaretPos | null => {
        const el = entry.getElement();
        if (!el || !isElementLaidOut(el)) return null;
        const rect = el.getBoundingClientRect();
        if (!isRectInViewport(rect, margin)) return null;

        const caret = el.querySelector<HTMLElement>('[data-type-caret="true"]');
        if (!caret) return null;

        const cRect = caret.getBoundingClientRect();
        return {
          x: cRect.left,
          y: cRect.top + (cRect.height || 16) * 0.5,
          height: cRect.height || 16,
        };
      };

      const getTargetPos = (): TargetPoint | null => {
        const rect = getBounds();
        if (!rect) return null;

        if (entry.type === "draw") {
          return {
            x: rect.left + Math.min(8, rect.width * 0.15),
            y: rect.top + Math.min(8, rect.height * 0.15),
          };
        }

        if (entry.type === "type") {
          const caret = getCaretPos();
          if (caret) {
            return { x: caret.x, y: caret.y };
          }
          return {
            x: rect.left + Math.min(16, rect.width * 0.2),
            y: rect.top + Math.min(20, rect.height * 0.5),
          };
        }

        const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
        const rawX = rect.left + rect.width * 0.5;
        return {
          x: Math.max(16, Math.min(vw - 16, rawX)),
          y: rect.top + rect.height * 0.5,
        };
      };

      const onClaim = () => {
        if (completedEntriesRef.current.has(entry.id)) return;
        clearEntryWatchdog(entry.id);

        const timeoutMs = Math.max(
          120,
          entry.expectedMs + configRef.current.timing.taskWatchdogBufferMs,
        );
        const deadlineAt = performance.now() + timeoutMs;
        const timerId = window.setTimeout(() => {
          forceRevealEntry(entry.id, entry.section);
        }, timeoutMs);

        watchdogsRef.current.set(entry.id, {
          entryId: entry.id,
          section: entry.section,
          timerId,
          deadlineAt,
        });
      };

      const onReveal = () => {
        if (revealed) return;
        revealed = true;

        try {
          const result = entry.reveal(false);
          if (isTypingTask) {
            Promise.resolve(result).then(
              () => {
                completionResolver?.();
                completionResolver = null;
              },
              () => {
                completionResolver?.();
                completionResolver = null;
              },
            );
          }
        } catch {
          completionResolver?.();
          completionResolver = null;
        }

        onRevealHook?.();
      };

      const onComplete = () => {
        completionResolver?.();
        completionResolver = null;
        markEntryDone(entry.id, entry.section);
      };

      return {
        id: entry.id,
        section: entry.section,
        order: entry.order,
        type: entry.type,
        getTargetPos,
        getBounds,
        getCaretPos,
        onClaim,
        onReveal,
        onComplete,
        waitForCompletion,
      };
    },
    [clearEntryWatchdog, forceRevealEntry, markEntryDone],
  );

  const buildSection = useCallback(
    async (section: BuildSection, fastForward = false): Promise<void> => {
      if (completedSectionsRef.current.has(section) && !fastForward) {
        return;
      }

      const sectionEntries = Array.from(entriesRef.current.values())
        .filter((entry) => entry.section === section)
        .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.seq - b.seq));

      // Mark empty sections completed immediately so `skipCurrent()` never gets stuck.
      if (sectionEntries.length === 0) {
        clearSectionTimers(section);
        activeSectionsRef.current.delete(section);
        completedSectionsRef.current.add(section);
        syncSectionSets();
        checkAllKnownSectionsDone();
        return;
      }

      if (phaseRef.current === "idle") {
        transitionPhase("building");
      }

      // Fast-forward, reduced-motion, or headless/no-flock fallback
      if (fastForward || reducedMotionRef.current || !flockRef.current) {
        clearSectionTimers(section);
        flockRef.current?.cancelSection(section);

        for (const entry of sectionEntries) {
          clearEntryWatchdog(entry.id);
          completedEntriesRef.current.add(entry.id);
          dispatchedEntriesRef.current.add(entry.id);
          try {
            void entry.reveal(true);
          } catch {
            // Ignore unmounted elements
          }
        }

        sectionRemainingRef.current.delete(section);
        activeSectionsRef.current.delete(section);
        completedSectionsRef.current.add(section);
        syncSectionSets();
        checkAllKnownSectionsDone();
        return;
      }

      // Avoid double-dispatching an already-active section unless fast-forwarding
      if (activeSectionsRef.current.has(section)) {
        return;
      }

      activeSectionsRef.current.add(section);
      const remainingSet = new Set<string>();
      for (const entry of sectionEntries) {
        if (!completedEntriesRef.current.has(entry.id)) {
          remainingSet.add(entry.id);
        }
      }

      if (remainingSet.size === 0) {
        activeSectionsRef.current.delete(section);
        completedSectionsRef.current.add(section);
        syncSectionSets();
        checkAllKnownSectionsDone();
        return;
      }

      sectionRemainingRef.current.set(section, remainingSet);
      syncSectionSets();

      // Identify parent `draw` container wrappers within this section
      const drawEntries = sectionEntries.filter((e) => e.type === "draw");
      const entryElementMap = new Map<string, HTMLElement | null>();
      for (const entry of sectionEntries) {
        entryElementMap.set(entry.id, entry.getElement());
      }

      const parentDrawByChild = new Map<string, string>();
      const childrenByParent = new Map<string, InternalEntry[]>();

      for (const entry of sectionEntries) {
        let parentDrawId: string | null = null;

        if (entry.parentId && drawEntries.some((d) => d.id === entry.parentId)) {
          parentDrawId = entry.parentId;
        } else {
          const childEl = entryElementMap.get(entry.id);
          if (childEl) {
            // Pick the innermost draw ancestor in the same section
            for (let i = drawEntries.length - 1; i >= 0; i -= 1) {
              const candidate = drawEntries[i];
              if (!candidate || candidate.id === entry.id) continue;
              const parentEl = entryElementMap.get(candidate.id);
              if (parentEl && parentEl.contains(childEl)) {
                parentDrawId = candidate.id;
                break;
              }
            }
          }
        }

        if (parentDrawId) {
          parentDrawByChild.set(entry.id, parentDrawId);
          const list = childrenByParent.get(parentDrawId) ?? [];
          list.push(entry);
          childrenByParent.set(parentDrawId, list);
        }
      }

      const scheduleSectionTimer = (fn: () => void, delayMs: number) => {
        let set = childTimersRef.current.get(section);
        if (!set) {
          set = new Set<number>();
          childTimersRef.current.set(section, set);
        }
        const id = window.setTimeout(() => {
          set?.delete(id);
          fn();
        }, delayMs);
        set.add(id);
      };

      const dispatchEntry = (entry: InternalEntry) => {
        if (
          completedEntriesRef.current.has(entry.id) ||
          dispatchedEntriesRef.current.has(entry.id) ||
          completedSectionsRef.current.has(section)
        ) {
          return;
        }

        const el = entry.getElement();
        // If hidden by CSS (`display: none`), settle immediately so responsive sections never stall
        if (!el || !isElementLaidOut(el)) {
          dispatchedEntriesRef.current.add(entry.id);
          try {
            void entry.reveal(true);
          } catch {
            // Ignore unmounted
          }
          markEntryDone(entry.id, section);
          const hiddenChildren = childrenByParent.get(entry.id);
          if (hiddenChildren) {
            hiddenChildren.forEach((child) => dispatchEntry(child));
          }
          return;
        }

        dispatchedEntriesRef.current.add(entry.id);

        const children = childrenByParent.get(entry.id);
        let revealHook: (() => void) | undefined;

        if (children && children.length > 0) {
          let parentRevealTriggered = false;
          let resolveParentReveal!: () => void;
          const parentRevealPromise = new Promise<void>((resolve) => {
            resolveParentReveal = resolve;
          });
          const triggerParentReveal = () => {
            revealHooksRef.current.delete(entry.id);
            if (!parentRevealTriggered) {
              parentRevealTriggered = true;
              resolveParentReveal();
            }
          };
          revealHook = triggerParentReveal;
          revealHooksRef.current.set(entry.id, triggerParentReveal);

          void parentRevealPromise.then(() => {
            if (completedSectionsRef.current.has(section)) return;
            children.forEach((child, idx) => {
              scheduleSectionTimer(() => {
                dispatchEntry(child);
              }, idx * configRef.current.timing.childStaggerMs);
            });
          });
        }

        const task = createCursorTask(entry, revealHook);
        flockRef.current?.enqueueTasks([task]);
      };

      const topLevelEntries = sectionEntries.filter((e) => !parentDrawByChild.has(e.id));
      for (const entry of topLevelEntries) {
        dispatchEntry(entry);
      }
    },
    [
      checkAllKnownSectionsDone,
      clearEntryWatchdog,
      clearSectionTimers,
      createCursorTask,
      markEntryDone,
      syncSectionSets,
      transitionPhase,
    ],
  );

  const triggerSectionBuild = useCallback(
    (section: BuildSection) => {
      if (completedSectionsRef.current.has(section)) return;

      if (phaseRef.current === "revealing") {
        pendingSectionsRef.current.add(section);
        return;
      }

      if (phaseRef.current === "done") {
        void buildSection(section, true);
        return;
      }

      void buildSection(section, false);
    },
    [buildSection],
  );

  const finishReveal = useCallback(() => {
    if (phaseRef.current === "revealing") {
      transitionPhase("building");
    } else if (phaseRef.current === "idle") {
      transitionPhase("building");
    }

    const pending = Array.from(pendingSectionsRef.current);
    pendingSectionsRef.current.clear();
    for (const sec of pending) {
      void buildSection(sec, false);
    }
  }, [buildSection, transitionPhase]);

  const startReveal = useCallback(() => {
    if (reducedMotionRef.current) {
      transitionPhase("building");
      return;
    }
    transitionPhase("revealing");
  }, [transitionPhase]);

  const skipCurrent = useCallback(() => {
    if (phaseRef.current === "revealing") {
      flockRef.current?.skipReveal();
      finishReveal();
      if (activeSectionsRef.current.size === 0) {
        checkAllKnownSectionsDone();
      }
      return;
    }

    if (phaseRef.current === "building") {
      const currentActive = Array.from(activeSectionsRef.current);
      if (currentActive.length > 0) {
        for (const sec of currentActive) {
          void buildSection(sec, true);
        }
        return;
      }

      // If no active sections remain, advance first uncompleted registered section or complete
      for (const entry of entriesRef.current.values()) {
        if (!completedSectionsRef.current.has(entry.section)) {
          void buildSection(entry.section, true);
          return;
        }
      }

      transitionPhase("done");
    }
  }, [buildSection, checkAllKnownSectionsDone, finishReveal, transitionPhase]);

  const skipAll = useCallback(() => {
    if (phaseRef.current === "revealing") {
      flockRef.current?.skipReveal();
    }

    for (const section of Array.from(childTimersRef.current.keys())) {
      clearSectionTimers(section);
    }
    for (const entryId of Array.from(watchdogsRef.current.keys())) {
      clearEntryWatchdog(entryId);
    }

    flockRef.current?.cancelAll();
    revealHooksRef.current.clear();
    pendingSectionsRef.current.clear();
    sectionRemainingRef.current.clear();
    activeSectionsRef.current.clear();

    for (const entry of entriesRef.current.values()) {
      completedEntriesRef.current.add(entry.id);
      dispatchedEntriesRef.current.add(entry.id);
      completedSectionsRef.current.add(entry.section);
      try {
        void entry.reveal(true);
      } catch {
        // Ignore unmounted elements
      }
    }

    syncSectionSets();
    transitionPhase("done");
  }, [clearEntryWatchdog, clearSectionTimers, syncSectionSets, transitionPhase]);

  const resetBuild = useCallback(() => {
    for (const section of Array.from(childTimersRef.current.keys())) {
      clearSectionTimers(section);
    }
    for (const entryId of Array.from(watchdogsRef.current.keys())) {
      clearEntryWatchdog(entryId);
    }

    flockRef.current?.cancelAll();
    revealHooksRef.current.clear();
    pendingSectionsRef.current.clear();
    sectionRemainingRef.current.clear();
    activeSectionsRef.current.clear();
    completedSectionsRef.current.clear();
    dispatchedEntriesRef.current.clear();
    completedEntriesRef.current.clear();

    phaseRef.current = "idle";
    setState("idle");
    onStateChangeRef.current?.("idle");
    syncSectionSets();
  }, [clearEntryWatchdog, clearSectionTimers, syncSectionSets]);

  const registerBuildable = useCallback(
    (entry: BuildableEntry) => {
      const internal: InternalEntry = {
        ...entry,
        seq: ++seqCounterRef.current,
      };
      entriesRef.current.set(entry.id, internal);

      // Late-mounted element inside an already-done or reduced-motion section should reveal cleanly
      if (
        phaseRef.current === "done" ||
        reducedMotionRef.current ||
        completedSectionsRef.current.has(entry.section)
      ) {
        completedEntriesRef.current.add(entry.id);
        dispatchedEntriesRef.current.add(entry.id);
        try {
          void entry.reveal(true);
        } catch {
          // Ignore
        }
      } else if (activeSectionsRef.current.has(entry.section) && flockRef.current) {
        const remaining = sectionRemainingRef.current.get(entry.section);
        remaining?.add(entry.id);
        dispatchedEntriesRef.current.add(entry.id);
        flockRef.current.enqueueTasks([createCursorTask(internal)]);
      }

      return () => {
        entriesRef.current.delete(entry.id);
        clearEntryWatchdog(entry.id);
        flockRef.current?.cancelTask(entry.id);
        if (activeSectionsRef.current.has(entry.section)) {
          markEntryDone(entry.id, entry.section);
        }
      };
    },
    [clearEntryWatchdog, createCursorTask, markEntryDone],
  );

  const registerFlock = useCallback((flock: FlockController) => {
    flockRef.current = flock;
    return () => {
      if (flockRef.current === flock) {
        flockRef.current = null;
      }
    };
  }, []);

  // Track prefers-reduced-motion live
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = (matches: boolean) => {
      reducedMotionRef.current = matches;
      setReducedMotion(matches);
      if (matches && phaseRef.current !== "idle") {
        skipAll();
      }
    };

    apply(mq.matches);

    const onChange = (e: MediaQueryListEvent) => apply(e.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }

    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, [skipAll]);

  // Optional initial reveal mode
  useEffect(() => {
    if (mode === "reveal" && phaseRef.current === "idle") {
      if (reducedMotionRef.current) {
        transitionPhase("building");
      } else {
        transitionPhase("revealing");
      }
    }
  }, [mode, transitionPhase]);

  // Recover overdue watchdogs and cursor rAF clock when tab returns from background
  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleVisibilityChange = () => {
      if (document.hidden) return;

      const now = performance.now();
      for (const [entryId, wd] of Array.from(watchdogsRef.current.entries())) {
        if (now >= wd.deadlineAt) {
          forceRevealEntry(entryId, wd.section);
        }
      }

      flockRef.current?.handleVisibilityRestore();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [forceRevealEntry]);

  // Clean up all timers on provider unmount
  useEffect(() => {
    return () => {
      for (const timers of childTimersRef.current.values()) {
        timers.forEach((id) => window.clearTimeout(id));
      }
      childTimersRef.current.clear();

      for (const wd of watchdogsRef.current.values()) {
        window.clearTimeout(wd.timerId);
      }
      watchdogsRef.current.clear();
    };
  }, []);

  const value = useMemo<BuildContextValue>(
    () => ({
      state,
      config,
      reducedMotion,
      isTransitioning,
      activeSections,
      completedSections,
      registerBuildable,
      registerFlock,
      startReveal,
      finishReveal,
      triggerSectionBuild,
      buildSection,
      skipCurrent,
      skipAll,
      resetBuild,
    }),
    [
      activeSections,
      buildSection,
      completedSections,
      config,
      finishReveal,
      isTransitioning,
      reducedMotion,
      registerBuildable,
      registerFlock,
      resetBuild,
      skipAll,
      skipCurrent,
      startReveal,
      state,
      triggerSectionBuild,
    ],
  );

  return <BuildContext.Provider value={value}>{children}</BuildContext.Provider>;
}

export function useBuild(): BuildContextValue {
  const ctx = useContext(BuildContext);
  if (!ctx) {
    throw new Error("useBuild() must be used inside a <BuildProvider>.");
  }
  return ctx;
}

export function useOptionalBuild(): BuildContextValue | null {
  return useContext(BuildContext);
}
