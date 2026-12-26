# NSH Glass 设计语言规范 v1

> 状态：阶段 1 结论稿 · 2026-12-26
> 适用范围：`nsh-glass` 组件库的材质、主题、动效、控件与降级
> 事实来源（阶段 1 编写时）：`src/Glass.tsx`、`App.tsx`、`theme.json`；阶段 2 重构后对应 `src/surface.tsx`（WGSL 材质）、`src/theme.ts`（token/模式）、`src/controls.tsx`（控件）与 `preview/App.tsx`、`preview/theme.json`。文中数值若取自代码均标注；未来 API 以「示意」标注，不视为已存在。阶段 2 之后颜色/材质取值由当前源码与 `theme.tokens.json` 驱动，阶段 1 记录的暗色具体值以当前源码与 token 文件为准。

## 1. 材质哲学与不可违背的原则

**液态玻璃是唯一材质。** 沉浸光感作为独立模式已移除，但它的经验全部保留：顶部/左上冷色天光、顶亮底深的体积受光、指针跟随高光、按压鼓包与弹簧回弹。

七条底线：

1. **光必须有来处。** 边缘的光只来自真实底图取色（环境色 + 逐通道色散 + 朝光弧段衰减）；表面的光只来自天光、指针位置与按压。
2. **不做白描边。** 禁止整圈亮线、外发光环、纯白热点、`border: 1px solid white` 式假边；背光侧只允许底图色回升的一线细光与细暗边。
3. **三种表面是公开参数。** `hybrid`（默认）/ `liquid`（通透，最佳观感）/ `frosted`（磨砂），一页只用一种，实例可显式覆盖。
4. **液态玻璃 ≠ 普通毛玻璃 / 磨砂。** 静态 `backdropFilter` / 单次 blur 只能作为无 shader 时的降级兜底；磨砂表面是玻璃的一种参数，不是模糊贴图。
5. **性能优化不得改变现有视觉风格。** 只能降标度（`renderScale`）、裁剪计算带、减少重绘与帧率，不得删掉受光/折射/色散。
6. **亮色与暗色都要有，且都必须是玻璃读感。** 不允许亮色退化成白卡、暗色退化成黑卡。
7. **行为归 `nsh/base`，材质归 `GlassSurface`。** 角色、键盘、焦点、浮层层级优先复用官方组件，不重写语义。

禁止项清单：纯白描边、整圈均匀亮边、外发光环、无来处的发光、用 blur 冒充液态玻璃、为省性能关闭边缘光学、`reduceMotion` 下残留位移动画、只在暗色下验收。

## 2. 三种表面

Shader 用数值 `surface` 驱动两个权重（`MODE_NUM`：`hybrid=0`、`liquid=1`、`frosted=2`）：

```
liquid  = clamp(1 - |surface - 1|, 0, 1)
frosted = clamp(surface - 1.5, 0, 1)
```

### 2.1 视觉定义与关键参数

| 表面 | 读感 | 折射 / 边带 | 通透与保对比 | 边缘光与高光 | 典型场景 |
|---|---|---|---|---|---|
| `hybrid` 混合（默认） | 有内容透出、有厚度，日常最稳 | `bezel = min(short*(0.40+0.14*liquid), 30+10*liquid)`；弯折 `(2.7+0.8*liquid)`；内部 `calm` 上限 `0.085+0.06*frosted` | tint 权重 `1-0.72*liquid`；`calm/held` 混合强度 `0.92-0.42*liquid+0.06*frosted` | 指针侧棱边转向指针；`rimDim = 1-0.30*frosted` | 一般卡片、浮层、工具条、混合信息密度页面 |
| `liquid` 通透 | 最像真实玻璃：背景弯折明显、被压暗但色彩保留最多 | `liquid=1` → 边带更宽、弯折更强；3 抽头色散集中在 bezel | tint 只保留 28% 权重；中间亮度仍被 `calm` 压到 ≤0.085 | 棱边最亮段跟随指针（`follow = bulge*(1-frosted)`） | 主视觉卡片、主按钮、分段选中片、全屏玻璃面板 |
| `frosted` 磨砂 | 奶玻璃 / 磨砂玻璃：背后被压成低饱和奶色调，仍保留受光与折射边 | 光始终来自正上方（`follow=0`）；磨砂染色 `tone = clamp(0.1176 + l*(0.83 - 0.405*l))`，饱和度 `+30%` | `calm` 上限与 `held` 权重各 `+0.06`；tint 权重与 hybrid 相同 | `rimDim=0.70`，边缘光收 30% | 需要压住复杂底图、长时间阅读的文本面板、弱化背景干扰的弹层 |

