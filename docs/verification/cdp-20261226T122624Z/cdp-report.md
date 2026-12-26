# CDP 真帧验证记录

- 时间（UTC）：2026-12-26T12:26:24.264Z
- 命令：`node scripts/verify-cdp.mjs --url https://proto.eeerr.cc/nsh-glass/ --viewports 1280x900,390x844`
- URL：https://proto.eeerr.cc/nsh-glass/
- Chrome：Chrome/158.0.8127.36
- WebGL 渲染器：ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- 结论：FAIL（检查 27/29 通过，错误 0）

截图共 21 张，见本目录 PNG；按住过程帧：press-hover.png(hover)、press-down-1.png(down ~35ms+)、press-down-2.png(down ~255ms+)、press-release-1.png(release ~35ms+)、press-release-2.png(release ~385ms+)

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
| GlassTabs 点击「月」 | PASS | ["GlassTabs · 选中片是滑行的通透镜片（当前分段：月）"] |
| GlassSwitch 点击轨道中心（旋钮位置）切换「夜间模式」 | FAIL | 无响应（仅轨道空余区可点） |
| GlassSwitch 点击轨道空余区切换「夜间模式」 | PASS | label 变为 关 |
| GlassSwitch 点击轨道中心（旋钮位置）切换「隔空投送」 | FAIL | 无响应（仅轨道空余区可点） |
| GlassSwitch 点击轨道空余区切换「隔空投送」 | PASS | label 变为 开 |
| GlassButtonGroup 点击「复制文本」 | PASS | ["已操作 1 次"] |
| 底图切换「霞光雪山」 | PASS |  |
| Dialog 打开后出现「同步完成」 | PASS |  |
| Dialog 按 Esc 关闭 | PASS |  |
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
| [390x844] 移动端点击 GlassTabs | PASS |  |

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
