# 主题与 token 契约

> 设计原则（亮/暗倾向、对比原则）以 [`design-language.md`](design-language.md) §4、§7 为准；实现侧读取函数见 [`api.md`](api.md) §6；验证记录见 [`verification.md`](verification.md)。

## 1. 主题来源

- 库内**没有任何 raw hex**：所有颜色通过 `token("<name>")` 读取宿主应用 `theme.json` 的 `cssVars.light` / `cssVars.dark`。`src/theme.ts` 暴露 61 个 `GLASS_REQUIRED_TOKENS` 及同名 `glass*()` 访问函数。
- 预览应用来源：`preview/theme.json`（亮/暗各 61 个 `glass-*` + 其它应用 token）。
- 第三方合并来源：仓库根 `theme.tokens.json`，结构为：

```json
{
  "name": "nsh-glass",
  "version": "0.1.0",
  "description": "…",
  "cssVars": {
    "light": { "glass-text": "#141a24", "…": "…" },
    "dark":  { "glass-text": "#f3f7ff", "…": "…" }
  }
}
```

- 三者一致性由 `python3 scripts/verify-tokens.py` 保证：
  `GLASS_REQUIRED_TOKENS`（61）⊆ `preview/theme.json` light+dark ⊆ `theme.tokens.json` light+dark，且 `theme.tokens.json` 与 `preview/theme.json` 值逐项相等、无额外/缺项、`src/` 注释外无 raw hex。
- 新增/修改 token 的正确顺序：改 `preview/theme.json`（light 与 dark 同时改）→ 同步 `theme.tokens.json` → 改 `src/theme.ts` 的 `GLASS_REQUIRED_TOKENS` 与 `glass*()` 访问函数（如新增）→ 跑 `verify-tokens.py` 与 `verify-contrast.py`。

## 2. 61 个必填 token 的分组与用途

完整 light/dark 数值见 `theme.tokens.json`（与 `preview/theme.json` 一致）；下表列分组、token 名与用途。调用侧用对应 `glass*()` 函数读取（如 `glassText()` 读 `glass-text`）。

| 分组（数量） | token | 用途 |
|---|---|---|
| 文本（4） | `glass-text`, `glass-text-sub`, `glass-text-faint`, `glass-text-inverse` | 主文字/标题；次级说明；弱化标签/备注/箭头；反色文字（如叠在艺术色/深色块上） |
| 强调与按钮文字（4） | `glass-accent`, `glass-accent-ink`, `glass-button-text`, `glass-button-text-ghost` | 强调前景/选中指示；强调填充上的文字；GlassButton primary/ghost 文字 |
| 发丝线/边框（9） | `glass-hair`, `glass-hair-soft`, `glass-hair-faint`, `glass-hair-panel`, `glass-hair-thumb`, `glass-hair-strong`, `glass-hair-stronger`, `glass-hair-active`, `glass-hair-selected` | 通用 1px 边/分隔；弱分隔；极淡线；面板边；缩略图/滑块边；强边；更强边；激活态边；选中态边 |
| 填充/轨道（11） | `glass-fill`, `glass-fill-soft`, `glass-fill-strong`, `glass-fill-float`, `glass-fill-stronger`, `glass-fill-aside`, `glass-fill-active`, `glass-fill-disabled`, `glass-fill-disabled-strong`, `glass-track`, `glass-track-strong` | 弱填充/芯片；更弱填充；控件填充；浮起元素；更强填充；侧栏/内嵌；激活态；禁用态；强禁用态；轨道；强轨道 |
| 旋钮（3） | `glass-knob`, `glass-knob-muted`, `glass-knob-faint` | 官方 Slider/Switch 旋钮亮部；弱化旋钮；更弱旋钮 |
| 玻璃 tint（8） | `glass-tint-card`, `glass-tint-popup`, `glass-tint-chip`, `glass-tint-button`, `glass-tint-button-ghost`, `glass-tint-tabs`, `glass-tint-lens`, `glass-tint-knob` | `GlassSurface` card/popup/chip 默认 tint；GlassButton primary/ghost tint；GlassTabs 外轨/选中片 tint；GlassSwitch 旋钮 tint。作为 shader `tint` uniform 传入 |
| 浮层/遮罩（5） | `glass-popup`, `glass-popup-soft`, `glass-sheet`, `glass-scrim`, `glass-scrim-soft` | 浮层（Dialog/Menu/Popover 等）实底；轻浮层；Sheet 底；遮罩；轻遮罩 |
| 危险/完成态（5） | `glass-danger`, `glass-danger-tint`, `glass-danger-hair`, `glass-chip-done`, `glass-chip-done-hair` | 危险文字/图标；危险浅填充；危险边；完成态芯片填充；完成态芯片边 |
| 焦点/阴影（5） | `glass-focus-ring`, `glass-shadow-card`, `glass-shadow-button`, `glass-text-shadow`, `glass-text-shadow-strong` | 键盘焦点环（暗亮环/亮深环）；卡片外投影；按钮外投影；文字阴影（弱）；文字阴影（强） |
| 开关（4） | `glass-switch-on`, `glass-switch-on-hair`, `glass-switch-off`, `glass-switch-off-hair` | 开关开态轨道/边；关态轨道/边 |
| 降级/Toast（3） | `glass-fallback-bg`, `glass-toast`, `glass-toast-hair` | 无 shader 降级静态毛玻璃底（亮 0.88 / 暗 0.74 不透明）；Toast 底色/边 |