### 2.2 对比表

| 维度 | hybrid | liquid | frosted |
|---|---|---|---|
| 背景可见度 | 中 | 高（最通透） | 低（奶化） |
| 折射弯折 | 中 | 最强 | 中（受光正上方） |
| 指针追光 | 有 | 有（最明显） | 无 |
| 文字背景干扰 | 中 | 较高（需 `calm/held` 保底） | 最低 |
| 性能 | 中 | 边带宽，略高 | 中 |
| 推荐场景 | 默认、通用 | 展示型卡片、主操作 | 阅读型面板、复杂底图 |

约束：

- 全页默认通过 `glassMode` signal 统一切换；`GlassSurface.surface` 可覆盖单个实例（Gallery 的表面切换就是这样做的）。
- 同一视图内不得混用多种表面制造“不同材质”的层级；层级靠 `variant`、`radius`、`tint`、阴影与大小表达。
- `tint` 缺省取 `TINTS[variant]`：`card`/`popup` 为冷调深色半透明，`chip` 为亮色半透明；具体见第 4 节。（本节为阶段 1 历史描述；历史值以 `docs/theming.md` / `theme.tokens.json` 为准。）

## 3. 玻璃的光

### 3.1 受光：天光 + 体积

- 主光方向 `KEY = (-0.5, -0.866)`（左上），正上 `TOP = (0, -1)`，补光 `FILL_LIGHT = (0.6, 0.8)`（右下回升）。
- 顶部冷色天光：`(0.74, 0.88, 1.0) * 0.08 * topness²`，`topness = clamp(-p.y / half.y, 0, 1)`。
- 左上角柔光：`(0.80, 0.90, 1.0) * 0.07 * exp(-dist² / reach)`，`reach = max(2400, 0.22*half²)`，光心 `(-0.55*half.x, -0.70*half.y)`。
- 斜向柔光带：`(0.90, 0.95, 1.0) * 0.045 * smoothstep(0.10, -0.85, diag)`。
- 底部内暗：`c *= 1 - 0.10 * smoothstep(0.35, 1, p.y/half.y)`，给出厚度。
- 指针跟随高光：`touchN = exp(-|q|² / max(4200, 0.10*half²))`，叠加 `(1, 0.99, 0.97) * touchN * (0.08 + 0.20*bulge)`，亮核 `touchN³ * 0.14`。
- 悬停使 `bulge/sheen` 从 0 升至 `0.85`（GlassSurface）或 `0.9`（HeroGlassButton），按压时升至 `1.35`；按压形变 `grow = 1 + 0.024*press`。

### 3.2 折射与色散

- 轮廓由圆角矩形 SDF 给出；只在边带内做折射与边缘光学。
- 边带宽度：`bezel = min(shortSide * (0.40 + 0.14*liquid), 30 + 10*liquid)`；外法线 `thrown(depth, bezel)` 从轮廓 1 衰减到内部 0。
- 弯折向量：`bend = -n * far * bezel * (2.7 + 0.8*liquid) * (1 + 0.12*bulge)`；指针按压时采样点额外向指针侧偏移 `q * 0.10 * min(bulge, 1.6) * touchN`。
- 逐通道色散 3 抽头：R/G/B 分别沿 `bend * 0.985 / 1.000 / 1.015` 取底图；抽头纵向偏移 `blur = 0.7 + 2.0*smoothstep(0,0.14,far)*smoothstep(1,0.45,far)`。
- 计算分层：仅 `depth < bezel*1.3 + 6` 计算 SDF 法线；仅 `far > 0.003` 做 3 抽头，内部单点采样。

### 3.3 边缘光学（非白描边）

