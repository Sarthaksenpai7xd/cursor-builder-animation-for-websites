"use client";

import React from "react";
import {
  BuildProvider,
  Buildable,
  CursorFlock,
  IOBuildSection,
  SkipButton,
  TypeText,
  useBuild,
} from "../src";

/**
 * Example showing how to enhance any existing React or Next.js website
 * with the Cursor Builder animation layer.
 */
function WebsiteContent() {
  const { state } = useBuild();

  return (
    <div data-build-reveal-root="true">
      {/* 1. Autonomous Figma-style multi-cursor overlay */}
      <CursorFlock dormant={state === "done"} />

      {/* 2. Floating skip pill (only visible while actively building/revealing) */}
      <SkipButton />

      {/* 3. Wrap existing sections in <IOBuildSection> and elements in <Buildable> */}
      <main>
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
              <a href="#features">Explore components</a>
            </Buildable>
          </section>
        </IOBuildSection>

        <IOBuildSection section="features">
          <section id="features">
            {/* Parent `draw` container reveals via diagonal selection box before child staggers */}
            <Buildable type="draw" section="features" order={1}>
              <article>
                <Buildable type="type" section="features" order={2}>
                  <h2>
                    <TypeText text="Drop-in React & Next.js ready" />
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
      </main>
    </div>
  );
}

export function EnhancedWebsitePage() {
  return (
    <BuildProvider mode="auto">
      <WebsiteContent />
    </BuildProvider>
  );
}
