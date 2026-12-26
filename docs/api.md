# API 参考（nsh-glass v0.1.0）

> 设计规范数值以 [`design-language.md`](design-language.md) 为准；主题 token 契约与失败模式见 [`theming.md`](theming.md)；WGSL 实现见 [`material.md`](material.md)。
> 公共入口：`import { ... } from "nsh-glass"`；主题层可单独 `import { ... } from "nsh-glass/theme"`（两处导出同一套 `src/theme.ts` 符号，子路径导入已实测）。
> **v0.1.0 公共 API 范围**：仅 `GlassSurface` + 4 个控件（`GlassButton` / `GlassTabs` / `GlassSwitch` / `GlassButtonGroup`）+ token 辅助（`glassMode` / `surfaceNum` / `glassTint` / `GLASS_CORE_TOKENS` / `GLASS_EXAMPLE_TOKENS` / `GLASS_ALL_TOKENS` / `GLASS_REQUIRED_TOKENS` / `assertGlassTokens` / `glass*()`）。Gallery 中其余 42 个组件是官方 `nsh/base` 示例，不属于本库导出；`reduceMotion` / `colorScheme` / `setColorScheme` / `shadersAvailable` 来自 `nsh` 全局。
> 所有组件视觉都由 `src/surface.tsx` 的共享 WGSL `GLASS` 或静态降级实现；颜色全部来自宿主 `theme.json` 的 `glass-*` token，库内零 raw hex。

## 1. `GlassSurface`

任意尺寸的液态玻璃容器；材质画在内容之下，`children` 正常布局。

### Props（`GlassSurfaceProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `children` | `JSX.Element` | — | 放在玻璃材质之上的内容；圆角裁剪已内置 `overflow: hidden` |
| `variant` | `"card" \| "popup" \| "chip"` | `"card"` | 决定默认 `tint` 与默认 `renderScale`；卡片用 `card`，浮层用 `popup`，芯片/按钮/旋钮用 `chip`；**响应式**（JSX 内按需读取 props） |
| `radius` | `number` | `24` | 圆角；胶囊形传高度一半（如 `48/2`、`K/2`）；**响应式** |
| `tint` | `string` | `glassTint(variant)`（`glass-tint-card` / `-popup` / `-chip`） | 覆盖 shader `tint` uniform；大尺寸避免过实；亮/暗各有一套默认 tint；**响应式** |
| `surface` | `GlassMode` | 全局 `glassMode()` | `"hybrid" \| "liquid" \| "frosted"`；单实例覆盖全页表面（`surfaceNum(props.surface)`） |
| `style` | `StyleProp<ViewStyle>` | — | 合并到 `Shader` / 降级 `View` 的布局样式（`overflow: hidden`、`borderRadius`、`boxShadow` 由组件提供） |
| `testID` | `string` | — | 透传给 `Shader` / 降级 `View`（同一位置），供测试定位 |
| `renderScale` | `number` | `variant === "card" ? 0.8 : 0.85` | 首选性能旋钮：越小 shader 像素越少；含正文不建议低于 0.65；**响应式** |
| `sheen` | `boolean` | `true` | `false` 时关闭指针位置跟随与悬停受光弹簧（`sx/sy`、`sheen/bulge` 均不升降；`swell` 仍可独立开启）；要完全静态用 `reduceMotion()` |
| `swell` | `boolean` | `false` | 悬停像液滴鼓胀回弹：`scaleX` 1.03（`hoverX` = 289/14.3）、`scaleY` 1.02（`hoverY` = 144/8.2），且只有此时绑定 transform 合成层 |
| `pressable` | `boolean` | `false` | 按下时 shader 鼓胀（`press` 用 `pressSpring` 256/19.2，`grow = 1 + 0.024*press`），松开回弹；通常配合 `swell`（如 `GlassButtonGroup`） |
| `allowBright` | `boolean` | `false` | 暗色下允许高亮 tint 跳过表面亮度上限；仅用于开关白色旋钮等发光件，避免把白色旋钮压暗 |

### 行为、响应式与降级

