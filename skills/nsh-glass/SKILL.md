---
name: nsh-glass
description: 在 NSH 应用里接入和使用 nsh-glass 液态玻璃组件库——合并 58 个亮/暗主题 token（22 core + 36 example）、设置 appearance: system、选择 GlassSurface/GlassButton/GlassTabs/GlassSwitch/GlassButtonGroup 与 hybrid/liquid/frosted 三表面，并遵守受控 props、disabled、命中区 ≥44pt、焦点环、不做白描边、零 raw hex、性能不改视觉、reduceMotion/无 shader 降级等红线。Use when adding liquid glass UI, glass cards/buttons/tabs/switch/button groups to an NSH app, merging nsh-glass tokens, or reviewing nsh-glass usage.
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
   # 本地开发/未发布（用相对路径，避免绝对路径写进 nsh.lock）：
   nsh add --path ../nsh-glass
   ```
   依赖写进应用 `nsh.json` 的 `dependencies`，并生成/更新 `nsh.lock`（提交）。
3. **宿主自带 `theme.json` 并合并 token**：目标应用必须有 `theme.json`（`cssVars.light/dark`），把 nsh-glass 仓库根 `theme.tokens.json` 的 `cssVars.light` / `cssVars.dark` 合并进去。文件包含 **58** 个 `glass-*`（22 `GLASS_CORE_TOKENS` 库组件必需 + 36 `GLASS_EXAMPLE_TOKENS` Gallery/示例配方，亮/暗成对）；至少合并 core 22，建议全量 58：
   ```bash
   jq --slurpfile glass theme.tokens.json \
     '.cssVars.light += $glass[0].cssVars.light | .cssVars.dark += $glass[0].cssVars.dark' \
     theme.json > theme.json.tmp && mv theme.json.tmp theme.json
   ```
   若目标 `theme.json` 没有 `cssVars.light/dark` 结构，先补成 `{ "cssVars": { "light": {}, "dark": {} } }` 再合并。合并后不要只保留一套。
4. **设置外观**：目标应用 `nsh.json` 加 `"appearance": "system"`，`"theme": "theme.json"`。若锁定 `light`/`dark`，`setColorScheme` 无效；`nsh-glass/theme` 子路径导入已实测可用。
5. **检查/自检**：`nsh check`（0 错误）与 `nsh test`（如已有测试）。注意 `nsh check` **不校验 glass token 完整性**（缺 token 仍 exit 0 且无警告），`nsh package --target web` 也静默成功（exit 0、无 token 警告）；运行时 `read()` 每个缺失 token 打印一次 `[nsh-glass] missing theme token ...` 并按 `colorScheme()` 安全回退。宿主必须在启动/CI 调 `assertGlassTokens()`（默认查 core 22，`assertGlassTokens(true)` 查全量 58）或用 jq 对比 `theme.tokens.json` 做硬校验。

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

- **`GlassSurface`**：任意尺寸玻璃容器。`variant`：`card`（默认，卡片，`renderScale` 0.8）/ `popup`（浮层，0.85）/ `chip`（芯片/按钮/旋钮，0.85）；`variant`/`radius`/`tint`/`renderScale` 响应式。`surface` 可覆盖单个实例。`sheen`（默认 true）为 false 时同时关闭指针位置追光与悬停受光弹簧；`swell` 开启悬停液滴鼓胀；`pressable` 开启按住鼓胀（配合 `swell`）；`allowBright` 仅给白色旋钮等发光件跳过暗色亮度上限。`renderScale` 是首选性能旋钮（大卡片可 0.7–0.8，含正文不建议 < 0.65）。
- **`GlassButton`**：`tone="primary"`（minWidth 176）/ `"ghost"`（minWidth 148），高度 min 48、宽度按内容+内边距自适应，长标签不裁切；`onLayout` 实测宽高驱动 shader；`label` 或 `children`；`onPress`、`disabled`（`disabledStyle` 降透明度并抑制 hover/press）、`accessibilityLabel`、`surface`、`testID`（仅最外层一次）；焦点环画在不被裁剪的外层。悬停追光鼓胀、按住生长、松开弹簧回弹；`renderScale=0.65`。
- **`GlassTabs`**：`options: string[]`、`value: number`、`onChange(i)`、`disabled?`；**完全受控**（`value` 唯一状态源，外部重置同步镜片与 `selected`；`pick` 只上报 `onChange`）。
- **`GlassSwitch`**：`label`、`on`、`onChange(v)`、`disabled?`；**完全受控**；整行（开关+标签）`role="switch"` 承接点击，内部装饰层 `pointerEvents: none`，`hitSlop` + 44pt 行高，点击旋钮/中心/标签/轨道与 Space/Enter 均切换；旋钮鼓成 1.55× 镜片再落回，140ms timer 有 cleanup。
- **`GlassButtonGroup`**：`items: { label; onPress; disabled? }[]`；整块 `GlassSurface chip swell pressable`，一组同层级动作共用一块玻璃，不要拆成多块独立玻璃或嵌套第二层玻璃。
- 浮层/表单/表格等行为与语义继续用官方 `nsh/base`（Dialog/Sheet/Popover/Menu/Tooltip/Toast/Table/…），`GlassSurface variant="popup"` 只提供材质底座；Sheet/AlertDialog 也应用玻璃 popup 容器而不是平涂不透明纯色。
- **公共 API 范围**：v0.1.0 仅库组件 + token 辅助；Gallery 里其他 42 个是 `nsh/base` 示例。`reduceMotion` / `colorScheme` / `setColorScheme` / `shadersAvailable` 来自 `nsh` 全局。

## 三表面与外观

- 三表面：`hybrid`（混合，默认）、`liquid`（通透，最佳观感、折射/色散最强）、`frosted`（磨砂、奶玻璃、适合阅读面板）。一页只用一种；全页用 `glassMode.set("liquid")`（**默认 hybrid，不持久化**），单实例用 `<GlassSurface surface="frosted">`。
- `glassMode`（全页表面参数 signal）与 `GlassVariant`（`variant: card/popup/chip` 容器变体）是两个维度，不要混淆。
- 不要混用多种表面制造层级；层级用 `variant`、`radius`、`tint`、阴影与尺寸。
- 亮/暗：`setColorScheme("light" | "dark" | "system")`（来自 `nsh`）；`colorScheme()` 响应式读取。`preview/theme.json` 的 light/dark 两套 58 token 已内置；shader `appearance` uniform 自动切换（亮色减弱天光叠加/加深投影 + 亮度下限，暗色亮度上限保证亮底图可读；暗底图观感方向保持）。
- 无 shader 降级：`shadersAvailable()` 为假时自动静态毛玻璃（blur 20px + `glass-fallback-bg` 亮 0.78 / 暗 0.74 + `glass-hair` 边 + 阴影），亮/暗切换响应式更新（不会停在白底白字）；**降级是静态毛玻璃，不是液态玻璃**，无追光/鼓胀/折射；这是兜底不是默认观感，不要主动用 blur 冒充液态玻璃。
- `reduceMotion()`：来自 `nsh` 全局；弹簧改为直接落位，指针/悬停/按压不启动（GlassButton 不瞬时鼓胀），静态光学保留；定时器用 cleanup 清理。

## 验收清单

- [ ] `nsh check` 0 错误；`nsh test` 全通过；目标应用 `nsh.json` `"appearance": "system"`。
- [ ] 目标 `theme.json` 的 `cssVars.light` 与 `cssVars.dark` 都包含 core 22（建议全量 58）个 `glass-*` token；`assertGlassTokens()` 通过。
- [ ] 亮/暗各验收一次：文字、次级文字、弱化标签、按钮文字、焦点环、危险色、浮层可读；不只有暗色截图。
- [ ] 边缘光是环境色/色散棱线，无白描边、整圈亮线、外发光环、纯白热点；亮色是玻璃不是白卡。
- [ ] 暗色观感不回归（与原稿对比）；三表面可辨且切换即时。
- [ ] 键盘焦点环可见且不被裁剪；可点目标 ≥44pt（hitSlop/可点行）；Tabs/Switch 受控外部重置同步、disabled 不触发。
- [ ] 无 shader 降级路径存在、亮/暗切换响应式且可读；`reduceMotion` 下无位移动画但静态材质保留。
- [ ] 业务代码零 raw hex；新 token light/dark 成对并同步；已删除的 3 个死 token 不再使用。

## 常见坑

- **缺 token**：只合并 light 或忘记 dark → 切换外观时颜色回退/异常；`nsh check` 不校验 glass token 完整性（缺失仍 exit 0 且无警告），`nsh package` 也静默成功；运行时每个缺失 token warn 一次 `[nsh-glass] missing theme token ...` 并按亮/暗安全回退，但这不等于设计值。先合并 `theme.tokens.json`（至少 core 22），并用 `assertGlassTokens()`（默认 22、`true` 全量 58）或 jq 对比在 CI 硬校验。
- **`appearance: system` 缺失**：`setColorScheme` 不生效，外观被锁死。
- **测试位置**：若在 nsh-glass 仓库内加测试必须放 `preview/` 下根路径不行；第三方应用测试放应用自己的测试目录并由 `nsh test` 发现。
- **别加白描边 / 别用 blur 冒充**：任何 1px 白边、外发光、整圈亮边都违背设计语言红线；静态 blur 只是无 shader 降级，且降级不是液态玻璃。
- **别用性能优化改视觉**：只能调 `renderScale`、减少层数/动态源、关闭非必需 `sheen/swell`；不得删折射/色散/天光/边缘光学。
- **受控 props**：`GlassSwitch.on` / `GlassTabs.value` 是唯一状态源，父级必须在 `onChange` 回写；点击只上报 `onChange`，不会私自改视觉。
- **`sheen={false}`**：同时关闭指针位置跟随与 `sheen/bulge` 悬停受光弹簧；`swell` 可独立开启；完全静态用 `reduceMotion`。
- **GlassButton**：`accessibilityLabel` 默认取 `label`；纯图标按钮必须显式给；`testID` 只在外层放一次。
- **Design tokens 不要用 `var()`/`color-mix()`**：glass token 会传给 shader uniform / `token()`，请用具体 hex 或 rgba（`theme.tokens.json` 已是具体值）。
- **Token 版本化**：token 改名/删除/语义改变是 breaking change，须写 CHANGELOG 并升版本；0.1.0 已删除 `glass-danger-hair`、`glass-fill-disabled-strong`、`glass-fill-stronger`。

## 参考

- `README.md`、`docs/api.md`、`docs/theming.md`、`docs/design-language.md`（SSOT）、`docs/material.md`
- `theme.tokens.json`；验证技能见 `skills/nsh-glass-verify/SKILL.md`