关键 token 亮/暗对照（节选，全部值见 `theme.tokens.json`）：

| Token | light | dark | 说明 |
|---|---|---|---|
| `glass-text` | `#141a24` | `#f3f7ff` | 冷调深墨 / 冷白 |
| `glass-text-sub` | `rgba(20,26,36,0.70)` | `rgba(214,226,255,0.68)` | 次级说明 |
| `glass-text-faint` | `rgba(20,26,36,0.48)` | `rgba(214,226,255,0.44)` | 弱化标签（见下文已知对比度问题） |
| `glass-hair` | `rgba(20,26,36,0.14)` | `rgba(255,255,255,0.14)` | 亮色用深墨而非白边 |
| `glass-tint-card` | `rgba(246,249,255,0.42)` | `rgba(10,16,30,0.34)` | 亮色冷白半透明 / 暗色冷黑压底 |
| `glass-tint-popup` | `rgba(246,249,255,0.58)` | `rgba(10,16,30,0.44)` | 浮层更实 |
| `glass-tint-chip` | `rgba(255,255,255,0.46)` | `rgba(255,255,255,0.12)` | 芯片有实体感 |
| `glass-fallback-bg` | `rgba(246,249,255,0.88)` | `rgba(10,16,30,0.74)` | 无 shader 降级底色 |
| `glass-focus-ring` | `#141a24` | `#ffffff` | 亮色焦点环用深墨，不能沿用白环 |
| `glass-shadow-card` | `rgba(20,26,36,0.22)` | `rgba(0,0,0,0.42)` | 亮色暖黑 / 暗色纯黑 |
| `glass-danger` | `#b3243a` | `#ffb3bc` | 危险文字 |
| `glass-switch-on` | `#2f6fed` | `#3291ff` | 开关开态 |
| `glass-switch-off` | `rgba(20,26,36,0.16)` | `rgba(255,255,255,0.14)` | 关态轨道（见对比度风险） |

## 3. light / dark 成对规则

1. **一个 `glass-*` 必须同时有 `light` 与 `dark`**；`verify-tokens.py` 会检查 `preview/theme.json` 中任意 `glass-*` 是否单边缺失。
2. **取值原则**（规范见 `design-language.md §4`）：
   - 暗色：冷黑半透明压底（tint 深色）、冷白文字、白/冷白细边；保持既有暗色观感。
   - 亮色：冷调深墨文字、冷白半透明 tint 提亮、深墨细边与阴影（不用白描边/纯白环）；`liquid` 仍只吃 28% tint 权重，保持玻璃通透与色散，不退化成白卡。
3. **类型**：`glass-*` token 都是具体颜色字符串（`#rgb`、`#rrggbb`、`#rrggbbaa` 或 `rgba(...)`），不要用 `var()` / `color-mix()`：它们会被 `token()` 直接读取并作为颜色 uniform / 字符串拼接传给 shader 或 `boxShadow`/`textShadow`。其它非 `glass-*` 的应用 token 可继续用 `var()`。
4. **命名约定**：统一 `glass-` 前缀 + 语义（`glass-text-*`、`glass-hair-*`、`glass-fill-*`、`glass-tint-*`、`glass-switch-*`、`glass-shadow-*`）；语义位成对同义（例如 `glass-tint-card` 在 light 是冷白、dark 是冷黑，不是两个不同 token）。token 改名等同破坏性变更，需在 `CHANGELOG` 记录并升级版本。
5. **切换不改变布局**：亮暗只换颜色 token 与 shader `appearance` uniform；禁止为亮/暗写不同尺寸/间距。

## 4. 合并 `theme.tokens.json` 到宿主 `theme.json`

目标应用 `theme.json` 必须是 shadcn/NSH `cssVars` 格式：

```json
{
  "cssVars": {
    "light": { "…你的 token…": "…" },
    "dark":  { "…你的 token…": "…" }
  }
}
```

合并（保留你已有 token，只在同名 `glass-*` 上以 nsh-glass 为准）：

```bash
# jq
jq --slurpfile glass theme.tokens.json \
  '.cssVars.light += $glass[0].cssVars.light | .cssVars.dark += $glass[0].cssVars.dark' \
  theme.json > theme.json.tmp && mv theme.json.tmp theme.json
```

```python
import json
theme = json.load(open("theme.json"))
glass = json.load(open("theme.tokens.json"))
assert "cssVars" in theme
for mode in ("light", "dark"):
    theme["cssVars"].setdefault(mode, {}).update(glass["cssVars"][mode])
json.dump(theme, open("theme.json", "w"), ensure_ascii=False, indent=2)
```

合并后检查数量：

