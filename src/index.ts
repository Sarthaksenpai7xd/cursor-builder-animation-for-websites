export {
  BUILD_CONFIG,
  mergeBuildConfig,
  type BuildConfig,
  type BuildCursorsConfig,
  type BuildMovementConfig,
  type BuildRevealConfig,
  type BuildSection,
  type BuildState,
  type BuildTimingConfig,
  type BuildType,
  type BuildTypewriterConfig,
  type PartialBuildConfig,
} from "./config/build";

export {
  estimateTypewriterDurationMs,
  splitGraphemes,
  useTypewriter,
  type UseTypewriterOptions,
  type UseTypewriterResult,
} from "./hooks/useTypewriter";

export {
  BuildProvider,
  useBuild,
  useOptionalBuild,
  type BuildContextValue,
  type BuildProviderProps,
  type BuildableEntry,
  type CaretPos,
  type CursorTask,
  type FlockController,
  type TargetPoint,
} from "./components/build/BuildProvider";

export {
  CursorFlock,
  type CursorFlockProps,
  type CursorState,
} from "./components/build/CursorFlock";

export {
  Buildable,
  type BuildableProps,
} from "./components/build/Buildable";

export {
  IOBuildSection,
  type IOBuildSectionProps,
} from "./components/build/IOBuildSection";

export {
  SkipButton,
  type SkipButtonProps,
} from "./components/build/SkipButton";

export {
  TypeText,
  type TypeTextProps,
} from "./components/build/TypeText";
