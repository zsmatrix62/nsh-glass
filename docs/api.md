# API 参考（nsh-glass v0.1.0）

> 设计规范数值以 [`design-language.md`](design-language.md) 为准；主题 token 契约见 [`theming.md`](theming.md)；WGSL 实现见 [`material.md`](material.md)。
> 公共入口：`import { ... } from "nsh-glass"`；主题层可单独 `import { ... } from "nsh-glass/theme"`（两处导出同一套 `src/theme.ts` 符号）。
> 所有组件视觉都由 `src/surface.tsx` 的共享 WGSL `GLASS` 或静态降级实现；颜色全部来自宿主 `theme.json` 的 `glass-*` token，库内零 raw hex。

## 1. `GlassSurface`

任意尺寸的液态玻璃容器；材质画在内容之下，`children` 正常布局。

### Props（`GlassSurfaceProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `children` | `JSX.Element` | — | 放在玻璃材质之上的内容；需要圆角裁剪已内置 `overflow: hidden` |
| `variant` | `"card" \| "popup" \| "chip"` | `"card"` | 决定默认 `tint` 与默认 `renderScale`；卡片用 `card`，浮层用 `popup`，芯片/按钮/旋钮用 `chip` |
| `radius` | `number` | `24` | 圆角；胶囊形传高度一半（如 `48/2`、`K/2`） |
| `tint` | `string` | `glassTint(variant)`（`glass-tint-card` / `-popup` / `-chip`） | 覆盖 shader `tint` uniform；大尺寸避免过实；亮/暗各有一套默认 tint |
| `surface` | `GlassMode` | 全局 `glassMode()` | `"hybrid" \| "liquid" \| "frosted"`；单实例覆盖全页表面（`surfaceNum(props.surface)`） |
| `style` | `StyleProp<ViewStyle>` | — | 合并到 `Shader` / 降级 `View` 的布局样式（`overflow: hidden`、`borderRadius`、`boxShadow` 由组件提供） |
| `testID` | `string` | — | 透传给 `Shader` / 降级 `View`，供测试定位 |
| `renderScale` | `number` | `variant === "card" ? 0.8 : 0.85` | 首选性能旋钮：越小 shader 像素越少；含正文不建议低于 0.65 |
| `sheen` | `boolean` | `true` | `false` 时关闭指针位置跟随（`sx/sy` 不随指针移动）；悬停整体受光 `bulge` 仍会从 0 升到 0.85（按当前实现）；完全静态请用 `reduceMotion()` |
| `swell` | `boolean` | `false` | 悬停像液滴鼓胀回弹：`scaleX` 1.03（`hoverX` = 289/14.3）、`scaleY` 1.02（`hoverY` = 144/8.2），且只有此时绑定 transform 合成层 |
| `pressable` | `boolean` | `false` | 按下时 shader 鼓胀（`press` 用 `pressSpring` 256/19.2，`grow = 1 + 0.024*press`），松开回弹；通常配合 `swell`（如 `GlassButtonGroup`） |

### 行为与降级

- **Shader 路径**（`shadersAvailable()` 为真）：`<Shader source={GLASS} renderScale=... uniforms={...} onLayout=... onMouseMove=... onMouseLeave=... onPressDown=... onPressUp=...>`；`onLayout` 更新 `half = [w/2, h/2]`，`radius` 传给 uniform，`appearance = colorScheme() === "light" ? 1 : 0`。
- **指针动效**：`onMouseMove` 以 `0.75pt` 为死区更新 `sx/sy`（`follow` 240/28）；悬停把 `sheen` 推到 0.85（`soft` 160/22）；`swell` 推开缩放；`pressable` 按下/松开驱动 `press`。`reduceMotion()` 为真时 `onMouseMove/onMouseLeave/onPressDown/onPressUp` 直接返回、不启动弹簧。
- **无 shader 降级**：`<If when={shadersAvailable()} else={...}>` 渲染静态 `View`：`borderRadius: r`、`overflow: "hidden"`、`backgroundColor: glassFallbackBg()`、`backdropFilter: "blur(20px)"`、`borderWidth: 1` + `borderColor: glassHair()`、`boxShadow: "0 12px 34px " + glassShadowCard()`；不启用 sheen/swell/press/折射，无白描边。
- **可访问性**：容器本身不声明角色（由内容/上层控件提供）；不拦截子元素语义。需要可点区域时在内部放 `nsh/base` 的 `Button` 或由业务自己给角色/标签。

