import { expect, open, test } from "nsh/test";

test("liquid glass gallery renders and responds", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 900 });
  expect(app.texts()).toContain("NSH 官方组件 · 材质 Gallery");
  expect(app.texts()).toContain("液态玻璃");
  expect(app.texts()).toContain("混合");
  expect(app.texts()).toContain("按钮与链接");
  expect(app.texts()).toContain("浮层与反馈");
  await app.press("确认操作");
  expect(app.texts().some((t) => t.includes("已触发 1 次"))).toBe(true);
  await app.press("次要操作");
  expect(app.texts().some((t) => t.includes("已触发 2 次"))).toBe(true);
  await app.press("保存更改");
  expect(app.texts().some((t) => t.includes("已保存 1 次"))).toBe(true);
  await app.press("切换底图：霞光雪山");
  expect(app.texts()).toContain("底图 · 霞光雪山（页底切换）");
  await app.press("切换底图：极光渐变");
  expect(app.texts()).toContain("底图 · 极光渐变（页底切换）");
  // 液态玻璃控件（库导出：GlassTabs / GlassSwitch / GlassButtonGroup / GlassButton）
  expect(app.texts()).toContain("液态玻璃控件");
  await app.press("分段：月");
  expect(app.texts().some((t) => t.includes("当前分段：月"))).toBe(true);
  await app.press("夜间模式 · 开");
  expect(app.texts().some((t) => t.includes("夜间模式 · 关"))).toBe(true);
  await app.press("隔空投送 · 关");
  expect(app.texts().some((t) => t.includes("隔空投送 · 开"))).toBe(true);
  await app.press("复制文本");
  expect(app.texts().some((t) => t.includes("已操作 1 次"))).toBe(true);
  await app.press("分享链接");
  expect(app.texts().some((t) => t.includes("已操作 2 次"))).toBe(true);
  // 三种表面切换（hybrid / liquid / frosted）
  expect(app.texts()).toContain("表面 · 混合");
  await app.press("表面：磨砂");
  expect(app.texts()).toContain("表面 · 磨砂");
  await app.press("表面：通透");
  expect(app.texts()).toContain("表面 · 通透");
  await app.press("表面：混合");
  expect(app.texts()).toContain("表面 · 混合");
  // 外观切换（system / light / dark）与可见状态文案
  await app.press("外观：浅色");
  expect(app.texts().some((t) => t.includes("外观状态 · 浅色 / 选择 浅色"))).toBe(true);
  await app.press("外观：深色");
  expect(app.texts().some((t) => t.includes("外观状态 · 深色 / 选择 深色"))).toBe(true);
  await app.press("外观：系统");
  await app.setColorScheme("light");
  expect(app.texts().some((t) => t.includes("外观状态 · 浅色 / 选择 系统"))).toBe(true);
  await app.setColorScheme("dark");
  expect(app.texts().some((t) => t.includes("外观状态 · 深色 / 选择 系统"))).toBe(true);
  await app.press("打开 Dialog");
  expect(app.texts()).toContain("同步完成");
});

test("glass library follows system light and dark appearance", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 900 });
  // 默认开着 shader 路径，切到浅色/深色后组件仍渲染、可交互
  await app.setColorScheme("light");
  expect(app.texts()).toContain("NSH 官方组件 · 材质 Gallery");
  expect(app.texts()).toContain("表面 · 混合");
  await app.press("确认操作");
  expect(app.texts().some((t) => t.includes("已触发 1 次"))).toBe(true);
  await app.press("分段：月");
  expect(app.texts().some((t) => t.includes("当前分段：月"))).toBe(true);
  await app.press("夜间模式 · 开");
  expect(app.texts().some((t) => t.includes("夜间模式 · 关"))).toBe(true);
  await app.press("表面：通透");
  expect(app.texts()).toContain("表面 · 通透");
  await app.press("打开 Dialog");
  expect(app.texts()).toContain("同步完成");
  await app.setColorScheme("dark");
  expect(app.texts()).toContain("NSH 官方组件 · 材质 Gallery");
  expect(app.texts().some((t) => t.includes("当前分段：月"))).toBe(true);
});

test("GlassSwitch hit targets and GlassButton testID / long label in Gallery", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 900 });
  // role=switch 视觉尺寸不变，但命中容器高度 >= 44，且旋钮/中心/标签/两侧轨道都响应真实点击
  const sw = app.layout("label:夜间模式 · 开");
  expect(sw).not.toBeNull();
  expect(sw!.height >= 44).toBe(true);
  await app.press("label:夜间模式 · 开", { position: { x: 40, y: 22 } });
  expect(app.texts().some((t) => t.includes("夜间模式 · 关"))).toBe(true);
  await app.press("label:夜间模式 · 关", { position: { x: 16, y: 22 } });
  expect(app.texts().some((t) => t.includes("夜间模式 · 开"))).toBe(true);
  await app.press("label:夜间模式 · 开", { position: { x: 28, y: 22 } });
  expect(app.texts().some((t) => t.includes("夜间模式 · 关"))).toBe(true);
  await app.press("label:夜间模式 · 关", { position: { x: 86, y: 22 } });
  expect(app.texts().some((t) => t.includes("夜间模式 · 开"))).toBe(true);
  await app.press("label:夜间模式 · 开", { position: { x: 6, y: 22 } });
  expect(app.texts().some((t) => t.includes("夜间模式 · 关"))).toBe(true);
  await app.press("label:夜间模式 · 关", { position: { x: 50, y: 22 } });
  expect(app.texts().some((t) => t.includes("夜间模式 · 开"))).toBe(true);

  expect(app.count("id:hero-primary-btn")).toBe(1);
});

