# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [0.1.0] - 2026-12-26

首个独立第三方 TSX nshm 组件库版本（阶段 2 实现 + 阶段 3a 文档/技能/工程化验证管线 + 阶段 3d 修复阶段 3 评审阻塞项 + 阶段 3g 修复视觉复测阻塞项 + 阶段 3h 修复 RS-90 复测 P1 与安全回退色对齐）。

### Added

- 独立 TSX nshm 包结构：根 `nsh.json`（`name: nsh-glass`、`version: 0.1.0`、`nsh: ">=0.11"`、`exports: nsh-glass → src/index.tsx`、`nsh-glass/theme → src/theme.ts`）；`nsh-glass/theme` 子路径导入已实测。
- 公共组件（v0.1.0 公共 API 范围）：`GlassSurface`（`hybrid | liquid | frosted` 三表面、`card | popup | chip` 变体、`renderScale`、`sheen`、`swell`、`pressable`、`allowBright`、无 shader 静态降级）、`GlassButton`（`primary | ghost`，自适应宽度/长标签、悬停追光/鼓胀、按住生长、松开弹簧回弹、disabled）、`GlassTabs`（受控滑行通透镜片、disabled）、`GlassSwitch`（受控、整行 `role=switch` 命中区 ≥44pt、鼓胀旋钮开关、disabled）、`GlassButtonGroup`（整块鼓胀的一体化按钮组，项可 disabled）。Gallery 中其余 42 个组件是官方 `nsh/base` 示例，不在本库导出。
- 主题层 `nsh-glass/theme`：
  - `GlassMode`、`GlassVariant`、`GLASS_MODES`、`glassMode`（默认 `"hybrid"`，不持久化）、`surfaceNum`、`glassTint`；
  - 拆分 **`GLASS_CORE_TOKENS`（22 项，库组件实际使用）** 与 **`GLASS_EXAMPLE_TOKENS`（36 项，Gallery / 自定义配方）**，合计 58 项；`GLASS_ALL_TOKENS` 全量、`GLASS_REQUIRED_TOKENS` 为 core 兼容别名；
  - 全部 58 个 `glass*()` 访问函数与 `GlassToken` 类型；`read()` 缺 token 时每个 token 只 `console.warn('[nsh-glass] missing theme token ...')` 一次并返回按亮/暗选择的安全回退色；
  - 新增 `assertGlassTokens(all?)` 供宿主启动/CI 校验 core（或全量）token。
