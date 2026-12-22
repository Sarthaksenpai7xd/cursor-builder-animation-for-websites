"use client";

import React from "react";
import {
  BuildProvider,
  Buildable,
  CursorFlock,
  IOBuildSection,
  SkipButton,
  TypeText,
} from "../src";

/**
 * Copy-paste reference for adding Cursor Builder to a normal React or Next.js site.
 * Leave <CursorFlock /> without `dormant` to get the flock-and-exit animation when done.
 */
export function EnhancedWebsitePage() {
  return (
    <BuildProvider mode="auto">
      <div data-build-reveal-root="true">
        <CursorFlock />
        <SkipButton />

        <main>
          {/* Hero with typed headline and a scale-click CTA button */}
          <IOBuildSection section="hero">
            <section>
              <Buildable type="type" section="hero" order={1}>
                <h1>
                  <TypeText text="Design and ship interfaces in real time." />
                </h1>
              </Buildable>

              <Buildable type="fade" section="hero" order={2}>
                <p>
                  Wrap any heading, card, or button on your existing website to
                  bring it onto the screen with collaborative cursors.
                </p>
              </Buildable>

              <Buildable type="scale" section="hero" order={3}>
                <a href="#cta">Get Started</a>
              </Buildable>
            </section>
          </IOBuildSection>

          {/* Feature card: parent `draw` drags first, then staggers inner items by 160ms */}
          <IOBuildSection section="features">
            <section id="features">
              <Buildable type="draw" section="features" order={1}>
                <article>
                  <Buildable type="type" section="features" order={2}>
                    <h2>
                      <TypeText text="Works with any React or Next.js setup" />
                    </h2>
                  </Buildable>

                  <Buildable type="fade" section="features" order={3}>
                    <p>
                      Zero runtime dependencies, SSR-safe hydration, and automatic
                      reduced-motion support.
                    </p>
                  </Buildable>
                </article>
              </Buildable>
            </section>
          </IOBuildSection>

          {/* Flexible CTA banner: box draws first, headline types in, button pops on click */}
          <IOBuildSection section="cta">
            <section id="cta">
              <Buildable type="draw" section="cta" order={1}>
                <div>
                  <Buildable type="type" section="cta" order={2}>
                    <h2>
                      <TypeText text="Ready to animate your site?" />
                    </h2>
                  </Buildable>
                  <Buildable type="scale" section="cta" order={3}>
                    <button type="button">Start Building</button>
                  </Buildable>
                </div>
              </Buildable>
            </section>
          </IOBuildSection>
        </main>
      </div>
    </BuildProvider>
  );
}
