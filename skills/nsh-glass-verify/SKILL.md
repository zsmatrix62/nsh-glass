---
name: nsh-glass-verify
description: 验证 nsh-glass 组件库或接入了 nsh-glass 的第三方应用——运行 nsh check/test、打包产物校验、无头 Chrome/CDP 真帧截图与交互检查、像素对比基线、WCAG 对比度、token 漂移校验与性能记录，并正确解读无头 SwiftShader 数据的边界。Use when validating nsh-glass changes, checking a third-party app that imports nsh-glass, reviewing glass UI regressions, or reporting verification evidence.
---

# 验证 nsh-glass

验证分三层：**静态/行为（nsh 官方）→ 材质与视觉（脚本）→ 真机（人工，不能用无头替代）**。所有脚本从 nsh-glass 仓库根运行，默认失败非零退出，输出写入 `docs/verification/`。

## 0. 环境

```bash
export PATH="$HOME/.local/bin:$PATH"
cd /path/to/nsh-glass      # 仓库根；测试必须在 preview/ 下
nsh --version              # >= 0.11
which google-chrome || ls /usr/bin/google-chrome
node --version             # >= 22（内置 WebSocket，无需 puppeteer/playwright）
python3 --version          # 标准库即可，无需 PIL/numpy
```

## 1. 官方检查（必需，任何改动后都跑）

```bash
nsh check preview           # 类型/打包检查；退出码 0 且 0 错误
nsh test preview            # 行为断言：6 tests passed, 0 failed（App + LibraryFixture）
nsh test preview --trace    # 可选：观测 commit/mount 操作数（perf 行在 stderr，步骤在 stdout）
```

- `nsh check` 0 错误证明库导入、token 名与预览应用一致；`nsh test preview` 覆盖 Gallery 渲染、三表面/亮暗切换、Dialog、GlassSwitch 旋钮/中心/标签/两侧轨道真实点击与 ≥44pt 命中、GlassButton 单一 testID/长标签自适应、GlassTabs/Switch 受控外部重置与 disabled、无 shader 降级亮→暗→亮响应式。
- 在**第三方应用**中：先 `nsh add --path ../nsh-glass`（相对路径，避免绝对路径写进 lock；或发布后 `nsh add github:zsmatrix62/nsh-glass`）并合并 `theme.tokens.json` 到应用自带 `theme.json`（core 22 必需，建议 58 全量），设 `"appearance": "system"`，再在应用根运行 `nsh check` / `nsh test`。`nsh check` 与 `nsh package --target web` 都不校验 `glass-*` token 完整性（缺失时均 exit 0、无警告）；运行时 `read()` 每缺失 token warn 一次 `[nsh-glass] missing theme token ...` 并按亮/暗安全回退；硬校验靠启动/CI 调 `assertGlassTokens()`（默认 core 22，`true` 全量 58）或 jq 对比 `theme.tokens.json`。

## 2. 打包与部署脚本

```bash
bash scripts/build-preview.sh     # 输出 .nsh/out/web/NSH Glass，注入 favicon，校验非空；退出码 0
bash scripts/deploy-preview.sh    # 默认 DRY-RUN，只打印目标不写文件；退出码 0
bash scripts/deploy-preview.sh --confirm   # 才会 rsync 到 /home/kyle/prototypes/nsh-glass/ 并 curl -sI 校验
```

- 只有任务明确允许部署且全部验证通过时才跑 `--confirm`；部署只允许写 `/home/kyle/prototypes/nsh-glass/`。本地复跑可用 `--url http://127.0.0.1:PORT/` 指向 `build-preview.sh` 产物静态服务。
- 验证部署产物：`grep 'rel="icon"' <app_dir>/index.html`；`curl -sI https://proto.eeerr.cc/nsh-glass/` 应为 200。

## 3. 材质 / 视觉验证脚本

```bash
python3 scripts/verify-tokens.py
node scripts/verify-cdp.mjs [--url https://proto.eeerr.cc/nsh-glass/] [--viewports 1280x900,390x844]
python3 scripts/verify-pixels.py [--run docs/verification/cdp-<ts>] [--update-baseline]
python3 scripts/verify-contrast.py
node scripts/verify-perf.mjs [--url URL]
```

### 各脚本职责与退出码