## 2. `GlassButton`

主 / 幽灵液态玻璃按钮。行为与键盘语义复用 `nsh/base` 的 `Button`；材质直接用 `GLASS` shader（`renderScale=0.65`），无 shader 时用静态降级外壳。

### Props（`GlassButtonProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `label` | `string` | — | 按钮文字（也作为默认 `accessibilityLabel`）；与 `children` 二选一 |
| `children` | `JSX.Element` | — | 自定义内容（优先于 `label` 的默认文字渲染） |
| `tone` | `"primary" \| "ghost"` | `"primary"` | 主按钮宽 176，幽灵宽 148；高均为 48，圆角 24 |
| `onPress` | `() => void` | — | 点击回调；由内层 `nsh/base` `Button` 触发 |
| `testID` | `string` | — | 传给内层 `Button` 与 `Shader`/降级外壳 |
| `surface` | `GlassMode` | 全局 `glassMode()` | 覆盖该按钮表面 |
| `style` | `StyleProp<ViewStyle>` | — | 合并到材质外壳（宽度/高度/圆角由组件固定） |
| `accessibilityLabel` | `string` | `label ?? ""` | 屏幕阅读器名称；纯图标按钮必须显式提供 |
| `disabled` | `boolean` | `false` | 透传给 `nsh/base` `Button`；禁用态语义由其处理 |

### 行为与可访问性

- 尺寸固定：`W = tone === "primary" ? 176 : 148`，`H = 48`，`borderRadius = 24`；`renderScale = 0.65`。
- 悬停：`bulge` 目标 0.9、`growX` 目标 1.04（`hoverX` 289/14.3）、`growY` 目标 1.028（`hoverY` 144/8.2）；指针位置 `x/y`（`followX` 520/36，死区 0.75pt）；离开回中 300/26 并把 bulge/grow 归位。
- 按住：`press` → 1（`pressSpring` 256/19.2，不声明 frameRate，保持屏幕最高帧率），同时 `bulge` → 1.35；松开：`press` → 0，`bulge` → hover 时 0.9 否则 0。`reduceMotion()` 时全部 `.set()` 直接落位、`move` 直接返回。
- 焦点：内层 `Button` 的 `focusVisibleStyle` 为 2pt 实线 `glassFocusRing()`、`outlineOffset: 3`（暗色为亮环、亮色为深色环，随主题 token 切换）。
- 文字：主按钮 15/600 用 `glassButtonText()`，幽灵 14/600 用 `glassButtonTextGhost()`；`textShadow` 为 `0 1px 3px glassTextShadow()` 仅作复杂底图最低可读性兜底。
- 无 shader 降级：外层 `View` 用 `glassFallbackBg()` + `backdropFilter: blur(20px)` + `1px glassHair()` 边 + `glassShadowButton()` 阴影；仍可点击，文字与焦点保留，但没有追光/鼓胀/按压形变。
- **受控 / 非受控**：按钮本身无内部持久状态（纯回调），无需受控。

## 3. `GlassTabs`

分段控件：选中片是一枚通透镜片，切换时用弹簧滑到新选项。公开导出名 `GlassTabs`（Gallery 阶段名称 `LensTabs` 为历史叫法）。

### Props（`GlassTabsProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `options` | `string[]` | 必填 | 分段文字；每段固定宽 84、高 40 |
| `value` | `number` | 必填 | 当前选中索引（组件挂载时读取并写入内部 `idx` signal；之后由点击与 `onChange` 驱动） |
| `onChange` | `(index: number) => void` | 必填 | 点击某段后以新索引回调；父组件据此持久化状态 |
| `testID` | `string` | — | 外层 `View` 的定位 id |
| `style` | `StyleProp<ViewStyle>` | — | 合并到外层固定尺寸 `View`（宽 `84*n + 8`，高 `48`） |

### 行为、受控语义与可访问性