- **Shader 路径**（`shadersAvailable()` 为真）：`<Shader source={GLASS} renderScale=... uniforms={...} onLayout=... onMouseMove=... onMouseLeave=... onPressDown=... onPressUp=...>`；`onLayout` 更新 `half = [w/2, h/2]`，`radius` / `variant` / `tint` / `renderScale` / `surface` 按 props 当前值响应式更新（不在组件体一次性缓存）。
- **uniform 契约**：`press / bulge / touch / half / radius / tint / light / surface / appearance / bright`；`appearance = colorScheme() === "light" ? 1 : 0`，`bright = allowBright ? 1 : 0`（见 [`material.md`](material.md) §1）。
- **指针动效**：`onMouseMove` 以 `0.75pt` 为死区更新 `sx/sy`（`follow` 240/28）；悬停把 `sheen` 推到 0.85（`soft` 160/22）；`swell` 推开缩放；`pressable` 按下/松开驱动 `press`。`reduceMotion()` 为真时 `onMouseMove/onMouseLeave/onPressDown/onPressUp` 直接返回、不启动弹簧。
- **无 shader 降级（响应式）**：`<If when={shadersAvailable()} else={...}>` 渲染静态 `View`：`borderRadius: radiusNow()`、`overflow: "hidden"`、`backgroundColor: glassFallbackBg()`、`backdropFilter: "blur(20px)"`、`borderWidth: 1` + `borderColor: glassHair()`、`boxShadow: "0 12px 34px " + glassShadowCard()`；样式在 JSX 内联读取 token，亮→暗/暗→亮与 `system` 跟随都会即时更新，不再停留在旧主题。降级是静态毛玻璃，不启用 sheen/swell/press/折射，无白描边。
- **可访问性**：容器本身不声明角色（由内容/上层控件提供）；不拦截子元素语义。需要可点区域时在内部放 `nsh/base` 的 `Button` 或由业务自己给角色/标签。

## 2. `GlassButton`

主 / 幽灵液态玻璃按钮。行为与键盘语义复用 `nsh/base` 的 `Button`；材质直接用 `GLASS` shader（`renderScale=0.65`），无 shader 时用静态降级外壳。

### Props（`GlassButtonProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `label` | `string` | — | 按钮文字（也作为默认 `accessibilityLabel`）；与 `children` 二选一；长标签可换行、不裁切 |
| `children` | `JSX.Element` | — | 自定义内容（优先于 `label` 的默认文字渲染） |
| `tone` | `"primary" \| "ghost"` | `"primary"` | 主 / 幽灵；决定 `minWidth`（176 / 148）、字号与配色的响应式读取 |
| `onPress` | `() => void` | — | 点击回调；由内层 `nsh/base` `Button` 触发 |
| `testID` | `string` | — | **只放在最外层节点**（`Shader` 与降级 `View` 的同一位置），内层 `Button` 不再重复；`app.count("id:btn") === 1` |
| `surface` | `GlassMode` | 全局 `glassMode()` | 覆盖该按钮表面 |
| `style` | `StyleProp<ViewStyle>` | — | 合并到材质外壳；宽度由 `minWidth` + 内容/内边距自适应，`onLayout` 实测实际宽高驱动 shader `half`/半径/指针中心 |
| `accessibilityLabel` | `string` | `label ?? ""` | 屏幕阅读器名称；纯图标按钮必须显式提供 |
| `disabled` | `boolean` | `false` | 透传给 `nsh/base` `Button` 与 `accessibilityState.disabled`；外层 `disabledStyle={{ opacity: 0.42 }}`；禁用时抑制 hover / press 动效且不触发 `onPress` |

### 行为与可访问性

