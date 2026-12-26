# 验证矩阵与流程

> 所有记录来自本机真实运行（2026-12-26 UTC），原始输出在 [`docs/verification/`](verification/)；脚本说明另见 [`scripts/README.md`](../scripts/README.md)。
> 环境：NSH `0.11.0 (02c8f4f)`、Chrome `158.0.8127.36`（`/usr/bin/google-chrome`，无头 SwiftShader）、Node `v24.24.0`、Python `3.14.4`、Linux x86_64（8 cores，共享开发机 loadavg ~6）。
> 当前仓库未接入 CI；以下为手动验证流程与 CI 化建议。

## 1. 验证矩阵（本次运行）

| # | 命令（仓库根执行） | 必选/可选 | 输入 | 输出 / 记录 | 本次退出码 | 本次结果摘要 |
|---|---|---|---|---|---|---|
| 1 | `nsh check preview` | 必需 | `preview/` 应用 + 根库 exports + `theme.json` | 终端 | **0** | `✓ No type errors in preview` |
| 2 | `nsh test preview` | 必需 | `preview/App.test.tsx` | 终端 | **0** | `2 tests: 2 passed, 0 failed (9.4s)` |
| 3 | `bash scripts/build-preview.sh` | 必需（工程化） | `preview/` + 根库 | `.nsh/out/web/NSH Glass/`（已忽略，不提交） | **0** | `127 files, 18616641 bytes`，favicon 已注入，指数校验通过 |
| 4 | `bash scripts/deploy-preview.sh --skip-build` | 可选（预演） | `.nsh/out/web` | 终端（不写文件） | **0** | `DRY-RUN：未写入目标目录`；打印目标 `/home/kyle/prototypes/nsh-glass/` 与校验 URL |
| 5 | `python3 scripts/verify-tokens.py --out docs/verification/tokens-<ts>.json` | 必需 | `src/theme.ts`、`preview/theme.json`、`theme.tokens.json`、`src/` | [`tokens-20261226T123314Z.json`](verification/tokens-20261226T123314Z.json) | **0** | `required=61 preview_glass=61/61 tokens=61/61 raw_hex=0` |
| 6 | `node scripts/verify-cdp.mjs` | 必需（视觉/交互） | 部署页 `https://proto.eeerr.cc/nsh-glass/` | [`cdp-20261226T122624Z/`](verification/cdp-20261226T122624Z/)（21 PNG + `cdp-report.json/.md`） | **1** | 29 项检查 27 通过 / **2 失败**（GlassSwitch 点击中心无响应）；console error / pageerror / 404 / 溢出 = 0；渲染器 SwiftShader |
| 7 | `python3 scripts/verify-pixels.py --out-prefix docs/verification/pixels-<ts>` | 必需（像素回归） | 最新 `cdp-20261226T122624Z/` + `docs/verification/baseline/` | [`pixels-20261226T123205Z.json`](verification/pixels-20261226T123205Z.json) / `.md` | **0** | 32 项全部通过：确定性 max 0；亮/暗/三表面差异显著；按压过程帧有效；8 张基线回归 mean 0 |
| 8 | `python3 scripts/verify-contrast.py --out-prefix docs/verification/contrast-<ts>` | 必需（可访问性） | `preview/theme.json` + `theme.tokens.json` | [`contrast-20261226T123314Z.json`](verification/contrast-20261226T123314Z.json) / `.md` | **1** | 54 个配对：45 通过 / **9 失败**（`glass-text-faint` 亮暗 3.10–3.64 < 4.5；亮 `glass-switch-off` 1.39、亮 `glass-knob` on off 1.50、暗 `glass-switch-off` 1.48 < 3.0） |
| 9 | `node scripts/verify-perf.mjs --out-prefix docs/verification/perf-<ts>` | 可选（性能观测） | 当前源码构建 + trace + 部署页 CDP | [`perf-20261226T123205Z.json`](verification/perf-20261226T123205Z.json) / `.md` | **0** | 产物 127 文件 / 18,616,641 B（gzip 估算 12,392,957 B）；trace 29 步、首帧 total 46,761µs；CDP 可交互 ~3,667ms，rAF mean 69ms（SwiftShader 限制） |
| 10 | `bash scripts/deploy-preview.sh --confirm` | 仅发布/允许部署时 | `.nsh/out/web` | 写 `/home/kyle/prototypes/nsh-glass/` + HTTP 校验 | 本次**未运行** | 阶段 3a 无代码变化，不触碰线上；线上 `curl -sI` 为 200（运行前 200，部署未变） |
| 11 | 文档/技能/链接检查（手动命令见 §6） | 必需（文档 lane） | `README.md`、`llms.txt`、`docs/*.md`、`skills/*/SKILL.md` | 终端 | **0** | `llms.txt` 与文档相对链接全部可达；两个 SKILL frontmatter `name`/`description` 有效 |