- 棱线剖面 `rimLine(x)`：轮廓内约 2.2 处亮线（高斯核宽 1.15）+ 向内 7px 衰减的柔晕（幅度 0.16）。
- 受光弧 `litArc = min(face³ * mix(1, facing>0 ? 2.8 : 0.6, follow), 1.8)`，`face = max(dot(n, L), 0)`。
- 环境色 `env = clamp(edgeRaw, 0, 1.6)`：`envLit = smoothstep(0.03, 0.55, luminance(env))`，`hue = env / maxChannel`；所有边缘光据此提亮/染色。
- 内缘体积光：`glow = 1 - exp(-env * (1.2 + 1.8*litArc))`，饱和度 `×1.35`，按 `rimSoft² * (0.10 + 0.46*face²) * (0.40 + 0.60*envLit)` 混入。
- 色散棱线：同一条内缘高光在 R/G/B 沿法线错开 `±1.5px`（`rimLine(depth±1.5)`），染色 `mix(hue, white, 0.18) * (0.35 + 0.65*envLit)`，强度 `(0.05 + 1.05*litArc*sideFall) * rimDim`。
- 朝光方向衰减：固定光用 `fixedSide = 0.62 + 0.38*(1 - smoothstep(-0.25*half.x, 0.9*half.x, p.x))`；跟随指针时 `sideFall = mix(fixedSide, 1, follow)`——整圈绝不同亮。
- 亮核：`face^10 * sideFall * exp(-depth/1.5) * 0.50 * rimDim`，仅受光最强处一点。
- 背光侧：底图色回升 `hue * back² * rimHair * 0.16`，并乘细暗边 `1 - 0.22*back*rimHair*(1-0.35*face)`。
- 外沿极细菲涅尔冷反光：`(0.58, 0.72, 0.96) * rimCore * (0.04 + 0.13*face) * sideFall * (0.45 + 0.55*envLit)`。

### 3.4 通透与保对比（`calm` / `held`）

- `calm(c, most) = c * min(1, sqrt(most / max(luminance(c), 0.0003)))`，把过亮背后内容压低；`most = 0.085 + 0.06*frosted`。
- 内部混合：`smoothstep(4, 28, depth) * (0.92 - 0.42*liquid + 0.06*frosted)`，轮廓附近保持折射原样，内部才压对比。
- 透出色彩饱和度 `×1.16`，再叠 tint：`mix(c, tint.rgb, tint.a * (1 - 0.72*liquid))`。
- 设计含义：通透靠**底图被弯折并保持色彩**，不是无限提亮；`liquid` 的保对比权重最低，因此更依赖 `calm` 上限与文字自身对比度。

### 3.5 阴影与深度

- 容器外层投影：卡片 `0 12px 34px rgba(0,0,0,0.42)`；主按钮 `0 12px 26px rgba(0,0,0,0.36)`。
- Shader 内合成外部柔影：主影 `0.34 * exp(-d'/14)`（向下偏移 12），贴边影 `0.16 * exp(-out0/2.2)`，`out0` 在 18–44 渐隐，总强度上限 `0.68`。
- 内部像素直接返回 `inside`，避免重复 SDF 与 exp；不做外发光描边。
- 亮色主题阴影改用暖黑（参考 `INK #14140a`）而非纯黑，暗色保持纯黑；同一 `variant` 用成对阴影 token（示意：`SHADOW.card.light/dark`）。（`INK #14140a` 为阶段 1 历史值，以 `docs/theming.md` / `theme.tokens.json` 为准。）

## 4. 亮 / 暗两套主题 token

以下为库 token 的约定与亮色原则（阶段 1 记录时仅有暗色常量；阶段 2 已按本节原则落地完整 light/dark 两套 token；阶段 3d 按对比度实测调整了取值并确立 22 core + 36 example = 58 token 契约，移除了 3 个死 token；实际 token 名、数值、合并与失败模式以 `theme.tokens.json`、`preview/theme.json` 与 `docs/theming.md` 为准）。

### 4.1 文本层级与表面 token（暗色现值 → 亮色原则）

| Token | 暗色（现值） | 亮色倾向（目标） | 用途 |
|---|---|---|---|
| `TXT` | `#f3f7ff` | 冷调深墨（如 `#141a24`） | 主文字、标题 |
| `SUB` | `rgba(214,226,255,0.68)` | 深墨约 66–70% | 次级说明 |
| `FAINT` | `rgba(214,226,255,0.44)` | 深墨约 44–48% | 标签、备注、箭头 |
| `HAIR` | `rgba(255,255,255,0.14)` | 深墨约 14%（不用白） | 发丝线、描边、分隔 |
| `FILL` | `rgba(255,255,255,0.07)` | 深墨约 6–8%（或白色提亮需靠 tint） | 轨道、弱填充、芯片 |
| `ACCENT` | `#dcebff`（函数） | 冷调深蓝/墨色强调（保持与主文字区分） | 选中、强调前景 |
| `ACCENT_INK` | `#081120` | 近白冷色（如 `#f6f9ff`） | 强调填充上的文字 |