| 脚本 | 输入 | 输出 | 失败条件（非零） |
|---|---|---|---|
| `verify-tokens.py` | `src/theme.ts`、`preview/theme.json`、`theme.tokens.json`、`src/` | `docs/verification/tokens-<ts>.json` | core 22 + example 36 = 58 数量/重复/交叠、死 token 残留、访问函数缺失、core 未被源码使用、light/dark 缺项或不成对、`theme.tokens.json` 漂移、`src/` raw hex |
| `verify-cdp.mjs` | URL（默认线上部署页；支持本地 serve `--url`） | `docs/verification/cdp-<ts>/`（37 张 PNG + `cdp-report.json/.md`） | console error / pageerror / HTTP>=400 / loadingFailed、横向溢出（scrollWidth vs innerWidth）、Switch 六点真实点击+键盘、Tooltip/HoverCard 悬停、Toast/页脚遮挡、Sheet/AlertDialog 玻璃 shader canvas、焦点环、无 WebGL 降级、交互或过程帧失败、页面未加载 |
| `verify-pixels.py` | 最新 `cdp-<ts>/` 与 `docs/verification/baseline/` | `docs/verification/pixels-<ts>.json/.md` | 确定性失败、亮暗/三表面差异过小、按压过程帧无变化、基线回归超阈值、缺少截图 |
| `verify-contrast.py` | `preview/theme.json` + `theme.tokens.json` | `docs/verification/contrast-<ts>.json/.md` | 138 对任一低于 4.5（正文/标签/按钮/强调/危险）或 3.0（UI 组件），或 token 不一致 |
| `verify-perf.mjs` | 当前源码 + 编译产物 + 线上/本地 URL | `docs/verification/perf-<ts>.json/.md` | 构建/trace/CDP 关键步骤失败 |

### CDP 脚本实际检查什么

- 亮/暗 × `hybrid/liquid/frosted` × `1280×900` 与 `390×844` 共 12 张截图；同状态重复截图 2×2 张（确定性）；GlassButton 悬停→按住→松开 5 张过程帧；Toast/页脚、Tooltip/HoverCard、Sheet/AlertDialog、焦点环、无 WebGL 降级等截图共 37 张。
- 每次切换后检查可见状态文案（如 `外观状态 · 浅色 / 选择 浅色`、`表面 · 磨砂`）；表面对比度/亮暗切换/外观切换都由真实 Input 事件驱动。
- 交互：`GlassTabs`、`GlassSwitch`（旋钮开/关位、中心、文字标签、左右轨道六种点击 + Space/Enter + 命中区 ≥44pt + 隔空投送旋钮）、`GlassButtonGroup`、`GlassButton` 计数、底图切换、Dialog 打开与 Esc 关闭。
- 浮层/反馈：Tooltip 悬停出现「保存到本地草稿（⌘S）」、HoverCard 悬停出现「Ada Lovelace」面板（亮/暗截图）；Toast 在底栏上方且 elementFromPoint 命中文本、页脚在最大滚动处完整可见（桌面/移动 × 亮/暗）；Sheet/AlertDialog 打开时存在新增 shader canvas（玻璃 popup 材质）并支持 Esc 关闭。
- 焦点/降级：Tab 遍历检查焦点环 `outlineStyle=solid`、`outlineWidth>=2` 且亮/暗 token 颜色正确；`?nowebgl=1` 屏蔽 WebGL 后验证 GlassSurface/GlassButton 背景由亮 token 切到暗 token 再切回亮。
- 阶段 3h 起以上全部 PASS（167/167 检查，退出码 0）；含 GButton 浅→深→浅、页脚 36 组合像素对比与逐条外观字色断言（`expectedColor`/`colorOk`）、20 组合全页可见文字运行期对比、底图栏收起/展开与真实点击点、亮/暗焦点扫描、按 overflow 裁剪后 4 组合命中区审计（桌面/移动 × 亮/暗）与 24 个真实点击断言；不要用脚本参数掩盖新回归。`verify-cdp.mjs` 支持 `VERIFY_CDP_ONLY_NEW=1` / `VERIFY_CDP_SKIP_*` 仅用于调试分段，最终验收必须无跳过跑全量。

### 像素脚本阈值（固定）

- 确定性：max 通道差 ≤ 2 且 >8 的像素占比 ≤ 0.05%。
- 亮/暗差异：mean ≥ 2.0 且 >8 占比 ≥ 5%（证明外观切换真实改变画面）。
- 三表面两两差异：mean ≥ 0.15 且 >8 占比 ≥ 1%（证明三表面可辨）。
- 按压过程帧（裁到按钮区域）：按住 mean ≥ 0.5 / >8 ≥ 3%；松开回弹中 mean ≥ 0.3 / >8 ≥ 1%；早期帧 max ≥ 10 且 >2 ≥ 1%；松开 ~385ms 基本回弹 mean ≤ 2。
- 基线：`docs/verification/baseline/` 8 张（亮/暗 × 三表面 × 桌面 + 移动 hybrid）；回归 mean ≤ 1.0 且 >8 ≤ 0.5%。更新基线用 `--update-baseline`（明确动作，不要脚本自动覆盖）。

### 对比度脚本口径