- 结构：外层 `GlassSurface variant="popup" radius={24} tint={glassTintTabs()}`；选中片 `GlassSurface variant="chip" radius={20} tint={glassTintLens()}`，绝对定位在 `left: 0, top: 4`，`translateX` 从 `4 + value*84` 开始。
- 点击：`pick(i)` 设内部 `idx`、调用 `onChange(i)`；`reduceMotion()` 时 `lensX.set(4 + i*84)`，否则弹簧 `300/24`。选中项文字 `glassText()` + 600，未选中 `glassTextSub()` + 500。
- 可访问性：每个分段是 `nsh/base` `Button`，`accessibilityLabel = "分段：" + label`，`accessibilityState={{ selected: i() === idx() }}`；键盘/焦点行为由 `Button` 提供（当前未声明 `role="tablist"/"tab"`，`design-language.md §6.3` 标注为未来示意）。
- **受控 / 非受控**：偏非受控——`props.value` 只在组件创建/挂载时读入内部 `idx`，父组件后续从外部改 `value` 不会自动同步内部选中态；正常使用由点击 `onChange` 更新父状态（Gallery 即如此）。需要外部程序化切换时请让组件重新挂载或等后续版本。
- 降级：内部两处 `GlassSurface` 自动走静态毛玻璃；交互仍可点击。

## 4. `GlassSwitch`

玻璃开关：旋钮穿过轨道时鼓成 1.55× 通透镜片再落回。公开导出名 `GlassSwitch`（历史叫法 `LensSwitch`）。

### Props（`GlassSwitchProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `label` | `string` | 必填 | 开关旁文字，同时作为 `accessibilityLabel`；建议随状态变化（如 `"夜间模式 · 开/关"`） |
| `on` | `boolean` | 必填 | 初始/当前开关态（挂载时读入内部 `on` signal；之后由点击与 `onChange` 驱动） |
| `onChange` | `(on: boolean) => void` | 必填 | 切换后回调新状态；父组件据此持久化 |
| `testID` | `string` | — | 外层横向 `View` 的定位 id |
| `style` | `StyleProp<ViewStyle>` | — | 合并到外层 `View`（`flexDirection: "row"`, `gap: 10`） |

### 行为、受控语义与可访问性

- 几何：轨道 `56×32` 圆角 16；旋钮 `K=26` 的 `GlassSurface variant="chip" radius={13} tint={glassTintKnob()}`；行程左 `3`、右 `56-26-3=27`。
- 颜色：轨道背景 `glassSwitchOn()` / `glassSwitchOff()`，1px 边 `glassSwitchOnHair()` / `glassSwitchOffHair()`；标签 12.5/500 `glassText()`。
- 切换：`flip()` 取反内部 `on` 并回调 `onChange`；`reduceMotion()` 时 `x.set(to)` 直接落位并跳过镜片鼓胀；否则 `x` 弹簧 `256/15`，镜片 `440/24` 到 1.55×，`140ms` 后 `240/18` 回到 1×（新点击会清理前一个 timer）。
- 可访问性：轨道 `View` 带 `role="switch"`、`accessibilityLabel={label}`、`accessibilityState={{ checked: on() }}`。
- **受控 / 非受控**：与 `GlassTabs` 类似，`props.on` 只在创建时读入内部 signal；父组件后续直接改 `on` 不会同步内部态，需通过 `onChange` 驱动并更新显示。
- **已知缺陷（阶段 3 验证脚本实测，未在阶段 3a 改代码）**：
  1. 真实鼠标点击轨道中心（26×26 旋钮玻璃层所在位置）不触发 `onPress`，只有轨道空余侧可点；`nsh test` 因为直接调用节点 `onPress` 而发现不了。证据：`docs/verification/cdp-20261226T122624Z/cdp-report.md`（连接交互两项 FAIL，空余侧 PASS）。
  2. 视觉命中区 `56×32`，高度小于 `design-language.md §6.4/§7` 建议的 44pt，且当前未设 `hitSlop` 或外包可点区域。
  - 接入建议：在应用侧用可点容器包裹并等总控修复；不要把它视为已通过的稳定控件。

