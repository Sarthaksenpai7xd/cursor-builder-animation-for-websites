# Cursor Builder Animation

A tiny flock of pure white Figma-style cursors that builds your website live in front of visitors, then bands together and flies off-screen once the page is ready.

You do not need to rebuild your site around an animation framework. Copy the `src/` files into your existing React or Next.js project, wrap the sections and CTAs you want animated, and your normal markup stays completely intact underneath.

## Why It Feels Different

Most entrance animations just fade blocks up on scroll and call it a day. That gets boring fast. Here, four autonomous pointers (two on mobile) fly along curved Bezier paths, hesitate briefly like a human deciding where to click, drag selection marquees around cards, and morph into an I-beam to type out your headlines word by word.

A few things I made sure not to skimp on:

- **Zero runtime dependencies.** Just React and a single `<canvas>` overlay running on one `requestAnimationFrame` loop.
- **No SEO or screen-reader penalty.** `TypeText` keeps the full plain string inside an `sr-only` element from frame zero, so Google and screen readers never see half-typed gibberish or layout shift.
- **Dropdowns still work inside animated cards.** Once a `<Buildable>` finishes animating, it strips its inline `transform` property so nested popovers, tooltips, and menus do not get trapped inside a CSS containing block.
- **Frame-rate independent physics.** Movement, damping, and click sparks scale cleanly with `dt` so 60Hz, 120Hz, and 144Hz monitors match speed, and the loop pauses completely when the tab is hidden or the flock has exited.
- **Respects `prefers-reduced-motion`.** Motion-sensitive visitors skip straight to the finished layout with no flying cursors.

---

## How to Use from GitHub

### Option A: Copy `src/` directly into your project (Recommended)

Clone the repository and copy `src/config/build.ts`, `src/hooks/useTypewriter.ts`, and `src/components/build/*` into your React or Next.js project:

```bash
git clone https://github.com/Sarthaksenpai7xd/cursor-builder-animation-for-websites.git
```

Every client file already includes `"use client";`, and `TypeText` plus `SkipButton` include inline fallback styles so they work with or without Tailwind CSS. If you use the optional radial circle wipe (`mode="reveal"`), also copy and import `src/styles/reveal.css`.

### Option B: Install straight from GitHub

```bash
npm install github:Sarthaksenpai7xd/cursor-builder-animation-for-websites
```

If you are using Next.js App Router, add `"cursor-builder-animation"` to `transpilePackages` in `next.config.*` so Next compiles the TypeScript entry cleanly:

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["cursor-builder-animation"],
};
```

---

## Quick Start (3 Steps)

### 1. Wrap your page and mount `<CursorFlock />` + `<SkipButton />`

```tsx
"use client";

import {
  BuildProvider,
  CursorFlock,
  IOBuildSection,
  Buildable,
  TypeText,
  SkipButton,
} from "./src"; // or "cursor-builder-animation"

export default function HomePage() {
  return (
    <BuildProvider mode="auto">
      <div data-build-reveal-root="true">
        <CursorFlock />
        <SkipButton />

        <IOBuildSection section="hero">
          <section>
            <Buildable type="type" section="hero" order={1}>
              <h1>
                <TypeText text="Ship interfaces that feel alive." />
              </h1>
            </Buildable>

            <Buildable type="fade" section="hero" order={2}>
              <p>Keep your normal layout, styles, and components.</p>
            </Buildable>

            <Buildable type="scale" section="hero" order={3}>
              <a href="#pricing">Get Started</a>
            </Buildable>
          </section>
        </IOBuildSection>
      </div>
    </BuildProvider>
  );
}
```

### 2. Pick how elements get built

| `type` prop | What the cursor does | Best used for |
| :--- | :--- | :--- |
| `"type"` | Morphs into an I-beam and tracks the live caret across wrapped lines | Headlines, hero titles, card titles with `<TypeText />` |
| `"draw"` | Drags a diagonal Figma selection box and reveals at 40% drag before staggering children (`160ms`) | Feature cards, CTA banners, media frames |
| `"scale"` | Hovers briefly with a pointing hand, clicks with a ripple and sparks, and pops the element in | Primary CTA buttons, badges, pills |
| `"fade"` | Hovers, clicks, and smoothly fades the element up into place | Paragraphs, nav links, secondary buttons |

---

## Flexible Ways to Animate Your CTAs

Because every site handles calls to action differently, you can wire your CTAs in whichever style fits your layout.

### Single button pop

Wrap a button or link in `type="scale"` with a higher `order` so cursors build the headline first, pause a beat, and land on the button last:

```tsx
<Buildable type="scale" section="hero" order={3}>
  <button type="button" onClick={handleSignup}>
    Start Free Trial
  </button>
