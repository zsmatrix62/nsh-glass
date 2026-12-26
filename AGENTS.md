# AGENTS.md — nsh-glass 仓库指南（给后续 coding agent）

本仓库是 `nsh-glass` 独立 TSX nshm 组件库：**仓库根是库，`preview/` 是示例 Gallery 应用**。先读 `docs/design-language.md`（规范 SSOT）与 `docs/api.md`，再动手。

## 目录与职责

| 路径 | 职责 | 约束 |
|---|---|---|
| `nsh.json` | 根库元数据与 `exports`（`nsh-glass` → `src/index.tsx`，`nsh-glass/theme` → `src/theme.ts`） | 只使用合法字段 `name/version/nsh/exports/dependencies`；版本标签须等于 `version` |
| `src/index.tsx` | 公共导出入口 | 不泄漏内部实现（不要加 `_` 开头的内部导出到入口） |
| `src/surface.tsx` | `GlassSurface` + 共享 WGSL 材质 `GLASS` + 无 shader 静态降级 | 材质唯一实现；视觉红线见下 |
| `src/controls.tsx` | `GlassButton` / `GlassTabs` / `GlassSwitch` / `GlassButtonGroup` | 行为用 `nsh/base`；材质走 `GlassSurface` 或 `GLASS`；动画只走弹簧 |
| `src/theme.ts` | 表面类型/`glassMode`/`surfaceNum`/`GLASS_REQUIRED_TOKENS`/61 个 `glass*()` 访问函数 | 库内零 raw hex；所有颜色来自 `token()` |
| `preview/` | Gallery 示例应用（`App.tsx`、`App.test.tsx`、`theme.json`、`nsh.json`、`nsh.lock`、`assets/`） | 测试文件必须放这里；`nsh.json` 保持 `"appearance": "system"` |
| `docs/` | `design-language.md`（SSOT）+ 实现/使用文档 + `verification/` 真实记录 | 不把规范数值整段复制进其它文档，引用章节即可 |
| `skills/` | `nsh-glass` 使用技能、`nsh-glass-verify` 验证技能 | YAML frontmatter `name` / `description`；命令路径必须真实可跑 |
| `scripts/` | 打包/部署/验证脚本 | 仓库根运行；失败非零退出；结果写 `docs/verification/`；不引入重依赖 |
| `theme.tokens.json` | 第三方合并用的 61 对 `glass-*` token | 必须与 `preview/theme.json`、`GLASS_REQUIRED_TOKENS` 一致 |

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
6. **亮/暗成对**：任何新 token 必须同时在 `preview/theme.json` 的 `light` 与 `dark` 定义、同步进 `theme.tokens.json`，并加入 `src/theme.ts` 的 `GLASS_REQUIRED_TOKENS` 与访问函数；三者由 `scripts/verify-tokens.py` 校验不漂移。
7. **库内零 raw hex**：`src/` 下所有颜色必须通过 `token()` / `glass*()` 读取；`verify-tokens.py` 会扫描注释外的 `#rrggbb`。
8. **行为归 `nsh/base`，材质归 `GlassSurface`**：不重写角色/键盘/焦点/浮层语义；焦点环用 `focusVisibleStyle`，命中区建议 >= 44pt。
9. **动效只走弹簧**：`reduceMotion()` 为真时直接 `.set()` 落位，保留静态光学；柔和跟随声明 `frameRate: 60`，按压反馈保持跟手；指针死区 `0.75pt`；不用 JS 定时器逐帧写 signal，不读 `nsh.time` 常驻动画。
10. **无 shader 降级**：`shadersAvailable()` 为假时走静态毛玻璃（`glass-fallback-bg` + `glassHair` 细边 + 阴影），不启用追光/鼓胀/折射；降级不是默认观感。

## 部署与 Git 纪律

- 部署只写 `/home/kyle/prototypes/nsh-glass/`；线上 URL <https://proto.eeerr.cc/nsh-glass/> 必须持续可用。`deploy-preview.sh` 默认 dry-run，运行前打印目标并校验产物非空；只有显式 `--confirm` 才会 `rsync -a --delete` 并 `curl -sI` 校验。
- 不改全局 git 配置；提交使用仓库已有身份。不要 push / 打 tag / 建 GitHub 仓库，除非任务明确要求（发布属于阶段 4）。
- 视觉/行为改动必须重新打包并同步部署目录（若任务允许部署）；只改文档/脚本不必重新部署。
- `docs/verification/` 里是真实运行记录与基线图：不要手改数字；改动后重跑脚本生成新时间戳记录，旧基线用 `verify-pixels.py --update-baseline` 显式更新。

## 常见坑

- **PATH**：非登录 shell 找不到 `nsh` → 先 `export PATH="$HOME/.local/bin:$PATH"`。
- **`appearance` 必须是 `"system"`**：若应用 `nsh.json` 锁定 `light`/`dark`，`setColorScheme()` 无效，Gallery 外观切换会失效。
- **`token()` 要成对定义**：只在 `light` 或只在 `dark` 定义 `glass-*`，切换外观时该颜色会缺失/不对；`nsh check` 会按应用 `theme.json` 校验 token 名，缺 token 先合并 `theme.tokens.json`。
- **新 token 同步**：改 `preview/theme.json` 的 `glass-*` 后忘记更新 `theme.tokens.json` 或 `GLASS_REQUIRED_TOKENS`，`verify-tokens.py` 会失败。
- **测试位置**：库根下放测试不会被 `nsh test preview` 发现；必须放 `preview/` 下。
- **WGSL uniform 对齐**：`GLASS` 的 `Uniforms` 结构体字段（`press/bulge/touch/half/radius/tint/light/surface/appearance`）与 `surface.tsx`、`controls.tsx` 两处 writer 必须一致；漏传 `appearance` 会让亮色退化为暗色叠加。
- **`sheen={false}`** 只关闭指针位置跟随 `sx/sy`，悬停整体受光（`bulge/sheen`）仍会升起；要完全静态用 `reduceMotion()` 或不用可交互事件路径。
- **`GlassSwitch`/`GlassTabs` 的 `value`/`on` 只在挂载时读取**：父组件需通过 `onChange` 持久化状态；外部直接改传入值不会自动同步内部 signal。
- **无头渲染限制**：无头 Chrome 走 SwiftShader，不能拿它评 60fps 或真机手感；真机用 `NSH_FPS=1 nsh run preview/App.tsx --fps`。
- **favicon 404**：Web 产物需 `scripts/build-preview.sh` 注入 `<link rel="icon" href="data:,">`；手写 `nsh package` 后直接部署会丢该注入。
- **`<Each key>`**：列表用 `<Each>`/稳定 key；有状态控件不要放在动态分支或 `.map` 重建子树里。

## 当前已知问题（验证脚本发现，改动前先确认是否已被总控修复）

- `GlassSwitch`：真实鼠标点击轨道中心（26×26 旋钮玻璃层）不触发切换，仅轨道空余区可点；视觉命中区 56×32 < 44pt。
- 对比度：`glass-text-faint` 亮/暗约 3.1–3.6:1（< 4.5）；亮色 `glass-switch-off` 轨道 / `glass-knob` 与暗色关态轨道对比 < 3:1。
- 详见 `docs/verification/contrast-20261226T123314Z.md` 与 `docs/verification/cdp-20261226T122624Z/cdp-report.md`。