- 亮 / 暗两套完整 `glass-*` token：`preview/theme.json` 的 `cssVars.light / dark`；`theme.tokens.json` 抽出第三方可直接合并的 58 对 token；`scripts/verify-tokens.py` 校验 core/example 契约、访问函数、源码引用、零 raw hex 与三处一致性。
- 共享 WGSL 材质新增 `appearance` uniform（亮色减弱天光叠加、加深投影）与 `bright` uniform（`allowBright` 白色旋钮跳过暗色亮度上限）；亮色表面亮度下限按 hybrid/liquid/frosted 分档、暗色表面亮度上限（`ceilL = 0.10`）保证亮底图上的文字 AA；边缘光学只从真实底图取色（环境色 + 逐通道色散棱线 + 朝光弧段衰减），不做白描边。
- `preview/` 示例 Gallery：42 个 `nsh/base` 官方组件示例 + 玻璃控件示例 + 亮/暗外观切换（系统/浅色/深色）+ 表面切换 + 底图切换（可收起底栏）；继续部署到 <https://proto.eeerr.cc/nsh-glass/>。
- 回归测试夹具 `preview/LibraryFixture.tsx` / `preview/Library.test.tsx`：受控 Tabs/Switch 外部重置、disabled 不触发、`GlassButton` 单一 `testID`、长标签自适应不裁切、焦点/命中；`App.test.tsx` 增加 Switch 旋钮/中心/标签/左右轨道真实点击、无 shader 降级亮→暗→亮响应式断言。
- 文档：`README.md`、`docs/design-language.md`（规范 SSOT）、`docs/material.md`、`docs/api.md`、`docs/theming.md`、`docs/motion-and-performance.md`、`docs/verification.md`、`AGENTS.md`、`llms.txt`、`CHANGELOG.md`、`LICENSE`（MIT，`Copyright (c) 2026 zsmatrix62`）、`docs/assets/` 亮暗截图；补充第三方接入手册：`nsh add --path ../nsh-glass` 相对路径、宿主自有 `theme.json` 合并 `cssVars.light/dark`、`appearance: "system"`、`reduceMotion` 来自 `nsh`、`glassMode` 不持久化 vs `GlassVariant` 区分表、公共 API 范围、token 失败模式与版本化规则。
- 技能：`skills/nsh-glass/SKILL.md`（接入/使用）、`skills/nsh-glass-verify/SKILL.md`（验证）同步阶段 3d 契约。
- 工程化脚本（仓库根运行、失败非零退出、结果写入 `docs/verification/`）：
  - `scripts/build-preview.sh`（web 打包 + favicon 注入 + 产物非空校验）
  - `scripts/deploy-preview.sh`（默认 dry-run，`--confirm` 才 rsync 到 `/home/kyle/prototypes/nsh-glass/` 并 `curl -sI` 校验）
  - `scripts/verify-cdp.mjs`（无头 Chrome/CDP 真帧截图、错误/404、溢出；真实点击 Switch 旋钮/中心/标签/左右轨道 + Space/Enter、Tooltip/HoverCard 悬停、Toast/页脚不被底栏遮挡、Sheet/AlertDialog 玻璃材质、键盘焦点环、无 WebGL 降级、按住过程帧；阶段 3g 新增底图栏收起/展开、GButton 浅→深→浅主题响应、页脚 36 组合实际像素对比、全页 20 组合可见文字实际渲染对比、焦点扫描与命中区审计；阶段 3h 将命中区审计改为按自元素/祖先 overflow 裁剪后的真实有效区计算并覆盖桌面/移动 × 亮/暗 4 组合，新增 24 个真实点击点验证，页脚循环进入目标外观后逐条断言页脚 computed color 与 token 一致）
  - `scripts/verify-pixels.py`（纯 Python PNG 解码：确定性、亮暗差异、三表面差异、按压过程帧、基线回归；基线可通过 `--update-baseline` 显式更新）
  - `scripts/verify-contrast.py`（WCAG 2.1；138 对 token + 按 `GLASS` 公式在亮/暗底图极值上合成三表面与按钮，阈值保持 4.5/3.0）
  - `scripts/verify-perf.mjs`（产物体积、`nsh test preview --trace` 操作数、CDP 加载与粗略 rAF，带软件渲染限制声明）
- 真实验证记录：`docs/verification/`（CDP 运行目录与截图、像素对比报告、对比度报告、性能报告、token 校验报告、`baseline/` 基线图）。

### Changed

