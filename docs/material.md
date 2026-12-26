# 材质实现说明（WGSL）

> 面向维护者。**规范（视觉定义、参数公式、红线）以 [`design-language.md`](design-language.md) §2–§3、§8 为准**；本文只说明当前代码如何映射到 uniform 与 shader 分支，以及哪些地方容易改坏。
> 实现文件：`src/surface.tsx`（`GLASS` WGSL + `GlassSurface` + 静态降级）、`src/controls.tsx`（`GlassButton` 直接复用 `GLASS`；其余控件通过 `GlassSurface`）、`src/theme.ts`（tint/token 读取）。

## 1. Uniform 契约

`GLASS` 的 `struct Uniforms`（`src/surface.tsx`）：

```wgsl
struct Uniforms {
  press: f32,        // 按压鼓胀 0..1（pressSpring 驱动）
  bulge: f32,        // 受光/鼓胀强度 0..0.9..1.35（悬停 sheen / 按压 bulge）
  touch: vec2f,      // 指针位置（相对中心，pt）→ 指针柔光斑与触达范围
  half: vec2f,       // 尺寸半宽半高（pt），由 onLayout 更新
  radius: f32,       // 圆角
  tint: vec4f,       // 玻璃底色（来自 token 的 rgba/hex，按 variant/控件选择）
  light: vec2f,      // 指针光方向来源（与 touch 同值，用于 follow 棱边）
  surface: f32,      // 0 hybrid / 1 liquid / 2 frosted
  appearance: f32,   // 0 暗色 / 1 亮色
  bright: f32,       // 1 = 跳过暗色亮度上限（仅开关白色旋钮等 allowBright 发光件）
}
```

| 字段 | `GlassSurface` 写入 | `GlassButton` 写入 |
|---|---|---|
| `press` | `animated press`（仅 `pressable` 时驱动，否则保持 0） | 内层 Button `onPressDown/Up` 驱动 `pressSpring` |
| `bulge` | `animated sheen`（悬停目标 0.85） | `animated bulge`（悬停 0.9，按住 1.35） |
| `touch` | `[sx, sy]`（`follow` 240/28，指针死区 0.75pt） | `[x, y]`（`followX` 520/36，死区 0.75pt） |
| `half` | `[size().w / 2, size().h / 2]`，`onLayout` 更新 | `[size().w / 2, size().h / 2]`，由 `onLayout` 实测内容自适应宽高（默认 minWidth 176/148、minHeight 48） |
| `radius` | `props.radius ?? 24`（响应式） | 实测 `size().h / 2`（默认 24，胶囊） |
| `tint` | `props.tint ?? glassTint(variant)` | `tone === "primary" ? glassTintButton() : glassTintButtonGhost()` |
| `light` | `[sx, sy]` | `[x, y]` |
| `surface` | `surfaceNum(props.surface)`（缺省读全局 `glassMode()`） | `surfaceNum(props.surface)` |
| `appearance` | `colorScheme() === "light" ? 1 : 0` | `colorScheme() === "light" ? 1 : 0` |
| `bright` | `props.allowBright === true ? 1 : 0` | `0`（按钮不豁免） |

维护要点：

- **两处 writer 必须同步**：向 `Uniforms` 增删字段时，`GlassSurface` 与 `GlassButton` 的 `uniforms={{...}}` 都要更新并传值；漏传 `appearance` 会让亮色退化为暗色叠加，漏传 `surface` 会让三表面切换失效，漏传 `bright` 会把开关白色旋钮压暗。
- `GlassSurface` 的 `variant`/`radius`/`tint`/`renderScale` 与 `GlassButton` 的 `tone` 都在 JSX/响应式函数中按需读取 props，不在组件体一次性缓存；`GlassButton` 的 `half`/半径/指针中心来自 `onLayout` 实测尺寸。
- `half` 任一维 < 1 时 shader 直接 `return vec4f(0.0)`（布局尚未测量完成的首帧不画）。
- `GLASS` 里所有颜色运算只使用传入的 `tint` uniform 与底图采样；WGSL 源码内没有 raw hex / 固定颜色常量（除光学方向与天光/冷反光的无量纲色向量，这些是材质光学公式的一部分，不是主题色；规范见 §3.1）。
- `reduceMotion()` 完全在 JS 侧处理，不改 shader 结构；静态光学（受光/折射/边缘/阴影）保留，指针/悬停/按压弹簧不启动（GlassButton 按压不瞬时鼓胀；GlassSwitch 140ms timer 清理）。
- `GLASS` 内新增两个可读性因子：亮色表面亮度下限（`floorL = mix(0.44, 0.43, liquid) + 0.04 * frosted`，向 tint/冷白混合抬升过暗表面）与暗色表面亮度上限（`ceilL = 0.10`，在体积受光/指针高光之后压住过亮表面；阶段 3g 在边缘光学之后对 `depth > 8` 内容区再次施加，保留最外 8px 亮核/棱线；`bright=1` 的白色旋钮跳过）。

