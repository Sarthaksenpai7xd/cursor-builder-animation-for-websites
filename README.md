# Cursor Builder Animation

A drop-in, zero-runtime-dependency **collaborative multi-cursor UI construction system** for React and Next.js websites.

Instead of turning your app into a separate showcase, drop these modules into any normal React/Next.js website and wrap your existing headings, cards, media, and CTAs so a small fleet of autonomous Figma-style cursors builds your page live on screen.

---

## Key Features

- **Multi-cursor Figma-style fleet (`CursorFlock`)**: Pure white, contrast-outlined minimal pointers (label-free by default) on a single `requestAnimationFrame` `<canvas>` overlay (DPR capped at `2`), frame-rate independent physics (`dt`-normalized across 60Hz / 120Hz / 144Hz monitors), humanized Bezier flight arcs with natural arrival hesitation (`"thinking"` lag), randomized visible spot selection, click ripples, 2-pass radial sparks without `ctx.shadowBlur`, and a cohesive Boids flock exit sweeping off-screen once construction finishes.
- **4 Distinct Construction Motions (`Buildable`)**:
  - `type`: Cursor morphs into an I-beam and tracks `[data-type-caret="true"]` live across wrapped lines while `TypeText` types character-by-character.
  - `draw`: Cursor drags a diagonal Figma selection marquee with corner handles and triggers container reveal at `40%` drag before staggering nested children (`160ms`).
  - `fade` & `scale`: Cursor hovers with a pointer hand (`hoverBeforeClickMs`), clicks with ripple + sparks, and reveals cleanly — then clears `transform` once settled so nested dropdowns/popovers aren't trapped in a CSS containing block.
- **Viewport-aware & resilient (`IOBuildSection` + `BuildProvider`)**:
  - Scroll-triggered via `IntersectionObserver` (gating out full-screen reveal/route transitions).
  - Offscreen targets stay queued until scrolled into view, with `MAX_CONCURRENT = 2` active builders.
  - Per-element watchdogs start only when claimed (`onClaim`), force-revealing stalled tasks and recovering cleanly on `visibilitychange`.
  - Empty sections complete immediately so `SkipButton` never gets stuck.
- **Accessible & SEO-friendly (`TypeText` + `prefers-reduced-motion`)**:
  - Keeps full semantic text in the DOM (`className="sr-only"` + inline visually-hidden styles) while splitting visible words into `aria-hidden="true"` `whitespace-nowrap` groups for zero layout shift and zero mid-word wrapping.
  - Respects `prefers-reduced-motion: reduce` automatically and hides cursors/rAF cleanly when `dormant` or `document.hidden`.

---

## Architecture & Files

```text
src/
├── config/
│   └── build.ts                     # BUILD_CONFIG, mergeBuildConfig & TypeScript types
├── hooks/
│   └── useTypewriter.ts             # rAF typewriter engine with punctuation pauses & adaptive speed
├── components/
│   └── build/
│       ├── BuildProvider.tsx        # Monotonic phase machine, registry, watchdogs & skip API
│       ├── CursorFlock.tsx          # Canvas cursor fleet, Bezier paths, marquee drag, I-beam & ripples
│       ├── Buildable.tsx            # Wrapper registering elements via React.useId()
│       ├── IOBuildSection.tsx       # Viewport IntersectionObserver section trigger
│       ├── SkipButton.tsx           # Floating skip pill shown while building/revealing
│       ├── TypeText.tsx             # Accessible zero-CLS segmented typewriter text + caret
│       └── buildableContext.ts      # Shared internal React context
├── styles/
│   └── reveal.css                   # Optional CSS mask helper for mode="reveal" circle wipe
└── index.ts                         # Barrel exports
```

---

## Integrating Into Your Existing Website

### 1. Copy the files into your project

Copy the `src/` folders (`src/config/build.ts`, `src/hooks/useTypewriter.ts`, and `src/components/build/*`) into your React or Next.js codebase (works with or without Tailwind CSS, and includes `"use client";` directives for Next.js App Router).