- 尺寸：默认主按钮 `minWidth 176`、幽灵 `minWidth 148`，`minHeight 48`、内边距 `20 × 10`；内容变长时按内容自适应增长（长文案不裁切），`borderRadius`/shader `half` 由 `onLayout` 实测宽高驱动，圆角默认为实测高度一半；`renderScale = 0.65`。
- 悬停：`bulge` 目标 0.9、`growX` 目标 1.04（`hoverX` 289/14.3）、`growY` 目标 1.028（`hoverY` 144/8.2）；指针位置 `x/y`（`followX` 520/36，死区 0.75pt）；离开回中 300/26 并把 bulge/grow 归位；`tone` 响应式切换。
- 按住：`press` → 1（`pressSpring` 256/19.2，不声明 frameRate，保持屏幕最高帧率），同时 `bulge` → 1.35；松开：`press` → 0，`bulge` → hover 时 0.9 否则 0。`reduceMotion()` 时全部直接落位/跳过按压鼓胀；`disabled` 时直接抑制。
- 焦点：内层 `Button` 的 `focusVisibleStyle` 为 2pt 实线 `glassFocusRing()`、`outlineOffset: 3`；外层材质容器 `overflow: visible`（不再裁掉外扩焦点环），亮色深墨环 / 暗色亮环随 token 切换。
- 文字：主按钮 15/600 用 `glassButtonText()`，幽灵 14/600 用 `glassButtonTextGhost()`；`textShadow` 为 `0 1px 3px glassTextShadow()` 仅作复杂底图最低可读性兜底，不替代 token 对比度。
- 无 shader 降级：外层 `View` 用 `glassFallbackBg()` + `backdropFilter: blur(20px)` + `1px glassHair()` 边 + `glassShadowButton()` 阴影，且背景随亮暗响应式切换；仍可点击，文字与焦点保留，但没有追光/鼓胀/按压形变。
- **受控 / 非受控**：按钮本身无内部持久状态（纯回调），无需受控。

## 3. `GlassTabs`

分段控件：选中片是一枚通透镜片，切换时用弹簧滑到新选项。公开导出名 `GlassTabs`（Gallery 阶段名称 `LensTabs` 为历史叫法）。

### Props（`GlassTabsProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `options` | `string[]` | 必填 | 分段文字；每段固定宽 84、高 40 |
| `value` | `number` | 必填 | 当前选中索引；**唯一状态源（完全受控）**；外部直接改 `value` 会同步选中态、无障碍 `selected` 与镜片位置 |
| `onChange` | `(index: number) => void` | 必填 | 点击某段后上报新索引；组件不私自改状态（父组件不回写时视觉不虚假变化） |
| `disabled` | `boolean` | `false` | 禁用整个分段控件；项透传 `disabled` 与 `accessibilityState.disabled`，不触发 `onChange`，`disabledStyle` 降透明度 |
| `testID` | `string` | — | 外层 `View` 的定位 id |
| `style` | `StyleProp<ViewStyle>` | — | 合并到外层固定尺寸 `View`（宽 `84*n + 8`，高 `48`） |

### 行为、受控语义与可访问性

- 结构：外层 `GlassSurface variant="popup" radius={24} tint={glassTintTabs()}`；选中片 `GlassSurface variant="chip" radius={20} tint={glassTintLens()}`，绝对定位在 `left: 0, top: 4`，`translateX` 从 `4 + value*84` 开始。
- 状态：渲染、文字字重与 `accessibilityState.selected` 实时读取 `props.value`；`effect` 监听 `props.value` 驱动镜片弹簧（`300/24`）或 `reduceMotion()` 下直接 `set`；`pick(i)` 仅调用 `onChange(i)`，不维护内部 `idx`。
- 可访问性：每段 `nsh/base` `Button`，`accessibilityLabel = "分段：" + label`，`accessibilityState={{ selected, disabled }}`，`hitSlop={8}`（84×40 视觉不变，命中区补足 ≥44pt），`focusVisibleStyle` 用 `glassFocusRing()`；键盘/焦点行为由 `Button` 提供。
- 降级：内部两处 `GlassSurface` 自动走静态毛玻璃且跟随亮暗；交互仍可点击。

## 4. `GlassSwitch`

玻璃开关：旋钮穿过轨道时鼓成 1.55× 通透镜片再落回。公开导出名 `GlassSwitch`（历史叫法 `LensSwitch`）。

