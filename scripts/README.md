# scripts/ — 打包、部署与验证管线

全部脚本从**仓库根**运行，失败非零退出；验证结果写到 `docs/verification/`（带 UTC 时间戳）。不引入 puppeteer/playwright/PIL 重依赖：CDP 用 Node 24 内置 WebSocket，像素解码用 Python 标准库。

环境：`export PATH="$HOME/.local/bin:$PATH"`；`/usr/bin/google-chrome`（或 PATH 中 `google-chrome`）、Node >= 22、Python 3、NSH >= 0.11。

## 快速运行

```bash
export PATH="$HOME/.local/bin:$PATH"
cd /path/to/nsh-glass

nsh check preview                      # 类型/打包检查
nsh test preview                       # 6 个行为测试（App + LibraryFixture）
python3 scripts/verify-tokens.py       # 22 core + 36 example = 58 token 契约 + src 零 raw hex
python3 scripts/verify-contrast.py     # 138 对 WCAG 对比度（token + 三表面合成）
bash scripts/build-preview.sh          # 打包 .nsh/out/web/NSH Glass + favicon + 校验非空
node scripts/verify-cdp.mjs            # 线上/本地 URL：截图、交互、浮层、焦点、降级
python3 scripts/verify-pixels.py       # 像素统计/基线回归（读取最新 cdp-* 运行目录）
node scripts/verify-perf.mjs           # 体积 + --trace 操作数 + CDP 加载/粗略 rAF
bash scripts/deploy-preview.sh         # 默认 dry-run；--confirm 才写 /home/kyle/prototypes/nsh-glass/
```

## 各脚本（阶段 3d 最终实测）

### `scripts/build-preview.sh`

- 输入：`preview/`、根库、`nsh` CLI；可选 `--out DIR`（默认 `.nsh/out/web`，`.gitignore` 已忽略）。
- 动作：`nsh package preview --target web --out DIR` → 找到含 `index.html` 的产物目录 → 幂等注入 `<link rel="icon" href="data:,">` → 校验文件数 >=5 且总字节 >=100000。
- 输出：终端最后一行 `APP_DIR=...`；退出码 0 成功 / 1 失败。
- 最近运行：退出 0，`127 files, 18521417 bytes`，favicon 已注入。

### `scripts/deploy-preview.sh`

- 输入：`build-preview.sh` 产物（默认自动构建；`--skip-build` 复用 `.nsh/out/web`）；`--target`（默认 `/home/kyle/prototypes/nsh-glass/`）、`--url`（默认 `https://proto.eeerr.cc/nsh-glass/`）。
- 行为：默认 dry-run；`--confirm` 才 `rsync -a --delete`、校验后续 `index.html` 含 favicon、`curl -sI` 检查 HTTP 200/3xx。
- 最近运行：阶段 3h `--confirm` 退出 0，部署 `127 files / 18521417 bytes` 构建产物；`curl -sI https://proto.eeerr.cc/nsh-glass/` → **HTTP 200**。

### `scripts/verify-tokens.py`

- 输入：`src/theme.ts`、`preview/theme.json`、`theme.tokens.json`、`src/*.ts(x)`（去注释后扫 `#hex`）。
- 检查：`GLASS_CORE_TOKENS`=22、`GLASS_EXAMPLE_TOKENS`=36、合计 58 且无重复/交叠；3 个死 token（`glass-danger-hair`、`glass-fill-disabled-strong`、`glass-fill-stronger`）不得残留；每个 token 有 `glass*()` 访问函数；`read()` 只引用契约内 token；每个 core token 被库组件源码（或 `glassTint`）实际使用；`preview/theme.json` 与 `theme.tokens.json` light/dark 恰好 58 项且逐项相等；`src/` 零 raw hex。
- 输出：`docs/verification/tokens-<ts>.json`。
- 最近运行：退出 0，`core=22 example=36 total=58 preview_glass=58/58 tokens=58/58 raw_hex=0`（`tokens-20261226T184610Z.json`）。

### `scripts/verify-cdp.mjs`