</Buildable>
```

### Full CTA banner (`draw` box + typed copy + clicked button)

Wrap the outer CTA card in `type="draw"` and nest the copy and button inside it. The cursor draws the card container first, then the rest of the flock comes in `160ms` apart to type the heading and click the CTA button:

```tsx
<IOBuildSection section="bottom-cta">
  <Buildable type="draw" section="bottom-cta" order={1}>
    <div className="cta-banner">
      <Buildable type="type" section="bottom-cta" order={2}>
        <h2>
          <TypeText text="Ready when you are." />
        </h2>
      </Buildable>

      <Buildable type="scale" section="bottom-cta" order={3}>
        <a href="/signup" className="cta-btn">
          Launch Your Site
        </a>
      </Buildable>
    </div>
  </Buildable>
</IOBuildSection>
```

### Triggering a CTA section manually (tabs, modals, button clicks)

If a CTA lives inside a tab panel or expands after user input while the page is building, skip `<IOBuildSection>` and trigger that section yourself with `useBuild()`:

```tsx
const { triggerSectionBuild } = useBuild();

function openPricingTab() {
  setTab("pricing");
  triggerSectionBuild("pricing-cta");
}
```

### Controlling what happens when building finishes

- **Flock and fly off-screen (default):** Render `<CursorFlock />` with no extra props. Once every section finishes, the cursors gather into a loose flock and sweep off the edge of the screen.
- **Fade out in place:** Pass `<CursorFlock hideWhenDone />` or `<CursorFlock dormant={inQuietSection} />` if you want cursors to quietly fade out where they are, or hide completely over specific views like modals.

---

## Tuning Behavior

Pass partial overrides directly to `<BuildProvider config={...}>`, or edit defaults in [`src/config/build.ts`](./src/config/build.ts):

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
      flockGatherMs: 460,
    },
    typewriter: {
      baseCharDelayMs: 28,
      punctuationPauseMs: 140,
    },
  }}
>
  {children}
</BuildProvider>
```

Three startup modes are built in:

- `"auto"` *(default)*: Starts in `"idle"` and jumps straight to `"building"` the moment the first `<IOBuildSection>` enters the screen.
- `"reveal"`: Pulls the cursors inward, expands a radial `--reveal-r` mask across the page, then bursts outward to start building.
- `"manual"`: Waits until you call `startReveal()` or `triggerSectionBuild(section)` yourself.

---

## Rules & Best Practices

### Rules for using this in your website

1. **Match `section` names cleanly.** Every `<Buildable section="...">` must live inside a matching `<IOBuildSection section="...">` (or be triggered manually with `triggerSectionBuild`). Do not split one logical section across mismatched names.
2. **Keep `"use client";` intact in Next.js App Router.** `<BuildProvider>`, `<CursorFlock>`, and all build wrappers rely on browser APIs (`canvas`, `requestAnimationFrame`, `IntersectionObserver`). Import them inside client components or wrap your page body cleanly.
3. **Never delete the `.sr-only` span in `TypeText`.** Removing it breaks screen readers and SEO crawlers while characters are still hidden at `opacity: 0`.
4. **Do not put permanent `transform` on ancestors of dropdowns or popovers.** `<Buildable>` removes its own `transform` once settled so nested overlays work; avoid overriding `style={{ transform: ... }}` on settled containers.
5. **Respect `prefers-reduced-motion` and keep `<SkipButton />` accessible.** Users should always be able to skip active build animations.

### Rules for contributing to this repository

1. **Zero new runtime dependencies.** Keep `package.json` `dependencies` empty; only React peer dependencies are allowed.
2. **Keep frame rate smooth.** Never use `ctx.shadowBlur` inside `CursorFlock`, cap canvas DPR at `2`, and normalize every motion or decay calculation to `dt` (`dt <= 50ms`).
3. **No demo websites, secrets, or machine-specific paths.** Never commit `.env` files, personal tokens, email addresses, local filesystem paths, or standalone landing-page apps.
4. **Verify before pushing.** Every change must pass:

```bash
npm install
npm run typecheck
npm test
npm run build
```

---

## Repository Structure

```text
src/
├── config/build.ts                  # Config defaults and TypeScript types
├── hooks/useTypewriter.ts           # rAF typewriter with punctuation pauses and adaptive speed
├── components/build/
│   ├── BuildProvider.tsx            # Phase machine, registry, watchdogs, and skip helpers
│   ├── CursorFlock.tsx              # Canvas loop, Bezier flight, thinking lag, marquee, and flock exit
│   ├── Buildable.tsx                # Element wrapper (auto-clears transform once settled)
│   ├── IOBuildSection.tsx           # IntersectionObserver section trigger
│   ├── SkipButton.tsx               # Floating skip pill visible only while building
│   ├── TypeText.tsx                 # Zero-CLS typewriter component with live caret tracking
│   └── buildableContext.ts          # Shared internal context
├── styles/reveal.css                # Optional CSS mask helper for mode="reveal"
└── index.ts                         # Barrel exports
tests/                               # Vitest + Testing Library suite
```

## License

[MIT](./LICENSE)