## 5. `GlassButtonGroup`

一体化按钮组：一组动作共用一块玻璃，细分隔线，整块在指针下鼓胀。

### Props（`GlassButtonGroupProps`）

| Prop | 类型 | 默认值 | 行为 / 说明 |
|---|---|---|---|
| `items` | `{ label: string; onPress: () => void }[]` | 必填 | 每个动作的文字与回调；按数组顺序渲染 |
| `testID` | `string` | — | 传给底层 `GlassSurface` |
| `style` | `StyleProp<ViewStyle>` | — | 合并到 `GlassSurface`（基础：`flexDirection: "row"`, `alignItems: "center"`, `height: 48`, `paddingHorizontal: 4`） |

### 行为与可访问性

- 外层 `<GlassSurface variant="chip" radius={24} swell pressable>`；整块承担悬停鼓胀与按压形变。
- 每项 `nsh/base` `Button`：高 40、左右内边距 18、圆角 20、透明底；相邻项以左侧 1px `glassHair()` 分隔线区分；`activeStyle={{ opacity: 0.75 }}`；文字 13.5/600 `glassText()`。
- 每项 `accessibilityLabel={it.label}`；无 `disabled` 字段（如需禁用请在业务侧拦截或扩展 API）。
- **受控 / 非受控**：无持久状态，纯 `onPress` 回调。
- 降级：外层 `GlassSurface` 自动走静态毛玻璃，各按钮仍可点击。

## 6. `nsh-glass/theme` 全部导出

`src/theme.ts` 同时被 `src/index.tsx` 以 `export * from "./theme"` 重新导出，因此 `nsh-glass` 与 `nsh-glass/theme` 都能拿到以下全部符号。

### 类型与常量

| 导出 | 类型 / 值 | 说明 |
|---|---|---|
| `GlassMode` | `"hybrid" \| "liquid" \| "frosted"` | 三种玻璃表面 |
| `GlassVariant` | `"card" \| "popup" \| "chip"` | 玻璃变体（用于默认 tint/renderScale） |
| `GlassToken` | 联合类型（61 个 token 名） | 必填 token 的字面量联合 |
| `GLASS_MODES` | `readonly GlassMode[]` = `["hybrid","liquid","frosted"]` | 表面列表（Gallery 等 UI 可用） |
| `GLASS_REQUIRED_TOKENS` | `readonly string[]`（61 项，见 `theming.md`） | 宿主必须成对定义的 token 名单 |
| `glassMode` | `Signal<GlassMode>`，默认 `"hybrid"` | 全页表面模式；`glassMode.set("liquid")` 即时切换所有未显式覆盖 `surface` 的玻璃 |
| `surfaceNum(mode?: GlassMode)` | `(mode?: GlassMode) => number` | 映射 `hybrid→0`、`liquid→1`、`frosted→2`；不传时读 `glassMode()` |
| `glassTint(variant?: GlassVariant)` | `(variant?: GlassVariant) => string` | 默认 tint：`card → glassTintCard()`、`popup → glassTintPopup()`、`chip → glassTintChip()` |

### 61 个 token 访问函数

每个函数都调用 `token("<name>")` 读取当前外观（light/dark）下的颜色值，返回字符串（`#rrggbb` / `#rrggbbaa` 等）。函数名与 token 一一对应：

