# AGENTS.md — nsh-glass 仓库指南（给后续 coding agent）

本仓库是 `nsh-glass` 独立 TSX nshm 组件库：**仓库根是库，`preview/` 是示例 Gallery 应用**。先读 `docs/design-language.md`（规范 SSOT）与 `docs/api.md`，再动手。

## 目录与职责

| 路径 | 职责 | 约束 |
|---|---|---|
| `nsh.json` | 根库元数据与 `exports`（`nsh-glass` → `src/index.tsx`，`nsh-glass/theme` → `src/theme.ts`） | 只使用合法字段 `name/version/nsh/exports/dependencies`；版本标签须等于 `version` |
| `src/index.tsx` | 公共导出入口 | 不泄漏内部实现（不要加 `_` 开头的内部导出到入口） |
| `src/surface.tsx` | `GlassSurface` + 共享 WGSL 材质 `GLASS` + 无 shader 静态降级 | 材质唯一实现；视觉红线见下；降级样式必须响应式内联读取 token |
| `src/controls.tsx` | `GlassButton` / `GlassTabs` / `GlassSwitch` / `GlassButtonGroup` | 行为用 `nsh/base`；材质走 `GlassSurface` 或 `GLASS`；动画只走弹簧；Tabs/Switch props 受控；定时器 cleanup |
| `src/theme.ts` | 表面类型/`glassMode`/`surfaceNum`/`GLASS_CORE_TOKENS`(22)/`GLASS_EXAMPLE_TOKENS`(36)/`assertGlassTokens`/58 个 `glass*()` 访问函数 | 库内零 raw hex；所有颜色来自 `token()`；缺 token 一次性 warn + 安全回退 |
| `preview/` | Gallery 示例应用（`App.tsx`、`App.test.tsx`、`LibraryFixture.tsx`、`Library.test.tsx`、`theme.json`、`nsh.json`、`nsh.lock`、`assets/`） | 测试文件必须放这里；`nsh.json` 保持 `"appearance": "system"` |
| `docs/` | `design-language.md`（SSOT）+ 实现/使用文档 + `verification/` 真实记录 | 不把规范数值整段复制进其它文档，引用章节即可 |
| `skills/` | `nsh-glass` 使用技能、`nsh-glass-verify` 验证技能 | YAML frontmatter `name` / `description`；命令路径必须真实可跑 |
| `scripts/` | 打包/部署/验证脚本 | 仓库根运行；失败非零退出；结果写 `docs/verification/`；不引入重依赖 |
| `theme.tokens.json` | 第三方合并用的 58 对 `glass-*` token（22 core + 36 example） | 必须与 `preview/theme.json`、`GLASS_CORE_TOKENS`/`GLASS_EXAMPLE_TOKENS` 一致 |

## 环境与命令

非登录 shell 先补 PATH：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

在仓库根执行：

```bash
nsh check preview                                  # 类型/打包检查，必须 0 错误
nsh test preview                                   # 行为测试，必须全通过
nsh test preview --trace                           # 提交/操作数观测（不进 CI 断言）
nsh package preview --target web --out .nsh/out/web
bash scripts/build-preview.sh                      # 固化打包 + favicon 注入 + 非空校验
bash scripts/deploy-preview.sh                     # 默认 dry-run；只有 --confirm 才写线上目录
```

根目录不能直接 `nsh check` / `nsh test`（没有 `App.tsx`）。测试文件必须在 `preview/` 下（例如 `preview/tests/lib.test.tsx`，用 `open("../App.tsx")` 或对 `App` 操作）；放根目录不会被 `nsh test preview` 发现。`nsh` 版本要求 >= 0.11。

验证脚本（从仓库根运行，输出到 `docs/verification/`，失败非零退出）：

```bash
python3 scripts/verify-tokens.py
node scripts/verify-cdp.mjs [--url URL]
python3 scripts/verify-pixels.py [--update-baseline]
python3 scripts/verify-contrast.py
node scripts/verify-perf.mjs
```

脚本详细说明与最近结果见 `docs/verification.md` / `scripts/README.md`。

## 设计语言 SSOT 与红线

规范以 `docs/design-language.md` 为准；不得违背：

