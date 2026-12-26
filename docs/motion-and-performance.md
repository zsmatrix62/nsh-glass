# 动效与性能

> 规范数值与原则以 [`design-language.md`](design-language.md) §5（动效）与 §8（性能与降级）为准；本文记录实现位置、降级行为与真实验证数据。
> 实测原始数据：[`docs/verification/perf-20261226T123205Z.md`](verification/perf-20261226T123205Z.md) / `.json`（2026-12-26 UTC）。

## 1. 弹簧与时长（实现对照）

代码位置：`src/surface.tsx`（GlassSurface）、`src/controls.tsx`（GlassButton / GlassTabs / GlassSwitch / GlassButtonGroup）。

| 用途 | 弹簧 stiffness / damping | frameRate | 目标值 | 备注 |
|---|---|---|---|---|
| `GlassSurface` 悬停受光 `soft` | 160 / 22 | 60 | `sheen/bulge` 0 → 0.85 | 柔和跟随 |
| `GlassSurface` 指针位置 `follow` | 240 / 28 | 60 | `sx/sy` 跟随指针 | 死区 0.75pt |
| `GlassSurface` 指针离开回中 | 300 / 26 | 60 | 0 | 与 `GlassButton` 离开相同 |
| `GlassSurface` 悬停鼓胀 `hoverX` | 289 / 14.3 | 60 | `growX` 1 → 1.03 | 只有 `swell` 时启用 |
| `GlassSurface` 悬停鼓胀 `hoverY` | 144 / 8.2 | 60 | `growY` 1 → 1.02 | 宽快高慢 → 液滴回弹 |
| `GlassSurface` 按压 `pressSpring` | 256 / 19.2 | 未声明（屏幕最高） | `press` 0 ↔ 1 | 仅 `pressable` |
| `GlassButton` 悬停鼓胀 | 289 / 14.3；144 / 8.2 | 60 | `growX` 1.04、`growY` 1.028 | 主/幽灵共用 |
| `GlassButton` 指针跟随 `followX` | 520 / 36 | 60 | `x/y` 跟随指针 | 死区 0.75pt |
| `GlassButton` 按压 | 256 / 19.2 | 未声明（屏幕最高） | `press` 0 ↔ 1；`bulge` 0.9 → 1.35 | 松开 `press`→0、`bulge`→over?0.9:0 |
| `GlassTabs` 选中片 | 300 / 24 | 默认 | `lensX = 4 + i*84` | `reduceMotion` 直接 `.set` |
| `GlassSwitch` 旋钮位移 | 256 / 15 | 默认 | 3 ↔ 27 | `reduceMotion` 直接 `.set` |
| `GlassSwitch` 镜片鼓胀 | 440 / 24 → 140ms 后 240 / 18 | 默认 | 1 → 1.55 → 1 | 新点击先清旧 timer；`reduceMotion` 跳过 |

- 形变与按压：shader `grow = 1 + 0.024 * press`（`press=1` → 1.024）；`GlassSurface` 悬停 `growX/growY` 见上表；`GlassButton` 按住时 `bulge=1.35`。
- 所有弹簧都从**当前值**直接重定向到新目标，天然可中断/连点；不先归零重播。
- 指针位移死区 `0.75pt`（`GlassSurface` 与 `GlassButton` 的 `onMouseMove` 均判断 `Math.abs(dx) > 0.75 || Math.abs(dy) > 0.75` 才重开弹簧），减少指针停留时每帧重绘。
- 显式定时器：`GlassSwitch` 的 `140ms`（`lens` 从 1.55× 回落，重复切换/`reduceMotion`/卸载均 `clearTimeout` via `cleanup`）；Gallery `ToastManager` 的 50ms ticker 仅在 `shownToast()` 非空时启动并在 effect cleanup 中停止。
- 没有装饰性循环动画、没有用 JS 定时器逐帧写 signal、不读 `nsh.time` 驱动常驻动画。

## 2. `sheen` / `swell` / `pressable` 与 `reduceMotion()`