### Props（`GlassSwitchProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `label` | `string` | 必填 | 开关旁文字，同时作为该行 `accessibilityLabel`；建议随状态变化（如 `"夜间模式 · 开/关"`） |
| `on` | `boolean` | 必填 | 当前开关态；**唯一状态源（完全受控）**；外部直接改 `on` 会同步 `checked`、轨道颜色与旋钮位置 |
| `onChange` | `(on: boolean) => void` | 必填 | 切换后上报新状态；组件不私自改内部状态（父组件不回写时视觉不虚假变化） |
| `disabled` | `boolean` | `false` | 禁用开关；透传 `disabled` / `accessibilityState.disabled`，不触发 `onChange` |
| `testID` | `string` | — | 外层行 `View` 的定位 id |
| `style` | `StyleProp<ViewStyle>` | — | 合并到外层行 `View`（`flexDirection: "row"`, `alignItems: "center"`, `gap: 10`） |

### 行为、命中区、受控语义与可访问性

- 几何与视觉效果不变：轨道 `56×32` 圆角 16；旋钮 `K=26` 的 `GlassSurface variant="chip" radius={13} tint={glassTintKnob()} allowBright`；行程左 `3`、右 `56-26-3=27`。轨道/旋钮/镜片/文字全部 `pointerEvents: "none"`，不再拦截点击。
- 命中区：整个「开关 + 标签」行由外层 `View role="switch"` 承接点击，`hitSlop={8}` 且外层用 `paddingVertical: 6 / marginVertical: -6` 把可点行高补到 44pt（视觉位置与尺寸不变，不挤压布局）；同时支持鼠标点旋钮/中心/标签/左右轨道与聚焦后的 Space/Enter（`View onPress` 键盘激活）。
- 状态：渲染、轨道颜色与 `accessibilityState={{ checked: props.on, disabled }}` 实时读取 `props.on`；`effect` 监听 `props.on` 驱动旋钮位移（`256/15`）与镜片鼓胀（`440/24` → `140ms` 后 `240/18`）；`flip()` 只调用 `onChange(!props.on)`，不维护内部 `on`。
- 定时器：`140ms` 定时器保存句柄，重复切换前与 `cleanup((...))` 中清理；`reduceMotion()` 时取消挂起 timer、直接落位并跳过鼓胀；`disabled` 时不触发 `onChange`。
- 可访问性：`role="switch"`、`accessibilityLabel={label}`、`accessibilityState.checked/disabled`、`focusVisibleStyle` 用 `glassFocusRing()`、`disabledStyle` 降透明度。
- 降级：旋钮 `GlassSurface` 自动走静态毛玻璃并跟随亮暗。

## 5. `GlassButtonGroup`

一体化按钮组：一组动作共用一块玻璃，细分隔线，整块在指针下鼓胀。

### Props（`GlassButtonGroupProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `items` | `{ label: string; onPress: () => void; disabled?: boolean }[]` | 必填 | 每个动作的文字、回调与可选禁用；按数组顺序渲染 |
| `testID` | `string` | — | 传给底层 `GlassSurface` |
| `style` | `StyleProp<ViewStyle>` | — | 合并到 `GlassSurface`（基础：`flexDirection: "row"`, `alignItems: "center"`, `height: 48`, `paddingHorizontal: 4`） |

### 行为与可访问性

- 外层 `<GlassSurface variant="chip" radius={24} swell pressable>`；整块承担悬停鼓胀与按压形变。
- 每项 `nsh/base` `Button`：高 40、左右内边距 18、圆角 20、透明底；相邻项以左侧 1px `glassHair()` 分隔线区分；`activeStyle={{ opacity: 0.75 }}`；文字 13.5/600 `glassText()`。
- 每项 `accessibilityLabel={it.label}`、`accessibilityState={{ disabled }}`、`disabled={it.disabled === true}`；禁用项不触发 `onPress` 并 `disabledStyle` 降透明度；`hitSlop={8}`（90×40 → ≥44pt）；`focusVisibleStyle` 用 `glassFocusRing()`（内缩 −3 避免被外层玻璃 `overflow: hidden` 裁剪）。
- **受控 / 非受控**：无持久状态，纯 `onPress` 回调。
- 降级：外层 `GlassSurface` 自动走静态毛玻璃，各按钮仍可点击。

## 6. `nsh-glass/theme` 全部导出

`src/theme.ts` 同时被 `src/index.tsx` 以 `export * from "./theme"` 重新导出，因此 `nsh-glass` 与 `nsh-glass/theme` 都能拿到以下全部符号。