1. **只有液态玻璃**：不得引入普通毛玻璃/磨砂作为默认外观；静态 `backdropFilter` 只能是无 shader 降级兜底。
2. **三表面保留**：`hybrid`（默认）/ `liquid`（通透）/ `frosted`（磨砂），一页只用一种；实例可用 `surface` 覆盖。
3. **不做白描边**：边缘光只来自真实底图取色（环境色 + 逐通道色散棱线 + 朝光弧段衰减）；禁止整圈亮线、外发光环、纯白热点、`1px solid white` 假边。
4. **性能优化不得改变视觉**：只能降 `renderScale`、裁剪计算带、减少重绘/帧率；不得删天光、折射、色散、边缘光学。
5. **暗色不回归**：暗色（`appearance` uniform = 0）保持既有视觉；亮色必须是玻璃而不是白卡。
6. **亮/暗成对与 22+36 契约**：任何新 token 必须同时在 `preview/theme.json` 的 `light` 与 `dark` 定义、同步进 `theme.tokens.json`，加入 `src/theme.ts` 的 `GLASS_CORE_TOKENS`（库组件实际读取）或 `GLASS_EXAMPLE_TOKENS`（Gallery/示例配方）之一并生成访问函数；core token 必须被 `surface.tsx`/`controls.tsx`/`index.tsx` 或 `glassTint()` 实际引用（无死 token）。三者由 `scripts/verify-tokens.py` 校验不漂移；`GLASS_REQUIRED_TOKENS` 是 `GLASS_CORE_TOKENS` 的兼容别名。
7. **库内零 raw hex**：`src/` 下所有颜色必须通过 `token()` / `glass*()` 读取；`verify-tokens.py` 会扫描注释外的 `#rrggbb`。
8. **行为归 `nsh/base`，材质归 `GlassSurface`**：不重写角色/键盘/焦点/浮层语义；焦点环用 `focusVisibleStyle`，命中区建议 >= 44pt。
9. **动效只走弹簧**：`reduceMotion()` 为真时直接 `.set()` 落位，保留静态光学；柔和跟随声明 `frameRate: 60`，按压反馈保持跟手；指针死区 `0.75pt`；不用 JS 定时器逐帧写 signal，不读 `nsh.time` 常驻动画；`GlassSwitch` 140ms timer 与 Gallery Toast 50ms interval 必须有 `cleanup`。
10. **无 shader 降级**：`shadersAvailable()` 为假时走静态毛玻璃（响应式 `glass-fallback-bg` + `glassHair` 细边 + 阴影），不启用追光/鼓胀/折射；降级是静态毛玻璃不是液态玻璃，不是默认观感；亮/暗切换必须跟随主题。
11. **受控 props**：`GlassTabs.value` / `GlassSwitch.on` 是唯一状态源，点击只上报 `onChange`；不要恢复内部镜像 signal。`GlassButton` 的 `tone`、`GlassSurface` 的 `variant/radius/tint` 必须响应式按需读取。
12. **焦点与命中**：自建控件统一 `focusVisibleStyle` 用 `glassFocusRing()` 且不被父层 `overflow: hidden` 裁剪；可点目标 ≥44pt（视觉小用 `hitSlop`/外扩可点行，视觉尺寸不变）；`GlassSwitch` 内部装饰层 `pointerEvents: "none"`。

## 部署与 Git 纪律

- 部署只写 `/home/kyle/prototypes/nsh-glass/`；线上 URL <https://proto.eeerr.cc/nsh-glass/> 必须持续可用。`deploy-preview.sh` 默认 dry-run，运行前打印目标并校验产物非空；只有显式 `--confirm` 才会 `rsync -a --delete` 并 `curl -sI` 校验。
- 不改全局 git 配置；提交使用仓库已有身份。不要 push / 打 tag / 建 GitHub 仓库，除非任务明确要求（发布属于阶段 4）。
- 视觉/行为改动必须重新打包并同步部署目录（若任务允许部署）；只改文档/脚本不必重新部署。
- `docs/verification/` 里是真实运行记录与基线图：不要手改数字；改动后重跑脚本生成新时间戳记录，旧基线用 `verify-pixels.py --update-baseline` 显式更新。

## 常见坑

