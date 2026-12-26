# 验证矩阵与流程

> 所有记录来自本机真实运行（2026-12-26 UTC，阶段 3h 修复 RS-90 复测 P1 后）；原始输出在 [`docs/verification/`](verification/)；脚本说明另见 [`scripts/README.md`](../scripts/README.md)。
> 环境：NSH `0.11.0 (02c8f4f)`、Chrome `158.0.8127.36`（`/usr/bin/google-chrome`，无头 SwiftShader）、Node `v24.24.0`、Python `3.14.4`、Linux x86_64（8 cores）。
> 部署：阶段 3h 修复后构建（127 files / 18,521,417 bytes）并由 `bash scripts/deploy-preview.sh --confirm` 同步到 `/home/kyle/prototypes/nsh-glass/`，`curl -sI https://proto.eeerr.cc/nsh-glass/` → **HTTP 200**。

## 1. 验证矩阵（阶段 3h 最终运行）

| # | 命令（仓库根执行） | 必需 | 输入 | 输出 / 记录 | 最终退出码 | 结果摘要 |
|---|---|---|---|---|---|---|
| 1 | `nsh check preview` | 必需 | `preview/` + 根库 exports + `theme.json` | 终端 | **0** | `✓ No type errors in preview` |
| 2 | `nsh test preview` | 必需 | `preview/App.test.tsx`、`preview/Library.test.tsx`、`LibraryFixture.tsx` | 终端 | **0** | `8 tests: 8 passed, 0 failed (16.7s)`；新增 GButton 亮→暗→亮背景/字色断言与底图栏收起/展开回归；保留 Switch 六点/键盘、受控重置、disabled、testID、长标签、无 shader 降级 |
| 3 | `bash scripts/build-preview.sh` | 必需 | `preview/` + 根库 | `.nsh/out/web/NSH Glass/`（已忽略） | **0** | `127 files, 18521417 bytes`，favicon `<link rel="icon" href="data:,">` 已注入并校验 |
| 4 | `bash scripts/deploy-preview.sh --confirm` | 必需（最终） | `.nsh/out/web` | 写 `/home/kyle/prototypes/nsh-glass/` + `curl -sI` | **0** | `HTTP 200`（`curl -sI https://proto.eeerr.cc/nsh-glass/`） |
| 5 | `python3 scripts/verify-tokens.py` | 必需 | `src/theme.ts`、`preview/theme.json`、`theme.tokens.json`、`src/` | [`tokens-20261226T184610Z.json`](verification/tokens-20261226T184610Z.json) | **0** | `core=22 example=36 total=58 preview_glass=58/58 tokens=58/58 raw_hex=0` |
| 6 | `node scripts/verify-cdp.mjs`（默认线上 URL） | 必需 | 部署页 `https://proto.eeerr.cc/nsh-glass/` | [`cdp-20261226T184628Z/`](verification/cdp-20261226T184628Z/)（73 张 PNG = 36 张截图 + 36 张页脚裁切 + 1 张 `press-release-1` 过程帧；另含 `cdp-report.json/.md`） | **0** | **167/167 检查 PASS**，0 console error / 0 pageerror / 0 404 / 0 横向溢出；渲染器 SwiftShader；含 GButton 7 按钮浅→深→浅实际对比（min 5.56）、页脚 36 组合像素对比（min 17.13，逐条校验页脚字色与外观、36/36 `colorOk`）、全页 20 组合可见文字运行期对比（min 4.61）、底图栏收起/展开 4 组合、亮/暗各 82 个交互焦点停靠（含 Carousel 分页/翻页与 Tree）、按 overflow 裁剪后命中区审计 4 组合（每组合 121 节点：120 通过 + 1 上游例外 + 0 剩余）、24 个真实点击点验证（缩略图上下外扩区 + 收起/展开按钮边缘）、按住/松开过程帧、`?nowebgl=1` 降级 |
| 7 | `python3 scripts/verify-pixels.py`（连续 2 次） | 必需 | `cdp-20261226T184628Z` + 更新后的 `baseline/` | [`pixels-20261226T185611Z.md`](verification/pixels-20261226T185611Z.md)、[`pixels-20261226T185645Z.md`](verification/pixels-20261226T185645Z.md) / `.json`（基线更新记录 [`pixels-20261226T185552Z.md`](verification/pixels-20261226T185552Z.md)） | **0 / 0** | 两次均 **32/32 PASS**：确定性 max 0；亮/暗 mean 79.50–96.61；三表面 mean 4.26–15.68；按压过程帧 down-2/release-1 mean 0.7238/0.7233、release-2 mean 0.0136 / gt8% 0.0；8 张基线回归 mean 0（基线按阶段 3h 底图栏/分页布局变更由 `cdp-20261226T184628Z` 显式更新） |
| 8 | `python3 scripts/verify-contrast.py` | 必需 | `preview/theme.json` + `theme.tokens.json` + `GLASS` 合成公式 | [`contrast-20261226T184610Z.md`](verification/contrast-20261226T184610Z.md) / `.json` | **0** | **138/138 通过，0 项未达 AA**（token/公式级；已修正 tint 归一化估算 bug 并同步 floor 0.44/0.43，正文/标签/按钮/强调/危险 4.5，UI/焦点 3.0；运行期真实渲染覆盖见 #6） |
| 9 | `node scripts/verify-perf.mjs`（默认线上 URL） | 可选（性能观测） | 当前源码构建 + `--trace` + CDP | [`perf-20261226T185724Z.md`](verification/perf-20261226T185724Z.md) / `.json` | **0** | 产物 127 文件 / 18,521,417 B（gzip 估算 11.78 MB）；`nsh test preview --trace` 8 tests 通过、62 步、首帧 total 14,798µs、初始 commit 4354 ops/~39.3ms；CDP 可交互 ~3,644ms，rAF mean 70.83ms（SwiftShader 限制） |
| 10 | 文档/技能/链接检查 | 必需 | README、AGENTS、llms、docs/*、skills/* | 终端 | **0** | 相对链接全部可达；两个 SKILL frontmatter 有效；库内零 raw hex |

### 阶段 3g（RS-86）与阶段 3h（RS-94）已修复并复测的视觉复测项

- **P0-1 GButton 主题响应**：`preview/App.tsx` 的 `GButton` 背景/文字/圆角分支全部移入 JSX 响应式读取 token；`preview/App.test.tsx` 断言浅→深→浅的背景/字色变化与恢复；`verify-cdp.mjs` 对 7 个代表性按钮做隐藏文字后的实际像素合成对比，亮/暗/回亮均 ≥4.5 且颜色随主题变化（如主按钮浅色 accent `#041235` / 深色 `#dcebff`）。
- **P0-2 页脚对比**：页脚放入 `GlassSurface variant="popup"` + `glassPopup()` 半透明底板 + `TXT()` 文字；`verify-cdp.mjs` 对亮/暗 × 三表面 × 极光/森林/雪峰 × 1280×900/390×844 共 36 组合隐藏文字取像素算 WCAG，最低 17.13，全部 ≥4.5，且最大滚动处完整可见、不被底栏遮挡。阶段 3h 起每组先 `ensureAppearance()` 校验页脚 computed color 与 `theme.tokens.json` 一致（亮 `rgb(11,17,28)` / 暗 `rgb(243,247,255)`），36/36 `colorOk=true`。
- **P1-1 底图栏收起**：`BackdropBar` 改为 JSX 内 `<If when={barOpen()} else={…}>`；CDP 验证桌面/移动 × 亮/暗点击「收起底图栏」后变 123×36 视觉小胶囊（外层真实命中 123×44）、`aria-expanded=false`、9 个缩略图标签消失，再点「展开底图栏」恢复 9 个缩略图与 `aria-expanded=true`；`App.test.tsx` 同步断言。
- **P1-2 对比度与声明**：亮色 token 加深（`glass-text #0b111c`、`sub #0c1420`、`faint #0e1624`、`accent #041235`、`danger #38030d` 等）并将亮色 floor 提为 hybrid 0.44 / liquid 0.43 / frosted 0.48；暗色 `sub #edf3ff`/`faint #e6efff`/`danger #ffd6dc`/`danger-tint 0.12`，并在边缘光学后对 `depth>8` 内容区再施加 `ceilL=0.10`（保留最外 8px 亮核/棱线）；Avatar 首字母改自定义 `AvatarInitials` 用 `TXT()`；暗色 Tabs 选中片与 Toggle/Toolbar 按下态改 `ACCENT/ACCENT_INK`，Tree 选中底色改 token；轮播示例深色底保留白字。`verify-contrast.py` 修复 tint 0–255/0–1 混用 bug；运行期实际渲染采样覆盖 20 组合（亮/暗 × 三表面 × 极光/森林/雪峰 + 移动抽检），全部非禁用可见文字 ≥4.5，最低 4.61。
- **P1-3 焦点环**：Carousel 分页点/上一张/下一张与 Carousel 根节点、Tree 根节点补 `focusVisibleStyle`；CDP 全页 Tab 扫描亮/暗各 82 个交互停靠（含「第 1 张」「下一张」「示例工程文件」）全部有 ≥2px 可见 outline；Chrome 自动纳入 Tab 序的 Carousel 内部横向滚动容器按被动滚动区排除（`ignoredPassiveScroll=1`，非应用交互控件）。
- **P1-4 命中区**：Carousel 分页/翻页 44×44 外层（圆点 7px / 圆钮 28px 视觉不变）、Calendar 44×44 格（容器宽 320）、Pagination 44（移动端 `flexWrap` 换行避免右侧 `›` 被卡片 overflow 裁成 38px）、表单 Input/NumberInput/TimeField/DatePicker/Select/OtpInput 增到 40–46 高且按钮 44、Accordion 行 44、Toggle B/I 28×26+hitSlop9→46×44、系统 Switch 行 24+hitSlop10→44、Checkbox/Radio/Link/Menu/Select 选项等补齐；阶段 3h 底图栏 9 个缩略图外层 44×44（内层视觉 44×28）、收起外层 44×44（视觉 20×23）、展开外层 123×44（视觉玻璃胶囊 123×36）。CDP 按元素自身/祖先 overflow 裁剪后真实有效区审计 1280×900 / 390×844 × 亮/暗 4 组合，每组合 121 个非禁用交互节点中 120 个 ≥44×44，唯一例外 `调整侧栏宽度`（`ResizablePanelGroup` 分隔条，`nsh/base` 只暴露 `handleStyle` 无 `hitSlop`，DOM 9×58（桌面）/ 9×75（移动）+ 水平负 slop 有效 29×57（桌面 1280×900）/ 29×74（移动 390×844），高度被祖先 overflow-y 裁 1px）；24 个真实点击点断言全部通过。
- **阶段 3h P1-A/P1-B/RS-92**：底图栏真实命中区修复并扩展审计至 4 组合 + 真实点击点（缩略图视觉矩形上下外扩 4px 可切换、收起/展开按钮上下边缘 4px 可点）；页脚循环新增目标外观/字色断言，修复 390×844 暗色 9 条误记为浅色的问题；`src/theme.ts` `fallbackFor` 亮色通用 `glass-text`/`glass-button-text` 回退对齐 `#0b111c` / `#08101a`（暗色 `glass-button-text` 对齐 `#ffffff`）。
- **基线与声明**：阶段 3g/3h 的视觉变更（亮色 floor 提亮、暗色后置上限、页脚底板、表单/日历/分页 44pt 布局、底图栏 44pt 命中区、轮播深底、按钮/Tabs/Tree 状态色）为有意变更；`docs/verification/baseline/` 8 张由 `cdp-20261226T184628Z` 经 `pixels-20261226T185552Z` 显式更新，更新后连续两次 `verify-pixels.py` 32/32、基线 mean 0。对比度声明采用双口径：token/公式级 138/138 + 运行期渲染采样最低 4.61；不再把 token 级数字宣称为所有实际渲染像素结论。

### 历史记录说明

阶段 3d 及更早的旧验证记录（`cdp-20261226T153410Z`、`cdp-20261226T153713Z`、`pixels-20261226T153631Z`、`pixels-20261226T153934Z`、`contrast-20261226T151001Z`、`perf-20261226T151001Z` 等）以及阶段 3g 记录（`cdp-20261226T173432Z` 等，其中移动暗色页脚 9 条因脚本未校验切换而误记浅色）已被阶段 3h 记录取代；矩阵与基线以本页阶段 3h 记录为准。

## 2. 脚本输入输出与退出码

所有脚本均可从仓库根直接运行；失败退出码非零；结果写到 `docs/verification/`。详见 [`scripts/README.md`](../scripts/README.md)。

| 脚本 | 关键参数 | 输出 | 退出码含义 |
|---|---|---|---|
| `scripts/build-preview.sh` | `--out DIR`（默认 `.nsh/out/web`） | 仅 `$OUT/<App Name>/`；打印 `APP_DIR=` | 0 成功；1 找不到 nsh / 无 index.html / 产物过小 / favicon 注入失败 |
| `scripts/deploy-preview.sh` | `--confirm`（默认 dry-run）、`--skip-build`、`--target`、`--url` | 默认只打印；`--confirm` rsync + curl | 0 成功（含 dry-run）；1 产物无效/favicon 丢失/HTTP 非 2xx/3xx |
| `scripts/verify-tokens.py` | `--out` | `tokens-<ts>.json` | 0 契约一致且零 raw hex；1 core/example 数量、重复/交叠、死 token、访问函数、core 未使用、缺项/漂移/raw hex |
| `scripts/verify-cdp.mjs` | `--url`、`--out-dir`、`--viewports`、`--chrome` | `cdp-<ts>/`：73 张 PNG（36 张截图 + 36 张页脚裁切小图 + 1 张 `press-release-1` 过程帧）+ `cdp-report.json/.md` | 0 全部检查（当前 167 项）通过且无页面错误/404/溢出；1 页面错误/404/溢出/交互/降级/焦点/对比/命中/底栏/过程帧失败 |
| `scripts/verify-pixels.py` | `--run`、`--baseline`、`--update-baseline`、`--out-prefix` | `pixels-<ts>.json/.md`；基线写入 `docs/verification/baseline/` | 0 32 项全过；1 有 FAIL 或缺少 cdp 运行目录/截图 |
| `scripts/verify-contrast.py` | `--out-prefix` | `contrast-<ts>.json/.md` | 0 138 项 token/公式级配对全过且 token 一致；1 任一配对低于 4.5/3.0 或 token 不一致（运行期实际渲染另由 `verify-cdp.mjs` 采样） |
| `scripts/verify-perf.mjs` | `--url`、`--app-dir`、`--skip-build`、`--out-prefix` | `perf-<ts>.json/.md` | 0 采集成功；1 构建/trace/CDP 关键步骤失败 |

## 3. 如何看记录

1. `docs/verification/` 目录按类型 + UTC 时间戳保存：`cdp-<ts>/`（截图 + 报告，含 `footer-*` 小图）、`pixels-<ts>.{json,md}`、`contrast-<ts>.{json,md}`、`perf-<ts>.{json,md}`、`tokens-<ts>.json`、`baseline/`（8 张基线 PNG + `baseline.json`，当前 `source_run=docs/verification/cdp-20261226T184628Z`）。
2. 先读同名 `.md`：包含命令、时间、结论、阈值表、失败项；`.json` 是原始统计/事件/步骤数据。
3. CDP 报告看图：
   - `light|dark-{hybrid,liquid,frosted}-{1280x900,390x844}.png`（主体 12 张）、`footer-*`（页脚像素对比 36 张裁切小图）
   - `determinism-*`（确定性）、`press-hover / press-down-1 / press-down-2 / press-release-1 / press-release-2.png`（按压过程帧；release-1 为 CDP screencast 抓取的松开后首帧，避免 SwiftShader `captureScreenshot` 300–500ms 延迟导致弹簧已回弹的抖动；hover 基准等待 2000ms 让 `hoverY 144/8.2` 弹簧完全回稳，release-2 等待 500ms 后截图，消除 `press-release-2-settled-back` 的采样抖动，阈值未放宽）
   - `toast-{light,dark}-{vp}.png`、`tooltip-*`、`hovercard-*`、`sheet-*`、`alert-*`、`focus-ring-*`、`fallback-*` 等交互/浮层/降级/焦点证据截图；报告 JSON 另含 `footerContrast`（含 `expectedColor`/`colorOk`）、`renderContrast`、`gbuttonTheme`、`backdropBar`、`focusStops`、`hitTargets`（4 组合按 overflow 裁剪后有效区）、`hitTargetsSummary`、`hitClicks`（24 个真实点击点）原始数据
4. 基线回归：`verify-pixels.py` 默认取最新 `cdp-*` 与 `docs/verification/baseline/` 比较；更新基线是显式动作：`python3 scripts/verify-pixels.py --update-baseline`（随有意视觉变更一起提交）。
5. 不要手改记录里的数字；复跑生成新时间戳；清理旧记录时确认新记录完整。

## 4. CI 化建议（尚未接入 CI）

当前手动顺序（在仓库根，PATH 先补 `$HOME/.local/bin`）：

```bash
export PATH="$HOME/.local/bin:$PATH"
nsh check preview
nsh test preview
python3 scripts/verify-tokens.py
python3 scripts/verify-contrast.py
bash scripts/build-preview.sh
node scripts/verify-cdp.mjs
python3 scripts/verify-pixels.py
node scripts/verify-perf.mjs
```

建议的 GitHub Actions / 任意 CI：

1. **环境准备**：NSH >= 0.11（加入 PATH）、Node >= 22、Python 3、Chrome/Chromium；缓存 runtimes/构建目录。无头容器可用本地静态 server 指向打包产物，`node scripts/verify-cdp.mjs --url http://127.0.0.1:PORT/`，避免依赖线上网络状态。
2. **硬卡点**：`nsh check preview`、`nsh test preview`、`verify-tokens.py`、`verify-contrast.py`、`build-preview.sh`、`verify-cdp.mjs`、`verify-pixels.py`（全部退出 0）；`verify-perf.mjs` 采集并上传报告，不做跨机帧率断言。
3. **注意**：`verify-cdp.mjs` 的 press-release 首帧依赖 CDP screencast 以避免无头软件渲染截图延迟；基线更新走显式 PR（`--update-baseline`），CI 不自动改写基线；不要把 `verify-contrast.py` 阈值放宽来掩盖回归。
4. **基线**：`baseline/` 随视觉变更显式更新并说明 diff；截图/报告作为 artifact 上传。
5. **部署**：只在发布流程/人工触发时运行 `scripts/deploy-preview.sh --confirm`，并校验 `curl -sI`。

## 5. 无头环境无法验证 / 只记录为限制的项

| 项目 | 原因 | 当前处理 |
|---|---|---|
| 真机 GPU 连续动效手感与 60fps | 无头 Chrome 为 SwiftShader 软件渲染且共享机 loadavg 影响 rAF；p90 可达 216ms | 只记录 perf；标注限制；真机需 `NSH_FPS=1 nsh run preview/App.tsx --fps` 与人工体验 |
| 无 shader 真机降级观感 | 已用模块替身与 `?nowebgl=1` 验证亮/暗响应式切换；但 Linux/GPUI 真实无 shader GPU 不绘制 `backdropFilter` 的 0.78 亮色底与整体观感未实测 | 文档注明「静态毛玻璃非液态玻璃」；真机需复核 |
| 系统级 `prefers-reduced-motion` / OS 深色跟随 | 脚本只测显式 `setColorScheme`，未模拟系统设置；`reduceMotion()` 路径按代码审阅 | `GlassButton` 按压已直接 return，GlassSwitch/Toast 定时器有 cleanup；待真机系统设置复核 |
| 第三方应用缺 token 的运行时表现 | 已由 RS-84 在独立宿主应用实测覆盖，不再是未验证项 | `/tmp/rs84-min`（`theme.json` 仅 background/foreground）：`nsh check` exit 0、`nsh test` 每个缺失 token warn 一次并返回安全回退、`assertGlassTokens()` 分别抛 22/58 项缺失；`/tmp/rs84-core`（仅 core 22）：`nsh check`/`nsh test` 通过且零警告；见 `docs/theming.md §6` |
| 真实触摸设备 / Safari / Firefox / 高 DPI 字体差异 | 仅 Chrome headless Linux 1280×900、390×844 | 未覆盖，需真机与跨浏览器复核；延后到 0.2 |
| 同屏 shader 层数/双阴影低端 GPU 性能 | Gallery 单页多玻璃层；无头数据不能代表低端 GPU | 记为 Known limitation（0.2）；本轮不删光学项 |
| 动态源（视频/实时图表）上玻璃性能 | Gallery 为静态底图 | 未测；设计语言给降级策略（`renderScale`/层数/`sheen`） |
| `nsh/base` 分隔条命中例外 | `ResizablePanelGroup` 只暴露 `handleStyle`，无 `hitSlop`；分隔条视觉 6pt，DOM 9×58（桌面，raw 29×58）/ 9×75（移动，raw 29×75）+ 水平负 slop 有效 29×57（桌面 1280×900）/ 29×74（移动 390×844） | 命中区审计每组合 121 节点 120 通过（桌面/移动 × 亮/暗 4 组合一致），唯一上游例外记为 `调整侧栏宽度`；不改官方组件，列入 CHANGELOG Known limitations |
| Carousel 内部滚动容器自动焦点 | Chrome 会把横向滚动容器自动加入 Tab 序；非应用交互控件，无 `focusVisibleStyle` 可注入 | CDP 焦点扫描按被动滚动区排除（`ignoredPassiveScroll=1`）；Carousel 根节点与分页/翻页/Tree 根节点均有 2px 焦点环；列入 CHANGELOG Known limitations |
| 对比度运行期采样范围 | 采样覆盖静态页面、滚动分段、页脚 36 组合、GButton 双向主题；hover/pressed 瞬态与动画中间帧、第三方自定义底图未逐帧采样 | token/公式级 138/138 + 实际渲染 20 组合最低 4.61 双重口径；宿主自定义底图需按同一 token/shader 机制复测 |

## 6. 第三方接入与公共 API 验证口径

- **公共 API 范围（v0.1.0）**：`GlassSurface` + `GlassButton` / `GlassTabs` / `GlassSwitch` / `GlassButtonGroup` + token 辅助；Gallery 其余 42 个组件是 `nsh/base` 示例。接入方只应依赖这些；`reduceMotion()` / `colorScheme()` / `setColorScheme()` / `shadersAvailable()` 来自 `nsh` 全局。
- **子路径与相对依赖**：`import { ... } from "nsh-glass/theme"` 与 `nsh add --path ../nsh-glass`（相对路径避免 lock 写入绝对路径）已在仓库内实测；`nsh add github:zsmatrix62/nsh-glass` 属阶段 4 发布后可用。
- **宿主主题**：宿主必须自带 `theme.json`（`cssVars.light/dark`）并合并 `theme.tokens.json`（core 22 必需，建议全量 58）；`nsh.json` 锁 `light`/`dark` 时 `setColorScheme()` 无效，必须 `"appearance": "system"`。
- **token 失败模式**：`nsh check` 缺 token 时不报错（exit 0、无错误/无警告）；`nsh package --target web` 也静默成功（exit 0、无 token 相关警告）；运行时 `read()` 每个缺失 token warn 一次 `[nsh-glass] missing theme token ...` 并按 `colorScheme()` 返回亮/暗安全回退；唯一硬失败来自 `assertGlassTokens()`（默认查 core 22，`true` 查全量 58，缺失时打印名单并 throw）。详见 `docs/theming.md §6`。
- **glassMode vs GlassVariant**：`glassMode` 默认 `hybrid` 且不持久化（全页表面参数）；`GlassVariant` 是 `card/popup/chip` 容器变体（默认 tint/renderScale）。

## 7. 文档/技能/链接检查（手动）

```bash
python3 - <<'PY'
import re, pathlib, sys
root = pathlib.Path('.')
docs = ['README.md','AGENTS.md','docs/api.md','docs/material.md','docs/theming.md',
        'docs/motion-and-performance.md','docs/verification.md','docs/design-language.md',
        'docs/README.md','skills/nsh-glass/SKILL.md','skills/nsh-glass-verify/SKILL.md','scripts/README.md']
missing = []
for f in docs:
    p = root / f
    for m in re.finditer(r'\[[^\]]+\]\(([^)]+)\)', p.read_text()):
        link = m.group(1).split('#')[0]
        if link and not link.startswith(('http://','https://','mailto:')) and not (p.parent / link).resolve().exists():
            missing.append((f, link))
llms = root / 'llms.txt'
links = re.findall(r'\[[^\]]+\]\(([^)]+)\)', llms.read_text())
bad = [l for l in links if not l.startswith(('http://','https://')) and not (root / l).exists()]
print('missing:', missing, 'llms_bad:', bad)
sys.exit(1 if missing or bad else 0)
PY
```

两个技能 `skills/nsh-glass/SKILL.md`、`skills/nsh-glass-verify/SKILL.md` 均保持有效 YAML frontmatter（`name` 与目录同名、`description`），命令与路径在仓库内真实存在；`docs/verification/` 的记录均为真实脚本输出，未手改数字。