*(Optional)* If you want the initial radial circle wipe (`mode="reveal"`), also import `src/styles/reveal.css` into your root layout/globals CSS.

### 2. Wrap your page and mount `<CursorFlock />` + `<SkipButton />`

```tsx
"use client";

import {
  BuildProvider,
  CursorFlock,
  IOBuildSection,
  Buildable,
  TypeText,
  SkipButton,
  useBuild,
} from "@/components/build"; // or "./src"

function LandingShell() {
  const { state } = useBuild();

  return (
    <div data-build-reveal-root="true">
      {/* Fade cursors out once all visible sections finish */}
      <CursorFlock dormant={state === "done"} />
      <SkipButton />

      <IOBuildSection section="hero">
        <section>
          <Buildable type="type" section="hero" order={1}>
            <h1>
              <TypeText text="Build faster with autonomous cursors." />
            </h1>
          </Buildable>

          <Buildable type="fade" section="hero" order={2}>
            <p>Drop-in animation layer for any normal React or Next.js site.</p>
          </Buildable>

          <Buildable type="scale" section="hero" order={3}>
            <button type="button">Get Started</button>
          </Buildable>
        </section>
      </IOBuildSection>

      <IOBuildSection section="cards">
        <section>
          {/* Wrapping child Buildables inside a parent `draw` awaits parent reveal first,
              then staggers children by 160ms */}
          <Buildable type="draw" section="cards" order={1}>
            <div className="card">
              <Buildable type="type" section="cards" order={2}>
                <h2>
                  <TypeText text="Collaborative Feel" />
                </h2>
              </Buildable>
              <Buildable type="fade" section="cards" order={3}>
                <p>Zero layout shift, full SEO text preserved in DOM.</p>
              </Buildable>
            </div>
          </Buildable>
        </section>
      </IOBuildSection>
    </div>
  );
}

export default function Page() {
  return (
    <BuildProvider mode="auto">
      <LandingShell />
    </BuildProvider>
  );
}
```

See [`examples/website-integration.tsx`](./examples/website-integration.tsx) for a complete reference snippet.

---

## Configuration (`BUILD_CONFIG`)

Customize defaults directly in [`src/config/build.ts`](./src/config/build.ts) or pass partial overrides via `<BuildProvider config={...}>`:

```tsx
<BuildProvider
  mode="auto"
  config={{
    cursors: {
      countDesktop: 4,
      countMobile: 2,
      palette: ["#FFFFFF", "#FFFFFF", "#FFFFFF", "#FFFFFF"],
    },
    movement: {
      thinkingPauseMinMs: 75,
      thinkingPauseMaxMs: 185,
      randomizeTargets: true,
    },
    typewriter: {
      baseCharDelayMs: 24,
      punctuationPauseMs: 120,
    },
  }}
>
  {children}
</BuildProvider>
```

### Build Modes (`BuildProvider`)

| Mode | Behavior |
| :--- | :--- |
| `"auto"` *(default)* | Transitions directly `idle -> building` as soon as the first `<IOBuildSection>` enters the viewport. |
| `"reveal"` | Contracts cursors inward and expands `--reveal-r` radially (`idle -> revealing -> building`). |
| `"manual"` | Waits until `startReveal()` or `triggerSectionBuild(section)` is called programmatically. |

---

## Development & Verification

```bash
npm install
npm run typecheck
npm test
npm run build
```

---

## Roadmap & Upgrade Ideas

- **Custom cursor SVG/theme presets**: Support custom cursor shapes (pen nib, frame tool, brand icons) and dark/light theme contrast rings.
- **Per-session replay guard (`sessionStorage`)**: Option on `BuildProvider` so returning visitors on repeat page loads get instant static render while first-time visitors see the full build choreography.
- **Audio / Web Audio micro-ticks**: Optional subtle mechanical key clicks and pop sounds muted by default behind user interaction.
- **Framework wrappers**: Dedicated adapters for Astro islands, Remix route transitions, and vanilla Web Components (`<cursor-builder>`).