### 类型与常量

| 导出 | 类型 / 值 | 说明 |
|---|---|---|
| `GlassMode` | `"hybrid" \| "liquid" \| "frosted"` | 三种玻璃表面 |
| `GlassVariant` | `"card" \| "popup" \| "chip"` | 玻璃变体（用于默认 tint/renderScale） |
| `GlassCoreToken` / `GlassExampleToken` / `GlassToken` | 联合类型 | 22 core / 36 example / 58 全量 token 名字面量 |
| `GLASS_MODES` | `readonly GlassMode[]` = `["hybrid","liquid","frosted"]` | 表面列表（Gallery 等 UI 可用） |
| `GLASS_CORE_TOKENS` | `readonly string[]`（22 项） | 库组件实际使用、宿主必须成对定义的 token 名单 |
| `GLASS_EXAMPLE_TOKENS` | `readonly string[]`（36 项） | Gallery / 自定义配方示例 token（可选合并） |
| `GLASS_ALL_TOKENS` | `readonly string[]`（58 项） | core + example 全量 |
| `GLASS_REQUIRED_TOKENS` | `readonly string[]`（= `GLASS_CORE_TOKENS`，22 项） | 兼容旧导出的别名（语义已收窄为库核心必需） |
| `glassMode` | `Signal<GlassMode>`，默认 `"hybrid"`，不持久化 | 全页表面模式；`glassMode.set("liquid")` 即时切换未显式覆盖 `surface` 的玻璃；与 `GlassVariant` 区分 |
| `surfaceNum(mode?: GlassMode)` | `(mode?: GlassMode) => number` | 映射 `hybrid→0`、`liquid→1`、`frosted→2`；不传时读 `glassMode()` |
| `glassTint(variant?: GlassVariant)` | `(variant?: GlassVariant) => string` | 默认 tint：`card → glassTintCard()`、`popup → glassTintPopup()`、`chip → glassTintChip()` |
| `assertGlassTokens(all?: boolean)` | `(all?: boolean) => true` | 校验宿主是否提供全部 core（`all=true` 含 example）token；缺失时 `console.warn` 并抛错，供宿主自检 / CI |

### 58 个 token 访问函数与 core/example 分组

每个函数调用 `read("<name>")` 读取当前外观（light/dark）下的颜色值；缺失时一次性 `console.warn('[nsh-glass] missing theme token ...')` 并返回 `colorScheme()` 相关的安全回退颜色（不再用全量清单做类型屏障）。各 token 的用途与亮暗取值见 [`theming.md`](theming.md)。

| 分组 | core（22，库组件使用） | example（36，Gallery/自定义配方） |
|---|---|---|
| 文本 | `glass-text`, `glass-text-sub` | `glass-text-faint`, `glass-text-inverse` |
| 强调 / 按钮文字 | `glass-button-text`, `glass-button-text-ghost` | `glass-accent`, `glass-accent-ink` |
| 发丝线 / 边框 | `glass-hair` | `glass-hair-soft`, `glass-hair-faint`, `glass-hair-panel`, `glass-hair-thumb`, `glass-hair-strong`, `glass-hair-stronger`, `glass-hair-active`, `glass-hair-selected` |
| 填充 / 轨道 | — | `glass-fill`, `glass-fill-soft`, `glass-fill-strong`, `glass-fill-float`, `glass-fill-aside`, `glass-fill-active`, `glass-fill-disabled`, `glass-track`, `glass-track-strong` |
| 旋钮 | — | `glass-knob`, `glass-knob-muted`, `glass-knob-faint` |
| 玻璃 tint / 降级 | `glass-tint-card`, `glass-tint-popup`, `glass-tint-chip`, `glass-tint-button`, `glass-tint-button-ghost`, `glass-tint-tabs`, `glass-tint-lens`, `glass-tint-knob`, `glass-fallback-bg` | — |
| 浮层 / 遮罩 | — | `glass-popup`, `glass-popup-soft`, `glass-sheet`, `glass-scrim`, `glass-scrim-soft` |
| 危险 / 完成态 | — | `glass-danger`, `glass-danger-tint`, `glass-chip-done`, `glass-chip-done-hair` |
| 焦点 / 阴影 | `glass-focus-ring`, `glass-shadow-card`, `glass-shadow-button`, `glass-text-shadow` | `glass-text-shadow-strong` |
| 开关 | `glass-switch-on`, `glass-switch-on-hair`, `glass-switch-off`, `glass-switch-off-hair` | — |
| Toast | — | `glass-toast`, `glass-toast-hair` |