### 4.2 TINTS 的 light / dark 取值倾向

> 历史值，以 `docs/theming.md` / `theme.tokens.json` 为准。

| variant | 暗色（现值） | 亮色倾向（目标） |
|---|---|---|
| `card` | `rgba(10,16,30,0.34)` | 冷白半透明（如 `rgba(246,249,255,0.42)`）——压住底图但不发灰 |
| `popup` | `rgba(10,16,30,0.44)` | 比 card 更实（约 0.52–0.58），保证浮层文字 |
| `chip` | `rgba(255,255,255,0.12)` | 亮白或浅冷灰（约 0.40–0.55），让选中片有实体感 |

原则：

1. **暗色 tint 用冷黑压底、亮色 tint 用冷白提亮，但都不是纯色遮罩**：`liquid` 仍只吃 28% tint 权重。
2. **亮色玻璃的对比来自 `calm`、文字色与细边，不来自白描边**；亮色底图上同样必须能看到环境色与色散棱线。
3. 亮暗成对定义，禁止只改一套；切换用 `theme.json` 的 CSS 变量 + `Appearance`（system/light/dark），Glass token 跟随，不重渲染重写 shader 结构。
4. 主题切换不得改变布局尺寸；焦点环、阴影、状态色同步换套（亮色焦点/强调改用深色，不能沿用白色 2px 环）。
5. 验收必须在亮色下铺“最亮底图”测对比，在暗色下铺“最暗底图”测轮廓。

## 5. 动效

### 5.1 弹簧常数与用途（均取自现有代码）

| 名称 | stiffness / damping | frameRate | 用途 |
|---|---|---|---|
| `soft` | 160 / 22 | 60 | 指针高光、鼓胀强度 `bulge` 的柔和跟随 |
| `follow` | 240 / 28 | 60 | `GlassSurface` 指针位置 `sx/sy` |
| `followX`（Hero） | 520 / 36 | 60 | 主按钮指针位置跟随（更跟手） |
| 指针归零 | 300 / 26 | 60 | 指针离开后 `sx/sy` 回中 |
| `hoverX` | 289 / 14.3（ω≈17, ζ≈0.42） | 60 | 悬停横向鼓胀（快） |
| `hoverY` | 144 / 8.2（ω≈12, ζ≈0.34） | 60 | 悬停纵向鼓胀（慢）→ 液滴回弹 |
| `pressSpring` | 256 / 19.2（ω≈16, ζ≈0.6） | 不声明（跟屏幕最高） | 按压鼓胀，反馈必须跟手 |
| 分段镜头 `LensTabs` | 300 / 24 | 默认 | 选中片滑行 |
| 开关旋钮 `LensSwitch` | 256 / 15 | 默认 | 旋钮位移 |
| 开关镜头鼓胀 | 440 / 24 → 140ms 后 240 / 18 | 默认 | 旋钮穿过轨道鼓成 1.55× 再落回 1 |

形变幅度：GlassSurface 悬停 `growX=1.03 / growY=1.02`；Hero 悬停 `1.04 / 1.028`；按下 `press=1`（Shader `grow=1.024`），Hero 同时 `bulge=1.35`。Hero 松开后 `growX` 靠 spring 回 1，`press` 用 `pressSpring` 回落。

### 5.2 时长、编排与中断

- 指针/鼓胀/按压全部用声明式弹簧，**从当前值直接改目标**，天然可中断、可连点；不得先跳回起点再重播。
- 指针位移死区 `0.75pt`：小于该距离不重开弹簧，避免指针停留时每帧重绘 shader。
- 唯一显式定时是 `LensSwitch` 的 `140ms` 镜头高位保持；清理前一个 timer 再建新的。
- 反馈只表达状态变化；不做装饰性循环动效、不读 `nsh.time` 持续重绘。
- `pressSpring` 不声明 `frameRate`，按压反馈保持屏幕最高帧率；柔和跟随声明 `frameRate: 60`。不得用 JS 定时器逐帧写 signal 驱动动画。

### 5.3 `reduceMotion`

- 所有弹簧入口先判 `reduceMotion()`：为真时用 `.set(target)` 直接落位，指针/悬停/按压事件直接返回，不启动弹簧。
- `LensSwitch` 在 `reduceMotion` 下只 `x.set(to)`，跳过 1.55× 鼓胀与 140ms 定时并清理 timer；`GlassButton` 按压不瞬时鼓胀。
- 降级后玻璃的静态光学（受光、折射、边缘光、阴影）**全部保留**；去掉的只有时间维度。

