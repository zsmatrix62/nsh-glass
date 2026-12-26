# scripts/ — 打包、部署与验证管线

全部脚本从**仓库根**运行，失败非零退出；验证结果写到 `docs/verification/`（带 UTC 时间戳）。不引入 puppeteer/playwright/PIL 重依赖：CDP 用 Node 24 内置 WebSocket，像素解码用 Python 标准库。

环境：`export PATH="$HOME/.local/bin:$PATH"`；`/usr/bin/google-chrome`（或 PATH 中 `google-chrome`）、Node >= 22、Python 3、NSH >= 0.11。

## 快速运行

```bash
export PATH="$HOME/.local/bin:$PATH"
cd /path/to/nsh-glass

bash scripts/build-preview.sh          # 打包 .nsh/out/web/NSH Glass + favicon + 校验非空
python3 scripts/verify-tokens.py       # 61 token 三处一致 + src/ 零 raw hex
node scripts/verify-cdp.mjs            # CDP 截图/交互/错误/溢出/过程帧（默认线上 URL，可 --url）
python3 scripts/verify-pixels.py       # 像素统计/基线回归（读取最新 cdp-* 运行目录）
python3 scripts/verify-contrast.py     # WCAG 对比度配对
node scripts/verify-perf.mjs           # 体积 + --trace 操作数 + CDP 加载/粗略 rAF
bash scripts/deploy-preview.sh         # 默认 dry-run；--confirm 才写 /home/kyle/prototypes/nsh-glass/
```

## 各脚本

### `scripts/build-preview.sh`

- 输入：`preview/`、根库、`nsh` CLI；可选 `--out DIR`（默认 `.nsh/out/web`，`.gitignore` 已忽略）。
- 动作：`nsh package preview --target web --out DIR` → 找到含 `index.html` 的产物目录 → 幂等注入 `<link rel="icon" href="data:,">` → 校验文件数 >=5 且总字节 >=100000。
- 输出：终端最后一行 `APP_DIR=...`；退出码 0 成功 / 1 失败。
- 最近运行：`✓ Packaged ...`，`127 files, 18616641 bytes`，favicon 已注入，退出 0（2026-12-26）。

### `scripts/deploy-preview.sh`

- 输入：`build-preview.sh` 产物（默认自动构建；`--skip-build` 复用 `.nsh/out/web`）；`--target`（默认 `/home/kyle/prototypes/nsh-glass/`）、`--url`（默认 `https://proto.eeerr.cc/nsh-glass/`）。
- 行为：先打印产物规模、目标目录与校验 URL；**默认 dry-run，不写任何文件**；只有 `--confirm` 才 `rsync -a --delete`、校验目标 `index.html` 含 favicon、`curl -sI` 检查 HTTP 200/3xx。
- 输出：终端摘要；退出码 0（dry-run 或部署成功）/1（产物无效、favicon 丢失、HTTP 非 2xx/3xx）。
- 最近运行：`--skip-build` dry-run 退出 0，`DRY-RUN：未写入目标目录`；本阶段无代码变化，**未**执行 `--confirm`。

### `scripts/verify-tokens.py`

- 输入：`src/theme.ts`（正则解析 `GLASS_REQUIRED_TOKENS`）、`preview/theme.json`、`theme.tokens.json`、`src/*.ts(x)`（去注释后扫 `#hex`）。
- 检查：61 项且无重复；preview light/dark 全含且 `glass-*` 成对；`theme.tokens.json` 恰好 61 项且与 preview 值相等；`src/` 零 raw hex。
- 输出：`docs/verification/tokens-<ts>.json`（或 `--out`）。
- 最近运行：退出 0，`required=61 preview_glass=61/61 tokens=61/61 raw_hex=0`。

### `scripts/verify-cdp.mjs`

- 输入：`--url`（默认 `https://proto.eeerr.cc/nsh-glass/`；本地 serve 可传 `http://127.0.0.1:PORT/`）、`--out-dir`（默认 `docs/verification/cdp-<ts>`）、`--viewports`（默认 `1280x900,390x844`）、`--chrome`。
- 行为：启动 `chrome --headless=new --no-sandbox --disable-gpu --remote-debugging-port=...`，原生 CDP 连接；采集：
  - 亮/暗 × `hybrid/liquid/frosted` × 两视口截图（12 张）；
  - 同状态重复截图（4 张，供像素确定性）；
  - GlassButton 悬停→按住→松开过程帧（5 张，真实 `Input.dispatchMouseEvent` + 定时截图）；
  - console error / pageerror / Log error / HTTP >=400 / loadingFailed；
  - 横向溢出（`documentElement.scrollWidth` vs `innerWidth`、`body`、`.nsh-scroll`，亮暗各一次/视口）；
  - 交互：表面切换、外观切换（检查可见状态文案）、GlassTabs、GlassSwitch（中心/旋钮位置 vs 轨道空余侧分别点击）、GlassButtonGroup、GlassButton 计数、底图切换、Dialog 打开与 Esc 关闭、移动端 GlassTabs。
