import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// Default matchMedia mock reset cleanly before/after tests
const defaultMatchMedia = (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
});

if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: defaultMatchMedia,
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (typeof window !== "undefined") {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: defaultMatchMedia,
    });
  }
});

// Polyfill Element.getAnimations for jsdom
if (typeof Element !== "undefined" && !Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}

// Polyfill getClientRects for jsdom elements with bounding rects
if (typeof HTMLElement !== "undefined") {
  HTMLElement.prototype.getClientRects = function () {
    const rect = this.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return [] as unknown as DOMRectList;
    }
    const list = [rect] as unknown as DOMRectList & DOMRect[];
    (list as unknown as { item: (i: number) => DOMRect | null }).item = (i: number) =>
      list[i] ?? null;
    return list;
  };
}

// Default matchMedia mock handled cleanly per-test and reset in afterEach above

// Canvas 2D context mock
if (typeof HTMLCanvasElement !== "undefined") {
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    value: function () {
      return {
        canvas: this,
        save: () => {},
        restore: () => {},
        translate: () => {},
        scale: () => {},
        setTransform: () => {},
        clearRect: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        fill: () => {},
        stroke: () => {},
        fillText: () => {},
        measureText: (text: string) => ({ width: text.length * 6 }),
        createRadialGradient: () => ({
          addColorStop: () => {},
        }),
        globalAlpha: 1,
        fillStyle: "#000",
        strokeStyle: "#000",
        lineWidth: 1,
        lineJoin: "miter",
        lineCap: "butt",
        font: "10px sans-serif",
        textBaseline: "alphabetic",
        shadowBlur: 0,
      };
    },
  });
}