- 138 对，阈值保持 4.5（正文/标签/按钮/强调/危险）/3.0（UI/焦点），不放宽。除了以 `preview/theme.json` 的 `background` 作基底的 token 级 alpha 合成，还按 `src/surface.tsx` 的 `GLASS` 内部公式（`calm`/`held`/tint/饱和度/亮色亮度下限/暗色亮度上限 + 最坏受光增量）在亮底图与暗底图极值上合成 hybrid/liquid/frosted 三表面与 primary/ghost 按钮。
- 阶段 3g/3h 记录：修正 tint 0–255→0–1 归一化 bug 并同步 floor（hybrid 0.44 / liquid 0.43 / frosted 0.48）后 token/公式级 138/138 通过；并须以 `verify-cdp.mjs` 运行期实际采样为准（页脚 36 组合最低 17.13 且 36/36 字色对应外观、20 组合可见文字最低 4.61、GButton 7 按钮最低 **5.56**），不要把 token 级数字宣称为所有实际渲染像素结论。改 shader 光学或 token 时必须同步 `scripts/verify-contrast.py` 的 `shader_surface_bg()`，保持阈值诚实；报告要如实列出失败项，不要改阈值掩盖。

### 性能脚本口径

- 记录产物原始/gzip 体积、`nsh test preview --trace` 首帧与各交互步骤 ops/µs/mount items（含表面/底图/外观切换）、CDP 资源耗时/近似可交互时间/粗略 rAF、机器 loadavg。
- **不能只信无头数据**：无头 Chrome 走 SwiftShader 软件渲染（记录中的 WebGL 渲染器会写明），共享机器 loadavg 高；rAF 中位数可能是 16.7ms 但 p90 可达 200ms+，不能推断真机 60fps 或“手感流畅”。真机验收必须用 `NSH_FPS=1 nsh run preview/App.tsx --fps` 与录屏/人工体验，同机复跑对比，不跨机比较。
- `nsh test --trace` 数字每轮波动（毫秒级），只用于发现数量级回退（如表面切换 ops 从 ~29 暴涨、初始 commit 大增），不要卡死绝对值。

## 4. 如何看记录

- `docs/verification/` 按时间戳保存每次真实运行；先看同名 `.md` 摘要，需要原始数据再看 `.json`；截图在 `cdp-<ts>/`。
- CDP 报告看：结论 PASS/FAIL、错误/404 列表、溢出表（`docScrollWidth == innerWidth`）、交互检查、截图清单与过程帧阶段。
- 验证新改动不要把旧时间戳记录混为本次结果：重跑生成新记录，必要时清理过时文件。
- 验证脚本自身改动后应复跑并确认输出字段/退出码与脚本注释一致。

## 5. 无头环境不能验证 / 只能记录为限制的项

- 真机 GPU 连续动画帧率、按压/回弹手感（需真机 `--fps` 与人工）。
- 无 shader 真机降级观感（无头始终走 SwiftShader shader 路径；Linux/GPUI 不绘制 `backdropFilter` 时的可读性需真机）。
- 系统级 `reduceMotion` / OS 深色模式切换路径（脚本只做显式外观按钮与模块级 `setColorScheme`；无 shader 降级已用模块 stub 与 `?nowebgl=1` 覆盖亮/暗切换，但真实无 shader GPU/Linux 不绘制 `backdropFilter` 的观感仍待真机复核）。
- 第三方应用在自己的 `theme.json` 缺 token 时的运行时表现（可用临时应用在 `/tmp` 实验，勿改仓库）。
- 不同 DPI/字体/真实触摸设备与 Safari/Firefox。
- `nsh/base` `ResizablePanelGroup` 分隔条无 `hitSlop`，v0.1.0 命中审计列为唯一上游例外；Carousel 内部横向滚动容器被 Chrome 自动纳入 Tab 序，作为被动滚动区排除在交互焦点扫描外。

## 6. CI 化建议（目前未接入 CI，手动执行）

当前手动顺序：`nsh check preview` → `nsh test preview` → `scripts/verify-tokens.py` → `scripts/build-preview.sh` → `scripts/verify-cdp.mjs` → `scripts/verify-pixels.py` → `scripts/verify-contrast.py` → `scripts/verify-perf.mjs`（部署另由人工/发布流程执行，不带 `--confirm` 不进 CI）。

接入 GitHub Actions 时：
1. 安装 NSH >= 0.11 并加 `$HOME/.local/bin` 到 PATH；准备 Node 22+、Python 3、Chrome（或容器内 chromium）。
2. 缓存依赖/工具；每步保存退出码与 `docs/verification/` artifact。
3. 阶段 3g 后 `verify-cdp.mjs`、`verify-contrast.py`、`verify-tokens.py`、`verify-pixels.py` 均可作为硬卡点（全部退出 0）；基线更新走显式 PR（`--update-baseline`），不在 CI 自动更新。
4. 线上 URL 验证依赖外网与部署状态；CI 可用本地 `nsh package` + 静态 server，通过 `--url http://127.0.0.1:PORT` 指向。
5. 基线更新走显式 PR（`verify-pixels.py --update-baseline`），不在 CI 自动更新。

## 7. 汇报模板

- 命令 + 退出码 + 输出摘要（例如 `nsh check preview` → 0 错误；`nsh test preview` → 6 passed；各脚本 → 报告路径与 pass/fail 数）。
- 真实记录路径（`docs/verification/...`）；失败项单列「发现的问题」并给证据（文件/坐标/比值），附上限制说明（SwiftShader/未真机验证）。