## 2. 三表面参数与 uniform 映射

`surface` 数值由 `src/theme.ts` 的 `MODE_NUM` 给出：`hybrid=0`、`liquid=1`、`frosted=2`；`surfaceNum()` 负责映射。shader 内：

```wgsl
let liquid  = clamp(1.0 - abs(uniforms.surface - 1.0), 0.0, 1.0);
let frosted = clamp(uniforms.surface - 1.5, 0.0, 1.0);
```

- `hybrid`（surface=0）：`liquid=0, frosted=0`；边带 `bezel = min(short*0.40, 30)`；弯折 `2.7`；`calm` 暗色上限 `0.085`（亮色 `0.085 + 0.06*frosted*lightMode`）；tint 权重 `1`；`rimDim=1`；指针追光启用（`follow = bulge*(1-frosted)`）；亮色亮度下限 `floorL = 0.44`。
- `liquid`（surface=1）：`liquid=1, frosted=0`；边带更宽 `min(short*0.54, 40)`；弯折 `3.5`；`calm` 暗色上限 `0.085`；`held` 混合强度 `0.50`；tint 权重 `1 - 0.72 = 0.28`；指针追光最明显；性能略高（边带宽）；亮色亮度下限 `floorL = 0.43`（暗底图上避免深墨文字不可读，同时保留通透折射）。
- `frosted`（surface=2）：`liquid=0, frosted=1`；边带同 hybrid；`follow=0`（光始终来自正上方）；磨砂染色 `tone = clamp(0.1176 + l*(0.83 - 0.405*l), 0, 1)`，milky 饱和 `×1.3`；`calm` 暗色上限 `0.085`（亮色加 `0.06`）；`held` 混合强度 `0.98`；`rimDim=0.70`；亮色亮度下限 `floorL = 0.48`。
- 具体视觉定义与对比表见 `design-language.md §2`；实现中的完整公式以 `src/surface.tsx` 的 `GLASS` 字符串为准，修改前先对照规范并更新 `design-language.md`（除非只是重构不改变行为）。

## 3. 渲染管线（按 `shade(uv)` 顺序）

1. **形状**：圆角矩形 SDF `sdf2(p, box, rr)`，`p = (uv - 0.5) * nsh.size / grow`；`grow = 1 + 0.024 * press`；`inside = 1 - smoothstep(-0.75*pixel, 0.75*pixel, d)`；`depth = max(-d, 0)`。
2. **材质权重**：`liquid/frosted` 如上；`lightMode = clamp(appearance, 0, 1)`；`lightDim = 1 - 0.55*lightMode`。
3. **指针光**：`touchN = exp(-|q|² / max(4200, 0.10*half²))`，`q = p - touch`；`follow = clamp(bulge,0,1)*(1-frosted)`；受光方向 `L = normalize(mix(KEY, ptrDir, follow))`，`KEY=(-0.5,-0.866)`，`TOP=(0,-1)`。
4. **折射采样**：
   - 边带 `bezel = min(shortSide*(0.40+0.14*liquid), 30+10*liquid)`；`far = thrown(depth, bezel)`。
   - 法线 `grad` 只在 `depth < bezel*1.3 + 6` 计算（带外省 4 次 SDF）；`far > 0.003` 时做 3 抽头逐通道色散采样 `through()`（`bend` 沿法线、`R/G/B` 分别 ×0.985/1.000/1.015；抽头还带指针按压偏移 `q*0.10*min(bulge,1.6)*touchN`），否则单点 `behind()`。
   - 采样入口 `sample_backdrop(p * inv + 0.5)`，`inv = 1/nsh.size`；内部解析度由 `renderScale` 决定（见 §6）。