```bash
jq '.cssVars.light | [keys[] | select(startswith("glass-"))] | length' theme.json   # 61
jq '.cssVars.dark  | [keys[] | select(startswith("glass-"))] | length' theme.json   # 61
```

若宿主应用没有 `cssVars.light/dark`，先初始化为空对象；不要只合并其中一套。

## 5. 外观：`appearance: system` + `setColorScheme` + `colorScheme()`

- 在应用 `nsh.json` 设置 `"appearance": "system"`：

```json
{ "name": "我的应用", "id": "com.example.app", "build": 1, "appearance": "system", "theme": "theme.json" }
```

- 若 `appearance` 被锁定为 `"light"` 或 `"dark"`，运行时的 `setColorScheme(...)` 不会生效（RS-72 实测）；这是 Gallery 外观切换失效的首查项。
- 运行时 API（从 `nsh` 导入）：

| API | 说明 |
|---|---|
| `setColorScheme("light" \| "dark" \| "system")` | 切换应用外观；`"system"` 跟随系统 `prefers-color-scheme` |
| `colorScheme()` | 响应式读取当前实际外观，返回 `"light"` 或 `"dark"`；用于需要条件着色/传给 shader `appearance` uniform 的地方 |

- Gallery 中的切换：`preview/App.tsx` 顶部「外观」区有「系统 / 浅色 / 深色」三个按钮（`accessibilityLabel` 为 `外观：系统/浅色/深色`），调用 `setColorScheme(key)`；下方状态文案 `外观状态 · 浅色 / 选择 浅色` 同时反映实际 `colorScheme()` 与用户选择；`preview/App.test.tsx` 断言了浅色/深色/系统 + `app.setColorScheme` 的行为。
- shader 跟随：`GlassSurface` 与 `GlassButton` 传 `appearance: colorScheme() === "light" ? 1 : 0`；亮色减弱天光/斜向带、加深投影；暗色保持原值（`docs/material.md §4`）。

## 6. 缺 token 的风险与排查

- **`nsh check` 校验**：NSH 0.11 会按应用 `theme.json` 校验 `token()` 引用的 token 名；缺 token 时检查/构建会报错（先合并 `theme.tokens.json` 再看其它错误）。`token()` 需要在组件/响应式上下文中调用。
- **只合并一套**：`light` 有、`dark` 缺（或反之）时，静态检查可能不逐项报错，但切换外观后相关颜色拿不到值：可能表现为玻璃发灰/透明、文字与背景撞色、焦点环消失、控件对比度骤降。
- **运行时绕过检查**：即使绕过 check 直接打包，缺失 token 会让对应 `glass*()` 返回无效颜色，shader `tint` / `boxShadow` / `textShadow` 拼接失效；不要依赖运行时静默回退。
- **排查顺序**：
  1. `jq` 数宿主 `theme.json` 的 `glass-*` 数量（light/dark 各 61）；与 `theme.tokens.json` 对比缺哪些：
     ```bash
     jq -r '.cssVars.dark | keys[] | select(startswith("glass-"))' your/theme.json | sort > /tmp/have.txt
     jq -r '.cssVars.dark | keys[]' theme.tokens.json | sort > /tmp/need.txt
     comm -13 /tmp/have.txt /tmp/need.txt
     ```
  2. 跑 `python3 scripts/verify-tokens.py`（仓库内）确认库侧没有漂移；
  3. `nsh check` 的报错行列会指出未定义的 token 名；补到 light/dark 后再跑；
  4. 切换浅色与深色各看一遍（只测暗色是常见遗漏）；用 `scripts/verify-contrast.py` 核对新配色对比度。

## 7. 已知问题（验证脚本实测，阶段 3a 未改 `src/`/`theme.json`）

以下由 `python3 scripts/verify-contrast.py` 的 token 级近似（底色按 `background` + 半透明 token 逐层合成，未含真实底图像素）发现，记录在 `docs/verification/contrast-*.md`：

| 问题 | 实测比值 | 阈值 | 影响 |
|---|---|---|---|
| `glass-text-faint` on popup / card tint / fallback（亮） | 3.10–3.14 | 4.5 | Gallery 中 10.5–11px 弱化标签/备注（如卡片 note、页尾说明）可能低于 AA |
| `glass-text-faint` on popup / card tint / fallback（暗） | 3.63–3.64 | 4.5 | 同上 |
| `glass-switch-off` vs card tint（亮/暗） | 1.39 / 1.48 | 3.0（UI 组件） | 关态轨道与背景区分弱 |
| `glass-knob` on `glass-switch-off`（亮） | 1.50 | 3.0（UI 组件） | 亮色关态旋钮（白）与浅灰轨道对比低；实际 shader 有边缘高光但 token 级不足 |

建议方向（供总控决策，未在 3a 执行）：`glass-text-faint` 提高 alpha 或用于 ≥14px；关态轨道/旋钮增深或加强阴影/hair 边，并复跑 `verify-contrast.py` 与实际截图。

另：`GlassSwitch` 真实点击命中缺陷（点击旋钮不生效）见 `docs/api.md` §4 与 `docs/verification/cdp-20261226T122624Z/cdp-report.md`。
