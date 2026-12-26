# docs 索引

| 文档 | 内容 |
|---|---|
| [`design-language.md`](design-language.md) | 设计语言规范 **SSOT**：材质哲学与红线、三表面、光/折射/色散/保对比、亮暗 token 原则、动效、控件规范、可访问性、性能与降级、评审 checklist |
| [`material.md`](material.md) | WGSL 实现说明（维护者向）：Uniform 契约、三表面 uniform 映射、渲染管线、`appearance` uniform、静态降级、`renderScale` |
| [`api.md`](api.md) | `GlassSurface` / `GlassButton` / `GlassTabs` / `GlassSwitch` / `GlassButtonGroup` props 表、行为、受控语义、可访问性；`nsh-glass/theme` 全部导出与示例 |
| [`theming.md`](theming.md) | 22 core + 36 example = 58 token 契约、light/dark 成对规则、`theme.tokens.json` 合并、`appearance: system` + `setColorScheme` + `colorScheme()`、失败模式与 `assertGlassTokens`、对比度验证口径 |
| [`motion-and-performance.md`](motion-and-performance.md) | 弹簧参数与时长、`sheen`/`swell`/`pressable`、`reduceMotion`、`frameRate: 60`、指针死区、`<Each>`、本次 trace/CDP 实测与真机测量局限 |
| [`verification.md`](verification.md) | 验证矩阵、命令输入输出与退出码、如何看记录、CI 化建议、无头无法验证项 |
| [`verification/`](verification/) | 真实运行记录：`cdp-<ts>/`（截图 + report）、`pixels-*.md/json`、`contrast-*.md/json`、`perf-*.md/json`、`tokens-*.json`、`baseline/`（阶段 3d 最终记录见最新时间戳） |
| [`assets/`](assets/) | README 用亮/暗 Gallery 截图（由阶段 3d 最终 CDP 运行目录更新） |

仓库根另有：[README](../README.md)、[AGENTS.md](../AGENTS.md)、[llms.txt](../llms.txt)、[CHANGELOG.md](../CHANGELOG.md)、[theme.tokens.json](../theme.tokens.json)、[scripts/README.md](../scripts/README.md)、[skills/nsh-glass/SKILL.md](../skills/nsh-glass/SKILL.md)、[skills/nsh-glass-verify/SKILL.md](../skills/nsh-glass-verify/SKILL.md)。