5. **磨砂染色**：`frosted > 0.001` 时按 `FROSTED` 曲线把背后压成奶色调（低饱和/提亮），再与 `c` 按 `frosted` 混合。
6. **保对比**：先保存 `edgeRaw = c`（供边缘光取环境色）；`held = calm(c, 0.085 + 0.06*frosted*lightMode)`，内部按 `smoothstep(4, 28, depth) * (0.92 - 0.42*liquid + 0.06*frosted)` 混向 `held`；饱和度 ×1.16；再按 `tint.a * (1 - 0.72*liquid)` 叠 tint。
7. **亮度保底/上限**：亮色（`lightMode > 0`）在 tint 后若 `luminance(c) < floorL`，向 `mix(tint.rgb, (0.94,0.97,1.0), 0.5)` 混合抬升（hybrid 0.44 / liquid 0.43 / frosted 0.48）；暗色在步骤 8–9（含受光/指针高光）之后若 `luminance(c) > ceilL = 0.10`，向深色 `(0.03,0.05,0.09)` 混合压低，且在边缘光学之后对 `depth > 8` 再压一次（保留最外 8px 棱线亮核），保证亮底图上白字/标签 AA；`bright=1`（`allowBright` 白色旋钮）跳过该上限。
8. **受光/体积**：顶部冷色天光（0.08 × topness²）、左上角柔光（0.07）、斜向柔光带（0.045）、底部内暗（0.10）；亮色 `lightMode` 下天光/角光按 `lightDim` 减弱，斜向带系数 `mix(1, 0.5, lightMode)`。
9. **指针高光**：`+ (1, 0.99, 0.97) * touchN * (0.08 + 0.20*bulge) + touchN³ * 0.14`（不随 `lightMode` 变暗，是玻璃表面光源）。
10. **边缘光学（非白描边）**：只在 `depth < max(bezel*1.3, 28)` 计算：
   - `env = clamp(edgeRaw, 0, 1.6)` 是折射到的真实底图颜色；`envLit = smoothstep(0.03, 0.55, luminance(env))`；`hue = env / maxChannel`。
   - 所有边缘光都是 `glow` / `prism` / 背光回升 / 菲涅尔项基于 `env`、`hue` 计算，**没有常量白色描边**。
   - `litArc` 由法线与受光方向 `L` 决定，`follow=1` 时指针侧 ≈2.8×、背侧 0.6×；固定光用 `fixedSide` 让左上更亮、整圈不同亮。
   - 色散棱线 `prism = vec3f(rimLine(depth + 1.5), rimLine(depth), rimLine(depth - 1.5))`，R/G/B 沿法线错开约 1.5px；`rimDim = 1 - 0.30*frosted` 让磨砂边缘光收 30%。
   - 完整项与公式见 `design-language.md §3.3`。
11. **投影与输出**：形状内部像素直接返回 `vec4f(body, 1.0)`；外部由 `s1`（下偏移 12，衰减 14）+ `s2`（贴边 2.2）合成柔影，亮色下强度 `mix(1, 1.35, lightMode)`、上限 `mix(0.68, 0.78, lightMode)`；无外发光描边。

## 4. `appearance` uniform（亮/暗）

- 来源：JS 侧 `colorScheme() === "light" ? 1 : 0`（`nsh` 响应式读取），由 `GlassSurface` 与 `GlassButton` 每处传到 `uniforms.appearance`。
- shader 侧：`lightMode = clamp(uniforms.appearance, 0.0, 1.0)`；当 `appearance = 0`（暗色）时 `lightDim = 1`、天光/斜向带/投影系数全为暗色原值 → **暗色视觉不回归**。
- 亮色（`appearance = 1`）：① 天光/角光 ×0.45（`1 - 0.55`）；② 斜向柔光带 ×0.5；③ 外部投影强度 ×1.35、上限 0.68→0.78；④ 表面亮度下限按 hybrid/liquid/frosted 分档抬升，保证深墨文字在暗底图上 ≥AA；⑤ `calm` 的 frosted 上限仅在亮色加 0.06；不改变暗色既有光学路径。
- 暗色（`appearance = 0`）新增表面亮度上限 `ceilL = 0.10`（受光后 + 边缘光学后 `depth>8` 内容区）与亮色下限相对：亮底图（雪峰等）上白字/标签仍需可读；暗底图下多数像素低于上限，既有暗色观感方向保持。`allowBright`（`bright=1`）跳过上限，仅用于白色旋钮。
- 新增加 shader 分支时：如引入与外观相关的新叠加项，必须使用 `lightMode`（或 `lightDim`）且保证 `appearance=0` 时与原公式完全一致；并在亮/暗两套底图（最亮/最暗）下复验。