- 输出：`cdp-<ts>/` 下 PNG + `cdp-report.json` / `cdp-report.md`；退出码 0 全过 / 1 有错误或检查 FAIL（页面报错、404、溢出、交互失败）。
- 最近运行：退出 **1**，29 检查 27 PASS / 2 FAIL（GlassSwitch 点击中心/旋钮无响应，空余侧 PASS），0 console error / 0 404 / 无横向溢出；21 张截图。无头 WebGL 为 SwiftShader。
- 注意：无头 SwiftShader 只验证视觉/交互/真帧，不评真机帧率。

### `scripts/verify-pixels.py`

- 依赖：仅 Python 标准库（`zlib`/`struct` 实现 8-bit RGB/RGBA 非隔行 PNG 解码）。
- 输入：`--run`（默认最新 `docs/verification/cdp-*`）、`--baseline`（默认 `docs/verification/baseline/`）、`--update-baseline`、`--out-prefix`。
- 检查（固定阈值）：
  - 确定性：max 通道差 ≤ 2 且差 >8 像素占比 ≤ 0.05%；
  - 亮/暗差异：mean ≥ 2.0 且 >8 占比 ≥ 5%；
  - 三表面两两差异：mean ≥ 0.15 且 >8 占比 ≥ 1%；
  - 按压过程帧（裁到按钮区域，含 36px 阴影 pad）：按住 mean ≥ 0.5 / >8 ≥ 3%；松开 ~35ms mean ≥ 0.3 / >8 ≥ 1%；早期帧 max ≥ 10 且 >2 ≥ 1%；松开 ~385ms 回到悬停态 mean ≤ 2 且 >8 ≤ 0.5%；
  - 基线：报错阈值 mean ≤ 1.0、>8 占比 ≤ 0.5%（8 张：亮/暗 × 三表面桌面 + 移动 hybrid）。
- 输出：`pixels-<ts>.json/.md`；缺失基线或 `--update-baseline` 时写入 `docs/verification/baseline/`（8 张 + `baseline.json`）。
- 最近运行：退出 0，32 项全通过（确定性 mean/max 0；亮暗 mean 17.58–73.39、>8 占比 73–95.9%；表面差异 mean 5.56–39.74；按压过程帧全部达标；基线回归 mean 0）。

### `scripts/verify-contrast.py`

- 输入：`preview/theme.json`（`cssVars.light/dark`）与 `theme.tokens.json`（先校验两者一致）；`--out-prefix`。
- 方法：以 `background` 为不透明基底，按 alpha 逐层合成 popup/card tint/fallback/button/tabs 等底色，按 WCAG 2.1 相对亮度算对比度；54 个配对，阈值正文 4.5、大字/UI 3.0。近似估算，不含真实底图与 `calm` 像素级影响。
- 输出：`contrast-<ts>.json/.md`（列全部配对与未达 AA 配对）。
- 最近运行：退出 **1**，54 配对 45 通过 / 9 失败：
  - `glass-text-faint` on popup/card/fallback：亮 3.10–3.14、暗 3.63–3.64（<4.5）；
  - `glass-switch-off` vs card tint：亮 1.39、暗 1.48（<3.0）；
  - `glass-knob` on `glass-switch-off`（亮）1.50（<3.0）。

### `scripts/verify-perf.mjs`

- 输入：`--url`、`--app-dir`（默认 `.nsh/out/web`）、`--skip-build`、`--out-prefix`；默认自动执行 `build-preview.sh`。
- 采集：机器/loadavg；打包文件数/总字节/gzip 估算/主要文件；`nsh test preview --trace`（stdout 步骤与 stderr perf 按序配对，首帧/初始 commit/表面/底图/外观切换步骤 ops、µs、mount items、turn、event js）；CDP（Chrome 版本、SwiftShader 渲染器、导航与 wasm/js 资源耗时、页面可交互近似耗时、模拟悬停/按压期间 rAF 分布）。
- 输出：`perf-<ts>.json/.md`，报告内写明 SwiftShader + 共享机负载限制；退出码 0 采集成功 / 1 关键步骤失败。
- 最近运行：退出 0；产物 127 文件 18,616,641 bytes（gzip 估算 12,392,957）；trace 29 步首帧 total 46,761µs、初始 commit 4025 ops/~37ms、表面切换 29 ops/~0.3ms、底图切换 102–232 ops/~0.5–0.9ms、深色切换 529 ops/~3.9ms；CDP 可交互 ~3,667ms，rAF 25 帧 mean 69ms/median 16.7ms/p90 233ms（无头软件渲染，不作真机帧率结论；真机用 `NSH_FPS=1 nsh run preview/App.tsx --fps`）。

## 记录与限制

- 实跑记录在 `docs/verification/`；说明与验证矩阵见 `docs/verification.md`。
- 当前两个脚本非零退出是**真实发现**（GlassSwitch 点击命中、token 对比度），不是脚本自身故障；不要通过改阈值掩盖，交总控修复 `src/`/theme 后复跑。
- 无头环境不能验证：真机 GPU 手感/帧率、无 shader 真机降级、OS 级 reduceMotion/深色跟随、真实触摸与其它浏览器；详见 `docs/verification.md §5`。
