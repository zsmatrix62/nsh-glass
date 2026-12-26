# CDP 真帧验证记录

- 时间（UTC）：2026-12-26T15:34:10.810Z
- 命令：`node scripts/verify-cdp.mjs --url https://proto.eeerr.cc/nsh-glass/ --viewports 1280x900,390x844`
- URL：https://proto.eeerr.cc/nsh-glass/
- Chrome：Chrome/158.0.8127.36
- WebGL 渲染器：ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- 结论：PASS（检查 60/60 通过，错误 0）

截图共 36 张，见本目录 PNG；按住过程帧：press-hover.png(hover（已回稳）)、press-down-1.png(down ~35ms+)、press-down-2.png(down ~255ms+)、press-release-1.png(release first screencast frame（松开后首帧）)、press-release-2.png(release ~500ms+（回稳）)

## 检查项

| 检查 | 结果 | 详情 |
|---|---|---|
| [1280x900] 页面加载并出现液态玻璃 canvas | PASS |  |
| [1280x900/浅色] 无横向溢出 | PASS | docScrollWidth=1280 innerWidth=1280 scrollContainer=1280/1280 |
| [1280x900/深色] 无横向溢出 | PASS | docScrollWidth=1280 innerWidth=1280 scrollContainer=1280/1280 |
| [1280x900/light/hybrid] 状态切换 | PASS | status=["外观状态 · 浅色 / 选择 浅色"] |
| [1280x900/light/liquid] 状态切换 | PASS | status=["外观状态 · 浅色 / 选择 浅色"] |
| [1280x900/light/frosted] 状态切换 | PASS | status=["外观状态 · 浅色 / 选择 浅色"] |
| [1280x900/dark/hybrid] 状态切换 | PASS | status=["外观状态 · 深色 / 选择 深色"] |
| [1280x900/dark/liquid] 状态切换 | PASS | status=["外观状态 · 深色 / 选择 深色"] |
| [1280x900/dark/frosted] 状态切换 | PASS | status=["外观状态 · 深色 / 选择 深色"] |
| [1280x900/light] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":766,"bottom":796,"left":0,"right":1280},"br":{"top":844,"bottom":886},"visible":true,"aboveBar":true,"hitFooter":true} |
| [1280x900/light] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":495,"top":770,"right":785,"bottom":814},"barTop":844,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
| [1280x900/dark] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":766,"bottom":796,"left":0,"right":1280},"br":{"top":844,"bottom":886},"visible":true,"aboveBar":true,"hitFooter":true} |
| [1280x900/dark] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":495,"top":770,"right":785,"bottom":814},"barTop":844,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
| GlassTabs 点击「月」 | PASS | ["GlassTabs · 选中片是滑行的通透镜片（当前分段：月）"] |
| GlassSwitch role=switch 命中区 >= 44pt | PASS | {"left":144,"top":542,"width":992,"height":44,"x":640,"y":564} |
| GlassSwitch 旋钮（开位置）点击切换「夜间模式」 | PASS | on -> off |
| GlassSwitch 旋钮（关位置）点击切换「夜间模式」 | PASS | off -> on |
| GlassSwitch 开关中心点击切换「夜间模式」 | PASS | on -> off |
| GlassSwitch 文字标签点击切换「夜间模式」 | PASS | off -> on |
| GlassSwitch 左侧轨道点击切换「夜间模式」 | PASS | on -> off |
| GlassSwitch 右侧轨道点击切换「夜间模式」 | PASS | off -> on |
| GlassSwitch 点击旋钮切换「隔空投送」 | PASS | off -> on |
| GlassSwitch Space/Enter 键盘切换 | PASS | on -> off -> on |
| GlassButtonGroup 点击「复制文本」 | PASS | ["已操作 1 次"] |
| 底图切换「霞光雪山」 | PASS |  |
| Dialog 打开后出现「同步完成」 | PASS |  |
| Dialog 按 Esc 关闭 | PASS |  |
| [light] Sheet 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 19 -> 20 |
| [light] Sheet Esc 关闭 | PASS |  |
| [light] AlertDialog 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 19 -> 20 |
| [light] AlertDialog Esc 关闭 | PASS |  |
| [dark] Sheet 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 19 -> 20 |
| [dark] Sheet Esc 关闭 | PASS |  |
| [dark] AlertDialog 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 19 -> 20 |
| [dark] AlertDialog Esc 关闭 | PASS |  |
| [light] Tooltip 悬停出现文案 | PASS |  |
| [light] HoverCard 悬停出现 Ada Lovelace 面板 | PASS |  |
| [dark] Tooltip 悬停出现文案 | PASS |  |
| [dark] HoverCard 悬停出现 Ada Lovelace 面板 | PASS |  |
| [light] Tab 键盘焦点环可见（glassFocusRing） | PASS | {"tag":"DIV","label":"表面：混合","outlineStyle":"solid","outlineWidth":2,"outlineColor":"rgb(14, 20, 31)"} |
| [dark] Tab 键盘焦点环可见（glassFocusRing） | PASS | {"tag":"DIV","label":"确认操作","outlineStyle":"solid","outlineWidth":2,"outlineColor":"rgb(255, 255, 255)"} |
| GlassButton 点击「确认操作」计数 +1 | PASS | ["同一份液态玻璃 WGSL：悬停像液滴一样鼓胀回弹、棱边最亮一段跟着指针走、按住向外生长。已触发 1 次"] |
| [390x844] 页面加载并出现液态玻璃 canvas | PASS |  |
| [390x844/浅色] 无横向溢出 | PASS | docScrollWidth=390 innerWidth=390 scrollContainer=390/390 |
| [390x844/深色] 无横向溢出 | PASS | docScrollWidth=390 innerWidth=390 scrollContainer=390/390 |
| [390x844/light/hybrid] 状态切换 | PASS | status=["外观状态 · 浅色 / 选择 浅色"] |
| [390x844/light/liquid] 状态切换 | PASS | status=["外观状态 · 浅色 / 选择 浅色"] |
| [390x844/light/frosted] 状态切换 | PASS | status=["外观状态 · 浅色 / 选择 浅色"] |
| [390x844/dark/hybrid] 状态切换 | PASS | status=["外观状态 · 深色 / 选择 深色"] |
| [390x844/dark/liquid] 状态切换 | PASS | status=["外观状态 · 深色 / 选择 深色"] |
| [390x844/dark/frosted] 状态切换 | PASS | status=["外观状态 · 深色 / 选择 深色"] |
| [390x844/light] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":644,"bottom":704,"left":4,"right":387},"br":{"top":754,"bottom":830},"visible":true,"aboveBar":true,"hitFooter":true} |
| [390x844/light] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":50,"top":688,"right":340,"bottom":732},"barTop":754,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
| [390x844/dark] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":644,"bottom":704,"left":4,"right":387},"br":{"top":754,"bottom":830},"visible":true,"aboveBar":true,"hitFooter":true} |
| [390x844/dark] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":50,"top":672,"right":340,"bottom":716},"barTop":754,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
| [390x844] 移动端点击 GlassTabs | PASS |  |
| 无 WebGL 降级路径加载（无 shader canvas） | PASS |  |
| 无 shader 降级：GlassSurface 背景随亮→暗变为暗色 token | PASS | light=rgba(246, 249, 255, 0.78) dark=rgba(10, 16, 30, 0.74) |
| 无 shader 降级：GlassButton 背景随亮→暗切换 | PASS | light=rgba(246, 249, 255, 0.78) dark=rgba(10, 16, 30, 0.74) |
| 无 shader 降级：暗→亮恢复亮色 token | PASS | back=rgba(246, 249, 255, 0.78)/rgba(246, 249, 255, 0.78) |

## 横向溢出

| 视口 | 外观 | innerWidth | docScrollWidth | bodyScrollWidth | 滚动容器 scroll/client | 溢出 |
|---|---|---|---|---|---|---|
| 1280x900 | 浅色 | 1280 | 1280 | 1280 | 1280/1280 | no |
| 1280x900 | 深色 | 1280 | 1280 | 1280 | 1280/1280 | no |
| 390x844 | 浅色 | 390 | 390 | 390 | 390/390 | no |
| 390x844 | 深色 | 390 | 390 | 390 | 390/390 | no |

## 页面错误 / 404

无

## 限制

- 无头 Chrome 的 WebGL 使用 SwiftShader 软件渲染，仅用于视觉/交互与真帧截图，不代表真机 GPU 帧率。
- 截图为本机当前部署页状态；外部网络/字体差异可能造成细微像素差异。
