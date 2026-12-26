# CDP 真帧验证记录

- 时间（UTC）：2026-12-26T18:46:28.404Z
- 命令：`node scripts/verify-cdp.mjs --url https://proto.eeerr.cc/nsh-glass/ --viewports 1280x900,390x844`
- URL：https://proto.eeerr.cc/nsh-glass/
- Chrome：Chrome/158.0.8127.36
- WebGL 渲染器：ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
- 结论：PASS（检查 167/167 通过，错误 0）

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
| [1280x900/light] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":754,"bottom":784,"left":168,"right":1112},"br":{"top":842,"bottom":886},"visible":true,"aboveBar":true,"hitFooter":true} |
| [1280x900/light] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":495,"top":770,"right":785,"bottom":814},"barTop":842,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
| [1280x900/dark] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":754,"bottom":784,"left":168,"right":1112},"br":{"top":842,"bottom":886},"visible":true,"aboveBar":true,"hitFooter":true} |
| [1280x900/dark] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":495,"top":770,"right":785,"bottom":814},"barTop":842,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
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
| [light] Sheet 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 20 -> 21 |
| [light] Sheet Esc 关闭 | PASS |  |
| [light] AlertDialog 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 20 -> 21 |
| [light] AlertDialog Esc 关闭 | PASS |  |
| [dark] Sheet 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 20 -> 21 |
| [dark] Sheet Esc 关闭 | PASS |  |
| [dark] AlertDialog 使用玻璃 popup 材质（shader canvas） | PASS | open=true canvas 20 -> 21 |
| [dark] AlertDialog Esc 关闭 | PASS |  |
| [light] Tooltip 悬停出现文案 | PASS |  |
| [light] HoverCard 悬停出现 Ada Lovelace 面板 | PASS |  |
| [dark] Tooltip 悬停出现文案 | PASS |  |
| [dark] HoverCard 悬停出现 Ada Lovelace 面板 | PASS |  |
| [light] Tab 键盘焦点环可见（glassFocusRing） | PASS | {"tag":"DIV","label":"表面：混合","outlineStyle":"solid","outlineWidth":2,"outlineColor":"rgb(11, 17, 28)"} |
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
| [390x844/light] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":617,"bottom":692,"left":45,"right":346},"br":{"top":736,"bottom":830},"visible":true,"aboveBar":true,"hitFooter":true} |
| [390x844/light] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":50,"top":672,"right":340,"bottom":716},"barTop":736,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
| [390x844/dark] 页脚最大滚动处完整可见且不被底栏遮挡 | PASS | {"fr":{"top":617,"bottom":692,"left":45,"right":346},"br":{"top":736,"bottom":830},"visible":true,"aboveBar":true,"hitFooter":true} |
| [390x844/dark] Toast 可见、可读、在底栏上方且 elementFromPoint 命中文本 | PASS | {"rect":{"left":50,"top":672,"right":340,"bottom":716},"barTop":736,"visible":true,"aboveBar":true,"hitInside":true,"hitNotBar":true,"hitText":"已保存到本地草稿","text":"已保存到本地草稿"} |
| [390x844] 移动端点击 GlassTabs | PASS |  |
| [底图栏 1280x900/light] 点击收起为小胶囊、aria-expanded 同步、再点可展开 | PASS | {"viewport":"1280x900","appearance":"light","collapsedOk":true,"expandedOk":true,"collapsed":{"hasExpand":true,"expandedAttr":"false","thumbs":0,"bar":{"width":123,"height":36,"left":579,"right":702},"text":"底图 · 极光渐变▴"},"expanded":{"hasCollapse":true,"expandedAttr":"true","thumbs":9}} |
| [底图栏 1280x900/dark] 点击收起为小胶囊、aria-expanded 同步、再点可展开 | PASS | {"viewport":"1280x900","appearance":"dark","collapsedOk":true,"expandedOk":true,"collapsed":{"hasExpand":true,"expandedAttr":"false","thumbs":0,"bar":{"width":123,"height":36,"left":579,"right":702},"text":"底图 · 极光渐变▴"},"expanded":{"hasCollapse":true,"expandedAttr":"true","thumbs":9}} |
| [底图栏 390x844/light] 点击收起为小胶囊、aria-expanded 同步、再点可展开 | PASS | {"viewport":"390x844","appearance":"light","collapsedOk":true,"expandedOk":true,"collapsed":{"hasExpand":true,"expandedAttr":"false","thumbs":0,"bar":{"width":123,"height":36,"left":134,"right":257},"text":"底图 · 极光渐变▴"},"expanded":{"hasCollapse":true,"expandedAttr":"true","thumbs":9}} |
| [底图栏 390x844/dark] 点击收起为小胶囊、aria-expanded 同步、再点可展开 | PASS | {"viewport":"390x844","appearance":"dark","collapsedOk":true,"expandedOk":true,"collapsed":{"hasExpand":true,"expandedAttr":"false","thumbs":0,"bar":{"width":123,"height":36,"left":134,"right":257},"text":"底图 · 极光渐变▴"},"expanded":{"hasCollapse":true,"expandedAttr":"true","thumbs":9}} |
| [全页 Tab 焦点扫描 light] 每个可交互焦点停靠都有 ≥2px 可见焦点环（含 Carousel 分页/翻页与 Tree） | PASS | stops=82 ignoredPassiveScroll=1 bad=0 missing=[] badSamples=[] |
| [全页 Tab 焦点扫描 dark] 每个可交互焦点停靠都有 ≥2px 可见焦点环（含 Carousel 分页/翻页与 Tree） | PASS | stops=82 ignoredPassiveScroll=1 bad=0 missing=[] badSamples=[] |
| [命中区 1280x900/light] 进入目标外观 | PASS | status=外观状态 · 浅色 / 选择 浅色 color=rgb(11, 17, 28) expected=#0b111c |
| [命中区 1280x900/light] 按 overflow 裁剪后真实有效命中区：除已声明 nsh/base 上游例外外 ≥44×44 | PASS | total=121 passed=120 upstreamExceptions=1 remaining=0 failures=[] |
| [命中区 1280x900/dark] 进入目标外观 | PASS | status=外观状态 · 深色 / 选择 深色 color=rgb(243, 247, 255) expected=#f3f7ff |
| [命中区 1280x900/dark] 按 overflow 裁剪后真实有效命中区：除已声明 nsh/base 上游例外外 ≥44×44 | PASS | total=121 passed=120 upstreamExceptions=1 remaining=0 failures=[] |
| [命中区 390x844/light] 进入目标外观 | PASS | status=外观状态 · 浅色 / 选择 浅色 color=rgb(11, 17, 28) expected=#0b111c |
| [命中区 390x844/light] 按 overflow 裁剪后真实有效命中区：除已声明 nsh/base 上游例外外 ≥44×44 | PASS | total=121 passed=120 upstreamExceptions=1 remaining=0 failures=[] |
| [命中区 390x844/dark] 进入目标外观 | PASS | status=外观状态 · 深色 / 选择 深色 color=rgb(243, 247, 255) expected=#f3f7ff |
| [命中区 390x844/dark] 按 overflow 裁剪后真实有效命中区：除已声明 nsh/base 上游例外外 ≥44×44 | PASS | total=121 passed=120 upstreamExceptions=1 remaining=0 failures=[] |
| [命中区真实点击 1280x900/light] 顶部外扩区点击切换底图 | PASS | target=霞光雪山 point=453.0,846.0 visualTop=850.0 outerTop=842.0 outerH=44.0 -> 霞光雪山 |
| [命中区真实点击 1280x900/light] 底部外扩区点击切换底图 | PASS | target=阳光森林 point=653.0,882.0 visualBottom=878.0 outerBottom=886.0 outerH=44.0 -> 阳光森林 |
| [命中区真实点击 1280x900/light] 收起按钮 top 边缘点击 | PASS | point=907.0,846.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 1280x900/light] 展开按钮 bottom 边缘点击 | PASS | point=640.5,882.0 rect=123.0x44.0 expanded=true |
| [命中区真实点击 1280x900/light] 收起按钮 bottom 边缘点击 | PASS | point=907.0,882.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 1280x900/light] 展开按钮 top 边缘点击 | PASS | point=640.5,846.0 rect=123.0x44.0 expanded=true |
| [命中区真实点击 1280x900/dark] 顶部外扩区点击切换底图 | PASS | target=霞光雪山 point=453.0,846.0 visualTop=850.0 outerTop=842.0 outerH=44.0 -> 霞光雪山 |
| [命中区真实点击 1280x900/dark] 底部外扩区点击切换底图 | PASS | target=阳光森林 point=653.0,882.0 visualBottom=878.0 outerBottom=886.0 outerH=44.0 -> 阳光森林 |
| [命中区真实点击 1280x900/dark] 收起按钮 top 边缘点击 | PASS | point=907.0,846.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 1280x900/dark] 展开按钮 bottom 边缘点击 | PASS | point=640.5,882.0 rect=123.0x44.0 expanded=true |
| [命中区真实点击 1280x900/dark] 收起按钮 bottom 边缘点击 | PASS | point=907.0,882.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 1280x900/dark] 展开按钮 top 边缘点击 | PASS | point=640.5,846.0 rect=123.0x44.0 expanded=true |
| [命中区真实点击 390x844/light] 顶部外扩区点击切换底图 | PASS | target=霞光雪山 point=135.0,740.0 visualTop=744.0 outerTop=736.0 outerH=44.0 -> 霞光雪山 |
| [命中区真实点击 390x844/light] 底部外扩区点击切换底图 | PASS | target=阳光森林 point=335.0,776.0 visualBottom=772.0 outerBottom=780.0 outerH=44.0 -> 阳光森林 |
| [命中区真实点击 390x844/light] 收起按钮 top 边缘点击 | PASS | point=297.0,790.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 390x844/light] 展开按钮 bottom 边缘点击 | PASS | point=195.5,826.0 rect=123.0x44.0 expanded=true |
| [命中区真实点击 390x844/light] 收起按钮 bottom 边缘点击 | PASS | point=297.0,826.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 390x844/light] 展开按钮 top 边缘点击 | PASS | point=195.5,790.0 rect=123.0x44.0 expanded=true |
| [命中区真实点击 390x844/dark] 顶部外扩区点击切换底图 | PASS | target=霞光雪山 point=135.0,740.0 visualTop=744.0 outerTop=736.0 outerH=44.0 -> 霞光雪山 |
| [命中区真实点击 390x844/dark] 底部外扩区点击切换底图 | PASS | target=阳光森林 point=335.0,776.0 visualBottom=772.0 outerBottom=780.0 outerH=44.0 -> 阳光森林 |
| [命中区真实点击 390x844/dark] 收起按钮 top 边缘点击 | PASS | point=297.0,790.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 390x844/dark] 展开按钮 bottom 边缘点击 | PASS | point=195.5,826.0 rect=123.0x44.0 expanded=true |
| [命中区真实点击 390x844/dark] 收起按钮 bottom 边缘点击 | PASS | point=297.0,826.0 rect=44.0x44.0 collapsed=true |
| [命中区真实点击 390x844/dark] 展开按钮 top 边缘点击 | PASS | point=195.5,790.0 rect=123.0x44.0 expanded=true |
| [GButton 主题切换] 主按钮 浅→深→浅颜色响应且实际合成对比 ≥4.5 | PASS | light=rgb(246, 249, 255) 17.42 dark=rgb(8, 17, 32) 15.63 light2=rgb(246, 249, 255) 17.42 |
| [GButton 主题切换] 次按钮 浅→深→浅颜色响应且实际合成对比 ≥4.5 | PASS | light=rgb(11, 17, 28) 7.29 dark=rgb(243, 247, 255) 6.01 light2=rgb(11, 17, 28) 7.29 |
| [GButton 主题切换] 幽灵 浅→深→浅颜色响应且实际合成对比 ≥4.5 | PASS | light=rgb(11, 17, 28) 8.19 dark=rgb(243, 247, 255) 7.47 light2=rgb(11, 17, 28) 8.19 |
| [GButton 主题切换] 危险 浅→深→浅颜色响应且实际合成对比 ≥4.5 | PASS | light=rgb(56, 3, 13) 6.42 dark=rgb(255, 214, 220) 5.62 light2=rgb(56, 3, 13) 6.42 |
| [GButton 主题切换] 打开 AlertDialog 浅→深→浅颜色响应且实际合成对比 ≥4.5 | PASS | light=rgb(56, 3, 13) 6.52 dark=rgb(255, 214, 220) 5.56 light2=rgb(56, 3, 13) 6.52 |
| [GButton 主题切换] 显示 Toast 浅→深→浅颜色响应且实际合成对比 ≥4.5 | PASS | light=rgb(11, 17, 28) 6.89 dark=rgb(243, 247, 255) 6.16 light2=rgb(11, 17, 28) 6.89 |
| [GButton 主题切换] 推进进度 浅→深→浅颜色响应且实际合成对比 ≥4.5 | PASS | light=rgb(11, 17, 28) 6.72 dark=rgb(243, 247, 255) 6.5 light2=rgb(11, 17, 28) 6.72 |
| [footer 1280x900/light] 进入目标外观（页脚字色=rgb(11, 17, 28)，期望 #0b111c） | PASS | status=外观状态 · 浅色 / 选择 浅色 color=rgb(11, 17, 28) expected=#0b111c attempts=1 |
| [footer light/hybrid/aurora/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/hybrid/forest/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/hybrid/snowpeak/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/liquid/aurora/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.71 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[244,248,252] visible=true aboveBar=true |
| [footer light/liquid/forest/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.74 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[246,248,249] visible=true aboveBar=true |
| [footer light/liquid/snowpeak/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.89 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[246,249,252] visible=true aboveBar=true |
| [footer light/frosted/aurora/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/frosted/forest/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/frosted/snowpeak/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer 1280x900/dark] 进入目标外观（页脚字色=rgb(243, 247, 255)，期望 #f3f7ff） | PASS | status=外观状态 · 深色 / 选择 深色 color=rgb(243, 247, 255) expected=#f3f7ff attempts=1 |
| [footer dark/hybrid/aurora/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[14,20,33] visible=true aboveBar=true |
| [footer dark/hybrid/forest/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[14,20,33] visible=true aboveBar=true |
| [footer dark/hybrid/snowpeak/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,34] visible=true aboveBar=true |
| [footer dark/liquid/aurora/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.14 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,35] visible=true aboveBar=true |
| [footer dark/liquid/forest/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[14,20,33] visible=true aboveBar=true |
| [footer dark/liquid/snowpeak/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,34] visible=true aboveBar=true |
| [footer dark/frosted/aurora/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,34] visible=true aboveBar=true |
| [footer dark/frosted/forest/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[14,20,33] visible=true aboveBar=true |
| [footer dark/frosted/snowpeak/1280x900] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,34] visible=true aboveBar=true |
| [footer 1280x900] 18 条页脚记录外观与字色逐一对应 | PASS | count=18 expected=18 mismatches=[] |
| [footer 390x844/light] 进入目标外观（页脚字色=rgb(11, 17, 28)，期望 #0b111c） | PASS | status=外观状态 · 浅色 / 选择 浅色 color=rgb(11, 17, 28) expected=#0b111c attempts=1 |
| [footer light/hybrid/aurora/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/hybrid/forest/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/hybrid/snowpeak/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.78 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[246,248,252] visible=true aboveBar=true |
| [footer light/liquid/aurora/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.71 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[248,247,250] visible=true aboveBar=true |
| [footer light/liquid/forest/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.76 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[246,248,251] visible=true aboveBar=true |
| [footer light/liquid/snowpeak/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.73 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[245,248,251] visible=true aboveBar=true |
| [footer light/frosted/aurora/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.93 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,253] visible=true aboveBar=true |
| [footer light/frosted/forest/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.92 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[247,249,252] visible=true aboveBar=true |
| [footer light/frosted/snowpeak/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.89 color=rgb(11, 17, 28) expected=#0b111c colorOk=true bg=[246,249,252] visible=true aboveBar=true |
| [footer 390x844/dark] 进入目标外观（页脚字色=rgb(243, 247, 255)，期望 #f3f7ff） | PASS | status=外观状态 · 深色 / 选择 深色 color=rgb(243, 247, 255) expected=#f3f7ff attempts=1 |
| [footer dark/hybrid/aurora/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.14 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,35] visible=true aboveBar=true |
| [footer dark/hybrid/forest/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[14,20,33] visible=true aboveBar=true |
| [footer dark/hybrid/snowpeak/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,34] visible=true aboveBar=true |
| [footer dark/liquid/aurora/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.14 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,35] visible=true aboveBar=true |
| [footer dark/liquid/forest/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.13 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[14,20,34] visible=true aboveBar=true |
| [footer dark/liquid/snowpeak/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,34] visible=true aboveBar=true |
| [footer dark/frosted/aurora/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.14 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,35] visible=true aboveBar=true |
| [footer dark/frosted/forest/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[14,20,33] visible=true aboveBar=true |
| [footer dark/frosted/snowpeak/390x844] 页脚 10.5px 文字按实际合成背景 ≥4.5 且字色对应外观 | PASS | min=17.15 color=rgb(243, 247, 255) expected=#f3f7ff colorOk=true bg=[13,20,34] visible=true aboveBar=true |
| [footer 390x844] 18 条页脚记录外观与字色逐一对应 | PASS | count=18 expected=18 mismatches=[] |
| [render-contrast light/hybrid/aurora/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.12 text="▾" color=rgb(12, 20, 32) bg=[130,135,144] failures=0 |
| [render-contrast light/hybrid/forest/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.16 text="苹果" color=rgb(11, 17, 28) bg=[131,134,137] failures=0 |
| [render-contrast light/hybrid/snowpeak/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.55 text="›" color=rgb(11, 17, 28) bg=[131,140,151] failures=0 |
| [render-contrast light/liquid/aurora/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.47 text="已操作 0 次" color=rgb(12, 20, 32) bg=[106,146,158] failures=0 |
| [render-contrast light/liquid/forest/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.08 text="▾" color=rgb(12, 20, 32) bg=[128,136,133] failures=0 |
| [render-contrast light/liquid/snowpeak/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.98 text="▾" color=rgb(12, 20, 32) bg=[135,129,157] failures=0 |
| [render-contrast light/frosted/aurora/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.28 text="▾" color=rgb(12, 20, 32) bg=[133,137,148] failures=0 |
| [render-contrast light/frosted/forest/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.35 text="苹果" color=rgb(11, 17, 28) bg=[133,137,139] failures=0 |
| [render-contrast light/frosted/snowpeak/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=5.77 text="›" color=rgb(11, 17, 28) bg=[133,143,156] failures=0 |
| [render-contrast dark/hybrid/aurora/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.86 text="GH" color=rgb(243, 247, 255) bg=[114,109,82] failures=0 |
| [render-contrast dark/hybrid/forest/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.87 text="LT" color=rgb(243, 247, 255) bg=[101,110,112] failures=0 |
| [render-contrast dark/hybrid/snowpeak/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.93 text="LT" color=rgb(243, 247, 255) bg=[92,109,130] failures=0 |
| [render-contrast dark/liquid/aurora/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.86 text="GH" color=rgb(243, 247, 255) bg=[116,109,73] failures=0 |
| [render-contrast dark/liquid/forest/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.85 text="LT" color=rgb(243, 247, 255) bg=[103,110,111] failures=0 |
| [render-contrast dark/liquid/snowpeak/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.86 text="GH" color=rgb(243, 247, 255) bg=[93,110,131] failures=0 |
| [render-contrast dark/frosted/aurora/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.88 text="GH" color=rgb(243, 247, 255) bg=[114,109,77] failures=0 |
| [render-contrast dark/frosted/forest/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.87 text="LT" color=rgb(243, 247, 255) bg=[104,109,114] failures=0 |
| [render-contrast dark/frosted/snowpeak/1280x900] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.87 text="LT" color=rgb(243, 247, 255) bg=[91,110,133] failures=0 |
| [render-contrast light/liquid/aurora/390x844] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.61 text="已操作 0 次" color=rgb(12, 20, 32) bg=[142,123,118] failures=0 |
| [render-contrast dark/hybrid/forest/390x844] 全部非禁用文字实际渲染对比 ≥4.5 | PASS | min=4.84 text="AT" color=rgb(243, 247, 255) bg=[109,108,115] failures=0 |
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
