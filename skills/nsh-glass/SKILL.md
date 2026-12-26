---
name: nsh-glass
description: 在 NSH 应用里接入和使用 nsh-glass 液态玻璃组件库——合并 61 个亮/暗主题 token、设置 appearance: system、选择 GlassSurface/GlassButton/GlassTabs/GlassSwitch/GlassButtonGroup 与 hybrid/liquid/frosted 三表面，并遵守不做白描边、零 raw hex、性能不改视觉、reduceMotion/无 shader 降级等红线。Use when adding liquid glass UI, glass cards/buttons/tabs/switch/button groups to an NSH app, merging nsh-glass tokens, or reviewing nsh-glass usage.
---

# 使用 nsh-glass（液态玻璃组件库）

`nsh-glass` 是 NSH 的**液态玻璃**材质与组件库（独立 TSX nshm，v0.1.0，NSH >= 0.11）。它只做 UI 材质/控件/动效，不涉及业务功能。

## 何时使用

- 需要 NSH 应用里的液态玻璃卡片、浮层容器、主/幽灵按钮、分段控件、开关、一体化按钮组。
- 需要亮/暗两套一致的玻璃主题 token，且要求无 shader 平台有静态降级、`reduceMotion` 有降级。
- 不要用它做普通磨砂/模糊 UI（液态玻璃是唯一材质，静态 blur 只是无 shader 兜底）。

## 接入步骤（在目标应用仓库根执行）

1. **环境**：`export PATH="$HOME/.local/bin:$PATH"`；`nsh --version` >= 0.11。
2. **添加依赖**：
   ```bash
   nsh add github:zsmatrix62/nsh-glass        # 发布 v0.1.0 后可用
   # 本地开发/未发布：
   nsh add --path ../nsh-glass
   ```
   依赖写进应用 `nsh.json` 的 `dependencies`，并生成/更新 `nsh.lock`（提交）。
3. **合并 token**：把 `theme.tokens.json` 的 `cssVars.light` / `cssVars.dark` 合并进目标应用 `theme.json` 的 `cssVars.light` / `cssVars.dark`（文件在 nsh-glass 仓库根；包含 `GLASS_REQUIRED_TOKENS` 全部 61 项，亮/暗成对）：
   ```bash
   jq --slurpfile glass theme.tokens.json \
     '.cssVars.light += $glass[0].cssVars.light | .cssVars.dark += $glass[0].cssVars.dark' \
     theme.json > theme.json.tmp && mv theme.json.tmp theme.json
   ```
   若目标 `theme.json` 没有 `cssVars.light/dark` 结构，先补成 `{ "cssVars": { "light": {}, "dark": {} } }` 再合并。合并后不要只保留一套。
4. **设置外观**：目标应用 `nsh.json` 加 `"appearance": "system"`，`"theme": "theme.json"`。若锁定 `light`/`dark`，`setColorScheme` 无效。
5. **检查**：`nsh check`（0 错误）与 `nsh test`（如已有测试）。缺 token 会在 check 阶段暴露，先合并再修。

## 最小用法

```tsx
import { mount, setColorScheme, Text, View } from "nsh";
import { GlassSurface, GlassButton, glassText } from "nsh-glass";

function App() {
  return (
    <View style={{ flex: 1, padding: 24, gap: 16 }}>
      <GlassSurface variant="card" radius={24} style={{ padding: 20, gap: 12 }}>
        <Text style={{ fontSize: 18, fontWeight: "600", color: glassText() }}>液态玻璃</Text>
        <GlassButton label="确认操作" tone="primary" onPress={() => {}} />
      </GlassSurface>
      <GlassButton label="浅色" tone="ghost" onPress={() => setColorScheme("light")} />
      <GlassButton label="深色" tone="ghost" onPress={() => setColorScheme("dark")} />
    </View>
  );
}

mount(App);
```

颜色必须走 `nsh-glass` 的 `glass*()` token（如 `glassText()`、`glassHair()`、`glassAccent()`）或 `token()`；不要在业务代码里写 raw hex。

## 组件选型

