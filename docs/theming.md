# 主题与 token 契约

> 设计原则（亮/暗倾向、对比原则）以 [`design-language.md`](design-language.md) §4、§7 为准；实现侧读取函数见 [`api.md`](api.md) §6；验证记录见 [`verification.md`](verification.md)。

## 1. 主题来源与 22 + 36 = 58 契约

- 库内**没有任何 raw hex**：所有颜色通过 `token("<name>")` 读取宿主应用 `theme.json` 的 `cssVars.light` / `cssVars.dark`。`src/theme.ts` 暴露 **58** 个 `glass-*` token 与同名 `glass*()` 访问函数。
- 契约拆成两张表（`src/theme.ts`）：
  - **`GLASS_CORE_TOKENS`（22 项）**：库组件实际读取、宿主 `theme.json` 的 light/dark 都必须定义的 token；
  - **`GLASS_EXAMPLE_TOKENS`（36 项）**：Gallery 与自定义配方使用的示例 token；不导入 Gallery 的宿主可只合并 core 22 项，但建议全量合并 58 项获得一致观感；
  - `GLASS_ALL_TOKENS` = core + example（58）；兼容旧导出的 `GLASS_REQUIRED_TOKENS` 现在等于 `GLASS_CORE_TOKENS`（语义收窄为库核心必需）。
- 已删除 3 个从未被使用的死 token（属 0.1.0 阶段 3d 的 token 契约变更，未发布前调整，已在 CHANGELOG 记录）：`glass-danger-hair`、`glass-fill-disabled-strong`、`glass-fill-stronger`。
- 预览应用来源：`preview/theme.json`（亮/暗各 58 个 `glass-*` + 其它应用 token）。注意 `preview/theme.json` 另外还包含约 93 个非 `glass-*` 的 Gallery 宿主 token（其中约 30+ 个是平台遗留的行情/回测 token），它们不属于 58 token 契约；第三方只合并 `theme.tokens.json`（或只抽取 `glass-*`），不要照抄整份 `preview/theme.json`。
- 第三方合并来源：仓库根 `theme.tokens.json`（`cssVars.light` / `cssVars.dark`，各 58 项）。
- **宿主必须自带 `theme.json`**（`cssVars.light` / `cssVars.dark` 结构）并把 `theme.tokens.json` 的两套合并进去（至少 core 22 项；不要只合并一套）。
- 一致性由 `python3 scripts/verify-tokens.py` 保证：core 22 + example 36 = 58 且无重复/无死 token、每个 token 有访问函数、每个 core token 确实被库组件源码使用、`preview/theme.json` 与 `theme.tokens.json` 的 light/dark 恰好 58 项且值逐项相等、`src/` 注释外零 raw hex。
- 新增/修改 token 的顺序：改 `preview/theme.json`（light 与 dark 同时改）→ 同步 `theme.tokens.json` → 改 `src/theme.ts` 的 `GLASS_CORE_TOKENS`/`GLASS_EXAMPLE_TOKENS` 与 `glass*()` 访问函数 → 跑 `verify-tokens.py` 与 `verify-contrast.py`。
- **子路径导入**：`import { ... } from "nsh-glass/theme"` 已实测可用（与入口 `nsh-glass` 共用同一份 `src/theme.ts`）。
- **本地依赖相对路径**：本地开发用 `nsh add --path ../nsh-glass`（相对路径），避免绝对路径写进 `nsh.lock`。

## 2. 58 个 token 的分组与用途

完整 light/dark 数值见 `theme.tokens.json`（与 `preview/theme.json` 一致）；下表列分组、core/example 归属与用途。调用侧用对应 `glass*()` 函数读取。