- 从「单应用预览」重构为「仓库根是库、`preview/` 是示例应用」：预览通过 `nsh add --path ..` 依赖根库（`preview/nsh.json` 与 `preview/nsh.lock` 提交）。
- `preview/nsh.json` 设置 `"appearance": "system"`，支持运行时 `setColorScheme` 切换并与 `colorScheme()` 同步。
- **Token 契约（0.1.0 未发布前调整，已在文档与 CHANGELOG 记录）**：61 token → 58 token（core 22 + example 36）；删除 3 个死 token：`glass-danger-hair`、`glass-fill-disabled-strong`、`glass-fill-stronger`；`GLASS_REQUIRED_TOKENS` 语义收窄为 `GLASS_CORE_TOKENS` 别名。token 改名/删除/语义变更属破坏性变更，后续按版本化规则处理。
- 对比度 token 取值调整（保持成对；阶段 3g 再次按渲染实测收紧/提亮，以下为当前值）：
  - light：`glass-text` `#0b111c`、`glass-text-sub` `#0c1420`（不透明）、`glass-text-faint` `#0e1624`（不透明）、`glass-accent` `#041235`、`glass-danger` `#38030d`、`glass-button-text` `#08101a`、`glass-button-text-ghost` `#0b111c`、`glass-focus-ring` `#0b111c`；`glass-switch-on` `#1d5fd6`、`glass-switch-off` `rgba(20,26,36,0.62)`、`glass-switch-off-hair` `rgba(20,26,36,0.55)`、`glass-knob` 白、`glass-tint-*` 配合 shader 亮度下限、`glass-fallback-bg` `rgba(246,249,255,0.78)`；
  - dark：`glass-text` `#f3f7ff`、`glass-text-sub` `#edf3ff`（不透明）、`glass-text-faint` `#e6efff`（不透明）、`glass-danger` `#ffd6dc`、`glass-danger-tint` `rgba(255,86,105,0.12)`、`glass-button-text` `#ffffff`、`glass-button-text-ghost` `#edf3ff`、`glass-focus-ring` `#ffffff`；`glass-switch-off` `rgba(176,192,224,0.46)`、`glass-switch-off-hair` `rgba(196,208,232,0.52)`；`glass-tint-*` 暗色保持冷黑压底。
- 阶段 3g shader 对比度：亮色表面亮度下限提高为 `mix(0.44, 0.43, liquid) + 0.04 * frosted`（hybrid 0.44 / liquid 0.43 / frosted 0.48）；暗色在边缘光学之后对 `depth > 8` 的内容区再次施加 `ceilL = 0.10`（保留最外 8px 的亮核与色散棱线，避免卡片内边距/面板里的白字落到亮灰上）。`scripts/verify-contrast.py` 修正 `shader_surface_bg()` 中 tint 未按 0–255→0–1 归一化的估算 bug，并同步新的 floor。
- `GlassButton` 宽度由固定 176/148 改为 `minWidth 176/148` + 内边距自适应，长标签不裁切；`half`/半径/指针中心由 `onLayout` 实测尺寸驱动；`testID` 只保留在最外层节点；`disabledStyle` 降透明度并抑制 hover/press 动效。
- `GlassTabs.value` / `GlassSwitch.on` 改为**完全受控**（props 唯一状态源；外部重置同步镜片/旋钮与无障碍态；`onChange` 只上报；父级不回写时视觉不虚假变化）；`GlassTabs` / `GlassSwitch` 新增 `disabled?: boolean`，`GlassButtonGroupItem` 新增 `disabled?: boolean`。
- `GlassSwitch` 命中修复：旋钮/镜片/轨道/标签层 `pointerEvents: "none"`，整行由 `role=switch` 容器承接点击；`hitSlop={8}` + 上下 padding/margin 使可点高度 ≥44pt（视觉尺寸/位置/布局不变）；保留 Space/Enter 键盘切换；140ms timer 用 `cleanup` 清理，`reduceMotion` 时清除挂起 timer。
- 自建控件统一补 `hitSlop`（GlassTabs/GlassButtonGroup/Switch/预览 Header 胶囊/Toggle/Toolbar/Link 等）与 `focusVisibleStyle = glassFocusRing()`；`GlassButton` 外层改为 `overflow: visible` 避免焦点环被裁剪；预览 Header/底栏/浮层按钮焦点环不被裁剪。
- `GlassSurface` 的 `variant`/`radius`/`tint`/`renderScale` 与 `GlassButton` 的 `tone` 改为响应式按需读取；`GlassSurface sheen={false}` 现在同时关闭指针位置跟随与 `sheen/bulge` 悬停受光弹簧。
- `GlassSurface`/`GlassButton` 无 shader 降级样式改为 JSX 内联响应式绑定 token，亮→暗/暗→亮/system 跟随正确更新；降级底色亮 0.78 / 暗 0.74；补亮/暗降级回归断言与文档。
- 预览修复：Toast 定位抬到底栏之上并有 zIndex；Scroll 底部留白桌面 104 / 移动 140；底栏可收起（`收起底图栏`/`展开底图栏`）；页脚在最大滚动处完整可见；Toast 50ms ticker 改为按需启动/无 Toast 停止并 cleanup；Tooltip/HoverCard 使用受控 open + pointerenter 悬停延时并保留点击/键盘；Sheet 与 AlertDialog（自定义 `Dialog role="alertdialog"`）改用 `GlassSurface variant="popup"` 玻璃材质并保留滑动关闭/Esc/焦点锁；拆分 AlertDialog 与 Menu 的 `answer` signal；预览 favicon 由 build 注入并校验线上无 404。
- 清理：删除 `src/controls.tsx` 的 `_glassControlsTokens` 死导出与未使用 import；移除无效 `face(shader)` 参数；`GlassSurface`/`GlassButton` 导出整理。

