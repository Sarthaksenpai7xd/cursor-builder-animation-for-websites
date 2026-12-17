import React, { useEffect } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  BUILD_CONFIG,
  BuildProvider,
  Buildable,
  CursorFlock,
  IOBuildSection,
  SkipButton,
  TypeText,
  estimateTypewriterDurationMs,
  mergeBuildConfig,
  useBuild,
  type CursorTask,
} from "../src";

function mockRect(
  el: Element,
  rect: Partial<DOMRect> & { top: number; bottom: number; left?: number; width?: number; height?: number },
) {
  const left = rect.left ?? 100;
  const width = rect.width ?? 240;
  const height = rect.height ?? Math.max(20, rect.bottom - rect.top);
  const full: DOMRect = {
    x: left,
    y: rect.top,
    left,
    top: rect.top,
    right: left + width,
    bottom: rect.bottom,
    width,
    height,
    toJSON: () => ({}),
  };
  Object.defineProperty(el, "getBoundingClientRect", {
    configurable: true,
    value: () => full,
  });
}

describe("BUILD_CONFIG & mergeBuildConfig", () => {
  it("exposes expected defaults and merges partial overrides cleanly", () => {
    expect(BUILD_CONFIG.cursors.countDesktop).toBe(4);
    expect(BUILD_CONFIG.cursors.countMobile).toBe(2);
    expect(BUILD_CONFIG.cursors.palette.length).toBeGreaterThanOrEqual(4);
    expect(BUILD_CONFIG.cursors.palette.every((c) => c === "#FFFFFF")).toBe(true);
    expect(BUILD_CONFIG.movement.thinkingPauseMinMs).toBeGreaterThan(0);
    expect(BUILD_CONFIG.movement.randomizeTargets).toBe(true);

    const custom = mergeBuildConfig({
      cursors: { countDesktop: 3 },
      typewriter: { baseCharDelayMs: 18 },
    });
    expect(custom.cursors.countDesktop).toBe(3);
    expect(custom.cursors.countMobile).toBe(2);
    expect(custom.typewriter.baseCharDelayMs).toBe(18);
    expect(custom.timing.taskWatchdogBufferMs).toBe(BUILD_CONFIG.timing.taskWatchdogBufferMs);
  });
});

describe("TypeText & useTypewriter", () => {
  it("keeps full sr-only text in DOM, groups words with whitespace-nowrap, and tracks caret", () => {
    const rafQueue: FrameRequestCallback[] = [];
    let now = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const onComplete = vi.fn();
    const { container } = render(
      <TypeText text="Hi, team!" active={true} jitterMs={0} onComplete={onComplete} />,
    );

    const srOnly = container.querySelector(".sr-only");
    expect(srOnly?.textContent).toBe("Hi, team!");

    const wordGroups = container.querySelectorAll("span.whitespace-nowrap[aria-hidden='true']");
    expect(wordGroups.length).toBe(2);

    // Caret present initially before first char
    expect(container.querySelector('[data-type-caret="true"]')).not.toBeNull();

    // Advance enough rAF steps to finish typing
    for (let i = 0; i < 40 && rafQueue.length > 0; i += 1) {
      now += 40;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(now);
      });
    }

    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("adapts typing speed for long copy", () => {
    const shortEst = estimateTypewriterDurationMs("Hello world");
    const longCopy = "A".repeat(400);
    const longEst = estimateTypewriterDurationMs(longCopy);

    expect(shortEst).toBeGreaterThan(0);
    // Without adaptive scaling, 400 * 28ms would be 11,200ms; adaptive scaling keeps it compact
    expect(longEst).toBeLessThan(3000);
  });
});