已删除的 3 个死 token（0.1.0 阶段 3d，属破坏性变更，已在 CHANGELOG 记录）：`glass-danger-hair`、`glass-fill-disabled-strong`、`glass-fill-stronger`。

## 7. 示例

### 三表面与容器

```tsx
import { glassMode } from "nsh-glass";
import { GlassSurface } from "nsh-glass";

// 全页切换表面（默认 hybrid，不持久化）
glassMode.set("liquid");

<GlassSurface variant="card" radius={26} style={{ width: 320, padding: 20 }}>
  {/* 内容 */}
</GlassSurface>

// 单实例覆盖（一页只用一种表面；这里仅演示显式覆盖）
<GlassSurface variant="popup" radius={20} surface="frosted" renderScale={0.85} style={{ padding: 16 }}>
  {/* 浮层内容 */}
</GlassSurface>
```

### GlassTabs / GlassSwitch / GlassButtonGroup（受控用法）

```tsx
import { signal } from "nsh";
import { GlassButtonGroup, GlassSwitch, GlassTabs } from "nsh-glass";

const tab = signal(0);
const night = signal(false);
const acted = signal(0);

<GlassTabs options={["日", "周", "月"]} value={tab()} onChange={(i) => tab.set(i)} />
<GlassSwitch label={"夜间模式 · " + (night() ? "开" : "关")} on={night()} onChange={(v) => night.set(v)} />
<GlassButtonGroup
  items={[
    { label: "复制文本", onPress: () => acted.update((n) => n + 1) },
    { label: "分享链接", onPress: () => acted.update((n) => n + 1) },
    { label: "删除草稿", disabled: true, onPress: () => acted.update((n) => n + 1) },
  ]}
/>
```

> 受控提醒：`GlassTabs.value` / `GlassSwitch.on` 以 props 为唯一状态源；只传初始值而不在 `onChange` 里回写，点击不会产生虚假的视觉变化。外部直接 `tab.set(0)` / `night.set(false)` 会同步无障碍状态与镜片/旋钮动画。

### 外观切换（宿主需设置 `"appearance": "system"`）

```tsx
import { colorScheme, setColorScheme } from "nsh";
import { GlassButton, GlassSurface, glassText } from "nsh-glass";

<GlassSurface variant="card" style={{ padding: 16, gap: 8 }}>
  <GlassButton label="浅色" tone="ghost" onPress={() => setColorScheme("light")} />
  <GlassButton label="深色" tone="ghost" onPress={() => setColorScheme("dark")} />
  <GlassButton label="系统" tone="ghost" onPress={() => setColorScheme("system")} />
  {/* colorScheme() 返回 "light" | "dark"，可在响应式上下文/属性中读取 */}
</GlassSurface>
```

### token 读取与自检

```tsx
import { token } from "nsh";
import { assertGlassTokens, GLASS_CORE_TOKENS, GLASS_EXAMPLE_TOKENS, glassText, glassHair } from "nsh-glass";

const textColor = glassText();              // 当前外观的 glass-text
const hairColor = glassHair();              // 当前外观的 glass-hair
const core = GLASS_CORE_TOKENS;             // 22 项，宿主 theme.json 必须成对提供
const example = GLASS_EXAMPLE_TOKENS;       // 36 项，可选合并
assertGlassTokens();                        // 宿主启动/CI 自检 core；assertGlassTokens(true) 查全量
```

> token 契约、缺 token 的实际行为（`nsh check` 与 `nsh package` 均不报错/静默成功、运行时每个缺失 token warn 一次并按亮/暗安全回退、仅 `assertGlassTokens()` 硬失败）、版本化与 breaking 规则见 [`theming.md`](theming.md)。