- **PATH**：非登录 shell 找不到 `nsh` → 先 `export PATH="$HOME/.local/bin:$PATH"`。
- **`appearance` 必须是 `"system"`**：若应用 `nsh.json` 锁定 `light`/`dark`，`setColorScheme()` 无效，Gallery 外观切换会失效。
- **`token()` 要成对定义**：只在 `light` 或只在 `dark` 定义 `glass-*`，切换外观时该颜色会缺失/回退不对；`nsh check` **不校验** glass token 完整性（缺失时仍 exit 0 且无警告，`read()` 用 `token(name as never)` 有意绕过类型屏障），因此必须把 `theme.tokens.json`（全量 58 或至少 core 22）合并进宿主 `theme.json` 并用 `assertGlassTokens()`（或 jq/脚本对比 `theme.tokens.json`）确认。
- **新 token 同步**：改 `preview/theme.json` 的 `glass-*` 后忘记更新 `theme.tokens.json`、`GLASS_CORE_TOKENS`/`GLASS_EXAMPLE_TOKENS` 或访问函数，`verify-tokens.py` 会失败；3 个死 token（`glass-danger-hair`、`glass-fill-disabled-strong`、`glass-fill-stronger`）已删除，不要再加回。
- **缺 token 的诊断**：`nsh check` 与 `nsh package --target web` 都不报错/静默成功；运行时 `read()` 每个缺失 token 打印一次 `[nsh-glass] missing theme token ...` 并按 `colorScheme()` 返回安全回退（非 undefined）；唯一硬失败是 `assertGlassTokens()`（默认 core 22，`true` 查全量 58）在启动/CI 抛错。详见 `docs/theming.md §6`。
- **测试位置**：库根下放测试不会被 `nsh test preview` 发现；必须放 `preview/` 下。
- **WGSL uniform 对齐**：`GLASS` 的 `Uniforms` 结构体字段（`press/bulge/touch/half/radius/tint/light/surface/appearance/bright`）与 `surface.tsx`、`controls.tsx` 两处 writer 必须一致；漏传 `appearance` 会让亮色退化为暗色叠加，漏传 `bright` 会把开关白色旋钮压暗。
- **亮度保底/上限**：亮色 `floorL`（hybrid 0.44 / liquid 0.43 / frosted +0.04）与暗色 `ceilL = 0.10`（受光后 + 边缘光学后 `depth>8` 内容区再压一次）是对比度修复的一部分，改 shader 光学或 token 时同步 `scripts/verify-contrast.py` 的 `shader_surface_bg()`，保持阈值不放宽。
- **`sheen={false}`** 现在同时门控指针位置跟随与 `sheen/bulge` 悬停受光弹簧；`swell` 仍可独立开启；要完全静态用 `reduceMotion()`。
- **受控**：`GlassTabs.value` / `GlassSwitch.on` 现在完全受控，父组件需在 `onChange` 回写；外部直接改传入值会同步视觉与无障碍态（`effect` 驱动镜片/旋钮）。不要恢复内部镜像 signal。
- **无头渲染限制**：无头 Chrome 走 SwiftShader，不能拿它评 60fps 或真机手感；真机用 `NSH_FPS=1 nsh run preview/App.tsx --fps`。
- **favicon 404**：Web 产物需 `scripts/build-preview.sh` 注入 `<link rel="icon" href="data:,">`；手写 `nsh package` 后直接部署会丢该注入。
- **`<Each key>`**：列表用 `<Each>`/稳定 key；有状态控件不要放在动态分支或 `.map` 重建子树里。

## 已修复问题（阶段 3d + 阶段 3g + 阶段 3h，供后续避免回归）

- `GlassSwitch`：点击旋钮/中心/标签/左右轨道全部通过（内部装饰层 `pointerEvents: none` + 外层 `role=switch` 行）；命中区 ≥44pt；Space/Enter 可切换；`on` 完全受控并清理 140ms timer。
- 对比度（阶段 3d + 3g + 3h）：`verify-contrast.py` 修正 tint 归一化后 token/公式级 138/138 通过；`verify-cdp.mjs` 运行期真实渲染采样：页脚 36 组合最低 17.13（逐条校验外观字色 `colorOk`）、全页 20 组合非禁用可见文字最低 4.61、GButton 7 按钮亮→暗→亮最低 **5.56**；阈值未放宽，基线已按阶段 3h 有意视觉变更更新。
- 视觉复测（阶段 3g + 3h）：GButton 背景/字色 JSX 响应式读取 token；页脚置入玻璃 popup 底板；BackdropBar 用 `<If>` 响应式收起/展开，阶段 3h 把 9 个缩略图外层命中区做到 44×44（内层视觉 44×28）、收起外层 44×44（视觉 20×23）、展开外层 123×44（视觉胶囊 123×36），移动 Pagination 换行避免被卡片裁切；Avatar 首字母自定义 fallback 用 TXT；暗色 Tabs/Toggle 选中态改 ACCENT/ACCENT_INK、Tree 选中底色走 token；Carousel 分页/翻页与 Tree 焦点环补齐；关键交互目标补到 ≥44pt（唯一上游例外 `调整侧栏宽度`，见 CHANGELOG Known limitations）；`verify-cdp.mjs` 命中区审计按真实 overflow 裁剪覆盖 4 组合并加 24 个真实点击点，页脚记录逐条断言外观字色；`src/theme.ts` 安全回退 `glass-text`/`glass-button-text` 对齐亮/暗 token 新值；`App.test.tsx` 8 tests 通过。
- 其它：Toast/页脚不被底栏遮挡；Tooltip/HoverCard 悬停可用；Sheet/AlertDialog 用玻璃 popup 材质；无 shader 降级响应式亮暗切换；焦点环与 disabled 全覆盖；`verify-cdp`/`verify-pixels`/`verify-contrast`/`verify-tokens`/`verify-perf` 全部 exit 0（记录见 `docs/verification/` 最新时间戳）。
- 仍延后到 0.2 的项见 `CHANGELOG.md` Known limitations。