describe("BuildProvider, Buildable, IOBuildSection & SkipButton", () => {
  it("marks empty sections completed immediately so skipCurrent() never gets stuck", async () => {
    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return <SkipButton />;
    }

    render(
      <BuildProvider mode="auto">
        <Probe />
        <Buildable section="hero" order={1} type="fade">
          <div>Hero block</div>
        </Buildable>
      </BuildProvider>,
    );

    await act(async () => {
      await api.buildSection("empty-section", false);
    });

    expect(api.completedSections.has("empty-section")).toBe(true);
    expect(api.activeSections.has("empty-section")).toBe(false);
    expect(screen.queryByRole("button", { name: /skip/i })).toBeNull();
  });

  it("maintains monotonic phase transitions and supports direct idle -> building", () => {
    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    render(
      <BuildProvider mode="auto">
        <Probe />
        <Buildable section="hero" order={1} type="fade">
          <div>Content</div>
        </Buildable>
      </BuildProvider>,
    );

    expect(api.state).toBe("idle");

    act(() => {
      api.triggerSectionBuild("hero");
    });
    // Without flock mounted, fast-forwards hero and finishes monotonically to done
    expect(api.state).toBe("done");

    // Attempting to startReveal after done must remain monotonically at done
    act(() => {
      api.startReveal();
    });
    expect(api.state).toBe("done");
  });

  it("awaits parent draw reveal before staggering child dispatches (160ms)", async () => {
    vi.useFakeTimers();
    const enqueued: CursorTask[] = [];

    function MockFlock() {
      const { registerFlock } = useBuild();
      useEffect(() => {
        return registerFlock({
          enqueueTasks: (tasks) => enqueued.push(...tasks),
          cancelTask: () => {},
          cancelSection: () => {},
          cancelAll: () => {},
          skipReveal: () => {},
          handleVisibilityRestore: () => {},
        });
      }, [registerFlock]);
      return null;
    }

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    const { container } = render(
      <BuildProvider mode="auto">
        <MockFlock />
        <Probe />
        <Buildable section="cards" order={1} type="draw">
          <div id="card-wrap">
            <Buildable section="cards" order={2} type="fade">
              <div id="child-1">Child 1</div>
            </Buildable>
            <Buildable section="cards" order={3} type="fade">
              <div id="child-2">Child 2</div>
            </Buildable>
          </div>
        </Buildable>
      </BuildProvider>,
    );

    container.querySelectorAll("[data-build-id]").forEach((el) => {
      mockRect(el, { top: 100, bottom: 260 });
    });

    act(() => {
      api.triggerSectionBuild("cards");
    });

    // Only parent draw task should be enqueued before parent reveal fires
    expect(enqueued.length).toBe(1);
    expect(enqueued[0]?.type).toBe("draw");

    await act(async () => {
      enqueued[0]?.onReveal();
      await Promise.resolve();
    });

    // Child 1 dispatches at 0ms, Child 2 staggers at +160ms
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(enqueued.length).toBe(2);

    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(enqueued.length).toBe(3);

    vi.useRealTimers();
  });

  it("culls offscreen bounds and starts watchdog only after onClaim", () => {
    vi.useFakeTimers();
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });

    const enqueued: CursorTask[] = [];
    function MockFlock() {
      const { registerFlock } = useBuild();
      useEffect(() => {
        return registerFlock({
          enqueueTasks: (tasks) => enqueued.push(...tasks),
          cancelTask: () => {},
          cancelSection: () => {},
          cancelAll: () => {},
          skipReveal: () => {},
          handleVisibilityRestore: () => {},
        });
      }, [registerFlock]);
      return null;
    }

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return <SkipButton />;
    }

    const { container } = render(
      <BuildProvider
        mode="auto"
        config={{ timing: { taskWatchdogBufferMs: 500 } }}
      >
        <MockFlock />
        <Probe />
        <Buildable section="below" order={1} type="fade" expectedMs={300}>
          <div>Offscreen initially</div>
        </Buildable>
      </BuildProvider>,
    );

    const node = container.querySelector("[data-build-id]")!;
    // Offscreen below viewport (top > 800 - 32 = 768)
    mockRect(node, { top: 790, bottom: 920 });

    act(() => {
      api.triggerSectionBuild("below");
    });

    expect(enqueued.length).toBe(1);
    expect(enqueued[0]?.getTargetPos()).toBeNull();
    expect(enqueued[0]?.getBounds()).toBeNull();
    expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();

    // Advance well beyond watchdog while unclaimed — must NOT force-reveal yet
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(node.getAttribute("data-build-revealed")).toBe("false");

    // Scroll into viewport and claim
    mockRect(node, { top: 200, bottom: 340 });
    expect(enqueued[0]?.getTargetPos()).not.toBeNull();

    act(() => {
      enqueued[0]?.onClaim();
      vi.advanceTimersByTime(850); // > 300ms + 500ms buffer
    });

    expect(node.getAttribute("data-build-revealed")).toBe("true");
    expect(api.completedSections.has("below")).toBe(true);
    vi.useRealTimers();
  });

  it("clears transform after reveal settles so nested popovers avoid containing blocks", () => {
    vi.useFakeTimers();

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    const { container } = render(
      <BuildProvider mode="auto">
        <Probe />
        <Buildable section="menu" order={1} type="scale">
          <div>Menu trigger</div>
        </Buildable>
      </BuildProvider>,
    );

    const el = container.querySelector("[data-build-id]") as HTMLElement;
    expect(el.style.transform).toContain("scale(0.94)");

    act(() => {
      api.triggerSectionBuild("menu");
    });

    expect(el.getAttribute("data-build-revealed")).toBe("true");
    expect(el.style.transform).toBe("");
    vi.useRealTimers();
  });

  it("gates IOBuildSection during active full-screen reveal or transition", () => {
    const callbacks: IntersectionObserverCallback[] = [];
    class MockIO {
      constructor(cb: IntersectionObserverCallback) {
        callbacks.push(cb);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = "";
      thresholds = [];
    }
    vi.stubGlobal("IntersectionObserver", MockIO);

    function App({ transitioning }: { transitioning: boolean }) {
      return (
        <BuildProvider mode="auto" isTransitioning={transitioning}>
          <IOBuildSection section="gated">
            <Buildable section="gated" order={1} type="fade">
              <div>Gated item</div>
            </Buildable>
          </IOBuildSection>
        </BuildProvider>
      );
    }

    const { container, rerender } = render(<App transitioning={true} />);
    const sectionEl = container.querySelector('[data-io-build-section="gated"]')!;
    const buildableEl = container.querySelector("[data-build-id]")!;

    act(() => {
      callbacks.forEach((cb) =>
        cb(
          [{ isIntersecting: true, target: sectionEl } as unknown as IntersectionObserverEntry],
          {} as IntersectionObserver,
        ),
      );
    });

    // Still gated while isTransitioning is true
    expect(buildableEl.getAttribute("data-build-revealed")).toBe("false");

    // Once transition ends, already-intersecting section triggers immediately
    rerender(<App transitioning={false} />);
    expect(buildableEl.getAttribute("data-build-revealed")).toBe("true");
  });

  it("respects prefers-reduced-motion: reduce", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });

    const { container } = render(
      <BuildProvider mode="reveal">
        <CursorFlock />
        <SkipButton />
        <Buildable section="hero" order={1} type="fade">
          <div>Accessible hero</div>
        </Buildable>
      </BuildProvider>,
    );

    // Canvas suppressed under reduced motion and content revealed without transform
    expect(container.querySelector("canvas")).toBeNull();
    const el = container.querySelector("[data-build-id]") as HTMLElement;
    expect(el.getAttribute("data-build-revealed")).toBe("true");
    expect(el.style.transform).toBe("");
  });
});

