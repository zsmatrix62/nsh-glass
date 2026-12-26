// nsh-glass 主题层：表面模式、token 访问函数与 token 契约。
// 库内不写 raw hex；所有颜色来自宿主应用 theme.json 的 cssVars.light / dark。
// 第三方接入时把 GLASS_CORE_TOKENS（库组件实际使用）以及可选的
// GLASS_EXAMPLE_TOKENS（Gallery / 自定义配方）成对写进自己的 theme.json。
import { colorScheme, signal, token } from "nsh";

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

/**
 * 库组件（GlassSurface / GlassButton / GlassTabs / GlassSwitch / GlassButtonGroup）
 * 实际读取的 core token：宿主 theme.json 的 light 与 dark 都必须定义。
 * read() 只按这张表做运行时校验与诊断；assertGlassTokens() 检查它。
 */
export const GLASS_CORE_TOKENS = [
  "glass-text",
  "glass-text-sub",
  "glass-hair",
  "glass-focus-ring",
  "glass-button-text",
  "glass-button-text-ghost",
  "glass-text-shadow",
  "glass-shadow-card",
  "glass-shadow-button",
  "glass-tint-card",
  "glass-tint-popup",
  "glass-tint-chip",
  "glass-tint-button",
  "glass-tint-button-ghost",
  "glass-tint-tabs",
  "glass-tint-lens",
  "glass-tint-knob",
  "glass-switch-on",
  "glass-switch-on-hair",
  "glass-switch-off",
  "glass-switch-off-hair",
  "glass-fallback-bg",
] as const;

/**
 * Gallery 与自定义配方使用的示例 token（不属于核心组件必需项）。
 * 一并随 theme.tokens.json 提供，方便宿主直接获得完整设计语言；
 * 只用库组件的宿主可以只合并 GLASS_CORE_TOKENS。
 */
export const GLASS_EXAMPLE_TOKENS = [
  "glass-text-faint",
  "glass-text-inverse",
  "glass-accent",
  "glass-accent-ink",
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
  "glass-fill-aside",
  "glass-fill-active",
  "glass-fill-disabled",
  "glass-track",
  "glass-track-strong",
  "glass-knob",
  "glass-knob-muted",
  "glass-knob-faint",
  "glass-popup",
  "glass-popup-soft",
  "glass-sheet",
  "glass-scrim",
  "glass-scrim-soft",
  "glass-danger",
  "glass-danger-tint",
  "glass-chip-done",
  "glass-chip-done-hair",
  "glass-text-shadow-strong",
  "glass-toast",
  "glass-toast-hair",
] as const;

export const GLASS_ALL_TOKENS = [...GLASS_CORE_TOKENS, ...GLASS_EXAMPLE_TOKENS] as const;

/** 兼容旧导出：宿主必须提供的核心 token 名单（= GLASS_CORE_TOKENS）。 */
export const GLASS_REQUIRED_TOKENS = GLASS_CORE_TOKENS;

export type GlassCoreToken = (typeof GLASS_CORE_TOKENS)[number];
export type GlassExampleToken = (typeof GLASS_EXAMPLE_TOKENS)[number];
export type GlassToken = GlassCoreToken | GlassExampleToken;

const warned = new Set<string>();

const fallbackFor = (name: string): string => {
  const light = colorScheme() === "light";
  if (name === "glass-text-inverse") return light ? "rgba(246,249,255,0.96)" : "rgba(255,255,255,0.96)";
  if (name === "glass-focus-ring") return light ? "rgba(14,20,31,1)" : "rgba(255,255,255,1)";
  if (name === "glass-text-shadow") return light ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.55)";
  if (name === "glass-text-shadow-strong") return light ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.85)";
  if (name.startsWith("glass-text") || name.startsWith("glass-button-text")) {
    if (name === "glass-text-faint") return light ? "rgb(14,22,36)" : "rgb(230,239,255)";
    if (name === "glass-text-sub" || name === "glass-button-text-ghost") return light ? "rgb(12,20,32)" : "rgb(237,243,255)";
    if (name === "glass-button-text") return light ? "rgb(8,16,26)" : "rgb(255,255,255)";
    return light ? "rgb(11,17,28)" : "rgb(243,247,255)";
  }
  if (name === "glass-switch-on") return light ? "rgba(29,95,214,1)" : "rgba(50,145,255,1)";
  if (name === "glass-switch-on-hair") return light ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.28)";
  if (name === "glass-switch-off") return light ? "rgba(20,26,36,0.62)" : "rgba(176,192,224,0.46)";
  if (name === "glass-switch-off-hair") return light ? "rgba(20,26,36,0.55)" : "rgba(196,208,232,0.52)";
  if (name === "glass-fallback-bg") return light ? "rgba(246,249,255,0.78)" : "rgba(10,16,30,0.74)";
  if (name.startsWith("glass-shadow")) return light ? "rgba(20,26,36,0.24)" : "rgba(0,0,0,0.42)";
  if (name.startsWith("glass-hair") || name.startsWith("glass-fill") || name.startsWith("glass-track")) {
    return light ? "rgba(20,26,36,0.14)" : "rgba(255,255,255,0.16)";
  }
  if (name === "glass-danger") return light ? "rgb(56,3,13)" : "rgb(255,214,220)";
  if (name === "glass-accent") return light ? "rgb(4,18,53)" : "rgb(220,235,255)";
  if (name === "glass-accent-ink") return light ? "rgba(246,249,255,1)" : "rgba(8,17,32,1)";
  if (name.startsWith("glass-scrim")) return light ? "rgba(20,26,36,0.32)" : "rgba(3,7,16,0.58)";
  if (name.startsWith("glass-tint") || name.startsWith("glass-popup") || name.startsWith("glass-sheet") || name.startsWith("glass-toast")) {
    return light ? "rgba(246,249,255,0.9)" : "rgba(10,16,30,0.92)";
  }
  return light ? "rgba(20,26,36,0.9)" : "rgba(255,255,255,0.9)";
};

const warnMissing = (name: string, fallback: string) => {
  if (warned.has(name)) return;
  warned.add(name);
  console.warn(`[nsh-glass] missing theme token "${name}"; using safe fallback ${fallback}. Merge theme.tokens.json into your theme.json cssVars.light/dark.`);
};

const read = (name: GlassToken): string => {
  let value: unknown;
  try {
    value = token(name as never);
  } catch {
    value = undefined;
  }
  if (typeof value === "string" && value.trim() !== "") return value;
  const fallback = fallbackFor(name);
  warnMissing(name, fallback);
  return fallback;
};

/**
 * 检查宿主是否提供了库所需 token（默认只查 GLASS_CORE_TOKENS；all=true 连示例 token 一起查）。
 * 缺失时打印缺失名单并抛错，供宿主应用启动自检或 CI 调用。
 */
export const assertGlassTokens = (all = false): true => {
  const names: readonly string[] = all ? GLASS_ALL_TOKENS : GLASS_CORE_TOKENS;
  const missing: string[] = [];
  for (const name of names) {
    let value: unknown;
    try {
      value = token(name as never);
    } catch {
      value = undefined;
    }
    if (typeof value !== "string" || value.trim() === "") missing.push(name);
  }
  if (missing.length) {
    const msg = `[nsh-glass] missing theme token(s): ${missing.join(", ")}`;
    console.warn(msg);
    throw new Error(msg);
  }
  return true;
};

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
export const glassFillAside = () => read("glass-fill-aside");
export const glassFillActive = () => read("glass-fill-active");
export const glassFillDisabled = () => read("glass-fill-disabled");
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
