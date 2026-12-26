# nsh-glass · NSH 光感玻璃组件库

NSH 平台专属的**液态玻璃（Liquid Glass）**材质与组件库：以共享 WGSL 实现真实折射、逐通道色散棱线、环境取色边缘光、顶部冷色天光、指针追光与弹簧形变，提供 `GlassSurface` 与一组玻璃控件，以及亮 / 暗两套完整主题 token。

- 交付版本：`0.1.0`（MIT）
- 定位：可被第三方 NSH 应用直接导入的 TSX nshm 组件库（独立仓库，不并入 redshift-x / redshift-z）
- 官方 `nsh/base` 组件继续作为按钮、输入、浮层、表格等行为与语义底座；本库只提供材质、玻璃控件与动效层
- 设计语言规范 SSOT：[`docs/design-language.md`](docs/design-language.md)

## 预览

在线 Gallery（WASM 构建，亮/暗 × 三种表面可切换）：<https://proto.eeerr.cc/nsh-glass/>

| 亮色（hybrid） | 暗色（hybrid） |
|---|---|
| ![亮色 Gallery](docs/assets/glass-light.png) | ![暗色 Gallery](docs/assets/glass-dark.png) |

## 环境要求

- NSH CLI **>= 0.11**（`nsh` 在 `$HOME/.local/bin`，非登录 shell 请先 `export PATH="$HOME/.local/bin:$PATH"`）
- 验证脚本另需：`/usr/bin/google-chrome`（或 `google-chrome`）、Node.js >= 22（内置 WebSocket）、Python 3（仅标准库）
- 不需要安装 Puppeteer / Playwright / PIL

## 第三方接入（三步）

> 阶段 4 发布 tag `v0.1.0` 后可用 GitHub 源；本地开发 / 预览请用 `nsh add --path ../nsh-glass`。以下在你的**应用仓库根目录**执行。
>
> 说明：`nsh add github:` 会拉取仓库归档，其中包含 `docs/verification/` 下的验证截图等历史记录（验证记录约 29MB，仓库工作区约 50MB+ 量级）；只使用组件库时这是额外下载体积。

1. 添加依赖：

```bash
# 发布后
nsh add github:zsmatrix62/nsh-glass
# 本地仓库开发（用相对路径，避免绝对路径写进 nsh.lock；按你的目录调整）
nsh add --path ../nsh-glass
```

2. 合并主题 token：宿主必须有自己的 `theme.json`（`cssVars.light` / `cssVars.dark` 结构），把 `theme.tokens.json` 里的两套合并进去。文件包含 **58** 个 `glass-*` token（亮/暗成对）：库组件直接使用的 22 项 `GLASS_CORE_TOKENS`，以及 Gallery / 自定义配方使用的 36 项 `GLASS_EXAMPLE_TOKENS`。宿主至少补齐 core 22 项，建议全量合并 58 项以获得 Gallery 同款配色。

```bash
# 有 jq 时（保留你原有的其它 token）
jq --slurpfile glass theme.tokens.json \
  '.cssVars.light += $glass[0].cssVars.light | .cssVars.dark += $glass[0].cssVars.dark' \
  theme.json > theme.json.tmp && mv theme.json.tmp theme.json
```

```python
# 或用 Python 标准库
import json
theme = json.load(open("theme.json"))
glass = json.load(open("theme.tokens.json"))
for mode in ("light", "dark"):
    theme["cssVars"][mode].update(glass["cssVars"][mode])
json.dump(theme, open("theme.json", "w"), ensure_ascii=False, indent=2)
```

3. 在你的 `nsh.json` 中设置 `"appearance": "system"`（允许运行时 `setColorScheme` 跟随/切换亮暗）：

```json
{ "appearance": "system", "theme": "theme.json" }
```

注意：`nsh check` **不校验 glass token 完整性**（缺 token 时仍 exit 0 且无警告），因此 `nsh check` 成功不能证明 token 已合并齐全；请在宿主启动/CI 调用 `assertGlassTokens()`（或 `assertGlassTokens(true)` 查全量 58 项），或用 `jq`/脚本把 `theme.json` 的 `glass-*` 与 `theme.tokens.json` 对比。`nsh-glass/theme` 子路径导入已实测可用（与 `nsh-glass` 共用同一份 `src/theme.ts`）。详细 token 契约、实际失败模式与缺 token 排查见 [`docs/theming.md`](docs/theming.md)。