| 分组 | Core（22） | Example（36，Gallery / 自定义配方） | 用途 |
|---|---|---|---|
| 文本（4） | `glass-text`, `glass-text-sub` | `glass-text-faint`, `glass-text-inverse` | 主文字；次级说明；弱化标签；反色文字 |
| 强调 / 按钮文字（4） | `glass-button-text`, `glass-button-text-ghost` | `glass-accent`, `glass-accent-ink` | GlassButton primary/ghost 文字；强调前景与强调填充上的文字 |
| 发丝线 / 边框（9） | `glass-hair` | `glass-hair-soft`, `glass-hair-faint`, `glass-hair-panel`, `glass-hair-thumb`, `glass-hair-strong`, `glass-hair-stronger`, `glass-hair-active`, `glass-hair-selected` | 通用 1px 边 / 分隔；弱分隔；极淡线；面板边；缩略图/滑块边；强边；更强边；激活边；选中边 |
| 填充 / 轨道（9） | — | `glass-fill`, `glass-fill-soft`, `glass-fill-strong`, `glass-fill-float`, `glass-fill-aside`, `glass-fill-active`, `glass-fill-disabled`, `glass-track`, `glass-track-strong` | 弱填充/芯片；更弱填充；控件填充；浮起元素；侧栏/内嵌；激活态；禁用态；轨道；强轨道 |
| 旋钮（3） | — | `glass-knob`, `glass-knob-muted`, `glass-knob-faint` | 官方 Slider/Switch 旋钮亮部；弱化旋钮；更弱旋钮 |
| 玻璃 tint（8） | `glass-tint-card`, `glass-tint-popup`, `glass-tint-chip`, `glass-tint-button`, `glass-tint-button-ghost`, `glass-tint-tabs`, `glass-tint-lens`, `glass-tint-knob` | — | `GlassSurface` card/popup/chip 默认 tint；GlassButton primary/ghost tint；GlassTabs 外轨/选中片 tint；GlassSwitch 旋钮 tint（shader tint uniform） |
| 浮层 / 遮罩（5） | — | `glass-popup`, `glass-popup-soft`, `glass-sheet`, `glass-scrim`, `glass-scrim-soft` | 浮层实底；轻浮层；Sheet 底；遮罩；轻遮罩 |
| 危险 / 完成态（4） | — | `glass-danger`, `glass-danger-tint`, `glass-chip-done`, `glass-chip-done-hair` | 危险文字/图标；危险浅填充；完成态芯片填充/边 |
| 焦点 / 阴影（5） | `glass-focus-ring`, `glass-shadow-card`, `glass-shadow-button`, `glass-text-shadow` | `glass-text-shadow-strong` | 键盘焦点环；卡片/按钮外投影；文字阴影（弱/强） |
| 开关（4） | `glass-switch-on`, `glass-switch-on-hair`, `glass-switch-off`, `glass-switch-off-hair` | — | 开关开/关态轨道与边 |
| 降级 / Toast（3） | `glass-fallback-bg` | `glass-toast`, `glass-toast-hair` | 无 shader 降级静态毛玻璃底；Toast 底色/边 |

关键 token 现行值（节选，全部值见 `theme.tokens.json`）：

| Token | light | dark | 说明 |
|---|---|---|---|
| `glass-text` | `#0e141f` | `#f3f7ff` | 冷调深墨 / 冷白 |
| `glass-text-sub` | `rgba(14,20,31,0.88)` | `rgba(214,226,255,0.88)` | 次级说明（暗色提高至 AA） |
| `glass-text-faint` | `rgba(14,20,31,0.82)` | `rgba(214,226,255,0.90)` | 弱化标签（暗色 FAINT 已提升到 ≥4.5） |
| `glass-accent` | `#0a2868` | `#dcebff` | 强调前景（亮色加深） |
| `glass-danger` | `#6b081a` | `#ffc3cc` | 危险文字（亮色加深、暗色提亮） |
| `glass-tint-card` | `rgba(246,249,255,0.52)` | `rgba(10,16,30,0.34)` | 卡片玻璃 tint（亮色配合 shader 亮度下限，仍是玻璃） |
| `glass-tint-popup` | `rgba(246,249,255,0.68)` | `rgba(10,16,30,0.44)` | 浮层 tint |
| `glass-tint-button` | `rgba(255,255,255,0.52)` | `rgba(255,255,255,0.13)` | 按钮 tint（暗色由 shader 亮度上限保证白字对比） |
| `glass-switch-off` | `rgba(20,26,36,0.62)` | `rgba(176,192,224,0.46)` | 关态轨道（亮/暗均与卡片底 ≥3:1，亮色旋钮 ≥3:1） |
| `glass-fallback-bg` | `rgba(246,249,255,0.78)` | `rgba(10,16,30,0.74)` | 无 shader 降级底色（亮色由 0.88 降至 0.78，避免近白卡仍可读） |
| `glass-focus-ring` | `#0e141f` | `#ffffff` | 亮色深墨焦点环 / 暗色亮环 |