### 已知失败项（真实缺陷，交总控；本 lane 未改 `src/`/`theme.json`）

1. **`GlassSwitch` 真实点击命中**（`verify-cdp.mjs` FAIL；P0/P1 交互缺陷）：
   - 现象：真实鼠标点击轨道中心（落在 26×26 旋钮 `GlassSurface` 层上）不触发切换；仅点击轨道空余侧生效；文字标签点击也不触发。
   - 证据：`docs/verification/cdp-20261226T122624Z/cdp-report.md` 两条 FAIL（夜间模式、隔空投送）+ 截图 `dark-hybrid-1280x900.png` 对应控件区；同时该项在 `nsh test preview` 中通过，因为测试直接调用节点 `onPress`，说明行为测试无法替代真点击。
   - 相关规范：`design-language.md §6.4`（命中区 ≥44pt / `hitSlop`）、§7（命中区/可访问性）。
   - 影响：用户很容易点击旋钮中心而开关无反应；建议修复后复跑 `verify-cdp`。
2. **token 级对比度未达 AA**（`verify-contrast.py` FAIL；P1 可访问性）：
   - `glass-text-faint`（亮 `rgba(20,26,36,0.48)` / 暗 `rgba(214,226,255,0.44)`）在 popup/卡片 tint/降级底上：亮 3.10–3.14、暗 3.63–3.64（正文要求 4.5）；Gallery 用于 10.5–11px 弱化标签/备注。
   - 亮色 `glass-knob`（`#ffffff`）在 `glass-switch-off` 合成轨道上 1.50（UI 组件要求 3.0）；`glass-switch-off` 对卡片底亮 1.39 / 暗 1.48（<3.0）。
   - 方法限制：token 级 alpha 合成 + WCAG 公式，不含真实底图/WGSL `calm` 像素级影响；属于保守估算而非逐像素测量。真实控件旋钮还有透镜边缘光，但 token 契约本身偏弱。
3. 其它 CDP 检查全部通过：console error / pageerror / 404 = 0；`documentElement.scrollWidth == innerWidth`（1280/390，亮/暗）；三表面状态切换、GlassTabs、GlassButtonGroup、GlassButton 计数、底图切换、Dialog 打开/Esc 关闭均 PASS。

## 2. 脚本输入输出与退出码

所有脚本均可从仓库根直接运行；失败（发现缺陷/缺输入）退出码非零；结果写到 `docs/verification/`。详见 [`scripts/README.md`](../scripts/README.md)。

| 脚本 | 关键参数 | 输出 | 退出码含义 |
|---|---|---|---|
| `scripts/build-preview.sh` | `--out DIR`（默认 `.nsh/out/web`） | 仅 `$OUT/<App Name>/`；打印 `APP_DIR=` | 0 成功；1 找不到 nsh / 无 index.html / 产物过小 / favicon 注入失败 |
| `scripts/deploy-preview.sh` | `--confirm`（默认 dry-run）、`--skip-build`、`--target`、`--url` | 默认只打印；`--confirm` rsync + curl | 0 成功（含 dry-run）；1 产物无效/favicon 丢失/HTTP 非 200/2xx/3xx |
| `scripts/verify-tokens.py` | `--out` | `tokens-<ts>.json` | 0 全部一致且零 raw hex；1 缺项/漂移/单边/重复/数量错/含 raw hex |
| `scripts/verify-cdp.mjs` | `--url`、`--out-dir`、`--viewports`、`--chrome` | `cdp-<ts>/`：21 PNG + `cdp-report.json/.md` | 0 所有检查通过且无错误；1 页面错误/404/溢出/交互失败/加载失败 |
| `scripts/verify-pixels.py` | `--run`、`--baseline`、`--update-baseline`、`--out-prefix` | `pixels-<ts>.json/.md`；基线写入 `docs/verification/baseline/` | 0 全部阈值通过；1 有 FAIL 或缺少 cdp 运行目录/截图 |
| `scripts/verify-contrast.py` | `--out-prefix` | `contrast-<ts>.json/.md` | 0 全部配对达阈值且 token 一致；1 有配对低于 4.5/3.0 或 token 不一致 |
| `scripts/verify-perf.mjs` | `--url`、`--app-dir`、`--skip-build`、`--out-prefix` | `perf-<ts>.json/.md` | 0 采集成功；1 构建/trace/CDP 关键步骤失败 |

## 3. 如何看记录