## 5. 无 shader 静态降级（静态毛玻璃，非液态玻璃）

- 探测：`import { shadersAvailable } from "nsh"`；`<If when={shadersAvailable()} else={staticView}>`。宿主/业务也可用 `shadersAvailable()` 显式检测并提示降级态。
- **降级是静态毛玻璃，不是液态玻璃**：没有折射/色散/指针追光/悬停鼓胀/按压形变；只有 `blur(20px)` + token 底色 + 细边 + 投影。不得把静态 blur 用在 shader 路径冒充液态玻璃。
- `GlassSurface` 降级（`src/surface.tsx` 的 `else` 分支）：样式在 JSX 内联响应式绑定 `radiusNow()` / `glassFallbackBg()` / `glassHair()` / `glassShadowCard()`；`borderRadius`、`overflow: "hidden"`、`backgroundColor`、`backdropFilter: "blur(20px)"`、1px `glassHair()` 边、`boxShadow: "0 12px 34px " + glassShadowCard()`；亮→暗/暗→亮与 `system` 跟随即时更新（修复旧版静态 style 缓存停留在白底白字的问题）。
- `GlassButton` 降级（`src/controls.tsx` 的 `else` 分支）：同样用响应式内联样式（`glassFallbackBg()` + `glassHair()` + `glassShadowButton()`），保留 `testID` 仅在唯一外层、可点 `Button`、文字、`disabled`/焦点环；不挂指针/按压 spring。
- `GlassTabs` / `GlassSwitch` / `GlassButtonGroup` 通过内部 `GlassSurface` 自动获得同一降级；按钮/分段仍可点击。
- 降级底色亮/暗成对：`glass-fallback-bg` 亮 `rgba(246,249,255,0.78)`（由 0.88 降低不透明度避免近白卡，同时保持暗底图上深墨文字可读）/ 暗 `rgba(10,16,30,0.74)`；细边是 `glassHair()`（亮色深墨 0.14 / 暗色白 0.14），不是白描边。
- 验证：`preview/App.test.tsx` 用 `modules: { nsh: { shadersAvailable: false } }` 断言 `GlassSurface` 与 `GlassButton` 在亮→暗→亮下背景跟随；`verify-cdp.mjs` 在 `?nowebgl=1` 屏蔽 WebGL 后做同样真实浏览器断言并截图 `fallback-light/dark`。
- 限制：无头验证覆盖了模块替换与 WebGL 屏蔽，但未在真实无 shader GPU（Linux/GPUI 不绘制 `backdropFilter`）上逐像素验收；亮色降级底色 0.78 的可读性基于 token/实际无头截图，真机仍需复核（见 docs/verification.md）。

## 6. `renderScale`

- 默认：`GlassSurface` 的 `card` = 0.8，`popup` / `chip` = 0.85；`GlassButton` = 0.65。
- 作用：控制 shader 后备画布分辨率（像素数 ∝ scale²）；采样底图仍在 `sample_backdrop` 中按比例缩放，文字与 DOM 内容不受影响。
- 取舍：大卡片可用 0.7–0.8；含正文的玻璃不建议低于 0.65（边缘色散与文字清晰度会下降）；修改 `renderScale` 不得改变光学项本身，只影响采样分辨率与成本。
- 性能原则见 `design-language.md §8`：不能为省性能删天光/折射/色散/边缘光学；优先用 `renderScale`、减少同屏玻璃层数、动态源上关闭非必需 `sheen`/`swell`。

## 7. 维护者检查清单

- [ ] 修改 `GLASS` 后，`GlassSurface` 与 `GlassButton` 的 uniform writer 字段一致，`touch/light/appearance/surface/bright` 都传了。
- [ ] 暗色（`appearance=0`）与改前同机截图对比无回归；亮色不是白卡。
- [ ] 没有引入整圈亮线/白描边/外发光；边缘光仍从 `edgeRaw` 取色。
- [ ] 新增颜色走 token（`src/` 零 raw hex，`verify-tokens.py` 通过）且 light/dark 成对。
- [ ] `reduceMotion()` 下无弹簧/定时器残留（`GlassSwitch` 的 140ms timer 用 `cleanup` 清理；Gallery Toast 的 50ms interval 仅在有 Toast 时启动并 cleanup）。
- [ ] 用 `node scripts/verify-cdp.mjs` + `python3 scripts/verify-pixels.py` + `python3 scripts/verify-contrast.py` 重跑并留真实记录；降级路径同时跑 `?nowebgl=1` / 模块断言。