### Fixed

- 修复 `GlassSwitch` 真实点击旋钮/中心/标签/轨道不切换（旧问题：26×26 旋钮玻璃层拦截点击）与命中区 56×32 <44pt；真实鼠标六点点击与 Space/Enter 均通过。
- 修复预览 Toast 被底部「底图」栏遮挡、页脚被底栏遮挡。
- 修复 Tooltip 不触发、HoverCard 仅点击可开（受控 hover + openDelay/closeDelay，保留点击/键盘）。
- 修复无 shader 降级亮→暗后卡片背景停留旧主题（白底白字）：`GlassSurface` 与 `GlassButton` 降级样式响应式读取 token。
- 修复对比度不达标（阶段 3d）：亮色三表面在暗底图上正文/次级/弱化/强调/危险色 ≥4.5；暗色 FAINT/SUB 提升到 ≥4.5；亮/暗 `glass-switch-off`/`glass-knob` ≥3.0；primary/ghost 按钮在 hybrid/liquid/frosted × 亮/暗底图上文字 ≥4.5。阶段 3g 纠正声明口径：`verify-contrast.py` 修正 tint 归一化估算 bug 后 token/公式级 **138/138** 通过；真实渲染对比改由 `verify-cdp.mjs` 截图像素采样验证——页脚 36 组合最低 **17.13**、全页 20 组合非禁用可见文字最低 **4.61**（亮/暗 × 三表面 × 极光/森林/雪峰 + 移动抽检）、GButton 7 个按钮亮→暗→亮最低 **5.56**；阈值仍为 4.5/3.0 未放宽。阶段 3h 重跑并刷新全部记录（36 条页脚记录逐条校验外观字色）。
- 修复 Sheet/AlertDialog 平涂 92% 不透明纯色：改用共享玻璃 popup（含 tint/环境色棱线/可读文本），亮/暗截图与 shader canvas 检查通过。
- 修复 `GlassTabs`/`GlassSwitch` 非受控（挂载时读 props 内部镜像 signal）导致外部重置无效；改为 props 唯一状态源并由 effect 驱动动画。
- 修复键盘焦点环被 `overflow: hidden` 裁剪或缺失：GlassButton 外层不裁剪 + 全控件/预览常用控件统一 `glassFocusRing()`；Tab 遍历截图验证亮/暗可见。
- 修复 `GlassButton` 重复 `testID`（Shader 与外层 View + 内层 Button 重复）；单一 `testID` 断言通过。
- 修复 `GlassButton` 固定宽 176/148 导致长标签裁切；`minWidth` 自适应 + 长标签测试通过。
- 修复 `GlassSurface sheen={false}` 无效（sheen/bulge 仍升起）；现统一门控。
- 修复 props 响应性：GlassButton `tone`、GlassSurface `variant`/`radius`/`tint`/`renderScale` 响应式更新。
- 修复定时器泄漏：GlassSwitch 140ms timer `cleanup`；Preview Toast 50ms interval 按需启动/停止并 `cleanup`。
- 修复库内 3 个死 token 与缺失诊断：拆分 core/example，删除死 token，`read()` 缺 token warn 一次 + 安全回退，导出 `assertGlassTokens()`。
- 修复第三方接入文档缺口：相对路径依赖、宿主 `theme.json` 合并、`appearance: "system"`、公共 API 范围、`reduceMotion` 来源、`glassMode` vs `GlassVariant`、主题子路径导入、缺 token 三种失败模式。