- `sheen`（`GlassSurface` 默认 `true`）：`false` 时 `onMouseMove`/`onMouseLeave` 不更新 `sx/sy`，也不驱动 `sheen/bulge` 悬停受光弹簧；`swell` 仍可独立开启。要完全静态请在系统/应用层 `reduceMotion()` 为真，或不要依赖悬停交互。
- `swell`（默认 `false`）：开启悬停液滴鼓胀，并仅此时给 `Shader` 绑定 `transform` 合成层；不开时不建该合成层。
- `pressable`（默认 `false`）：开启按压缩放（shader `press` 弹簧）；`GlassButtonGroup` 作为整块玻璃同时开 `swell pressable`；`GlassButton` 自带按压手感，不等同于 `pressable` 封装。
- `reduceMotion()`（`import { reduceMotion } from "nsh"`）：
  - `GlassSurface`：`still()` 为真时 `onMouseMove`/`onMouseLeave` 直接返回；`onPressDown/Up` 不启动 `press`；`swell` 的 `growX/growY` 不变化；`GlassTabs` 的 `effect` 直接 `lensX.set(...)`；`GlassSwitch` 的 `effect` 取消挂起 timer、`x.set(to)` 并跳过 1.55× 镜片鼓胀；`GlassButton` 的 `move` 提前返回、按压 `onPressDown/Up` 直接 return（不瞬时鼓胀），`leave` 直接落位。
  - 静态光学（受光、折射、边缘色散、阴影）完全保留；去掉的只是时间维度；状态变化仍有颜色/文字/形状表达。
- 本仓库无头验证脚本未自动模拟系统 `prefers-reduced-motion`（仅代码路径审阅 + `nsh test` 行为测试不覆盖）；真机/low-level 模拟见 `docs/verification.md` 已知限制。

## 3. `frameRate: 60` 与 `<Each>`

- `frameRate: 60` 声明在柔和跟随类弹簧（`soft`、`follow`、`hoverX`、`hoverY`、`GlassButton` 的 `soft/hoverX/hoverY/followX`、归零弹簧），作用：NSH 给这些动画声明最高 60Hz，ProMotion 屏上不必每帧重绘 shader，曲线与时长不变；按压反馈 `pressSpring` 不声明 `frameRate`，保持屏幕最高帧率以跟手（`design-language.md §5.1/§5.2`）。
- `<Each>`：列表/选项用 `<Each of={...} key="index">` 或稳定 key（Gallery 中表面 `SURFACES`、外观 `APPEARANCES`、底图 `BACKGROUNDS`、GlassTabs 的 `options` 等）；避免用 `.map` 或高频 signal 条件替换重建有状态子树/材质层。`GlassButtonGroup` 的 `items` 是固定数量动作数组（次数少），实现用 `items.map`；有状态动态列表应优先 `<Each>`。
- 重绘纪律：只有 `swell` 玻璃绑定 transform 合成层；不要在每帧写 signal；不为了省成本删光学项（见 `design-language.md §8`）。

## 4. 实测记录（本次运行，真实数据）

来源记录：

- `docs/verification/perf-20261226T123205Z.md`（`node scripts/verify-perf.mjs`）
- `docs/verification/cdp-20261226T122624Z/cdp-report.md`（`node scripts/verify-cdp.mjs`）
- `docs/verification/pixels-20261226T123205Z.md`（`python3 scripts/verify-pixels.py`）

### 4.1 打包体积（`.nsh/out/web/NSH Glass`）

- 127 个文件，原始总量 **18,616,641 bytes（17.75 MB）**，gzip 估算 **12,392,957 bytes（11.82 MB）**（含预先压缩的 `.gz`/`.br` 与底图）。
- 最大文件：`nsh.0c5bf02ad2.wasm` 7,687,923 bytes（已有 `.br` 2,016,481 bytes / `.gz` 2,413,964 bytes）；`nsh-syntaxes.ea0da56d04.bin` 921,717 bytes；8 张底图各约 100–550 KB。
- 说明：体积主要是 NSH 运行时 wasm/语法资源与预览底图；第三方只导入库时不会拉整个预览应用（阶段 4 发布时需确认 `nsh add` 拉取范围，见架构评审）。

### 4.2 `nsh test preview --trace`（无头测试引擎，commit 操作数/µs）

本次记录（每次运行毫秒级数字会有波动，以 `perf-*.json` 为准）：

| 步骤 | items | ops | commit µs | mount items | turn µs |
|---|---|---|---|---|---|
| `open(preview/App.tsx)` 首帧 | 4532 | 4025 | ~37,000 | 4532 | — |
| 首帧 `perf first frame` | — | — | eval ~15,700 µs / total ~45,400 µs | — | — |
| `press(确认操作)` | 22 | 5 | ~150 | 22 | ~180 |
| `press(切换底图：霞光雪山)` | 110 | 102 | ~500–900 | 110 | ~600–950 |
| `press(切换底图：极光渐变)` | 315 | 232 | ~750–880 | 315 | ~840–950 |
| `press(分段：月)` | 20 | 8 | ~330–410 | 20 | ~360–460 |
| `press(表面：磨砂)` | 44 | 29 | ~250–330 | 44 | ~290–385 |
| `press(表面：通透)` | 44 | 29 | ~250–330 | 44 | ~280–375 |
| `press(表面：混合)` | 44 | 29 | ~250–320 | 44 | ~280–372 |
| `press(外观：浅色)`（system 默认已浅色） | 27 | 11 | ~170–230 | 27 | ~200–300 |
| `press(外观：深色)` | 530 | 529 | ~3,900–5,100 | 530 | ~4,000–5,200 |
| `press(打开 Dialog)` | 74 | 83 | ~1,500–1,900 | 74 | ~1,600–2,000 |