> **v0.1.0 公共 API 范围**：仅 `GlassSurface` + 4 个控件（`GlassButton` / `GlassTabs` / `GlassSwitch` / `GlassButtonGroup`）+ token 辅助（`glassMode` / `surfaceNum` / `glassTint` / `GLASS_CORE_TOKENS` / `GLASS_EXAMPLE_TOKENS` / `assertGlassTokens` / `glass*()`）。Gallery 中其余 42 个组件是官方 `nsh/base` 示例，不属于本库导出。`reduceMotion` 来自 `nsh` 全局，不由本库导出。

## 最小可运行示例

```tsx
// App.tsx
import { mount, setColorScheme, Text, View } from "nsh";
import { GlassButton, GlassSurface, glassText } from "nsh-glass";

function App() {
  return (
    <View style={{ flex: 1, padding: 24, gap: 16 }}>
      <GlassSurface variant="card" radius={24} style={{ padding: 20, gap: 12 }}>
        <Text style={{ fontSize: 18, fontWeight: "600", color: glassText() }}>液态玻璃</Text>
        <GlassButton label="确认操作" tone="primary" onPress={() => {}} />
      </GlassSurface>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <GlassButton label="浅色" tone="ghost" onPress={() => setColorScheme("light")} />
        <GlassButton label="深色" tone="ghost" onPress={() => setColorScheme("dark")} />
        <GlassButton label="跟随系统" tone="ghost" onPress={() => setColorScheme("system")} />
      </View>
    </View>
  );
}

mount(App);
```

> 颜色请始终通过 `nsh-glass` 的 `glass*()` token 访问器或 `token()` 读取，不要在业务代码里写 raw hex（库内已强制零 raw hex）。亮/暗切换时 shader 的 `appearance` uniform 与全部 token 自动跟随；切换不会改变布局尺寸。

## 公共 API 一览

从 `nsh-glass` 导入：

| 导出 | 类型 / 签名 | 说明 |
|---|---|---|
| `GlassSurface` | `(props: GlassSurfaceProps) => JSX.Element` | 任意尺寸的液态玻璃容器；默认 `variant="card"`、`radius=24`；`surface` 可覆盖全页表面；`renderScale` 首选性能旋钮；`allowBright` 仅供高亮发光件（如开关旋钮）跳过暗色亮度上限；无 shader 时静态毛玻璃降级 |
| `GlassButton` | `(props: GlassButtonProps) => JSX.Element` | 主/幽灵按钮（`tone: "primary" \| "ghost"`）；`minWidth` 176/148 + 内边距自适应、长标签不裁切；`onLayout` 实测宽高驱动 shader；悬停追光鼓胀、按住生长、松开回弹；`disabledStyle` + 禁用抑制动效；`renderScale=0.65` |
| `GlassTabs` | `(props: GlassTabsProps) => JSX.Element` | 分段控件，选中片为滑行通透镜片；**受控**（`value` 唯一状态源，外部重置即时同步）；`options` / `value` / `onChange(i)` / `disabled` |
| `GlassSwitch` | `(props: GlassSwitchProps) => JSX.Element` | 玻璃开关（`label` / `on` / `onChange(v)` / `disabled`）；**受控**；整块开关+标签行 `role=switch` 命中区 ≥44pt，点击旋钮/中心/标签/轨道与 Space/Enter 均切换 |
| `GlassButtonGroup` | `(props: GlassButtonGroupProps) => JSX.Element` | 一整块玻璃的一体化按钮组（`items: { label, onPress, disabled? }[]`），整块随指针鼓胀，项支持 `disabled` |
| `GlassMode` / `GlassVariant` | `"hybrid" \| "liquid" \| "frosted"` / `"card" \| "popup" \| "chip"` | 表面与变体类型 |
| `glassMode` | `Signal<GlassMode>`（默认 `"hybrid"`，不持久化） | 全页表面模式 signal，`glassMode.set("liquid")` 即切换全页；与 `GlassVariant`（容器形状/默认 tint）是两个维度 |
| `surfaceNum` | `(mode?: GlassMode) => number` | 表面模式到 shader uniform 数值（0/1/2） |
| `glassTint` | `(variant?: GlassVariant) => string` | 取某变体的默认玻璃 tint token |
| `GLASS_CORE_TOKENS` | 22 个 token 名的只读数组 | 库组件实际使用、宿主 `theme.json` 必须成对提供的核心 token |
| `GLASS_EXAMPLE_TOKENS` | 36 个 token 名的只读数组 | Gallery / 自定义配方使用的示例 token（可选合并） |
| `GLASS_ALL_TOKENS` / `GLASS_REQUIRED_TOKENS` | 58 项全量 / core 22 项别名 | 兼容旧导出：`GLASS_REQUIRED_TOKENS === GLASS_CORE_TOKENS` |
| `assertGlassTokens(all?)` | `(all?: boolean) => true` | 宿主应用启动/CI 自检；缺失时打印并抛错（`all=true` 连示例 token 一起查） |
| `glass*()` | 58 个访问函数 | 如 `glassText()`、`glassTextSub()`、`glassHair()`、`glassTintCard()` 等，全部返回当前亮/暗 token 值；缺 token 时一次性 `console.warn` + 安全回退 |
| `GlassSurfaceProps` 等 | TypeScript 类型 | 各组件 props 与 `GlassToken` 类型 |

