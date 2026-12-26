# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [0.1.0] - 2026-12-26

首个独立第三方 TSX nshm 组件库版本（阶段 2 实现 + 阶段 3a 文档/技能/工程化验证管线）。

### Added

- 独立 TSX nshm 包结构：根 `nsh.json`（`name: nsh-glass`、`version: 0.1.0`、`nsh: ">=0.11"`、`exports: nsh-glass → src/index.tsx`、`nsh-glass/theme → src/theme.ts`）。
- 公共组件：`GlassSurface`（`hybrid | liquid | frosted` 三表面、`card | popup | chip` 变体、`renderScale`、`sheen`、`swell`、`pressable`、无 shader 静态降级）、`GlassButton`（`primary | ghost`，悬停追光/鼓胀、按住生长、松开弹簧回弹）、`GlassTabs`（滑行通透镜片选中片）、`GlassSwitch`（鼓胀旋钮开关）、`GlassButtonGroup`（整块鼓胀的一体化按钮组）。
- 主题层 `nsh-glass/theme`：`GlassMode`、`GlassVariant`、`GLASS_MODES`、`glassMode`、`surfaceNum`、`GLASS_REQUIRED_TOKENS`（61 项）、`glassTint`、全部 61 个 `glass*()` token 访问函数与 `GlassToken` 类型。
- 亮 / 暗两套完整 `glass-*` token：`preview/theme.json` 的 `cssVars.light / dark`；`theme.tokens.json` 抽出第三方可直接合并的 61 对 token；`scripts/verify-tokens.py` 校验三者不漂移且 `src/` 零 raw hex。
- 共享 WGSL 材质新增 `appearance` uniform：亮色下减弱天光叠加、加深投影；暗色保持既有视觉。边缘光学只从真实底图取色（环境色 + 逐通道色散棱线 + 朝光弧段衰减），不做白描边。
- `preview/` 示例 Gallery：42 个 `nsh/base` 官方组件示例 + 玻璃控件示例 + 亮/暗外观切换（系统/浅色/深色）+ 表面切换 + 底图切换；继续部署到 <https://proto.eeerr.cc/nsh-glass/>。
- 文档：`README.md`、`docs/design-language.md`（规范 SSOT）、`docs/material.md`、`docs/api.md`、`docs/theming.md`、`docs/motion-and-performance.md`、`docs/verification.md`、`AGENTS.md`、`llms.txt`、`CHANGELOG.md`、`LICENSE`（MIT，`Copyright (c) 2026 zsmatrix62`）、`docs/assets/` 亮暗截图。
- 技能：`skills/nsh-glass/SKILL.md`（接入/使用）、`skills/nsh-glass-verify/SKILL.md`（验证）。
- 工程化脚本（仓库根运行、失败非零退出、结果写入 `docs/verification/`）：
  - `scripts/build-preview.sh`（web 打包 + favicon 注入 + 产物非空校验）
  - `scripts/deploy-preview.sh`（默认 dry-run，`--confirm` 才 rsync 到 `/home/kyle/prototypes/nsh-glass/` 并 `curl -sI` 校验）
  - `scripts/verify-cdp.mjs`（无头 Chrome/CDP 真帧截图、错误/404、溢出、交互、按住过程帧）
  - `scripts/verify-pixels.py`（纯 Python PNG 解码：确定性、亮暗差异、三表面差异、按压过程帧、基线回归）
  - `scripts/verify-contrast.py`（WCAG 2.1 近似对比度配对）
  - `scripts/verify-perf.mjs`（产物体积、`nsh test preview --trace` 操作数、CDP 加载与粗略 rAF，带软件渲染限制声明）
- 真实验证记录：`docs/verification/`（CDP 运行目录与 21 张截图、像素对比报告、对比度报告、性能报告、token 校验报告、`baseline/` 基线图）。

### Changed

- 从「单应用预览」重构为「仓库根是库、`preview/` 是示例应用」：预览通过 `nsh add --path ..` 依赖根库（`preview/nsh.json` 与 `preview/nsh.lock` 提交）。
- `preview/nsh.json` 设置 `"appearance": "system"`，支持运行时 `setColorScheme` 切换并与 `colorScheme()` 同步。
- `docs/design-language.md` 做了最小事实修订（阶段 2 文件映射、亮暗 token 已落地、`GlassButton` 由 `HeroGlassButton` 抽出）；规范数值未改。

### Fixed

- 42 个本页覆盖的 `nsh/base` 官方组件示例与全部玻璃控件在 Gallery 中使用 token 着色，库内无 raw hex。
- 修复 Gallery 纯暗色假定：亮色下文字/次级文字/发丝线/浮层/控件/焦点环均读取亮色 token，不再固定暗色值。
- Web 预览产物注入 `<link rel="icon" href="data:,">`，避免 favicon 404。

### Known limitations

- **真机 GPU 连续动效手感待真机确认**：无头 Chrome 为 SwiftShader 软件渲染且共享开发机负载高（记录时 loadavg ~6），rAF 间隔与帧时间不能作为 60fps 结论；需要在真机用 `NSH_FPS=1 nsh run preview/App.tsx --fps` 与交互录屏确认。
- **无 shader 真机降级待实测**：静态毛玻璃降级分支已实现（`shadersAvailable()` 为假 + `backdropFilter` + token 兜底底色），但本环境无头 Chrome 始终走 SwiftShader shader 路径，未在真实无 shader 平台做视觉验证；Linux/GPUI 不绘制 `backdropFilter` 时的可读性也待真机复核。
- **`reduceMotion`、系统外观跟随的系统级路径**尚未在真机/系统设置切换下逐项验证（代码路径已按 `reduceMotion()` 与 `colorScheme()` 编写；`nsh test` 断言覆盖显式亮/暗切换）。
- **GlassSwitch 命中区与点击命中**（验证脚本发现，阶段 3a 未改 `src/`，待总控处理）：真实鼠标点击轨道中心（落在 26×26 旋钮玻璃层上）不触发 `onPress`，仅轨道空余侧可点；视觉命中区 56×32 小于规范建议的 44pt 高。见 `docs/verification/cdp-20261226T122624Z/cdp-report.md`。
- **token 级对比度未达 AA**（验证脚本发现，待总控处理）：`glass-text-faint` 在亮/暗卡片/浮层/降级底上约 3.1–3.6:1（<4.5，用于 10.5–11px 弱化标签）；亮色 `glass-switch-off` 轨道与 `glass-knob`/轨道对比约 1.4–1.5:1、暗色关态轨道约 1.5:1（<3:1 UI 组件）。见 `docs/verification/contrast-*.md`。
- 玻璃叠在动态视频/实时图表等高重绘源上的性能未测；阶段 1 设计语言已建议降低 `renderScale` / 减少层数 / 关闭非必需 `sheen`。
- 发布配套（GitHub 仓库、tag `v0.1.0`、`nsh add github:`）属于阶段 4，不在本版本仓库状态内完成。