### 阶段 3g（RS-86）修复与回归

- **P0-1 GButton 主题冻结**：`preview/App.tsx` 的 `GButton` 不再在组件体缓存 `bg`/`fg`，背景/文字/圆角分支全部在 JSX 内响应式读取 token；`preview/App.test.tsx` 增加亮→暗→亮三态背景/字色断言，`verify-cdp.mjs` 增加 7 个按钮的实际渲染对比与颜色响应断言。
- **P0-2 页脚对比**：页脚改为 `GlassSurface variant="popup"` + `glassPopup()` 半透明底板 + `TXT()` 文字（不再用 `FAINT()` 直接叠壁纸）；`verify-cdp.mjs` 对亮/暗 × 三表面 × 极光/森林/雪峰 × 桌面/移动共 36 组合做隐藏文字后的截图像素实际对比，最低 17.13（≥4.5）；阶段 3h 起逐条断言页脚字色与外观 token 一致（亮 `rgb(11,17,28)` / 暗 `rgb(243,247,255)`），移动暗色 9 条已实测为深色主题。
- **P1-1 底图栏收起**：`BackdropBar` 改为 JSX 内 `<If when={barOpen()} else={…}>` 响应式分支；`verify-cdp.mjs` 验证桌面/移动 × 亮/暗点击「收起底图栏」变 123×36 视觉小胶囊（外层真实命中 123×44）、9 个缩略图消失、`aria-expanded` 同步，再点可展开恢复 9 个缩略图；`App.test.tsx` 增加收起/展开回归断言。
- **P1-2 残余对比**：Avatar 首字母改用自定义 fallback（`AvatarInitials`，`TXT()` 颜色，修复暗色黑字 2.1–2.5）；暗色 Tabs 选中片、Toolbar/ToggleGroup/收藏按下态改用 `ACCENT()`/`ACCENT_INK()`；Tree 选中底色改用 `glassFill()` token；轮播示例改用深色底（保留浅色文字 ≥4.5）；`verify-cdp.mjs` 新增全页可见文字实际渲染采样（20 组合）并处理 overflow 裁剪的屏外文字；`verify-contrast.py` 修复估算 bug；CHANGELOG/验证文档按“token/公式级 + 实际渲染采样”双口径如实声明。
- **P1-3 焦点环**：Carousel 分页点/上一张/下一张、Carousel 根节点、Tree 根节点补 `focusVisibleStyle`；`verify-cdp.mjs` 全页 Tab 扫描亮/暗各 82 个交互停靠（含「第 1 张」「下一张」「示例工程文件」）全部 ≥2px 可见焦点环；Chrome 自动纳入 Tab 序的 Carousel 内部横向滚动容器作为被动滚动区（非交互控件）记入 `ignoredPassiveScroll=1`。
- **P1-4 命中区**：通过 44pt 外层/内层视觉保持与 `hitSlop`/`minHeight` 补齐关键项：Carousel 分页/翻页（视觉圆点仍 7px、按钮视觉圆仍 28px）、Calendar 日期/翻月 44×44（容器宽 320）、Pagination 44（移动端 `flexWrap` 换行避免被卡片 `overflow` 裁掉右侧按钮）、Form Input/NumberInput/TimeField/DatePicker/Select/OtpInput 40–46 高与 44 宽按钮、Accordion 行 44、Toggle B/I 28×26 + hitSlop 9 → 46×44、系统 Switch 行 24 + hitSlop 10 → 44、Checkbox/Radio/Link/Menu/Select 选项等；阶段 3h 重修底图栏 9 个缩略图（外层 44×44、内层视觉 44×28）、收起（外层 44×44、视觉胶囊 20×23）与展开（外层 123×44、视觉胶囊 123×36）。`verify-cdp.mjs` 按 overflow 裁剪后真实有效区审计桌面 1280×900 / 移动 390×844 × 亮/暗 4 组合，每组合 121 个非禁用节点中 120 个 ≥44×44，唯一例外为上游 `nsh/base` `ResizablePanelGroup` 分隔条「调整侧栏宽度」（`handleStyle` 仅 6pt、无 `hitSlop`，DOM 9×58（桌面）/ 9×75（移动）+ 水平负 slop 有效 29×57（桌面 1280×900）/ 29×74（移动 390×844，被祖先 overflow-y 各裁 1px），4 组合一致），另以 24 个真实点击点验证缩略图上下外扩区与收起/展开按钮边缘可点。
- **验证记录（阶段 3h 刷新，旧 3g 记录已由以下取代）**：`docs/verification/cdp-20261226T184628Z`（线上 167/167 PASS、36 张截图、73 张 PNG、0 错误）、`pixels-20261226T185611Z`/`pixels-20261226T185645Z`（连续两次 32/32 PASS，基线由 `cdp-20261226T184628Z` 经 `pixels-20261226T185552Z` 显式更新）、`contrast-20261226T184610Z`（138/138）、`tokens-20261226T184610Z`、`perf-20261226T185724Z`。