test("no-shader fallback follows light -> dark -> light (GlassSurface + GlassButton)", async () => {
  const app = await open("./App.tsx", {
    width: 1280,
    height: 900,
    modules: { nsh: { shadersAvailable: false } },
  });
  await app.setColorScheme("light");
  const surfaceLight = app.viewStyle("id:hero-surface");
  const buttonLight = app.viewStyle("id:hero-primary-btn");
  expect(surfaceLight?.backgroundColor).toBeTruthy();
  expect(buttonLight?.backgroundColor).toBeTruthy();
  await app.setColorScheme("dark");
  const surfaceDark = app.viewStyle("id:hero-surface");
  const buttonDark = app.viewStyle("id:hero-primary-btn");
  expect(surfaceDark?.backgroundColor).not.toBe(surfaceLight?.backgroundColor);
  expect(buttonDark?.backgroundColor).not.toBe(buttonLight?.backgroundColor);
  expect(String(surfaceDark?.backgroundColor).toLowerCase()).toContain("0a101e");
  await app.setColorScheme("light");
  expect(app.viewStyle("id:hero-surface")?.backgroundColor).toBe(surfaceLight?.backgroundColor);
});

test("GButton colors follow runtime light -> dark -> light switching", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 900 });
  await app.setColorScheme("light");
  const primaryBgLight = app.viewStyle("label:主按钮")?.backgroundColor;
  const primaryFgLight = app.spanStyle("label:主按钮 >> text:主按钮").color;
  const dangerBgLight = app.viewStyle("label:打开 AlertDialog")?.backgroundColor;
  const dangerFgLight = app.spanStyle("label:打开 AlertDialog >> text:打开 AlertDialog").color;
  const secondaryBgLight = app.viewStyle("label:打开 Sheet")?.backgroundColor;
  expect(primaryBgLight).toBeTruthy();
  expect(dangerBgLight).toBeTruthy();
  expect(secondaryBgLight).toBeTruthy();

  await app.setColorScheme("dark");
  const primaryBgDark = app.viewStyle("label:主按钮")?.backgroundColor;
  const primaryFgDark = app.spanStyle("label:主按钮 >> text:主按钮").color;
  const dangerBgDark = app.viewStyle("label:打开 AlertDialog")?.backgroundColor;
  const dangerFgDark = app.spanStyle("label:打开 AlertDialog >> text:打开 AlertDialog").color;
  const secondaryBgDark = app.viewStyle("label:打开 Sheet")?.backgroundColor;
  expect(primaryBgDark).not.toBe(primaryBgLight);
  expect(primaryFgDark).not.toBe(primaryFgLight);
  expect(dangerBgDark).not.toBe(dangerBgLight);
  expect(dangerFgDark).not.toBe(dangerFgLight);
  expect(secondaryBgDark).not.toBe(secondaryBgLight);
  // 暗色下主按钮为浅色强调底 + 深色字（不再残留亮色深蓝底）
  expect(String(primaryBgDark).toLowerCase()).toContain("dcebff");

  await app.setColorScheme("light");
  expect(app.viewStyle("label:主按钮")?.backgroundColor).toBe(primaryBgLight);
  expect(app.spanStyle("label:主按钮 >> text:主按钮").color).toBe(primaryFgLight);
  expect(app.viewStyle("label:打开 AlertDialog")?.backgroundColor).toBe(dangerBgLight);
  expect(app.spanStyle("label:打开 AlertDialog >> text:打开 AlertDialog").color).toBe(dangerFgLight);
  expect(app.viewStyle("label:打开 Sheet")?.backgroundColor).toBe(secondaryBgLight);
});

test("Backdrop bar actually collapses to capsule and expands again", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 900 });
  expect(app.count("label:切换底图：极光渐变")).toBe(1);
  await app.press("label:收起底图栏");
  expect(app.count("label:展开底图栏")).toBe(1);
  expect(app.count("label:切换底图：极光渐变")).toBe(0);
  expect(app.count("label:切换底图：霞光雪山")).toBe(0);
  await app.press("label:展开底图栏");
  expect(app.count("label:收起底图栏")).toBe(1);
  expect(app.count("label:切换底图：极光渐变")).toBe(1);
  expect(app.count("label:切换底图：霞光雪山")).toBe(1);
});