- 输入：`--url`（默认线上 URL；可传本地 serve）、`--out-dir`、`--viewports`（默认 `1280x900,390x844`）、`--chrome`。
- 行为：启动 headless Chrome，原生 CDP 连接；采集：
  - 亮/暗 × `hybrid/liquid/frosted` × 两视口截图（12 张）与同状态重复截图（4 张，确定性）；
  - Toast/页脚遮挡检查（桌面/移动 × 亮/暗）：Toast 在底栏上方、`elementFromPoint` 命中 Toast 文本；页脚最大滚动完整可见；截图 `toast-*`（4）；
  - Tooltip/HoverCard 悬停（受控 open + pointerenter，亮/暗）：截图 `tooltip-*` / `hovercard-*`（4）；
  - Sheet/AlertDialog 打开时新增 shader canvas + Esc 关闭（亮/暗）：截图 `sheet-*` / `alert-*`（4）；
  - Switch 真实点击：旋钮（开/关位）、中心、文字标签、左/右轨道六点 + 隔空投送旋钮 + Space/Enter + 命中区 ≥44pt；GlassTabs/GlassButtonGroup/GlassButton 计数、底图切换、Dialog Esc；
  - Tab 键盘焦点环：检查 `outlineStyle=solid`、`outlineWidth>=2`（亮/暗），截图 `focus-ring-*`（2）；
  - 无 WebGL 降级：`?nowebgl=1` 屏蔽 HTMLCanvasElement/OffscreenCanvas 的 webgl2，验证 `GlassSurface`/`GlassButton` 背景亮→暗→亮，截图 `fallback-*`（2）；
  - GlassButton 悬停→按住→松开过程帧（5 张）；hover 基准前等待 2000ms 让 `hoverY 144/8.2` 弹簧完全回稳；松开首帧用 `Page.startScreencast` 抓取首帧，避免 SwiftShader 下 `captureScreenshot` 300–500ms 延迟导致弹簧已回弹；release-2 等待 500ms 后截图，保证回稳帧采样稳定（阈值不放宽）。
  - console error / pageerror / Log error / HTTP >=400 / loadingFailed，横向溢出检查。
- 阶段 3g 新增：GButton 浅→深→浅颜色与实际对比；页脚 36 组合元素隐藏后截图像素对比；全页 20 组合可见文字运行期对比；底图栏收起/展开 4 组合；亮/暗全页 Tab 焦点扫描（每侧 82 个交互停靠，忽略浏览器自动纳入的 Carousel 内部滚动容器）；命中区审计；报告 JSON 记录 `footerContrast`/`renderContrast`/`gbuttonTheme`/`backdropBar`/`focusStops`/`hitTargets`。
- 阶段 3h 新增：命中区审计按元素自身/祖先 `overflow: hidden/clip` 裁剪后的真实有效区计算（跳过滚动容器/根视口），覆盖桌面 1280×900 / 移动 390×844 × 亮/暗 4 组合（每组合 121 节点：120 通过 + 1 上游例外 + 0 剩余）；新增 24 个真实点击点断言（缩略图视觉矩形上下外扩区切换、收起/展开按钮上下边缘可点）；页脚循环用 `ensureAppearance()` 确认目标外观并逐条断言 computed color 与 `theme.tokens.json` 一致（`expectedColor`/`colorOk`，36/36 通过），并新增每视口 18 条页脚记录一致性检查。
- 输出：`cdp-<ts>/` 下 73 张 PNG（36 张截图 + 36 张 footer 裁切小图 + 1 张 `press-release-1` 过程帧）+ `cdp-report.json` / `.md`；退出码 0 全过（当前 167/167 检查）/ 1 有错误或失败。
- 最近运行：阶段 3h 线上运行退出 0，**167/167 PASS**，0 错误；记录 `docs/verification/cdp-20261226T184628Z/`。无头 WebGL 为 SwiftShader。

### `scripts/verify-pixels.py`

- 依赖：仅 Python 标准库 PNG 解码。
- 输入：`--run`（默认最新 `docs/verification/cdp-*`）、`--baseline`（默认 `docs/verification/baseline/`）、`--update-baseline`、`--out-prefix`。
- 检查（固定阈值，未放宽）：
  - 确定性：max 通道差 ≤ 2 且差 >8 像素占比 ≤ 0.05%；
  - 亮/暗差异：mean ≥ 2.0 且 >8 占比 ≥ 5%；
  - 三表面两两差异：mean ≥ 0.15 且 >8 占比 ≥ 1%；
  - 按压过程帧（裁到按钮区域，含 36px 阴影 pad）：按住 mean ≥ 0.5 / >8 ≥ 3%；松开瞬态 mean ≥ 0.3 / >8 ≥ 1%；早期帧 max ≥ 10 且 >2 ≥ 1%；松开 ~385ms 回到悬停态 mean ≤ 2 且 >8 ≤ 0.5%；
  - 基线：mean ≤ 1.0、>8 占比 ≤ 0.5%（8 张：亮/暗 × 三表面桌面 + 移动 hybrid）。
