# 验证矩阵与流程

> 所有记录来自本机真实运行（2026-12-26 UTC，阶段 3d 修复后）；原始输出在 [`docs/verification/`](verification/)；脚本说明另见 [`scripts/README.md`](../scripts/README.md)。
> 环境：NSH `0.11.0 (02c8f4f)`、Chrome `158.0.8127.36`（`/usr/bin/google-chrome`，无头 SwiftShader）、Node `v24.24.0`、Python `3.14.4`、Linux x86_64（8 cores）。
> 部署：commit `86117c8`（代码+文档修复）构建并 `scripts/deploy-preview.sh --confirm` 到 `/home/kyle/prototypes/nsh-glass/`，`curl -sI https://proto.eeerr.cc/nsh-glass/` → **HTTP 200**；后续 `scripts/verify-cdp.mjs` 的 screencast 调整仅改验证脚本，不改变应用构建。

## 1. 验证矩阵（阶段 3d 最终运行）

| # | 命令（仓库根执行） | 必需 | 输入 | 输出 / 记录 | 最终退出码 | 结果摘要 |
|---|---|---|---|---|---|---|
| 1 | `nsh check preview` | 必需 | `preview/` + 根库 exports + `theme.json` | 终端 | **0** | `✓ No type errors in preview` |
| 2 | `nsh test preview` | 必需 | `preview/App.test.tsx`、`preview/Library.test.tsx`、`LibraryFixture.tsx` | 终端 | **0** | `6 tests: 6 passed, 0 failed (16.5s)`；含 Switch 旋钮/中心/标签/左右轨道、≥44pt 命中、受控重置、disabled、单一 testID、长标签、无 shader 降级亮→暗→亮 |
| 3 | `bash scripts/build-preview.sh` | 必需 | `preview/` + 根库 | `.nsh/out/web/NSH Glass/`（已忽略） | **0** | `127 files, 18516947 bytes`，favicon `<link rel="icon" href="data:,">` 已注入并校验 |
| 4 | `bash scripts/deploy-preview.sh --confirm` | 允许部署时 | `.nsh/out/web` | 写 `/home/kyle/prototypes/nsh-glass/` + `curl -sI` | **0** | `HTTP 200`（详见部署日志与 issue 评论） |
| 5 | `python3 scripts/verify-tokens.py` | 必需 | `src/theme.ts`、`preview/theme.json`、`theme.tokens.json`、`src/` | [`tokens-20261226T151000Z.json`](verification/tokens-20261226T151000Z.json) | **0** | `core=22 example=36 total=58 preview_glass=58/58 tokens=58/58 raw_hex=0`；3 个死 token 已删 |
| 6 | `node scripts/verify-cdp.mjs`（默认线上 URL，连续 2 次） | 必需 | 部署页 `https://proto.eeerr.cc/nsh-glass/` | [`cdp-20261226T153410Z/`](verification/cdp-20261226T153410Z/)、[`cdp-20261226T153713Z/`](verification/cdp-20261226T153713Z/)（各 37 张截图 + report） | **0 / 0** | 两次均 **60/60 检查 PASS**，0 console error / 0 pageerror / 0 404 / 0 横向溢出；渲染器 SwiftShader；含 Switch 六点真实点击+Space/Enter、Tooltip/HoverCard、Toast/页脚遮挡、Sheet/AlertDialog shader canvas、Tab 焦点环、`?nowebgl=1` 降级亮→暗→亮、按住/松开过程帧 |
| 7 | `python3 scripts/verify-pixels.py`（连续 2 次） | 必需 | 上述两次 `cdp-*` + 更新后的 `baseline/` | [`pixels-20261226T153631Z.md`](verification/pixels-20261226T153631Z.md)、[`pixels-20261226T153934Z.md`](verification/pixels-20261226T153934Z.md) / `.json` | **0 / 0** | 两次均 **32/32 PASS**：确定性 max 0；亮/暗 mean 63.76–91.30；三表面 mean 4.53–27.30；按压过程帧通过（release 首帧用 CDP screencast 抓取；release-2 回稳帧 mean 0.0017 / 0.0003、gt8% 均 0.0）；8 张基线回归 mean 0（基线按阶段 3d 有意视觉变更显式更新，source_run=`cdp-20261226T153713Z`） |
| 8 | `python3 scripts/verify-contrast.py` | 必需 | `preview/theme.json` + `theme.tokens.json` + `GLASS` 合成公式 | [`contrast-20261226T151001Z.md`](verification/contrast-20261226T151001Z.md) / `.json` | **0** | **138/138 通过，0 项未达 AA**（正文/标签/按钮/强调/危险 4.5；UI/焦点 3.0；含三表面 × 亮/暗底图极值合成） |
| 9 | `node scripts/verify-perf.mjs`（默认线上 URL） | 可选（性能观测） | 当前源码构建 + `--trace` + CDP | [`perf-20261226T151001Z.md`](verification/perf-20261226T151001Z.md) / `.json` | **0** | 产物 127 文件 / 18,516,947 B（gzip 12,346,735）；trace 56 步、首帧 total 14,678µs、初始 commit 4200 ops/~37.9ms、深色切换 533 ops/~4.3ms；CDP 可交互 ~3,816ms，rAF mean 68.59ms（SwiftShader 限制） |
| 10 | 文档/技能/链接检查 | 必需 | README、AGENTS、llms、docs/*、skills/* | 终端 | **0** | 相对链接全部可达；两个 SKILL frontmatter 有效；库内零 raw hex |

### 阶段 3d 已修复并复测的评审项

- **Switch 命中**：真实点击旋钮（开/关位置）、中心、文字标签、左右轨道全部切换；`role=switch` 行命中区 44pt 高（内外 padding/margin 保持视觉布局不变）；Space/Enter 切换通过；外层 `on` 与 `GlassTabs.value` 完全受控（外部重置同步 `checked`/`selected` 与视觉），`disabled` 不触发回调。
- **浮层/遮挡**：Toast 在底栏上方、中心 `elementFromPoint` 命中 Toast 文本；页脚在最大滚动处完整可见；Sheet/AlertDialog 用 `GlassSurface variant="popup"`，打开时新增 shader canvas 且 Esc 关闭；Tooltip/HoverCard 悬停延时触发（亮/暗截图 `tooltip-*` / `hovercard-*`）并保留点击/键盘。
- **无 shader 降级**：`nsh test` 用 `modules: { nsh: { shadersAvailable: false } }` 与 CDP `?nowebgl=1` 均验证 `.nsh-backdrop`/`#hero-surface` 与按钮背景由 `rgba(246,249,255,0.78)` 切到 `rgba(10,16,30,0.74)` 再切回；旧版白底白字问题消失。
- **对比度**：亮/暗 token 成对调整；亮色 shader 亮度下限（hybrid 0.32 / liquid 0.27 / frosted +0.04）解决暗底图 liquid 深墨不可读；暗色 shader 亮度上限（`ceilL=0.10`，在受光后）解决亮底图白字/标签不可读，`allowBright` 仅豁免白色旋钮；`verify-contrast.py` 138/138 通过且阈值未放宽。
- **焦点/disabled/testID/长度**：所有自建控件与预览常用控件补 `focusVisibleStyle = glassFocusRing()`；`GlassButton` 外层 `overflow: visible` 不裁焦点环；`disabledStyle` + 抑制动效/回调；`GlassButton` 仅外层一个 `testID`；`minWidth 176/148` + 内边距自适应长标签不裁切（`LibraryFixture` 回归）。
- **基线更新说明**：本次为有意视觉变更（对比度 token、shader 亮度保底/上限、按钮/开关外观、焦点/命中与文案），`docs/verification/baseline/` 8 张全部由最终线上运行 `cdp-20261226T153713Z` 显式更新（`verify-pixels.py --update-baseline`）；更新后连续两次复跑基线 mean 均为 0。暗色首屏相对旧基线的主要差异来自对比度修正（亮底图上表面亮度上限、按钮与暗色 faint/sub 文字提亮），符合 P0-5 要求。
- **采样稳定性修复（Mika 复核）**：`verify-pixels.py` 的 `press-release-2-settled-back` 曾因 hover 基准帧在 `hoverY` 弹簧未完全收敛时拍摄而偶发 gt8% 0.53–0.57% > 0.5%；修复为 `verify-cdp.mjs` 拍 hover 前等待 2000ms、release-2 等待 500ms 后截图（阈值保持 mean≤2.0、gt8%≤0.5% 不放宽），连续两次线上运行均 32/32 PASS 且 release-2 gt8%=0.0。

### 历史记录说明

阶段 3a 的旧失败记录（`cdp-20261226T122624Z` 两项 Switch 点击 FAIL；`contrast-20261226T123314Z` 9 项未达 AA）已被本轮修复取代，旧时间戳文件已清理，矩阵以本页阶段 3d 记录为准。

## 2. 脚本输入输出与退出码

所有脚本均可从仓库根直接运行；失败退出码非零；结果写到 `docs/verification/`。详见 [`scripts/README.md`](../scripts/README.md)。

| 脚本 | 关键参数 | 输出 | 退出码含义 |
|---|---|---|---|
| `scripts/build-preview.sh` | `--out DIR`（默认 `.nsh/out/web`） | 仅 `$OUT/<App Name>/`；打印 `APP_DIR=` | 0 成功；1 找不到 nsh / 无 index.html / 产物过小 / favicon 注入失败 |
| `scripts/deploy-preview.sh` | `--confirm`（默认 dry-run）、`--skip-build`、`--target`、`--url` | 默认只打印；`--confirm` rsync + curl | 0 成功（含 dry-run）；1 产物无效/favicon 丢失/HTTP 非 2xx/3xx |
| `scripts/verify-tokens.py` | `--out` | `tokens-<ts>.json` | 0 契约一致且零 raw hex；1 core/example 数量、重复/交叠、死 token、访问函数、core 未使用、缺项/漂移/raw hex |
| `scripts/verify-cdp.mjs` | `--url`、`--out-dir`、`--viewports`、`--chrome` | `cdp-<ts>/`：37 PNG + `cdp-report.json/.md` | 0 60 项检查全过且无错误；1 页面错误/404/溢出/交互/降级/焦点/过程帧失败 |
| `scripts/verify-pixels.py` | `--run`、`--baseline`、`--update-baseline`、`--out-prefix` | `pixels-<ts>.json/.md`；基线写入 `docs/verification/baseline/` | 0 32 项全过；1 有 FAIL 或缺少 cdp 运行目录/截图 |
| `scripts/verify-contrast.py` | `--out-prefix` | `contrast-<ts>.json/.md` | 0 138 项全过且 token 一致；1 任一配对低于 4.5/3.0 或 token 不一致 |
| `scripts/verify-perf.mjs` | `--url`、`--app-dir`、`--skip-build`、`--out-prefix` | `perf-<ts>.json/.md` | 0 采集成功；1 构建/trace/CDP 关键步骤失败 |

## 3. 如何看记录

1. `docs/verification/` 目录按类型 + UTC 时间戳保存：`cdp-<ts>/`（截图 + 报告）、`pixels-<ts>.{json,md}`、`contrast-<ts>.{json,md}`、`perf-<ts>.{json,md}`、`tokens-<ts>.json`、`baseline/`（8 张基线 PNG + `baseline.json`）。
2. 先读同名 `.md`：包含命令、时间、结论、阈值表、失败项；`.json` 是原始统计/事件/步骤数据。
3. CDP 报告看图：
   - `light|dark-{hybrid,liquid,frosted}-{1280x900,390x844}.png`（主体 12 张）
   - `determinism-*`（确定性）、`press-hover / press-down-1 / press-down-2 / press-release-1 / press-release-2.png`（按压过程帧；release-1 为 CDP screencast 抓取的松开后首帧，避免 SwiftShader `captureScreenshot` 300–500ms 延迟导致弹簧已回弹的抖动；hover 基准等待 2000ms 让 `hoverY 144/8.2` 弹簧完全回稳，release-2 等待 500ms 后截图，消除 `press-release-2-settled-back` 的采样抖动，阈值未放宽）
   - `toast-{light,dark}-{vp}.png`、`tooltip-*`、`hovercard-*`、`sheet-*`、`alert-*`、`focus-ring-*`、`fallback-*` 等交互/浮层/降级/焦点证据截图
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