| 分组 | 访问函数 → token |
|---|---|
| 文本（4） | `glassText()` → `glass-text`；`glassTextSub()` → `glass-text-sub`；`glassTextFaint()` → `glass-text-faint`；`glassTextInverse()` → `glass-text-inverse` |
| 强调 / 按钮文字（4） | `glassAccent()` → `glass-accent`；`glassAccentInk()` → `glass-accent-ink`；`glassButtonText()` → `glass-button-text`；`glassButtonTextGhost()` → `glass-button-text-ghost` |
| 发丝线 / 边框（9） | `glassHair()` → `glass-hair`；`glassHairSoft()` → `glass-hair-soft`；`glassHairFaint()` → `glass-hair-faint`；`glassHairPanel()` → `glass-hair-panel`；`glassHairThumb()` → `glass-hair-thumb`；`glassHairStrong()` → `glass-hair-strong`；`glassHairStronger()` → `glass-hair-stronger`；`glassHairActive()` → `glass-hair-active`；`glassHairSelected()` → `glass-hair-selected` |
| 填充 / 轨道（11） | `glassFill()` → `glass-fill`；`glassFillSoft()` → `glass-fill-soft`；`glassFillStrong()` → `glass-fill-strong`；`glassFillFloat()` → `glass-fill-float`；`glassFillStronger()` → `glass-fill-stronger`；`glassFillAside()` → `glass-fill-aside`；`glassFillActive()` → `glass-fill-active`；`glassFillDisabled()` → `glass-fill-disabled`；`glassFillDisabledStrong()` → `glass-fill-disabled-strong`；`glassTrack()` → `glass-track`；`glassTrackStrong()` → `glass-track-strong` |
| 旋钮（3） | `glassKnob()` → `glass-knob`；`glassKnobMuted()` → `glass-knob-muted`；`glassKnobFaint()` → `glass-knob-faint` |
| 玻璃 tint（8） | `glassTintCard()` → `glass-tint-card`；`glassTintPopup()` → `glass-tint-popup`；`glassTintChip()` → `glass-tint-chip`；`glassTintButton()` → `glass-tint-button`；`glassTintButtonGhost()` → `glass-tint-button-ghost`；`glassTintTabs()` → `glass-tint-tabs`；`glassTintLens()` → `glass-tint-lens`；`glassTintKnob()` → `glass-tint-knob` |
| 浮层 / 遮罩（5） | `glassPopup()` → `glass-popup`；`glassPopupSoft()` → `glass-popup-soft`；`glassSheet()` → `glass-sheet`；`glassScrim()` → `glass-scrim`；`glassScrimSoft()` → `glass-scrim-soft` |
| 危险 / 完成态（5） | `glassDanger()` → `glass-danger`；`glassDangerTint()` → `glass-danger-tint`；`glassDangerHair()` → `glass-danger-hair`；`glassChipDone()` → `glass-chip-done`；`glassChipDoneHair()` → `glass-chip-done-hair` |
| 焦点 / 阴影（5） | `glassFocusRing()` → `glass-focus-ring`；`glassShadowCard()` → `glass-shadow-card`；`glassShadowButton()` → `glass-shadow-button`；`glassTextShadow()` → `glass-text-shadow`；`glassTextShadowStrong()` → `glass-text-shadow-strong` |
| 开关（4） | `glassSwitchOn()` → `glass-switch-on`；`glassSwitchOnHair()` → `glass-switch-on-hair`；`glassSwitchOff()` → `glass-switch-off`；`glassSwitchOffHair()` → `glass-switch-off-hair` |
| 降级 / Toast（3） | `glassFallbackBg()` → `glass-fallback-bg`；`glassToast()` → `glass-toast`；`glassToastHair()` → `glass-toast-hair` |

## 7. 示例

### 三表面与容器

```tsx
import { glassMode } from "nsh-glass";
import { GlassSurface } from "nsh-glass";

// 全页切换表面
glassMode.set("liquid");

<GlassSurface variant="card" radius={26} style={{ width: 320, padding: 20 }}>
  {/* 内容 */}
</GlassSurface>

// 单实例覆盖（一页只用一种表面；这里仅演示显式覆盖）
<GlassSurface variant="popup" radius={20} surface="frosted" renderScale={0.85} style={{ padding: 16 }}>
  {/* 浮层内容 */}
</GlassSurface>
```

### GlassTabs / GlassSwitch / GlassButtonGroup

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
  ]}
/>
```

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

### 权限与 token 读取

```tsx
import { token } from "nsh";
import { GLASS_REQUIRED_TOKENS, glassText, glassHair } from "nsh-glass";

const textColor = glassText();              // 当前外观的 glass-text
const hairColor = glassHair();              // 当前外观的 glass-hair
const required = GLASS_REQUIRED_TOKENS;     // 61 项，宿主 theme.json 必须成对提供
```

> 已知问题与限制（`GlassSwitch` 点击命中、对比度 token）见 [`theming.md`](theming.md) 与 [`verification.md`](verification.md)。