含义：表面切换是轻量重绘（29 ops / ~0.3ms，只重算 shader uniform/少量节点）；底图切图需要 100–300 ops / <1ms；亮暗切换中 `外观：深色`/`系统` 会换整套 token，提交 500+ ops / ~4–5ms（仍低于 16.7ms 帧预算，但比表面切换贵，属预期）；初始挂载 4025 ops / 4532 items（~37ms，首帧 total ~45–71ms）是冷启动成本，包含全部 Gallery。

### 4.3 CDP：加载、资源与粗略帧间隔（无头 SwiftShader，非真机结论）

本次记录（`--headless=new --disable-gpu`，机器 8 cores Intel Xeon Platinum，loadavg 6.68 / 5.17 / 3.68 → 6.29 / 5.17 / 3.71）：

- WebGL 渲染器：`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`（软件渲染）。
- 导航资源：`nsh.*.wasm` 7,687,923 bytes（decoded）/ 解码传输耗时 ~1.63s（无缓存、CDN）；JS `nsh.06d725f4ad.js` 290,885 bytes ~21ms；`app.3f75695b63.js` 93,168 bytes ~18ms；底图约 40–55ms 各张。
- 页面可交互近似耗时（导航 → 查到「确认操作」且出现 shader canvas）：**3,667–4,491 ms**（轮询粒度 50ms，含 wasm 初始化与 SwiftShader shader 首帧；真机/有缓存会不同）。
- 交互采样期间 rAF（采样 1.6s，模拟悬停/按住/松开）：25 帧 / 1,713ms，mean 69ms，median 16.7ms，p90 233ms，max 233ms；delta 序列可见 16.6ms 连续帧夹着 250–333ms 长间隔。
- **解读边界**：这是无头 SwiftShader 软件渲染 + 共享机器高负载（loadavg ~6）+ CDP 驱动事件的粗略观测，**不能**用作 60fps 结论或手感验收；长间隔很可能是软件着色与主线程争用，不是真机表现，也不是“性能回归”的定量证据。真机验收必须用下面命令。

### 4.4 真机 / 非无头测量方法

- 真机目标：60fps（高刷设备按压反馈可更高）；持续低于 50fps 视为需要简化（`design-language.md §8`）。
- 真机运行（在 nsh-glass 仓库根）：
  ```bash
  export PATH="$HOME/.local/bin:$PATH"
  NSH_FPS=1 nsh run preview/App.tsx --fps
  ```
  （或 `nsh run preview --fps` 按 CLI 支持；按 `design-language.md §8` 记录 FPS / 帧耗时 / CPU / GPU，同机复跑对比，不跨机器直接比数字。）
- 观察点：三表面切换后持续悬停/按住 GlassButton 的手感与帧率、亮/暗切换瞬时掉帧、滚动长 Gallery 时玻璃层重绘、移动端 390×844 宽度下的命中与滚动。
- 回归记录建议：同一机器、同一底图、同一操作序列；保存 `--trace` 操作数（数量级回退）与 `--fps` 读数；无头脚本仅作视觉/交互真帧与体积回归。

## 5. 当前性能限制与已知风险

- **真机 GPU 连续动效手感待真机确认**：本次仅在无头 SwiftShader 下采集，未在真机 GPU 上量测连续弹簧帧率与观感。
- **无 shader 降级待真机实测**：`shadersAvailable() === false` 的静态路径本机无法触发（无头始终有 SwiftShader WebGL）；并用 `backdropFilter` 依赖宿主是否绘制，Linux/GPUI 兜底可读性待实测（见 `docs/material.md §5`）。
- **`reduceMotion` 与系统跟随外观**未做系统级真机验证，只做了代码路径审阅与 `nsh test` 显式切换断言。
- **动态源**：玻璃叠在视频/实时图表/滚动重绘源上的成本未测；设计语言建议降 `renderScale`、减层数、关闭非必需 `sheen`/`swell`，不要删光学。
- **体积**：打包产物 ~18.6MB 原始 / ~12.4MB gzip 估算；未做第三方导入仓库体积优化（需先看架构评审结论）。

## 6. 性能改动红线（重申）

任何性能优化不得改变现有视觉风格：不得删天光、折射、色散棱线、边缘光学；不得用静态 blur 替代默认材质；`reduceMotion` 只降时间不降静态材质；只允许降 `renderScale`、裁剪计算带、减少重绘/帧率、减少玻璃层数/动态源 overlay；改动后必须重跑 `verify-cdp` / `verify-pixels` 并附真机证据（如适用）。