describe("CursorFlock canvas physics & lifecycle", () => {
  it("caps DPR at 2, switches preclick -> idle on direct build, and pauses rAF when dormant", () => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 3 });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });

    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    function Harness({ dormant }: { dormant: boolean }) {
      return (
        <BuildProvider mode="auto">
          <Probe />
          <CursorFlock dormant={dormant} />
          <Buildable section="hero" order={1} type="draw">
            <div>Card box</div>
          </Buildable>
        </BuildProvider>
      );
    }

    const { container, rerender } = render(<Harness dormant={false} />);
    const canvas = container.querySelector("canvas")!;
    // DPR capped at 2 => 1280 * 2 = 2560
    expect(canvas.width).toBe(2560);
    expect(canvas.height).toBe(1600);

    const buildableEl = container.querySelector("[data-build-id]")!;
    mockRect(buildableEl, { top: 120, bottom: 320, left: 100, width: 300, height: 200 });

    act(() => {
      api.triggerSectionBuild("hero");
    });

    // Advance dt frames in 45ms steps to fly cursor and drag draw box past 40%
    let t = 0;
    for (let step = 0; step < 30 && rafQueue.length > 0; step += 1) {
      t += 45;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(t);
      });
    }

    expect(buildableEl.getAttribute("data-build-revealed")).toBe("true");

    // Switching dormant=true fades alpha to 0 and stops scheduling new rAF frames
    rerender(<Harness dormant={true} />);
    for (let step = 0; step < 60 && rafQueue.length > 0; step += 1) {
      t += 50;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(t);
      });
    }

    expect(rafQueue.length).toBe(0);

    // Clicking fireEvent check on document visibility change pauses cleanly
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    fireEvent(document, new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    fireEvent(document, new Event("visibilitychange"));
  });

  it("drives --reveal-r wipe in reveal mode, skips via SkipButton, and re-checks queued targets on scroll", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });

    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return <SkipButton />;
    }

    const { container } = render(
      <BuildProvider mode="reveal">
        <Probe />
        <CursorFlock />
        <Buildable section="main" order={1} type="fade">
          <div id="vis-1">Visible 1</div>
        </Buildable>
        <Buildable section="main" order={2} type="scale">
          <div id="vis-2">Visible 2</div>
        </Buildable>
        <Buildable section="main" order={3} type="fade">
          <div id="vis-3">Visible 3</div>
        </Buildable>
        <Buildable section="main" order={4} type="fade">
          <div id="offscreen">Offscreen 4</div>
        </Buildable>
      </BuildProvider>,
    );

    expect(api.state).toBe("revealing");
    const skipBtn = screen.getByRole("button", { name: /skip/i });

    // Advance one reveal frame and check --reveal-r CSS variable is set
    let t = 50;
    const firstFrame = rafQueue.shift();
    if (firstFrame) {
      act(() => {
        firstFrame(t);
      });
    }
    expect(document.documentElement.getAttribute("data-build-revealing")).toBe("true");
    expect(document.documentElement.style.getPropertyValue("--reveal-r")).not.toBe("");

    // Skip reveal wipe -> transitions to building and clears reveal attribute
    fireEvent.click(skipBtn);
    expect(api.state).toBe("building");
    expect(document.documentElement.getAttribute("data-build-revealing")).toBeNull();

    const els = container.querySelectorAll("[data-build-id]");
    mockRect(els[0]!, { top: 80, bottom: 160, left: 100, width: 200 });
    mockRect(els[1]!, { top: 200, bottom: 280, left: 100, width: 200 });
    mockRect(els[2]!, { top: 320, bottom: 400, left: 100, width: 200 });
    // Element 4 starts offscreen below viewport
    mockRect(els[3]!, { top: 920, bottom: 1020, left: 100, width: 200 });

    act(() => {
      api.triggerSectionBuild("main");
    });

    // Run frames to complete the first 3 visible targets (max 2 concurrent at a time)
    for (let i = 0; i < 120 && rafQueue.length > 0; i += 1) {
      t += 40;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(t);
      });
    }

    expect(els[0]!.getAttribute("data-build-revealed")).toBe("true");
    expect(els[1]!.getAttribute("data-build-revealed")).toBe("true");
    expect(els[2]!.getAttribute("data-build-revealed")).toBe("true");
    // Offscreen element 4 remains queued and unrevealed until scrolled into view
    expect(els[3]!.getAttribute("data-build-revealed")).toBe("false");

    // Simulate user scrolling down so element 4 enters viewport
    mockRect(els[3]!, { top: 300, bottom: 420, left: 100, width: 200 });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });

    for (let i = 0; i < 90 && rafQueue.length > 0; i += 1) {
      t += 40;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(t);
      });
    }

    expect(els[3]!.getAttribute("data-build-revealed")).toBe("true");
    expect(api.state).toBe("done");

    // After reaching done, the flock gathers and exits off-screen, pausing rAF cleanly
    for (let i = 0; i < 160 && rafQueue.length > 0; i += 1) {
      t += 45;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(t);
      });
    }
    expect(rafQueue.length).toBe(0);
  });

  it("recovers overdue watchdogs on visibilitychange and completes type tasks with TypeText", async () => {
    let perfNow = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => perfNow);

    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    const { container } = render(
      <BuildProvider mode="auto" config={{ timing: { taskWatchdogBufferMs: 400 } }}>
        <Probe />
        <CursorFlock />
        <Buildable section="copy" order={1} type="type">
          <h1>
            <TypeText text="Hi!" jitterMs={0} />
          </h1>
        </Buildable>
      </BuildProvider>,
    );

    const buildEl = container.querySelector("[data-build-id]")!;
    mockRect(buildEl, { top: 80, bottom: 160, left: 100, width: 200 });
    const caretEl = container.querySelector('[data-type-caret="true"]')!;
    mockRect(caretEl, { top: 90, bottom: 110, left: 120, width: 0, height: 20 });

    act(() => {
      api.triggerSectionBuild("copy");
    });

    // Advance enough rAF frames for cursor to fly, pause briefly ("thinking"), reveal, and type "Hi!"
    for (let i = 0; i < 100 && rafQueue.length > 0; i += 1) {
      perfNow += 40;
      const cb = rafQueue.shift()!;
      await act(async () => {
        cb(perfNow);
        await Promise.resolve();
      });
    }

    expect(buildEl.getAttribute("data-build-revealed")).toBe("true");
    expect(api.completedSections.has("copy")).toBe(true);
    expect(api.state).toBe("done");
  });

  it("force-reveals overdue claimed tasks immediately upon visibilitychange restore", () => {
    let perfNow = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => perfNow);

    const enqueued: CursorTask[] = [];
    function MockFlock() {
      const { registerFlock } = useBuild();
      useEffect(() => {
        return registerFlock({
          enqueueTasks: (tasks) => enqueued.push(...tasks),
          cancelTask: () => {},
          cancelSection: () => {},
          cancelAll: () => {},
          skipReveal: () => {},
          handleVisibilityRestore: () => {},
        });
      }, [registerFlock]);
      return null;
    }

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    const { container } = render(
      <BuildProvider mode="auto" config={{ timing: { taskWatchdogBufferMs: 200 } }}>
        <MockFlock />
        <Probe />
        <Buildable section="vis" order={1} type="fade" expectedMs={200}>
          <div>Recovered block</div>
        </Buildable>
      </BuildProvider>,
    );

    const node = container.querySelector("[data-build-id]")!;
    mockRect(node, { top: 100, bottom: 200 });

    act(() => {
      api.triggerSectionBuild("vis");
      enqueued[0]?.onClaim();
    });

    expect(node.getAttribute("data-build-revealed")).toBe("false");

    // Simulate background tab throttling where clock jumped past deadline (1000 + 400 = 1400)
    perfNow = 5000;
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    act(() => {
      fireEvent(document, new Event("visibilitychange"));
    });

    expect(node.getAttribute("data-build-revealed")).toBe("true");
    expect(api.completedSections.has("vis")).toBe(true);
  });

  it("dispatches nested children even when a parent draw container is force-revealed by watchdog", async () => {
    vi.useFakeTimers();
    const enqueued: CursorTask[] = [];

    function MockFlock() {
      const { registerFlock } = useBuild();
      useEffect(() => {
        return registerFlock({
          enqueueTasks: (tasks) => enqueued.push(...tasks),
          cancelTask: () => {},
          cancelSection: () => {},
          cancelAll: () => {},
          skipReveal: () => {},
          handleVisibilityRestore: () => {},
        });
      }, [registerFlock]);
      return null;
    }

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    const { container } = render(
      <BuildProvider mode="auto" config={{ timing: { taskWatchdogBufferMs: 200 } }}>
        <MockFlock />
        <Probe />
        <Buildable section="cards-wd" order={1} type="draw" expectedMs={200}>
          <div>
            <Buildable section="cards-wd" order={2} type="fade" expectedMs={200}>
              <div>Child A</div>
            </Buildable>
          </div>
        </Buildable>
      </BuildProvider>,
    );

    const els = container.querySelectorAll("[data-build-id]");
    els.forEach((el) => mockRect(el, { top: 100, bottom: 240 }));

    act(() => {
      api.triggerSectionBuild("cards-wd");
    });

    expect(enqueued.length).toBe(1);

    // Claim parent draw, then let watchdog time out without calling onReveal()
    await act(async () => {
      enqueued[0]?.onClaim();
      vi.advanceTimersByTime(450);
      await Promise.resolve();
    });

    act(() => {
      vi.advanceTimersByTime(10);
    });

    // Parent revealed via watchdog AND child A was dispatched instead of being orphaned
    expect(els[0]!.getAttribute("data-build-revealed")).toBe("true");
    expect(enqueued.length).toBe(2);
    expect(api.activeSections.has("cards-wd")).toBe(true);

    vi.useRealTimers();
  });

  it("renders label-free white cursors by default and applies thinking pause before revealing", () => {
    const fillTextSpy = vi.fn();
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: function (...args: unknown[]) {
        const ctx = originalGetContext.apply(this, args as [contextId: "2d"]);
        if (ctx) {
          (ctx as unknown as { fillText: typeof fillTextSpy }).fillText = fillTextSpy;
        }
        return ctx;
      },
    });

    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    let api!: ReturnType<typeof useBuild>;
    function Probe() {
      api = useBuild();
      return null;
    }

    const { container } = render(
      <BuildProvider
        mode="auto"
        config={{
          movement: { thinkingPauseMinMs: 250, thinkingPauseMaxMs: 250 },
        }}
      >
        <Probe />
        <CursorFlock />
        <Buildable section="think" order={1} type="fade">
          <div>Item 1</div>
        </Buildable>
        <Buildable section="think" order={2} type="fade">
          <div>Item 2</div>
        </Buildable>
      </BuildProvider>,
    );

    const els = container.querySelectorAll("[data-build-id]");
    mockRect(els[0]!, { top: 100, bottom: 160, left: 100, width: 120 });
    mockRect(els[1]!, { top: 200, bottom: 260, left: 400, width: 120 });

    act(() => {
      api.triggerSectionBuild("think");
    });

    // Advance only ~160ms: cursors haven't cleared travel + 250ms thinking lag yet
    let t = 0;
    for (let i = 0; i < 4 && rafQueue.length > 0; i += 1) {
      t += 40;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(t);
      });
    }
    expect(els[0]!.getAttribute("data-build-revealed")).toBe("false");
    expect(els[1]!.getAttribute("data-build-revealed")).toBe("false");

    // Advance enough frames to complete travel + thinking + hover + click
    for (let i = 0; i < 60 && rafQueue.length > 0; i += 1) {
      t += 45;
      const cb = rafQueue.shift()!;
      act(() => {
        cb(t);
      });
    }

    expect(els[0]!.getAttribute("data-build-revealed")).toBe("true");
    expect(els[1]!.getAttribute("data-build-revealed")).toBe("true");
    expect(fillTextSpy).not.toHaveBeenCalled();

    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: originalGetContext,
    });
  });
});