从 `nsh-glass/theme` 可单独导入同一套主题层（`GlassMode`、`glassMode`、`surfaceNum`、`GLASS_REQUIRED_TOKENS`、`glassTint`、全部 `glass*()` 访问函数）。逐项 props 表、默认值、受控/非受控与可访问性见 [`docs/api.md`](docs/api.md)。

## 三种表面

| 表面 | `surface` 值 | 读感 | 推荐场景 |
|---|---|---|---|
| `hybrid` 混合 | `"hybrid"`（默认） | 有内容透出、有厚度，日常最稳 | 默认卡片、浮层、工具条 |
| `liquid` 通透 | `"liquid"` | 最像真实玻璃：折射与色散最明显、tint 权重最低（28%） | 主视觉卡片、主按钮、分段选中片、全屏面板 |
| `frosted` 磨砂 | `"frosted"` | 奶玻璃：背后压成低饱和奶色调，光始终来自正上方 | 阅读型文本面板、复杂底图、弱化背景干扰 |

- 全页通过 `glassMode.set("liquid")` 统一切换；单个实例用 `<GlassSurface surface="frosted">` 覆盖。
- 一页只用一种表面；同屏不要混用多种表面制造材质层级，层级靠 `variant` / `radius` / `tint` / 阴影表达。
- 参数与光学公式以 [`docs/design-language.md`](docs/design-language.md) §2–§3 为准；实现映射见 [`docs/material.md`](docs/material.md)。

## 亮 / 暗主题

- `preview/theme.json` 的 `cssVars.light` / `cssVars.dark` 定义完整亮暗两套 token；`theme.tokens.json` 抽出第三方需合并的 **58** 个 `glass-*` token（22 core + 36 example，与 `preview/theme.json` 值一致，由 `scripts/verify-tokens.py` 防漂移）。
- 应用 `nsh.json` 设 `"appearance": "system"`，运行时用 `setColorScheme("light" | "dark" | "system")`（从 `nsh` 导入）；`colorScheme()` 响应式读取当前外观。宿主 `nsh.json` 若锁死 `light`/`dark`，`setColorScheme()` 无效，必须改为 `"system"`。
- Gallery 顶部提供「外观：系统 / 浅色 / 深色」切换与可见状态文案；shader 通过 `appearance` uniform 在亮色下减弱天光叠加、加深投影并保证表面亮度下限；暗色下在亮底图上施加亮度上限，保证白字/标签 AA。暗色默认首屏的材质观感保持原有暗色方向（对比度修正带来必要文字/按钮变化）。
- **`glassMode` 默认 `hybrid` 且不持久化**；`GlassVariant` 是 `card`/`popup`/`chip` 的容器变体（默认 tint 与 renderScale），两者不要混淆。
- token 分组、命名、合并、实际失败模式（`nsh check`/`nsh package` 均静默成功、运行时 warn once + 亮/暗安全回退、`assertGlassTokens()` 硬失败）、版本化规则见 [`docs/theming.md`](docs/theming.md)。