1. `docs/verification/` 目录按类型 + UTC 时间戳保存：`cdp-<ts>/`（截图 + 报告）、`pixels-<ts>.{json,md}`、`contrast-<ts>.{json,md}`、`perf-<ts>.{json,md}`、`tokens-<ts>.json`、`baseline/`（8 张基线 PNG + `baseline.json`）。
2. 先读同名 `.md`：包含命令、时间、结论、阈值表、失败项；`.json` 是原始统计/事件/步骤数据。
3. CDP 报告看图：`light|dark-{hybrid,liquid,frosted}-{1280x900,390x844}.png`（主体）、`determinism-*`（确定性）、`press-hover/press-down-1/press-down-2/press-release-1/press-release-2.png`（按住胶片条）。过程帧坐标记录在 `cdp-report.json` 的 `pressFrames`。
4. 基线回归：`verify-pixels.py` 默认取最新 `cdp-*` 与 `docs/verification/baseline/` 相比；更新基线是显式动作：`python3 scripts/verify-pixels.py --update-baseline`（应随视觉有意变更一起提交）。
5. 不要手改记录里的数字；复跑生成新时间戳；清理旧记录时确认新记录完整。

## 4. CI 化建议（尚未接入 CI）

当前手动顺序（在仓库根，PATH 先补 `$HOME/.local/bin`）：

```bash
export PATH="$HOME/.local/bin:$PATH"
nsh check preview
nsh test preview
python3 scripts/verify-tokens.py
bash scripts/build-preview.sh
node scripts/verify-cdp.mjs
python3 scripts/verify-pixels.py
python3 scripts/verify-contrast.py
node scripts/verify-perf.mjs
```

建议的 GitHub Actions / 任意 CI：

1. **环境准备**：NSH >= 0.11（加入 PATH）、Node >= 22、Python 3、Chrome/Chromium；缓存 runtimes/构建目录。无头容器可用本地静态 server 指向打包产物，`node scripts/verify-cdp.mjs --url http://127.0.0.1:PORT/`，避免依赖线上网络状态。
2. **硬卡点**：`nsh check preview`、`nsh test preview`、`verify-tokens.py`、`build-preview.sh`（＋修复后加入 `verify-cdp`、`verify-pixels`、`verify-contrast`）。
3. **当前注意**：`verify-cdp.mjs` 与 `verify-contrast.py` 因上述真实缺陷会退出 1；在总控修复 `GlassSwitch` 命中与对比度 token 前，CI 可先把这两步设为“记录但不阻断”（`continue-on-error`），修复后改为硬卡点，不要通过放宽阈值让它们变绿。
4. **基线**：`baseline/` 随 PR 评审显式更新（`--update-baseline`），CI 不自动改写基线；截图/报告作为 artifact 上传。
5. **部署**：只在发布流程/人工触发时运行 `scripts/deploy-preview.sh --confirm`，并校验 `curl -sI`。

## 5. 无头环境无法验证 / 只记录为限制的项

| 项目 | 原因 | 当前处理 |
|---|---|---|
| 真机 GPU 连续动效手感与 60fps | 无头 Chrome 为 SwiftShader 软件渲染且共享机负载高；rAF p90 233ms 不可信 | 只记录 perf；标注限制；真机需 `NSH_FPS=1 nsh run preview/App.tsx --fps` 与人工体验 |
| 无 shader 真机降级观感 | 无头始终有 SwiftShader WebGL，`shadersAvailable()` 走真分支；Linux/GPUI 不绘制 `backdropFilter` 的兜底未实测 | 代码路径审阅 + `docs/material.md §5` 记录，未视觉验证 |
| 系统级 `prefers-reduced-motion` / OS 深色跟随 | 脚本未模拟系统设置；`nsh test` 只测显式 `setColorScheme` | 代码路径审阅（`reduceMotion()`/`colorScheme()`），标记未真机验证 |
| 第三方应用缺 token 的运行时表现 | 需建临时消费者应用；本 lane 不改仓库外代码 | 以 `nsh check` 校验为准；见 `docs/theming.md §6` 排查步骤（架构评审 RS-77 有 `/tmp` 实验） |
| 真实触摸设备 / Safari / Firefox / 高 DPI 字体差异 | 仅 Chrome headless Linux 1280×900、390×844 | 未覆盖，需真机与跨浏览器复核 |
| 动态源（视频/实时图表）上玻璃性能 | Gallery 为静态底图 | 未测；设计语言给降级策略（`renderScale`/层数/`sheen`） |

## 6. 文档/技能/链接检查（手动）

本次执行：

```bash
python3 - <<'PY'
import re, pathlib, sys
root = pathlib.Path('.')
docs = ['README.md','AGENTS.md','docs/api.md','docs/material.md','docs/theming.md',
        'docs/motion-and-performance.md','docs/verification.md','docs/design-language.md',
        'skills/nsh-glass/SKILL.md','skills/nsh-glass-verify/SKILL.md','scripts/README.md']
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

技能格式：`skills/nsh-glass/SKILL.md`、`skills/nsh-glass-verify/SKILL.md` 均以 `---` YAML frontmatter 开头，含 `name`（与目录同名）与 `description`；命令与路径已在仓库内实测（`nsh`、脚本、文件均存在）。
