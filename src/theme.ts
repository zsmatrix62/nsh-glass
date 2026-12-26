// nsh-glass 主题层：表面模式、token 访问函数与必填 token 清单。
// 库内不写 raw hex；所有颜色来自宿主应用 theme.json 的 cssVars.light / dark。
// 第三方接入时把 GLASS_REQUIRED_TOKENS 对应的 token 成对写进自己的 theme.json。
import { signal, token } from "nsh";

/** 三种玻璃表面：hybrid 混合（默认）/ liquid 通透 / frosted 磨砂。 */
export type GlassMode = "hybrid" | "liquid" | "frosted";

/** 玻璃 surface 变体：决定默认 tint 与 renderScale。 */
export type GlassVariant = "card" | "popup" | "chip";

export const GLASS_MODES: readonly GlassMode[] = ["hybrid", "liquid", "frosted"];

const MODE_NUM: Record<GlassMode, number> = { hybrid: 0, liquid: 1, frosted: 2 };

/** 全页表面模式 signal；单个 GlassSurface 可用 surface prop 覆盖。 */
export const glassMode = signal<GlassMode>("hybrid");

/** 把表面模式映射为 WGSL uniform 数值（默认读取全局 glassMode）。 */
export const surfaceNum = (mode?: GlassMode): number => MODE_NUM[mode ?? glassMode()];

/** 库要求的玻璃 token 名称（必须在应用 theme.json 的 light 与 dark 中都定义）。 */
export const GLASS_REQUIRED_TOKENS = [
  "glass-text",
  "glass-text-sub",
  "glass-text-faint",
  "glass-text-inverse",
  "glass-accent",
  "glass-accent-ink",
  "glass-hair",
  "glass-hair-soft",
  "glass-hair-faint",
  "glass-hair-panel",
  "glass-hair-thumb",
  "glass-hair-strong",
  "glass-hair-stronger",
  "glass-hair-active",
  "glass-hair-selected",
  "glass-fill",
  "glass-fill-soft",
  "glass-fill-strong",
  "glass-fill-float",
  "glass-fill-stronger",
  "glass-fill-aside",
  "glass-fill-active",
  "glass-fill-disabled",
  "glass-fill-disabled-strong",
  "glass-track",
  "glass-track-strong",
  "glass-knob",
  "glass-knob-muted",
  "glass-knob-faint",
  "glass-tint-card",
  "glass-tint-popup",
  "glass-tint-chip",
  "glass-tint-button",
  "glass-tint-button-ghost",
  "glass-tint-tabs",
  "glass-tint-lens",
  "glass-tint-knob",
  "glass-popup",
  "glass-popup-soft",
  "glass-sheet",
  "glass-scrim",
  "glass-scrim-soft",
  "glass-danger",
  "glass-danger-tint",
  "glass-danger-hair",
  "glass-chip-done",
  "glass-chip-done-hair",
  "glass-focus-ring",
  "glass-shadow-card",
  "glass-shadow-button",
  "glass-text-shadow",
  "glass-text-shadow-strong",
  "glass-switch-on",
  "glass-switch-on-hair",
  "glass-switch-off",
  "glass-switch-off-hair",
  "glass-fallback-bg",
  "glass-button-text",
  "glass-button-text-ghost",
  "glass-toast",
  "glass-toast-hair",
] as const;

export type GlassToken = (typeof GLASS_REQUIRED_TOKENS)[number];

const read = (name: GlassToken): string => token(name) as string;

export const glassText = () => read("glass-text");
export const glassTextSub = () => read("glass-text-sub");
export const glassTextFaint = () => read("glass-text-faint");
export const glassTextInverse = () => read("glass-text-inverse");
export const glassAccent = () => read("glass-accent");
export const glassAccentInk = () => read("glass-accent-ink");
export const glassHair = () => read("glass-hair");
export const glassHairSoft = () => read("glass-hair-soft");
export const glassHairFaint = () => read("glass-hair-faint");
export const glassHairPanel = () => read("glass-hair-panel");
export const glassHairThumb = () => read("glass-hair-thumb");
export const glassHairStrong = () => read("glass-hair-strong");
export const glassHairStronger = () => read("glass-hair-stronger");
export const glassHairActive = () => read("glass-hair-active");
export const glassHairSelected = () => read("glass-hair-selected");
export const glassFill = () => read("glass-fill");
export const glassFillSoft = () => read("glass-fill-soft");
export const glassFillStrong = () => read("glass-fill-strong");
export const glassFillFloat = () => read("glass-fill-float");
export const glassFillStronger = () => read("glass-fill-stronger");
export const glassFillAside = () => read("glass-fill-aside");
export const glassFillActive = () => read("glass-fill-active");
export const glassFillDisabled = () => read("glass-fill-disabled");
export const glassFillDisabledStrong = () => read("glass-fill-disabled-strong");
export const glassTrack = () => read("glass-track");
export const glassTrackStrong = () => read("glass-track-strong");
export const glassKnob = () => read("glass-knob");
export const glassKnobMuted = () => read("glass-knob-muted");
export const glassKnobFaint = () => read("glass-knob-faint");
export const glassTintCard = () => read("glass-tint-card");
export const glassTintPopup = () => read("glass-tint-popup");
export const glassTintChip = () => read("glass-tint-chip");
export const glassTintButton = () => read("glass-tint-button");
export const glassTintButtonGhost = () => read("glass-tint-button-ghost");
export const glassTintTabs = () => read("glass-tint-tabs");
export const glassTintLens = () => read("glass-tint-lens");
export const glassTintKnob = () => read("glass-tint-knob");
export const glassPopup = () => read("glass-popup");
export const glassPopupSoft = () => read("glass-popup-soft");
export const glassSheet = () => read("glass-sheet");
export const glassScrim = () => read("glass-scrim");
export const glassScrimSoft = () => read("glass-scrim-soft");
export const glassDanger = () => read("glass-danger");
export const glassDangerTint = () => read("glass-danger-tint");
export const glassDangerHair = () => read("glass-danger-hair");
export const glassChipDone = () => read("glass-chip-done");
export const glassChipDoneHair = () => read("glass-chip-done-hair");
export const glassFocusRing = () => read("glass-focus-ring");
export const glassShadowCard = () => read("glass-shadow-card");
export const glassShadowButton = () => read("glass-shadow-button");
export const glassTextShadow = () => read("glass-text-shadow");
export const glassTextShadowStrong = () => read("glass-text-shadow-strong");
export const glassSwitchOn = () => read("glass-switch-on");
export const glassSwitchOnHair = () => read("glass-switch-on-hair");
export const glassSwitchOff = () => read("glass-switch-off");
export const glassSwitchOffHair = () => read("glass-switch-off-hair");
export const glassFallbackBg = () => read("glass-fallback-bg");
export const glassButtonText = () => read("glass-button-text");
export const glassButtonTextGhost = () => read("glass-button-text-ghost");
export const glassToast = () => read("glass-toast");
export const glassToastHair = () => read("glass-toast-hair");

/** 默认 tint：card / popup / chip。 */
export const glassTint = (variant: GlassVariant = "card"): string =>
  variant === "popup" ? glassTintPopup() : variant === "chip" ? glassTintChip() : glassTintCard();
