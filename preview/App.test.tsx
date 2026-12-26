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