## 无 shader 降级

- 通过 `shadersAvailable()` 分支：可用时走共享 WGSL `Shader`；不可用（平台无 shader / 编译失败）时降级为静态毛玻璃 `View`。用 `import { shadersAvailable } from "nsh"` 可在业务侧检测。
- **降级是静态毛玻璃，不是液态玻璃**：没有折射/色散/指针追光/悬停鼓胀/按压形变；只有 `backdropFilter: blur(20px)` + `glass-fallback-bg` 半透明底色 + `glass-hair` 细边 + `glass-shadow-card` 投影，无白描边/外发光。无 shader 只是兜底，不是默认观感，不得用毛玻璃冒充液态玻璃。
- 降级底色成对：亮 `rgba(246,249,255,0.78)`（较早期 0.88 降低不透明度避免近白卡）/ 暗 `rgba(10,16,30,0.74)`；亮→暗、暗→亮的降级样式现在在 JSX 内联响应式读取 token（修复旧版停留在亮色白卡的问题）。
- 验证方式：`nsh test preview` 用 `modules: { nsh: { shadersAvailable: false } }` 断言 `GlassSurface` 与 `GlassButton` 的亮→暗→亮背景跟随；`verify-cdp.mjs` 在 `?nowebgl=1` 下屏蔽 WebGL 用真实浏览器复测。
- 限制：降级态只在无头/模块替换下验证，尚未在真实无 shader GPU（Linux/GPUI 不绘制 `backdropFilter`）上逐像素验收；见 [`docs/material.md`](docs/material.md) §5 与 [`docs/verification.md`](docs/verification.md)。

## `reduceMotion`

- 所有弹簧入口先判 `reduceMotion()`（来自 `nsh` 全局，不由本库导出）：为真时用 `.set(target)` 直接落位，指针/悬停/按压事件直接返回，不启动弹簧。
- `GlassSwitch` 跳过 1.55× 镜片鼓胀与 140ms 定时，并清理已挂起 timer；`GlassTabs` 选中片直接跳到目标位置；`GlassButton` 按压不再瞬时鼓胀；轮播/Toast 等 Gallery 内定时器也有 `cleanup`。
- 玻璃的静态光学（受光、折射、边缘光、阴影）全部保留，只去掉时间维度。

## 目录结构

```text
nsh-glass/
├── nsh.json                # TSX nshm 包元数据 + exports（nsh-glass / nsh-glass/theme）
├── theme.tokens.json       # 第三方合并用的 58 个 glass-* token（22 core + 36 example，light/dark）
├── README.md / LICENSE / CHANGELOG.md / AGENTS.md / llms.txt
├── docs/
│   ├── design-language.md  # 设计语言规范 SSOT
│   ├── material.md         # WGSL 实现与降级（维护者向）
│   ├── api.md              # 组件 props 与 theme 导出
│   ├── theming.md          # token 契约、合并、外观切换
│   ├── motion-and-performance.md
│   ├── verification.md     # 验证矩阵与命令
│   ├── verification/       # 真实运行记录、基线图
│   └── assets/             # README 截图
├── src/
│   ├── index.tsx           # 公共入口导出
│   ├── surface.tsx         # GlassSurface + WGSL + 静态降级
│   ├── controls.tsx        # GlassButton / GlassTabs / GlassSwitch / GlassButtonGroup
│   └── theme.ts            # 表面模式、58 个 token 访问函数、core/example 契约与 assertGlassTokens()
├── preview/                # 示例 Gallery 应用（依赖根库，nsh.lock 已提交）
│   ├── nsh.json / theme.json / App.tsx / App.test.tsx
│   ├── LibraryFixture.tsx / Library.test.tsx  # 受控/disabled/testID/长标签回归夹具
│   └── assets/             # 8 张实景底图
├── skills/
│   ├── nsh-glass/SKILL.md          # 第三方接入 / 使用技能
│   └── nsh-glass-verify/SKILL.md   # 验证技能
└── scripts/                # 打包、部署与验证管线
```

## 本地验证

