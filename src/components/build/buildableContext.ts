"use client";

import { createContext, useContext } from "react";

export interface BuildableContextValue {
  id: string;
  isRevealed: boolean;
  typingActive: boolean;
  fastForward: boolean;
  registerTypeSource: (sourceId: string, expectedMs: number) => () => void;
  markTypeSourceComplete: (sourceId: string) => void;
}

export const BuildableContext = createContext<BuildableContextValue | null>(null);

export function useOptionalBuildableContext(): BuildableContextValue | null {
  return useContext(BuildableContext);
}

export const ParentDrawContext = createContext<string | null>(null);

export function useOptionalParentDrawId(): string | null {
  return useContext(ParentDrawContext);
}