## 6. 控件规范

### 6.1 `GlassSurface`（公共容器）

`GlassSurfaceProps` 现有字段与默认值：

| 字段 | 默认 | 说明 |
|---|---|---|
| `variant` | `"card"` | `card \| popup \| chip`，决定 `TINTS` 与 `renderScale` |
| `radius` | `24` | 圆角；胶囊传高度一半 |
| `tint` | `TINTS[variant]` | 覆盖染色；大尺寸避免过实 |
| `surface` | 全局 `glassMode` | 单个实例覆盖表面 |
| `renderScale` | card `0.8`，其余 `0.85` | 越小越省像素 |
| `sheen` | `true` | 是否启用指针追随高光；`false` 关闭 |
| `swell` | `false` | 悬停液滴鼓胀（宽高双弹簧）；仅此时绑定 transform 合成层 |
| `pressable` | `false` | 按下鼓胀（配合 `swell`） |
| `style` / `testID` | — | 布局与测试 |

用法：材质画在内容之下，子内容正常布局；需要圆角裁剪时依赖已有 `overflow: hidden`。卡片默认用 `card`，浮层（Dialog/Sheet/Popover/Menu/Tooltip/Toast）用 `popup`，芯片/按钮/旋钮用 `chip`。

### 6.2 `GlassButton`（阶段 2 由 `HeroGlassButton` 抽出）

- 尺寸：高 `48`，圆角 `H/2`；主按钮 `minWidth 176`、次要/幽灵 `minWidth 148`，长标签按内容自适应不裁切（`onLayout` 实测宽高驱动 shader `half`/半径/指针中心）。
- 材质：直接使用 `GLASS` shader；`renderScale=0.65`；tint 主 `rgba(255,255,255,0.13)`、幽灵 `rgba(255,255,255,0.06)`；shadow `0 12px 26px rgba(0,0,0,0.36)`。
- 行为：内层 `nsh/base` `Button` 负责按压语义与 `onPress`；`onPressDown/Up` 驱动 `press` 与 `bulge`；`onMouseMove/Leave` 驱动指针高光与鼓胀；`accessibilityLabel` 必填。
- 焦点：`focusVisibleStyle` 2pt 实线、offset 3（暗色白色；亮色改深色/强调色），画在不被外层 `overflow` 裁剪的位置；禁用态 `disabledStyle` 降透明度并抑制 hover/press 动效。`testID` 只在最外层节点一次。
- 文字：主 `15/600` 白色，次 `14/600` 冷白；`textShadow` 仅作底图复杂时的最低可读性兜底。

### 6.3 `GlassTabs`

- 外轨：`GlassSurface variant="popup" radius=24`，tint `rgba(10,16,30,0.36)`；内选中片：`GlassSurface variant="chip" radius=20`，tint `rgba(8,14,26,0.40)`。
- 几何：单段 `84×40`，内边距 `4`，整体 `260×48`；选中片 `translateX` 随索引滑行，弹簧 `300/24`。
- 语义：每段用 `Button` + `accessibilityLabel`（如“分段：月”）+ `accessibilityState.selected/disabled` + `hitSlop` + `focusVisibleStyle`；未来接入官方 `Tabs` 语义时保持 `role=tablist/tab`（示意）。
- 受控：`value` 是唯一状态源，外部改 `value` 时镜片与 `selected` 同步；`pick` 只上报 `onChange`，`disabled` 时不触发。
- `reduceMotion` 下索引切换直接 `set` 到目标位置。

### 6.4 `GlassSwitch`

- 轨道 `56×32`，胶囊；开 `#3291ff`，关 `rgba(255,255,255,0.14)`；边 `1px`（开 `rgba(255,255,255,0.28)`、关 `rgba(255,255,255,0.14)`）。
- 旋钮 `26×26`，`GlassSurface variant="chip" radius=13`，tint `rgba(255,255,255,0.55)`；行程左 `3` / 右 `27`（`W-K-3`）。
- 切换：位移 `256/15`；镜头先 `440/24` 到 `1.55×`，`140ms` 后 `240/18` 回到 `1×`；`reduceMotion` 直接落位。
- 语义与命中：整行（开关+标签）由外层 `role="switch"` 容器承接点击，内部轨道/旋钮/镜片/文字 `pointerEvents: none`；`accessibilityLabel`、`accessibilityState.checked/disabled`、`focusVisibleStyle`、`hitSlop={8}` + 上下 padding/margin 把可点高度补到 ≥44pt（视觉尺寸不变）；支持 Space/Enter 与点击旋钮/中心/标签/两侧轨道。
- 受控：`on` 是唯一状态源，外部改 `on` 旋钮与 `checked` 同步；`flip` 只上报 `onChange`；`140ms` timer 用 `cleanup` 清理，`reduceMotion` 跳过鼓胀并清 timer。