```bash
export PATH="$HOME/.local/bin:$PATH"
cd /path/to/nsh-glass

# 必需：类型/打包检查与行为测试（测试必须在 preview/ 下）
nsh check preview                       # 0 错误
nsh test preview                        # 行为断言全通过

# 工程化与验证脚本（结果写入 docs/verification/）
bash scripts/build-preview.sh           # 打包 web 产物 + 注入 favicon + 校验非空
python3 scripts/verify-tokens.py        # 22 core + 36 example = 58 与 preview/theme.json、theme.tokens.json 一致；src/ 零 raw hex
node scripts/verify-cdp.mjs             # 无头 Chrome/CDP：亮暗×三表面×两视口截图、错误/404/溢出、Switch 六点命中+键盘、Tooltip/HoverCard、Toast/页脚、Sheet/AlertDialog、焦点环、无 WebGL 降级、按住过程帧
python3 scripts/verify-pixels.py        # 确定性 / 亮暗差异 / 三表面差异 / 按压过程帧 / 基线回归
python3 scripts/verify-contrast.py      # WCAG 对比度配对 138 项（token + 三表面极端底图合成；正文 4.5 / UI 3.0；运行期真实渲染另由 verify-cdp 采样）
node scripts/verify-perf.mjs            # 产物体积、--trace 操作数、CDP 加载与粗略 rAF（限定条件）
bash scripts/deploy-preview.sh          # 默认 dry-run；仅 --confirm 才写部署目录
```

脚本细节、阈值、退出码与本次实测记录见 [`docs/verification.md`](docs/verification.md) 与 [`scripts/README.md`](scripts/README.md)。最近一次真实记录在 [`docs/verification/`](docs/verification/)（带 UTC 时间戳）。

> 阶段 3h 修复后的验证矩阵与实测记录见 [`docs/verification.md`](docs/verification.md) 与 [`docs/verification/`](docs/verification/)；GButton 响应式主题、页脚对比与外观字色校验、底栏真实命中区、焦点环、对比度声明与安全回退色均已修复/更新，基线已按有意视觉变更显式更新。

## 文档与技能索引

| 文档 | 内容 |
|---|---|
| [`docs/design-language.md`](docs/design-language.md) | 设计语言规范 SSOT：材质哲学、三表面、光、token、动效、控件、可访问性、性能 |
| [`docs/material.md`](docs/material.md) | WGSL 实现说明：uniform 映射、边缘/色散、外观 uniform、降级、renderScale |
| [`docs/api.md`](docs/api.md) | 五个组件逐项 props 表、行为、受控/非受控、可访问性；theme 全部导出与示例 |
| [`docs/theming.md`](docs/theming.md) | 22 core + 36 example = 58 token 分组/用途、亮暗成对、合并方式、appearance/setColorScheme、失败模式与排查 |
| [`docs/motion-and-performance.md`](docs/motion-and-performance.md) | 弹簧参数、reduceMotion、frameRate、指针死区、`<Each>`、实测性能与局限 |
| [`docs/verification.md`](docs/verification.md) | 验证矩阵、脚本输入输出/退出码、CI 化建议、无头无法验证项 |
| [`AGENTS.md`](AGENTS.md) | 后续 coding agent 的仓库指南与红线 |
| [`llms.txt`](llms.txt) | 给大模型的精简索引 |
| [`skills/nsh-glass/SKILL.md`](skills/nsh-glass/SKILL.md) | 使用 / 接入本库的技能 |
| [`skills/nsh-glass-verify/SKILL.md`](skills/nsh-glass-verify/SKILL.md) | 验证本库与第三方应用的技能 |
| [`scripts/README.md`](scripts/README.md) | 脚本输入输出与最近运行结果 |

## License 与贡献

- License：[MIT](LICENSE)，`Copyright (c) 2026 zsmatrix62`。
- 贡献前请阅读 [`AGENTS.md`](AGENTS.md) 与 [`docs/design-language.md`](docs/design-language.md)。改动原则：只有液态玻璃、三表面保留、不做白描边、性能优化不得改变视觉、暗色不回归、亮暗 token 成对、库内零 raw hex；测试放在 `preview/` 下并通过 `nsh check preview` / `nsh test preview`；验证记录写入 `docs/verification/`。不要修改全局 git 配置，不要默认覆盖部署目录。