- 输出：`pixels-<ts>.json/.md`；`--update-baseline` 会写 `baseline/` 与 `baseline.json`（显式动作）。
- 最近运行：连续 2 次退出 0，**32/32 PASS**（`pixels-20261226T185611Z`、`pixels-20261226T185645Z`）；基线由线上运行 `cdp-20261226T184628Z` 显式更新（`pixels-20261226T185552Z`），基线回归 mean 0；按压过程帧全部通过（down-2 mean 0.7238、release-1 mean 0.7233、release-2 mean 0.0136 / gt8% 0.0 回稳）。

### `scripts/verify-contrast.py`

- 输入：`preview/theme.json`（`cssVars.light/dark`）与 `theme.tokens.json`（先校验两者一致）；`--out-prefix`。
- 方法：**138 对**，阈值保持 4.5（正文/标签/强调/危险/按钮）与 3.0（UI/焦点）：
  1. token 级：以 `background` 为底，按 alpha 逐层合成 popup/sheet/toast/tint/fallback/button/tabs/switch/chip；
  2. 合成表面：按 `src/surface.tsx` 的 `GLASS` 内部公式（calm/held/tint/饱和度/亮色亮度下限 0.44/0.43/0.48/暗色亮度上限 0.10 + 暗色最坏受光增量）在亮/暗底图极值上分别合成 hybrid/liquid/frosted 表面与 primary/ghost 按钮，检查正文/次级/弱化/强调/危险与按钮文字。阶段 3g 修正了 tint 0–255→0–1 的归一化 bug；这是 token/公式级估算，运行期真实像素对比由 `verify-cdp.mjs` 采样。
- 输出：`contrast-<ts>.json/.md`。
- 最近运行：退出 0，**138/138 通过，0 项未达 AA**（`contrast-20261226T184610Z`）；运行期采样见 `cdp-20261226T184628Z`（页脚最低 17.13、可见文字最低 4.61、GButton 最低 5.56）。

### `scripts/verify-perf.mjs`

- 输入：`--url`、`--app-dir`（默认 `.nsh/out/web`）、`--skip-build`、`--out-prefix`；默认自动执行 `build-preview.sh`。
- 采集：机器/loadavg；打包文件数/总字节/gzip 估算/主要文件；`nsh test preview --trace`（首帧/初始 commit/表面/底图/外观切换步骤 ops、µs、mount items、turn、event js）；CDP（Chrome 版本、SwiftShader 渲染器、导航与资源耗时、可交互近似耗时、模拟悬停/按压期间 rAF 分布）。
- 输出：`perf-<ts>.json/.md`，写清 SwiftShader + 共享机负载限制；退出码 0 采集成功 / 1 关键步骤失败。
- 最近运行：退出 0；产物 127 文件 18,521,417 bytes（gzip 估算 11.78 MB）；trace 62 步，首帧 total 14,798µs、初始 commit 4354 ops/~39.3ms；CDP 可交互 ~3,644ms，rAF mean 70.83ms（无头软件渲染，不作真机帧率结论）；记录 `perf-20261226T185724Z`。

## 记录与限制

- 实跑记录在 `docs/verification/`；说明与验证矩阵见 `docs/verification.md`。
- 阶段 3d 起 `verify-tokens.py` / `verify-contrast.py` / `verify-cdp.mjs` / `verify-pixels.py` / `verify-perf.mjs` 全部退出 0；不要通过放宽阈值或手改记录让失败变绿。
- 无头环境不能验证：真机 GPU 手感/帧率、无 shader 真机 GPU（降级已用模块替身与 `?nowebgl=1` 验证亮暗切换，但真实 Linux/GPUI 观感待复核）、OS 级 reduceMotion/深色跟随、真实触摸与其它浏览器；详见 `docs/verification.md §5`。