### 6.5 `GlassButtonGroup`

- 一整块 `GlassSurface variant="chip" radius=24`，`swell pressable`，高 `48`，左右内边距 `4`。
- 每项 `Button` 高 `40`、左右 `18`、圆角 `20`；项间 1px 分隔线 `rgba(255,255,255,0.16)`；按下仅 `opacity: 0.75`，鼓胀由整块承担。
- 一块玻璃只放同层级动作；不要嵌套第二层玻璃，不把整组拆成多块独立玻璃。

### 6.6 官方 `nsh/base` 用法

- `Button`、`Dialog`、`Select`、`Menu`、`Switch`、`Tabs`、`Toast` 等提供行为与语义；玻璃只做底层材质与动效，不替换官方组件。
- 浮层：`Dialog`/`AlertDialog`/`Sheet`/`Popover`/`HoverCard`/`Tooltip`/`Menu` 的 `popupStyle` 或内容容器使用 `popup` 变体/冷调半透明底 + `HAIR` 边；背景遮罩/焦点锁定/Esc 关闭交给官方组件。
- 已经用 `on_touch` 做复杂手势的元素不要再包 `Button`；有状态控件不要放进 `.map` 重建或用高频 signal 条件替换，用 `<Each key>` / `<If>`。
- 官方组件的 `activeStyle` / `disabledStyle` / `focusVisibleStyle` 与玻璃材质配合使用，不要覆盖其角色和状态。

## 7. 可访问性

- **对比度**：正文/控件文字对最终合成背景 ≥ 4.5:1，大字/图标/非文本控件 ≥ 3:1。Shader 已用 `calm` 限制背后亮度，但这只是兜底，仍需按亮/暗两套底图逐项实测（含 `liquid` 最通透档）。文字不依赖 `textShadow` 作为唯一对比来源。
- **焦点**：键盘焦点必须可见且与常态不同；使用官方 `focusVisibleStyle`（只在键盘触发时出现）；暗色可用 2pt 亮环 + offset 3，亮色改用深色/强调色环。焦点环不得被玻璃 shader 或 `overflow: hidden` 裁掉。
- **命中区**：可点目标 ≥ 44×44pt；视觉尺寸更小的控件用 `hitSlop`（约 8pt 外扩）而非放大外观；`GlassSwitch`、图标钮、分段项必须核对。
- **动效降级**：遵守 `reduceMotion()`，关闭位移/鼓胀/指针追光的时间过程，保留静态材质；不自动播放循环动画；状态变化仍有颜色/文字/形状的非动效表达。
- **亮暗切换**：支持 system/light/dark；切换后文字、焦点、阴影、边缘光同步换套；不能出现“亮色白环不可见”或“暗色深字消失”。状态不只用颜色编码。
- **读屏语义**：图标按钮给完整 `accessibilityLabel`，状态写进 `accessibilityState`（switch checked、tab/segmented selected、button disabled）；可见文字优先，标签随状态改写（开/关）。
- **浮层**：Dialog/Sheet 焦点锁定、关闭手势、Esc 由 `nsh/base` 处理；自定义玻璃浮层不得抢焦点或阻断读屏。

## 8. 性能与降级原则