### 阶段 3h（RS-94）修复与回归

- **P1-A 底图栏真实命中区**：`preview/App.tsx` 的 `BackdropBar` 把 9 个底图缩略图的 `overflow: hidden` 移到内层 44×28 视觉容器，外层按钮扩为 44×44；收起按钮外层 44×44（内层视觉胶囊保持 20×23），展开按钮外层 123×44（内层玻璃胶囊保持 123×36 且 `pointerEvents: none` 让点击命中外层按钮）；展开栏高 44（原 42）。`verify-cdp.mjs` 命中区审计改为按元素自身与祖先 `overflow: hidden/clip` 裁剪后的真实有效区计算（跳过滚动容器/根视口），覆盖 1280×900 与 390×844 × 亮/暗；同时修复移动端 Pagination 被卡片 `overflow` 裁掉 6px 的问题（`flexWrap: wrap`）。4 组合均 121 节点 / 120 通过 / 1 上游例外 / 0 剩余；新增 24 个真实点击断言（缩略图视觉矩形上方/下方 4px 外扩区点击切换、收起/展开按钮上下边缘 4px 点击）全部通过。
- **P1-B 页脚对比记录失真**：`scripts/verify-cdp.mjs` 的页脚循环在每组前调用 `ensureAppearance()`，点击外观按钮后校验页脚 computed color 与 `theme.tokens.json` 的 `glass-text` 一致（亮 `#0b111c` / 暗 `#f3f7ff`，不一致自动重试并 FAIL）；每条 `footerContrast` 记录增加 `expectedColor` / `colorOk`，并新增“18 条页脚记录外观与字色逐一对应”检查。36 条记录全部 `colorOk=true`；390×844 暗色 9 条实测 `rgb(243, 247, 255)`、对比 17.13–17.15（不再记录成浅色）。
- **RS-92 安全回退色对齐**：`src/theme.ts` `fallbackFor` 的亮色通用 `glass-text` 回退由旧 `rgba(14,20,31,1)` 对齐为 `rgb(11,17,28)`（= `#0b111c`），`glass-button-text` 亮色对齐为 `rgb(8,16,26)`（= `#08101a`）、暗色对齐为 `rgb(255,255,255)`（= `#ffffff`）；只改回退默认值，token 名单/导出/行为不变，`src/` 零 raw hex。
- **验证记录**：见上列 3h 记录；`nsh check preview` / `nsh test preview`（8 tests）/ `verify-tokens.py` / `verify-contrast.py` / `verify-cdp.mjs` 线上 / `verify-pixels.py` 连续两次 / `verify-perf.mjs` 均 exit 0，最终 `bash scripts/deploy-preview.sh --confirm` 后 `curl -sI` HTTP 200。