## 3. light / dark 成对规则

1. **一个 `glass-*` 必须同时有 `light` 与 `dark`**；`verify-tokens.py` 检查 `preview/theme.json` 与 `theme.tokens.json` 中是否单边缺失或值漂移。
2. **取值原则**（规范见 `design-language.md §4`）：
   - 暗色：冷黑半透明压底（tint 深色）、冷白文字、白/冷白细边；保持暗色观感。暗色下 shader 会在亮底图上施加表面亮度上限（`ceilL = 0.10`，在受光之后；阶段 3g 在边缘光学之后对 `depth > 8` 内容区再施加一次，保留最外 8px 亮核/棱线）以保证白字/标签 AA；暗底图下大多数像素低于上限，既有暗色材质方向不变。
   - 亮色：冷调深墨文字、冷白半透明 tint、深墨细边与阴影（不用白描边/纯白环）；`liquid` 仍只吃 `tint.a * (1 - 0.72*liquid)` 权重，配合 shader 的**亮色表面亮度下限**（阶段 3g 实测后为 hybrid 0.44 / liquid 0.43 / frosted +0.04）确保暗底图上深墨文字仍可读，同时保留折射与色散，不退化成白卡。
   - 按钮对比：亮/暗 primary/ghost 在 hybrid/liquid/frosted × 极光/森林/雪峰底图上均 ≥4.5；暗色不以 `textShadow` 充数，由表面亮度上限 + 文字 token 共同保证。