- **静态源 vs 动态源**：静态图片/极光底图比视频、滚动内容、实时图表便宜；玻璃叠在频繁重绘的源上会放大采样成本。动态源上优先减少玻璃层数、降低 `renderScale`、关闭非必需 `sheen`/`swell`；未来可加“无交互暂停”（`paused`，示意）而不是删光学。
- **`renderScale`**：默认 card `0.8`、popup/chip `0.85`、主按钮 `0.65`。大尺寸卡片可降到 `0.7–0.8`；含正文的玻璃不建议低于 `0.65`，降级后必须复核文字清晰度与边缘色散是否仍成立。`renderScale` 是首选性能旋钮。
- **bezel 成本**：边带宽度 `min(shortSide*(0.40+0.14*liquid), 30+10*liquid)`；法线 SDF 仅算到 `bezel*1.3+6`，色散 3 抽头只在 bezel 带内，内部单点采样，边缘光学仅在 `depth < max(bezel*1.3, 28)`。不要为了省成本取消带内计算；通过缩小尺寸、减少同屏玻璃数量、降低 `renderScale` 控制成本。
- **`<Each>` 与状态稳定**：列表用 `<Each key>`，避免整棵子树重建导致材质层重建/状态丢失；有状态官方控件不放进动态分支或 `map`；不在每帧写 signal。
- **重绘纪律**：指针位移死区 `0.75pt`；柔和动画声明 `frameRate: 60`；`pressSpring` 保持高帧率；指针离开后回中/归零；不读 `nsh.time` 驱动常驻动画；只有 `swell` 玻璃绑定 transform 合成层。
- **帧率目标**：目标 60fps（高刷设备按压反馈可更高）；持续低于 50fps 视为需要简化。验证用 `nsh test --trace`（首帧/提交成本）与 `nsh run --fps --release`（FPS/帧耗时/CPU/GPU），同机复跑对比，不跨机器直接比数字。
- **无 shader 降级**：平台无 shader / 编译失败时，降级为**普通毛玻璃**：`backdropFilter` 或宿主模糊 + tint 底 + `HAIR` 细边（不使用白描边/外发光），保留文字对比与焦点环；降级必须显式可识别，并在降级态标注/记录，不能默认用毛玻璃冒充液态玻璃。降级态不启用指针追光、鼓胀和折射。
- **性能改动红线**：任何优化不得改变现有视觉风格；不得为性能删掉天光、折射、色散棱线或边缘光学；`reduceMotion` 只降时间不降静态材质。

## 9. 设计决策 checklist

新组件 / PR 评审逐项勾选：

**材质与光**
- [ ] 只使用液态玻璃；没有引入普通毛玻璃作为默认外观。
- [ ] 边缘光全部来自真实底图（环境色 + 色散 + 朝光衰减），无白描边、整圈亮线、外发光环、纯白热点。
- [ ] 顶部冷色天光、顶亮底深、指针追光、按压鼓包经验保留（不需要的控件显式关闭）。
- [ ] `hybrid / liquid / frosted` 行为符合第 2 节参数；一页未混用多种表面制造层级。
- [ ] `calm` / `held` 生效，最亮/最暗底图下正文仍可读。

**主题**
- [ ] 亮色与暗色都定义了 token，不是只做一套。
- [ ] 亮色玻璃仍是玻璃：有通透、有环境色、有边缘色散，没有退化成白卡。
- [ ] 焦点环、阴影、`TINTS`、`ACCENT/ACCENT_INK` 随主题成对切换。
- [ ] 切换主题不改变布局尺寸，不残留旧主题字面色。

**动效**
- [ ] 使用第 5 节弹簧表；没有自造长时长关键帧动画。
- [ ] 弹簧可中断、可从当前值重定向；指针死区 `0.75pt`。
- [ ] 柔和跟随声明 `frameRate: 60`；按压反馈保持跟手。
- [ ] `reduceMotion()` 下全部直接落位，静态光学保留。
- [ ] 没有装饰性循环动画，没有用 JS 定时器逐帧写 signal。

**控件与无障碍**
- [ ] 行为/角色/键盘优先用 `nsh/base`，材质包在 `GlassSurface` 上。
- [ ] `accessibilityLabel` 完整；状态（checked/selected/disabled）正确；图标钮有名称。
- [ ] 命中区 ≥ 44pt（不足用 `hitSlop`）；焦点环可见且不被裁剪。
- [ ] 正文对比 ≥ 4.5:1，大字/控件 ≥ 3:1；亮暗两套都测。
- [ ] 高命中/列表场景使用 `<Each key>`，未重建有状态组件。

**性能与降级**
- [ ] `renderScale` 使用默认值或经复核的合理值；大玻璃未盲目开到 1。
- [ ] 同屏玻璃层数控制；动态源上考虑关闭 `sheen`/`swell`。
- [ ] 无 shader 时有普通毛玻璃降级路径，且明确不是默认观感。
- [ ] 优化未改变视觉风格；60fps 目标与 `nsh test --trace` / `--fps` 结果已记录。
