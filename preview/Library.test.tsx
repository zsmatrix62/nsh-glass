import { expect, open, test } from "nsh/test";

test("GlassTabs / GlassSwitch follow controlled props and ignore disabled change", async () => {
  const app = await open("./LibraryFixture.tsx", { width: 900, height: 760 });
  expect(app.texts()).toContain("当前分段：周");
  await app.press("外部重置分段到日");
  expect(app.texts()).toContain("当前分段：日");
  const day = app.accessibility("label:分段：日");
  expect(day?.selected).toBe(true);
  const month = app.accessibility("label:分段：月");
  expect(month?.selected).toBe(false);
  await app.press("分段：月");
  expect(app.texts()).toContain("当前分段：月");
  await app.press("外部重置分段到周");
  expect(app.texts()).toContain("当前分段：周");

  expect(app.texts()).toContain("开关状态：开");
  await app.press("外部设置开关关");
  expect(app.texts()).toContain("开关状态：关");
  expect(app.accessibility("label:夜间模式 · 关")?.checked).toBe("false");
  await app.press("外部设置开关开");
  expect(app.texts()).toContain("开关状态：开");
  expect(app.accessibility("label:夜间模式 · 开")?.checked).toBe("true");

  // 禁用控件不触发 onChange
  await app.press("label:禁用开关").catch(() => {});
  await app.press("label:分段：A").catch(() => {});
  expect(app.texts()).toContain("禁用回调计数：0");
});

test("GlassButton keeps a single testID and grows for long labels; disabled does not fire", async () => {
  const app = await open("./LibraryFixture.tsx", { width: 1200, height: 760 });
  expect(app.count("id:btn")).toBe(1);
  expect(app.texts()).toContain("确认");
  const shortBox = app.layout("id:btn");
  const longBox = app.layout("id:long-btn");
  expect(shortBox).not.toBeNull();
  expect(longBox).not.toBeNull();
  expect(longBox!.width > shortBox!.width).toBe(true);
  expect(app.texts().some((t) => t.includes("这是一段很长的操作说明文案"))).toBe(true);
  expect((app.viewStyle("id:btn-disabled")?.effectiveOpacity ?? 1) < 1).toBe(true);
  await app.press("禁用按钮").catch(() => {});
  await app.press("禁用动作").catch(() => {});
  await app.press("确认");
  expect(app.texts()).toContain("禁用回调计数：1");
  await app.press("可用动作");
  expect(app.texts()).toContain("禁用回调计数：2");
});