3. **类型**：`glass-*` token 都是具体颜色字符串（`#rgb`、`#rrggbb`、`#rrggbbaa` 或 `rgba(...)`），不要用 `var()` / `color-mix()`：它们会被 `token()` 直接读取并作为颜色 uniform / 字符串拼接传给 shader 或 `boxShadow`/`textShadow`。其它非 `glass-*` 的应用 token 可继续用 `var()`。
4. **命名约定**：统一 `glass-` 前缀 + 语义（`glass-text-*`、`glass-hair-*`、`glass-fill-*`、`glass-tint-*`、`glass-switch-*`、`glass-shadow-*`）；语义位成对同义。
5. **版本化 / breaking 规则**：token **改名、删除或改变语义**属于破坏性变更，必须在 `CHANGELOG.md` 写明并在版本号上体现（0.1.0 未发布阶段已移除 3 个死 token 并收窄 `GLASS_REQUIRED_TOKENS` 语义，已在 CHANGELOG 记录）；只调整取值（仍为合法颜色）属于视觉/对比度修复，需同步 `theme.tokens.json`、`preview/theme.json`、验证记录与基线。新增 token 必须同时进 core 或 example 列表、访问函数、`theme.tokens.json` 与 `preview/theme.json`。
6. **切换不改变布局**：亮暗只换颜色 token 与 shader `appearance` uniform；禁止为亮/暗写不同尺寸/间距。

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
# jq（全量 58 项；只要 core 22 项时可先用 jq 过滤 GLASS_CORE_TOKENS）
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
jq '.cssVars.light | [keys[] | select(startswith("glass-"))] | length' theme.json   # 58（全量）或 22（仅 core）
jq '.cssVars.dark  | [keys[] | select(startswith("glass-"))] | length' theme.json   # 与 light 相同
```

若宿主应用没有 `cssVars.light/dark`，先初始化为空对象；不要只合并其中一套。

## 5. 外观：`appearance: system` + `setColorScheme` + `colorScheme()`

- 在应用 `nsh.json` 设置 `"appearance": "system"`：

```json
{ "name": "我的应用", "id": "com.example.app", "build": 1, "appearance": "system", "theme": "theme.json" }
```

- 若 `appearance` 被锁定为 `"light"` 或 `"dark"`，运行时 `setColorScheme(...)` 不会生效（RS-72 实测）；必须 `"appearance": "system"`。
- 运行时 API（从 `nsh` 导入）：

| API | 说明 |
|---|---|
| `setColorScheme("light" \| "dark" \| "system")` | 切换应用外观；`"system"` 跟随系统 `prefers-color-scheme` |
| `colorScheme()` | 响应式读取当前实际外观，返回 `"light"` 或 `"dark"` |
| `reduceMotion()` | 响应式读取系统减弱动效；本库所有弹簧入口遵守（全局来自 `nsh`，不由 `nsh-glass` 导出） |
| `shadersAvailable()` | 响应式读取平台是否可用 shader；false 时 GlassSurface/GlassButton 自动走静态毛玻璃降级 |

- Gallery 顶部「外观」区有「系统 / 浅色 / 深色」按钮（`accessibilityLabel` 为 `外观：系统/浅色/深色`）；`preview/App.test.tsx` 与 Library 测试覆盖了显式亮暗、系统跟随与无 shader 降级切换。
- shader 跟随：`GlassSurface` 与 `GlassButton` 传 `appearance: colorScheme() === "light" ? 1 : 0`；亮色有亮度下限、暗色有亮度上限，明暗切换同步更新；详见 `docs/material.md §4`。

### `glassMode` vs `GlassVariant` 区分

| 符号 | 取值 | 默认 | 作用 | 持久化 |
|---|---|---|---|---|
| `glassMode`（`Signal<GlassMode>`） | `hybrid` / `liquid` / `frosted` | `hybrid` | 全页玻璃**表面参数**（通透/混合/磨砂），影响 shader `surface` uniform | **不持久化**（刷新/重载回到 hybrid；宿主可自行存 Storage） |
| `GlassVariant`（prop `variant`） | `card` / `popup` / `chip` | `card` | 容器**形态变体**：默认 tint 与默认 renderScale | 随组件 props |

## 6. 失败模式、诊断与缺 token 排查

缺 token 时的实际行为（RS-84 在独立宿主 `/tmp/rs84-min`（`theme.json` 仅 background/foreground）与 `/tmp/rs84-core`（仅 core 22）实测）：

1. **`nsh check` 不拦截**：缺失 token 时仍 **exit 0、无错误、无警告**。`src/theme.ts` 的 `read()` 使用 `token(name as never)` 有意绕过类型屏障，因此 `nsh check` 只验证应用自身通过类型检查，**不校验 `glass-*` token 完整性**；不要用它判断 token 是否齐全。
2. **`nsh package` 静默成功**：`nsh package --target web` 同样 **exit 0，且无任何 token 相关警告**；打包成功不代表主题完整。
3. **运行时 warn once + 安全回退**：`read()` 对每个缺失 token 打印一次 `console.warn('[nsh-glass] missing theme token "<name>"; using safe fallback <color>. ...')`，并返回按 `colorScheme()` 选择的亮/暗**安全回退颜色**（文字/边/tint/开关/危险色等分别兜底；不会返回空值，也不会把空值拼进 shader uniform 或 `boxShadow` 导致整块玻璃消失/变黑）；但回退色不等于设计值，生产环境仍应补齐 token。
4. **硬失败只来自 `assertGlassTokens()`**：缺失时打印缺失名单并 `throw`；默认检查 `GLASS_CORE_TOKENS`（22 项），`assertGlassTokens(true)` 检查全量 58 项（RS-84 实测 22/58 项名单正确）。这是唯一会硬失败的自检入口。

仅合并 core 22 项的宿主可正常通过 `nsh check` / `nsh test` 且零警告（RS-84 `/tmp/rs84-core` 实测）。

宿主/CI 自检：

```ts
import { assertGlassTokens } from "nsh-glass";
assertGlassTokens();        // 只查 GLASS_CORE_TOKENS（22）；缺失时 console.warn 并 throw
assertGlassTokens(true);    // 连 GLASS_EXAMPLE_TOKENS 一起查（58）
```

排查顺序：

1. `jq` 数宿主 `theme.json` 的 `glass-*` 数量（light/dark 各 58 或至少 22）；与 `theme.tokens.json` 对比缺哪些：
   ```bash
   jq -r '.cssVars.dark | keys[] | select(startswith("glass-"))' your/theme.json | sort > /tmp/have.txt
   jq -r '.cssVars.dark | keys[]' theme.tokens.json | sort > /tmp/need.txt
   comm -13 /tmp/have.txt /tmp/need.txt
   ```
2. 跑 `python3 scripts/verify-tokens.py`（仓库内）确认库侧没有漂移；
3. `nsh check` 不会指出缺失的 glass token；用上面的 `jq`/脚本对比 `theme.tokens.json`、在启动/CI 调用 `assertGlassTokens()`，并在浏览器 console 监听 `[nsh-glass] missing theme token` 警告；补到 light/dark 后再跑；
4. 切换浅色与深色各看一遍（只测暗色是常见遗漏）；用 `scripts/verify-contrast.py` 核对新配色对比度；
5. 在宿主启动时调用 `assertGlassTokens()` 或监听 console 的 `[nsh-glass] missing theme token` 警告。

## 7. 对比度验证口径与修复结论

`scripts/verify-contrast.py`（**138 对，阈值不放宽**：正文/标签/强调/危险 4.5，UI/焦点 3.0）是 token/公式级估算，包含两部分：

1. token 级配对：以 `preview/theme.json` 的 `background` 为底，按 alpha 逐层合成 popup / sheet / toast / card tint / fallback / tabs / button / switch / chip 等；
2. 合成表面配对：按 `src/surface.tsx` 的 `GLASS` 内部公式（`calm`/`held`/tint/饱和度/亮色亮度下限/暗色亮度上限 + 暗色最坏受光增量）在**亮底图与暗底图极值**上分别合成 `hybrid`/`liquid`/`frosted` 三表面与 primary/ghost 按钮，检查 `glass-text`、`-sub`、`-faint`、`accent`、`danger` 与按钮文字。

结果：阶段 3g 修正 tint 0–255/0–1 混用 bug 并同步 floor 后 **138/138 通过，0 项未达 AA**（阶段 3h 刷新记录 `contrast-20261226T184610Z`）。真实渲染对比由 `verify-cdp.mjs` 截图像素采样独立验证：页脚 36 组合最低 17.13（逐条校验外观字色）、全页 20 组合非禁用可见文字最低 4.61、GButton 7 按钮亮→暗→亮最低 **5.56**；覆盖边界见 `docs/verification.md`。请在改动 shader 光学或 token 时同步更新 `shader_surface_bg()` 并保持阈值诚实。

已知限制（非本轮阻塞）：仍存在亮色 `liquid` 顶边高光偏亮的主观调优、亮色 GlassButton 偏乳白胶囊的观感增强、同屏 shader 层数/双阴影低端 GPU 性能观察、真机 GPU 帧率/触摸/其它浏览器验证，延后到 0.2（见 CHANGELOG Known limitations）。