- **`GlassSurface`**：任意尺寸玻璃容器。`variant`：`card`（默认，卡片，`renderScale` 0.8）/ `popup`（浮层，0.85）/ `chip`（芯片/按钮/旋钮，0.85）。`surface` 可覆盖单个实例。`sheen`（默认 true）关闭指针位置追光；`swell` 开启悬停液滴鼓胀；`pressable` 开启按住鼓胀（配合 `swell`）。`renderScale` 是首选性能旋钮（大卡片可 0.7–0.8，含正文不建议 < 0.65）。
- **`GlassButton`**：`tone="primary"`（主，176×48）或 `"ghost"`（幽灵，148×48）；`label` 或 `children`；`onPress`、`disabled`、`accessibilityLabel`（默认取 `label`）、`surface`、`testID`。悬停追光鼓胀、按住生长、松开弹簧回弹；`renderScale=0.65`。
- **`GlassTabs`**：`options: string[]`、`value: number`、`onChange(i)`；选中片为滑行通透镜片。状态由父组件通过 `onChange` 持久化（传入值在挂载时读取）。
- **`GlassSwitch`**：`label`、`on`、`onChange(v)`；`role="switch"`，旋钮鼓成 1.55× 镜片再落回。**已知问题**：当前真实点击轨道中心/旋钮不触发切换，只有轨道空余侧可点，命中区 56×32 < 44pt；接入时请外包可点区域并等修复，不要把它当稳定可点控件。
- **`GlassButtonGroup`**：`items: { label; onPress }[]`；整块 `GlassSurface chip swell pressable`，一组同层级动作共用一块玻璃，不要拆成多块独立玻璃或嵌套第二层玻璃。
- 浮层/表单/表格等行为与语义继续用官方 `nsh/base`（Dialog/Sheet/Popover/Menu/Tooltip/Toast/Table/…），`GlassSurface variant="popup"` 只提供材质底座。

## 三表面与外观

- 三表面：`hybrid`（混合，默认）、`liquid`（通透，最佳观感、折射/色散最强）、`frosted`（磨砂、奶玻璃、适合阅读面板）。一页只用一种；全页用 `glassMode.set("liquid")`，单实例用 `<GlassSurface surface="frosted">`。
- 不要混用多种表面制造层级；层级用 `variant`、`radius`、`tint`、阴影与尺寸。
- 亮/暗：`setColorScheme("light" | "dark" | "system")`（来自 `nsh`）；`colorScheme()` 响应式读取。`preview/theme.json` 的 light/dark 两套 61 token 已内置；shader `appearance` uniform 自动切换（亮色减弱天光叠加/加深投影，暗色不回归）。
- 无 shader 降级：`shadersAvailable()` 为假时自动静态毛玻璃（blur 20px + `glass-fallback-bg` + `glass-hair` 边 + 阴影），无追光/鼓胀/折射；这是兜底不是默认观感，不要主动用 blur 冒充液态玻璃。
- `reduceMotion()`：弹簧改为直接落位，指针/悬停/按压不启动，静态光学保留；不需要业务代码额外处理。

## 验收清单

- [ ] `nsh check` 0 错误；`nsh test` 全通过；目标应用 `nsh.json` `"appearance": "system"`。
- [ ] 目标 `theme.json` 的 `cssVars.light` 与 `cssVars.dark` 都包含 61 个 `glass-*` token（可用 nsh-glass 仓库 `scripts/verify-tokens.py` 思路核对）。
- [ ] 亮/暗各验收一次：文字、次级文字、按钮文字、焦点环、危险色、浮层可读；不只有暗色截图。
- [ ] 边缘光是环境色/色散棱线，无白描边、整圈亮线、外发光环、纯白热点；亮色是玻璃不是白卡。
- [ ] 暗色观感不回归（与原稿对比）；三表面可辨且切换即时。
- [ ] 无 shader 降级路径存在且可读；`reduceMotion` 下无位移动画但静态材质保留。
- [ ] 业务代码零 raw hex；新 token light/dark 成对并同步。

## 常见坑

- **缺 token**：只合并 light 或忘记 dark → 切换外观时颜色缺失/异常；`nsh check` 会按应用 `theme.json` 校验 `token()` 名，先合并 `theme.tokens.json`。
- **`appearance: system` 缺失**：`setColorScheme` 不生效，外观被锁死。
- **测试位置**：若在 nsh-glass 仓库内加测试必须放 `preview/` 下根路径不行；第三方应用测试放应用自己的测试目录并由 `nsh test` 发现。
- **别加白描边 / 别用 blur 冒充**：任何 1px 白边、外发光、整圈亮边都违背设计语言红线；静态 blur 只是无 shader 降级。
- **别用性能优化改视觉**：只能调 `renderScale`、减少层数/动态源、关闭非必需 `sheen/swell`；不得删折射/色散/天光/边缘光学。
- **`GlassSwitch`/`GlassTabs` 传入值不是持续受控**：父级通过 `onChange` 更新；不要指望外部直接改 `value`/`on` 同步内部。
- **`sheen={false}` 不等于完全静态**：悬停受光仍会升起；完全静态用 `reduceMotion` 或不做可交互动效。
- **GlassButton 文字**：`accessibilityLabel` 默认取 `label`；纯图标按钮必须显式给 `accessibilityLabel`。
- **Design tokens 不要用 `var()`/`color-mix()`**：glass token 会传给 shader uniform / `token()`，请用具体 hex 或 rgba（`theme.tokens.json` 已是具体值）。

## 参考

- `README.md`、`docs/api.md`、`docs/theming.md`、`docs/design-language.md`（SSOT）、`docs/material.md`
- `theme.tokens.json`；验证技能见 `skills/nsh-glass-verify/SKILL.md`