### Known limitations（延后到 0.2，不在 0.1.0 本轮做）

- **nsh/base 上游命中例外**：`preview/App.tsx` 的 `ResizablePanelGroup` 分隔条「调整侧栏宽度」由 `nsh/base` 渲染，当前只暴露 `handleStyle`、无 `hitSlop`；`.nsh` 预览按 overflow 裁剪后有效宽 29pt（DOM 9×58 + 水平负 slop；有效 29×57 桌面 1280×900 / 29×74 移动 390×844，高度被祖先 overflow-y 裁掉 1px），低于 44pt。不改官方组件前提下列为 v0.1.0 唯一命中例外；其余 120/121 个非禁用交互节点（桌面/移动 × 亮/暗 4 组合一致）有效尺寸均 ≥44×44，app 自建底图栏 11 个目标已全部达标。
- **Carousel 内部滚动容器自动焦点**：Chrome 会把横向滚动容器自动纳入 Tab 序；该容器不是应用交互控件，已从焦点扫描的“交互停靠”中排除（`ignoredPassiveScroll=1`）。Carousel 根节点、分页、上一张/下一张与 Tree 根节点均有 2px 焦点环。
- **对比度验证边界**：`verify-contrast.py` 为 token/公式级（138 对）；运行期实际渲染采样覆盖静态页面各滚动分段（亮/暗 × 三表面 × 极光/森林/雪峰 + 移动抽检）、页脚 36 组合与 GButton 主题切换；hover/pressed 瞬态、动画中间帧与第三方宿主自定义底图不在逐帧采样范围内，需由宿主按同一 token/shader 机制自行复测。
- 亮色 `liquid` 顶边高光偏亮的主观调优待 0.2 进行（当前已保证可读对比与通透感）。
- 亮色 `GlassButton` 偏乳白胶囊的观感增强（当前已按对比度/玻璃感平衡 token 与亮度下限）。
- 同屏 shader 层数/双阴影在低端 GPU 上的性能观察：本轮仅有无头 SwiftShader 与共享机数据，不能替代真机。
- 真机 GPU 帧率、按压/回弹手感、触摸设备与其它浏览器（Safari/Firefox/高 DPI 字体）验证：无头 Chrome SwiftShader 不作为帧率/手感结论；真机需 `NSH_FPS=1 nsh run preview/App.tsx --fps` 与人工体验。
- `reduceMotion` 下按钮按压瞬时鼓胀已顺带修复为直接 return；系统级 `prefers-reduced-motion` / OS 深色跟随路径仍需真机系统设置切换复核。
- 无 shader 降级已在模块替换与 `?nowebgl=1` 屏蔽 WebGL 下验证亮/暗切换，但真实无 shader GPU（Linux/GPUI 不绘制 `backdropFilter`）的观感与 `0.78` 亮色降级底透明度仍待真机复核。
- 玻璃叠在动态视频/实时图表等高重绘源上的性能未测；建议降低 `renderScale` / 减少层数 / 关闭非必需 `sheen`/`swell`。
- 发布配套（GitHub 仓库、tag `v0.1.0`、`nsh add github:`）属于阶段 4，不在本版本仓库状态内完成；本轮不 push / 不打 tag / 不建仓库。
