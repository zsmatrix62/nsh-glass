// NSH 官方组件 · 材质 Gallery
// 所有示例都是 nsh/base 官方组件，外层材质由共享 WGSL 层提供：
// 整页统一使用液态玻璃材质（保留了沉浸光感阶段的分层受光、指针光与弹性形变）。
import { cleanup, colorScheme, effect, Image, mount, Overlay, Scroll, setColorScheme, signal, Storage, Text, View, windowSize } from "nsh";
import bgMountain from "./assets/bg-mountain.jpg";
import bgDesert from "./assets/bg-desert.jpg";
import bgOcean from "./assets/bg-ocean.jpg";
import bgSnowpeak from "./assets/bg-snowpeak.jpg";
import bgForest from "./assets/bg-forest.jpg";
import bgCity from "./assets/bg-city.jpg";
import bgBeach from "./assets/bg-beach.jpg";
import bgHills from "./assets/bg-hills.jpg";
import {
  Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger,
  AlertDialog, Avatar, AvatarGroup, Button, Calendar, Carousel, CarouselContent, CarouselItem,
  CarouselNext, CarouselPagination, CarouselPaginationItem, CarouselPrevious,
  Checkbox, Collapsible, DatePicker, Dialog, HoverCard, Input, Link, Menu, MenuItem, MenuSeparator,
  NumberInput, OtpInput, Pagination, Popover, Progress, Radio, RadioGroup,
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
  ResizablePanel, ResizablePanelGroup, Select, Sheet, Slider, Switch, Tab, Tabs, TimeField,
  Toast, ToastManager, ToastStack, Toggle, ToggleGroup, Toolbar, ToolbarGroup, ToolbarSeparator,
  Tooltip, Tree,
} from "nsh/base";
import type { CalendarEntry, CalendarValue, DatePickerValue, ToastEntry, TreeItem } from "nsh/base";
import {
  GlassButton, GlassButtonGroup, GlassSurface, GlassSwitch, GlassTabs, glassMode,
  glassAccent as ACCENT, glassAccentInk as ACCENT_INK,
  glassText as TXT, glassTextSub as SUB, glassTextFaint as FAINT,
  glassHair as HAIR, glassFill as FILL,
  glassChipDone, glassChipDoneHair, glassDanger, glassDangerTint,
  glassFillActive, glassFillAside, glassFillDisabled, glassFillFloat,
  glassFillStrong, glassFillSoft,
  glassHairActive, glassHairFaint, glassHairPanel, glassHairSelected, glassHairSoft, glassHairStrong, glassHairStronger, glassHairThumb,
  glassKnob, glassKnobFaint, glassKnobMuted,
  glassPopup, glassPopupSoft, glassScrim, glassScrimSoft, glassShadowButton, glassSheet,
  glassTextInverse, glassTextShadowStrong, glassToast, glassToastHair, glassTrack, glassTrackStrong, glassFocusRing,
} from "nsh-glass";
import type { GlassMode } from "nsh-glass";

// 底图：默认保留原来的极光渐变，另加 8 张来自 Unsplash 的免费风景，页底可切换并记住选择。
const BACKGROUNDS: { key: string; label: string; src?: typeof bgMountain }[] = [
  { key: "aurora", label: "极光渐变" },
  { key: "mountain", label: "霞光雪山", src: bgMountain },
  { key: "desert", label: "迷雾群山", src: bgDesert },
  { key: "ocean", label: "海岸航拍", src: bgOcean },
  { key: "snowpeak", label: "星夜雪峰", src: bgSnowpeak },
  { key: "forest", label: "阳光森林", src: bgForest },
  { key: "city", label: "城市天际线", src: bgCity },
  { key: "beach", label: "热带海滩", src: bgBeach },
  { key: "hills", label: "绿色丘陵", src: bgHills },
];
const SURFACES: { key: GlassMode; label: string }[] = [
  { key: "hybrid", label: "混合" },
  { key: "liquid", label: "通透" },
  { key: "frosted", label: "磨砂" },
];
type AppearanceChoice = "system" | "light" | "dark";
const APPEARANCES: { key: AppearanceChoice; label: string }[] = [
  { key: "system", label: "系统" },
  { key: "light", label: "浅色" },
  { key: "dark", label: "深色" },
];
const appearance = signal<AppearanceChoice>("system");
const chooseAppearance = (key: AppearanceChoice) => {
  appearance.set(key);
  setColorScheme(key);
};
const appearanceChoiceLabel = () => APPEARANCES.find((a) => a.key === appearance())?.label ?? "系统";
const backdrop = signal("aurora");
const bgNow = () => BACKGROUNDS.find((b) => b.key === backdrop()) ?? BACKGROUNDS[0];
const chooseBg = (key: string) => {
  backdrop.set(key);
  Storage.setItem("nsh-glass-bg", key).catch(() => {});
};
Storage.getItem("nsh-glass-bg").then((k) => {
  if (k) backdrop.set(k);
}).catch(() => {});

const tx = (size: number, weight: "400" | "500" | "600" | "700" = "400", color: string = TXT(), extra: object = {}) => ({
  fontSize: size,
  lineHeight: Math.round(size * 1.4),
  fontWeight: weight,
  color,
  ...extra,
});

const focusRing = (offset = 3) => ({
  outlineStyle: "solid" as const,
  outlineWidth: 2,
  outlineColor: glassFocusRing(),
  outlineOffset: offset,
});

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
function AvatarInitials(props: { name: string }) {
  return <Text style={{ fontSize: 11, fontWeight: "600", color: TXT() }}>{initialsOf(props.name)}</Text>;
}

function HintChip(props: { label: string }) {
  return (
    <View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: FILL(), borderWidth: 1, borderColor: HAIR() }}>
      <Text style={tx(10.5, "500", SUB())}>{props.label}</Text>
    </View>
  );
}

function GButton(props: {
  label?: string;
  onPress?: () => void;
  tone?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  round?: boolean;
}) {
  const h = props.size === "sm" ? 30 : props.size === "lg" ? 44 : 36;
  const px = props.size === "sm" ? 10 : props.size === "lg" ? 18 : 14;
  const fs = props.size === "sm" ? 12 : props.size === "lg" ? 14 : 13;
  const tone = props.tone ?? "secondary";
  return (
    <Button
      disabled={props.disabled === true}
      onPress={props.onPress}
      accessibilityLabel={props.label}
      hitSlop={8}
      focusVisibleStyle={{ ...focusRing(3), borderRadius: props.size === "lg" ? 14 : 10 }}
      style={{
        height: h,
        paddingHorizontal: props.round ? 0 : px,
        width: props.round ? h : undefined,
        borderRadius: props.round ? h / 2 : props.size === "lg" ? 14 : 10,
        backgroundColor: tone === "primary" ? ACCENT() : tone === "danger" ? glassDangerTint() : tone === "ghost" ? "transparent" : glassFillStrong(),
        borderWidth: tone === "secondary" ? 1 : 0,
        borderColor: HAIR(),
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 6,
      }}
      activeStyle={{ opacity: 0.75, transform: [{ scale: 0.97 }] }}
      disabledStyle={{ opacity: 0.38 }}
    >
      <Text style={tx(fs, "600", tone === "primary" ? ACCENT_INK() : tone === "danger" ? glassDanger() : TXT())}>{props.label}</Text>
    </Button>
  );
}

function Card(props: { title: string; note: string; w: number; children: any }) {
  return (
    <GlassSurface variant="card" radius={26} style={{ width: props.w, padding: 20, gap: 15 }}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 4, height: 16, borderRadius: 2, backgroundColor: ACCENT() }} />
          <Text style={tx(16, "700", TXT(), { letterSpacing: 0.2 })}>{props.title}</Text>
        </View>
        <Text style={tx(11.5, "400", SUB(), { paddingLeft: 12 })}>{props.note}</Text>
      </View>
      <View style={{ gap: 12 }}>{props.children}</View>
    </GlassSurface>
  );
}

function Row(props: { children: any; wrap?: boolean; gap?: number; align?: "center" | "start" | "end" }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: props.wrap === false ? "nowrap" : "wrap", alignItems: props.align ?? "center", gap: props.gap ?? 8 }}>
      {props.children}
    </View>
  );
}

// ─────────────────────────────────────────────── 1. 按钮与链接
function ActionsCard(props: { w: number }) {
  const clicks = signal(0);
  const marks = signal<string[]>(["bold"]);
  const mark = (value: string) => ({
    on: marks().includes(value),
    toggle: () => marks().includes(value) ? marks.set(marks().filter((m) => m !== value)) : marks.set([...marks(), value]),
  });
  return (
    <Card w={props.w} title="按钮与链接" note="Button / ToggleGroup / Toolbar / Link · 主按钮点按计数、工具栏与开关都有状态">
      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>尺寸与层级</Text>
        <Row wrap>
          <GButton label="主按钮" tone="primary" />
          <GButton label="次按钮" tone="secondary" />
          <GButton label="幽灵" tone="ghost" />
          <GButton label="危险" tone="danger" />
          <GButton label="禁用" tone="secondary" disabled />
          <GButton label="＋" round tone="primary" />
        </Row>
        <Row wrap>
          <GButton label="小号 Small" size="sm" tone="primary" />
          <GButton label="中号 Regular" size="md" tone="primary" />
          <GButton label="大号 Large" size="lg" tone="primary" />
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>带反馈的主按钮</Text>
        <Row>
          <GButton label="保存更改" tone="primary" onPress={() => clicks.update((n) => n + 1)} />
          <Text style={tx(11.5, "400", SUB())}>{clicks() > 0 ? "已保存 " + clicks() + " 次 · 回弹来自按钮 active 态" : "点击看反馈"}</Text>
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>ToggleGroup 文字格式</Text>
        <ToggleGroup style={{ flexDirection: "row", gap: 4, alignSelf: "flex-start" }}>
          {["bold", "italic", "underline"].map((k) => (
            <Toggle
              pressed={marks().includes(k)}
              accessibilityLabel={k}
              hitSlop={9}
              focusVisibleStyle={{ ...focusRing(2), borderRadius: 9 }}
              onChange={({ pressed }) => (pressed ? marks.set([...marks().filter((m) => m !== k), k]) : marks.set(marks().filter((m) => m !== k)))}
              style={{
                width: 34,
                height: 32,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 9,
                borderWidth: 1,
                borderColor: marks().includes(k) ? ACCENT() : HAIR(),
                backgroundColor: marks().includes(k) ? ACCENT() : FILL(),
              }}
            >
              <Text style={tx(12.5, "700", marks().includes(k) ? ACCENT_INK() : SUB())}>{k === "bold" ? "B" : k === "italic" ? "I" : "U"}</Text>
            </Toggle>
          ))}
        </ToggleGroup>
        <Text style={tx(11, "400", SUB())}>{marks().length > 0 ? "已选：" + marks().join(" / ") : "未选择格式"}</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Toolbar / ToolbarGroup / ToolbarSeparator</Text>
        <Toolbar accessibilityLabel="格式工具栏" focusVisibleStyle={{ ...focusRing(2), borderRadius: 12 }} style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 4, borderRadius: 12, backgroundColor: FILL(), borderWidth: 1, borderColor: HAIR(), alignSelf: "flex-start" }}>
          <ToolbarGroup accessibilityLabel="历史" style={{ flexDirection: "row", gap: 2 }}>
            <GButton label="↶" size="sm" tone="ghost" />
            <GButton label="↷" size="sm" tone="ghost" />
          </ToolbarGroup>
          <ToolbarSeparator style={{ width: 1, height: 18, backgroundColor: HAIR(), marginHorizontal: 4 }} />
          <Toggle
            pressed={mark("bold").on}
            accessibilityLabel="加粗"
            hitSlop={9}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 7 }}
            onChange={({ pressed }) => mark("bold").toggle()}
            style={{ width: 28, height: 26, alignItems: "center", justifyContent: "center", borderRadius: 7, backgroundColor: mark("bold").on ? ACCENT() : "transparent" }}
          >
            <Text style={tx(12.5, "700", mark("bold").on ? ACCENT_INK() : SUB())}>B</Text>
          </Toggle>
          <Toggle
            pressed={mark("italic").on}
            accessibilityLabel="斜体"
            hitSlop={9}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 7 }}
            onChange={({ pressed }) => mark("italic").toggle()}
            style={{ width: 28, height: 26, alignItems: "center", justifyContent: "center", borderRadius: 7, backgroundColor: mark("italic").on ? ACCENT() : "transparent" }}
          >
            <Text style={tx(12.5, "600", mark("italic").on ? ACCENT_INK() : SUB())}>I</Text>
          </Toggle>
        </Toolbar>
        <Text style={tx(11.5, "400", SUB())}>行内文本：<Text style={tx(11.5, "600", TXT())}>NSH Gallery</Text> 支持 Toggle 与状态样式</Text>
      </View>

      <Row>
        <Link href="https://nsh.dev" hitSlop={12} focusVisibleStyle={{ ...focusRing(2), borderRadius: 6 }} style={{ paddingHorizontal: 4, paddingVertical: 2 }}>
          <Text style={tx(12, "600", ACCENT(), { textDecorationLine: "underline" })}>NSH 官方文档 ↗</Text>
        </Link>
        <Text style={tx(11, "400", FAINT())}>Link · 外部链接在新窗口打开</Text>
      </Row>
    </Card>
  );
}

// ─────────────────────────────────────────────── 2. 选择控件
function ChoiceCard(props: { w: number }) {
  const wifi = signal(true);
  const bt = signal(false);
  const notify = signal(true);
  const auto = signal(false);
  const plan = signal("pro");
  const strength = signal(62);
  const fav = signal(false);
  return (
    <Card w={props.w} title="选择控件" note="Switch / Checkbox / RadioGroup / Toggle / Slider">
      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>Switch</Text>
        <View style={{ gap: 10 }}>
          <Switch
            checked={wifi()}
            onChange={({ checked }) => wifi.set(checked)}
            accessibilityLabel="Wi-Fi"
            hitSlop={10}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 12 }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            trackStyle={{ width: 42, height: 24, borderRadius: 12, padding: 3, backgroundColor: wifi() ? ACCENT() : glassTrackStrong(), justifyContent: "center" }}
            thumbStyle={{ width: 18, height: 18, borderRadius: 9, backgroundColor: glassKnob(), transform: [{ translateX: wifi() ? 18 : 0 }], transitionProperty: "transform", transitionDuration: 160 }}
          >
            <Text style={tx(12.5, "500", TXT())}>Wi‑Fi 自动连接</Text>
          </Switch>
          <Switch
            checked={bt()}
            onChange={({ checked }) => bt.set(checked)}
            accessibilityLabel="蓝牙"
            hitSlop={10}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 12 }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            trackStyle={{ width: 42, height: 24, borderRadius: 12, padding: 3, backgroundColor: bt() ? ACCENT() : glassTrackStrong(), justifyContent: "center" }}
            thumbStyle={{ width: 18, height: 18, borderRadius: 9, backgroundColor: glassKnob(), transform: [{ translateX: bt() ? 18 : 0 }], transitionProperty: "transform", transitionDuration: 160 }}
          >
            <Text style={tx(12.5, "500", TXT())}>蓝牙</Text>
          </Switch>
          <Switch
            checked
            disabled
            accessibilityLabel="飞行模式（禁用）"
            hitSlop={10}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 12 }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            trackStyle={{ width: 42, height: 24, borderRadius: 12, padding: 3, backgroundColor: glassFillActive(), justifyContent: "center" }}
            thumbStyle={{ width: 18, height: 18, borderRadius: 9, backgroundColor: glassKnobMuted(), transform: [{ translateX: 18 }] }}
          >
            <Text style={tx(12.5, "400", FAINT())}>飞行模式（禁用）</Text>
          </Switch>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>Checkbox</Text>
        <View style={{ gap: 8 }}>
          <Checkbox
            checked={notify()}
            onChange={({ checked }) => notify.set(checked)}
            accessibilityLabel="通知"
            hitSlop={12}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 6 }}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            indicatorStyle={{ width: 20, height: 20, alignItems: "center", justifyContent: "center", borderRadius: 6, borderWidth: 1.5, borderColor: notify() ? ACCENT() : glassHairStronger(), backgroundColor: notify() ? ACCENT() : "transparent" }}
            indicator={<Text style={tx(12, "700", ACCENT_INK())}>{notify() ? "✓" : ""}</Text>}
          >
            <Text style={tx(12.5, "500", TXT())}>接收更新提醒</Text>
          </Checkbox>
          <Checkbox
            checked={auto()}
            onChange={({ checked }) => auto.set(checked)}
            accessibilityLabel="自动更新"
            hitSlop={12}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 6 }}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            indicatorStyle={{ width: 20, height: 20, alignItems: "center", justifyContent: "center", borderRadius: 6, borderWidth: 1.5, borderColor: auto() ? ACCENT() : glassHairStronger(), backgroundColor: auto() ? ACCENT() : "transparent" }}
            indicator={<Text style={tx(12, "700", ACCENT_INK())}>{auto() ? "✓" : ""}</Text>}
          >
            <Text style={tx(12.5, "500", TXT())}>夜间自动更新</Text>
          </Checkbox>
          <Checkbox
            checked
            disabled
            accessibilityLabel="禁用选项"
            hitSlop={12}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 6 }}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            indicatorStyle={{ width: 20, height: 20, alignItems: "center", justifyContent: "center", borderRadius: 6, borderWidth: 1.5, borderColor: glassHairStrong(), backgroundColor: glassFillDisabled() }}
            indicator={<Text style={tx(12, "700", glassKnobFaint())}>✓</Text>}
          >
            <Text style={tx(12.5, "400", FAINT())}>已禁用的复选项</Text>
          </Checkbox>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>RadioGroup / Radio</Text>
        <RadioGroup accessibilityLabel="套餐" style={{ gap: 8 }}>
          {[
            { id: "basic", label: "基础版 · 免费" },
            { id: "pro", label: "专业版 · ¥68/月" },
            { id: "team", label: "团队版 · 按席位" },
          ].map((o) => (
            <Radio checked={plan() === o.id} onChange={() => plan.set(o.id)} accessibilityLabel={o.label} hitSlop={8} focusVisibleStyle={{ ...focusRing(2), borderRadius: 8 }} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: plan() === o.id ? ACCENT() : glassHairStronger(), alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: plan() === o.id ? ACCENT() : "transparent" }} />
              </View>
              <Text style={tx(12.5, plan() === o.id ? "600" : "400", plan() === o.id ? TXT() : SUB())}>{o.label}</Text>
            </Radio>
          ))}
        </RadioGroup>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>Toggle 与 Slider</Text>
        <Row wrap>
          <Toggle
            pressed={fav()}
            onChange={({ pressed }) => fav.set(pressed)}
            accessibilityLabel="收藏"
            hitSlop={9}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 10 }}
            style={{ height: 32, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 10, borderWidth: 1, borderColor: fav() ? ACCENT() : HAIR(), backgroundColor: fav() ? ACCENT() : FILL() }}
          >
            <Text style={tx(12, "600", fav() ? ACCENT_INK() : SUB())}>{fav() ? "★ 已收藏" : "☆ 收藏"}</Text>
          </Toggle>
          <View style={{ flex: 1, minWidth: 180, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Slider
              value={strength()}
              onChange={({ value }) => strength.set(value as number)}
              min={0}
              max={100}
              step={1}
              accessibilityLabel="强度"
              style={{ flex: 1, height: 44, flexDirection: "row", alignItems: "center" }}
              trackStyle={{ height: 6, flex: 1, borderRadius: 3, backgroundColor: glassTrackStrong() }}
              rangeStyle={{ height: 6, borderRadius: 3, backgroundColor: ACCENT() }}
              thumbClass="focus-visible:outline-2"
              thumbStyle={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" }}
              renderThumb={() => (
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: glassKnob(), boxShadow: "0 1px 4px " + glassShadowButton() }} />
              )}
            />
            <Text style={tx(11.5, "600", TXT(), { minWidth: 34, textAlign: "right", fontVariant: ["tabular-nums"] })}>{strength()}%</Text>
          </View>
        </Row>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>Select</Text>
        <Select
          items={[
            { value: "apple", title: "苹果" },
            { value: "banana", title: "香蕉" },
            { value: "blueberry", title: "蓝莓" },
            { value: "grapes", title: "葡萄（缺货）", disabled: true },
            { value: "pineapple", title: "菠萝" },
          ]}
          value={fruit()}
          onChange={({ value }) => fruit.set(value)}
          accessibilityLabel="水果"
          offset={4}
          trigger={
            <View focusVisibleStyle={{ ...focusRing(2), borderRadius: 10 }} style={{ height: 44, width: 190, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 10, borderWidth: 1, borderColor: HAIR(), backgroundColor: FILL() }}>
              <Text style={tx(12.5, "500", fruit() ? TXT() : SUB())}>{fruit() ? FRUITS.find((f) => f.value === fruit())?.title : "选择一种水果…"}</Text>
              <Text style={tx(10, "400", SUB())}>▾</Text>
            </View>
          }
          popupStyle={{ padding: 4, borderRadius: 14, backgroundColor: glassPopupSoft(), borderWidth: 1, borderColor: HAIR() }}
          itemStyle={{ paddingHorizontal: 10, paddingVertical: 13, lineHeight: 18, borderRadius: 9, fontSize: 12.5, color: TXT() }}
        />
      </View>
    </Card>
  );
}

const FRUITS = [
  { value: "apple", title: "苹果" },
  { value: "banana", title: "香蕉" },
  { value: "blueberry", title: "蓝莓" },
  { value: "grapes", title: "葡萄（缺货）", disabled: true },
  { value: "pineapple", title: "菠萝" },
];
const fruit = signal<string | null>("apple");

// ─────────────────────────────────────────────── 3. 输入与日期
function InputCard(props: { w: number }) {
  const name = signal("");
  const tickets = signal<number | null>(2);
  const code = signal("");
  const at = signal("09:30");
  const due = signal<DatePickerValue>(null);
  return (
    <Card w={props.w} title="输入与日期" note="Input / NumberInput / OtpInput / TimeField / DatePicker">
      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Input</Text>
        <Input
          value={name()}
          onChange={({ value }) => name.set(value)}
          placeholder="输入你的名字…"
          accessibilityLabel="名字"
          focusWithinStyle={{ ...focusRing(2), borderRadius: 10 }}
          style={{ height: 46, paddingHorizontal: 12, fontSize: 13, color: TXT(), borderRadius: 10, borderWidth: 1, borderColor: HAIR(), backgroundColor: FILL() }}
        />
        <Text style={tx(11, "400", SUB())}>{name() ? "你好，" + name() + "！输入会实时同步到列表筛选。" : "受控输入：试试输入中文或全大写英文。"}</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>NumberInput</Text>
        <Row>
          <NumberInput
            value={tickets()}
            onChange={({ value }) => tickets.set(value)}
            min={1}
            max={10}
            accessibilityLabel="票数"
            focusWithinStyle={{ ...focusRing(2), borderRadius: 10 }}
            style={{ height: 46, width: 190, flexDirection: "row", overflow: "hidden", borderRadius: 10, borderWidth: 1, borderColor: HAIR(), backgroundColor: FILL() }}
            inputStyle={{ flex: 1, textAlign: "center", color: TXT(), fontSize: 13 }}
            decrementButtonStyle={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            incrementButtonStyle={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            decrementButton={<Text style={tx(16, "500", TXT())}>−</Text>}
            incrementButton={<Text style={tx(16, "500", TXT())}>＋</Text>}
          />
          <Text style={tx(11.5, "400", SUB())}>数量：{tickets() ?? "—"} / 10</Text>
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>OtpInput（6 位，分 2 组）</Text>
        <OtpInput
          length={6}
          groups={2}
          value={code()}
          onChange={({ value }) => code.set(value)}
          onComplete={({ value }) => code.set(value)}
          accessibilityLabel="验证码"
          focusWithinStyle={{ ...focusRing(2), borderRadius: 10 }}
          style={{ flexDirection: "row", gap: 10, borderRadius: 10 }}
          groupStyle={{ flexDirection: "row", gap: 5 }}
          cellStyle={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 1, borderColor: HAIR(), backgroundColor: FILL(), color: TXT(), fontSize: 15 }}
          caretStyle={{ width: 2, height: 20, backgroundColor: ACCENT() }}
        />
        <Text style={tx(11, "400", SUB())}>{code().length > 0 ? "已输入 " + code().length + " / 6 位" : "验证码用于展示焦点与填充态"}</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>TimeField / DatePicker</Text>
        <Row wrap>
          <TimeField
            value={at()}
            onChange={({ value }) => at.set(value)}
            hourCycle="h23"
            accessibilityLabel="提醒时间"
            focusWithinStyle={{ ...focusRing(2), borderRadius: 10 }}
            style={{ height: 46, width: 120, flexDirection: "row", alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: HAIR(), paddingHorizontal: 8, backgroundColor: FILL() }}
            segmentStyle={{ fontSize: 13, paddingHorizontal: 2, color: TXT(), fontVariant: ["tabular-nums"] }}
            separatorStyle={{ fontSize: 13, color: SUB() }}
          />
          <DatePicker
            value={due()}
            onChange={({ value }) => due.set(value)}
            timePrecision="minute"
            cleanable
            clearButton={<Text style={tx(14, "500", SUB())}>×</Text>}
            clearButtonAccessibilityLabel="清除日期"
            presets={[{ label: "明天 09:00", value: "2026-12-27T09:00" }]}
            accessibilityLabel="截止时间"
            offset={4}
            trigger={
              <View focusVisibleStyle={{ ...focusRing(2), borderRadius: 10 }} style={{ height: 44, width: 215, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 10, borderWidth: 1, borderColor: HAIR(), backgroundColor: FILL() }}>
                <Text style={tx(12.5, "500", due() ? TXT() : SUB())}>{typeof due() === "string" ? (due() as string).replace("T", " ") : "选择日期与时间…"}</Text>
                <Text style={tx(10, "400", SUB())}>▾</Text>
              </View>
            }
            popupStyle={{ padding: 10, borderRadius: 16, backgroundColor: glassPopup(), borderWidth: 1, borderColor: HAIR() }}
            contentStyle={{ flexDirection: "row", gap: 12 }}
            presetStyle={{ paddingHorizontal: 8, paddingVertical: 13, lineHeight: 18, borderRadius: 8, fontSize: 12, color: TXT() }}
            headerStyle={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
            rowStyle={{ flexDirection: "row", justifyContent: "space-between" }}
            itemStyle={{ height: 44, minWidth: 44, textAlign: "center", fontSize: 12, color: TXT() }}
          />
        </Row>
      </View>
    </Card>
  );
}

// ─────────────────────────────────────────────── 4. 导航与折叠
function NavCard(props: { w: number }) {
  const section = signal("overview");
  const open = signal(["shipping"]);
  const more = signal(false);
  const page = signal(3);
  const tab = (value: string, label: string) => (
    <Tab selected={section() === value} onPress={() => section.set(value)} hitSlop={8} focusVisibleStyle={{ ...focusRing(2), borderRadius: 10 }} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 }}>
      <Text style={tx(12, "600", section() === value ? TXT() : SUB())}>{label}</Text>
    </Tab>
  );
  return (
    <Card w={props.w} title="页签、折叠与分页" note="Tabs / Tab / Accordion / Collapsible / Pagination">
      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>Tabs</Text>
        <Tabs
          focusVisibleStyle={{ ...focusRing(2), borderRadius: 12 }}
          style={{ flexDirection: "row", alignSelf: "flex-start", gap: 2, padding: 3, borderRadius: 12, backgroundColor: FILL(), borderWidth: 1, borderColor: HAIR() }}
          indicatorStyle={{ top: 3, bottom: 3, borderRadius: 9, backgroundColor: glassFillSoft(), borderWidth: 1, borderColor: glassHairSelected() }}
        >
          {tab("overview", "概览")}
          {tab("activity", "动态")}
          {tab("settings", "设置")}
        </Tabs>
        <View style={{ minHeight: 54, padding: 12, borderRadius: 12, backgroundColor: glassFillSoft(), borderWidth: 1, borderColor: glassHairSoft() }}>
          <If when={section() === "overview"}>
            <Text style={tx(12, "400", SUB())}>本周 1,284 次访问，转化率 4.8%，比上周 +12%。</Text>
          </If>
          <If when={section() === "activity"}>
            <Text style={tx(12, "400", SUB())}>09:42 发布了 v1.4 · 10:15 评论了设计稿 · 11:08 合并了 PR #128</Text>
          </If>
          <If when={section() === "settings"}>
            <Text style={tx(12, "400", SUB())}>当前工作区：默认空间 · 自动保存已开启 · 键盘焦点按 Tab 移动</Text>
          </If>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Accordion</Text>
        <Accordion value={open()} onChange={({ value }) => open.set(value)} style={{ gap: 0 }}>
          {[
            { id: "shipping", q: "什么时候发货？", a: "下午 2 点前的订单当天发出，偏远地区顺延一天。" },
            { id: "returns", q: "如何退换货？", a: "在订单页打印退货标签，30 天内寄回即可。" },
            { id: "warranty", q: "保修多久？", a: "整机一年，主要配件两年，凭购买凭证受理。" },
          ].map((item) => (
            <AccordionItem value={item.id} style={{ borderBottomWidth: 1, borderBottomColor: glassFillStrong() }}>
              <AccordionHeader>
                <AccordionTrigger focusVisibleStyle={{ ...focusRing(2), borderRadius: 10 }} style={{ paddingVertical: 10, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={tx(12.5, "600", TXT())}>{item.q}</Text>
                  <Text style={tx(12, "500", SUB())}>{open().includes(item.id) ? "▴" : "▾"}</Text>
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionPanel>
                <Text style={tx(12, "400", SUB(), { paddingBottom: 10, paddingRight: 18 })}>{item.a}</Text>
              </AccordionPanel>
            </AccordionItem>
          ))}
        </Accordion>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Collapsible</Text>
        <Collapsible
          open={more()}
          reveal
          style={{ gap: 8 }}
          content={<Text style={tx(12, "400", SUB(), { paddingLeft: 18 })}>照片 120 GB · 应用 54 GB · 系统 38 GB · 可用 88 GB</Text>}
        >
          <View
            role="button"
            accessibilityState={{ expanded: more() }}
            accessibilityLabel="展开存储空间"
            onPress={() => more.set(!more())}
            hitSlop={8}
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 8 }}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6, minHeight: 44 }}
          >
            <Text style={tx(12.5, "600", TXT())}>存储空间</Text>
            <Text style={tx(12, "500", SUB())}>{more() ? "收起 ▴" : "展开 ▾"}</Text>
          </View>
        </Collapsible>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Pagination</Text>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <Pagination
            page={page()}
            totalPages={24}
            accessibilityLabel="搜索结果分页"
            itemClass="min-w-[44px] h-[44px] px-1 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline-2 selected:bg-white/10 disabled:opacity-35"
            itemStyle={{ fontSize: 12, color: TXT() }}
            style={{ flexWrap: "wrap", maxWidth: "100%" }}
            onChange={({ page: next }) => page.set(next)}
          />
          <Text style={tx(11, "400", SUB())}>第 {page()} / 24 页</Text>
        </View>
      </View>
    </Card>
  );
}

// ─────────────────────────────────────────────── 5. 浮层与反馈
function OverlayCard(props: { w: number }) {
  const dialogOpen = signal(false);
  const alertOpen = signal(false);
  const alertAnswer = signal("—");
  const alertDone = signal("—");
  const sheetOpen = signal(false);
  const menuAnswer = signal("—");
  const toastManager = new ToastManager();
  const shownToast = signal<ToastEntry[]>([]);
  const expanded = signal(false);
  const sync = () => shownToast.set(toastManager.visible(3));
  // 只在有 Toast 时启动 50ms ticker；无 Toast / 卸载时 cleanup 停止，避免常驻定时器
  effect(() => {
    if (shownToast().length === 0) return;
    const id = setInterval(() => {
      if (toastManager.advance(expanded()).changed) sync();
    }, 50);
    cleanup(() => clearInterval(id));
  });
  const showToast = () => {
    toastManager.push(crypto.randomUUID(), { title: "已保存到本地草稿" }, { timeout: 4000 });
    sync();
  };
  // HoverCard / Tooltip 的悬停延时与受控 open：由 trigger 的 pointerenter 驱动，点击/键盘同样可达
  const tipOpen = signal(false);
  const hoverOpen = signal(false);
  let tipTimer: ReturnType<typeof setTimeout> | null = null;
  let hoverOpenTimer: ReturnType<typeof setTimeout> | null = null;
  let hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTip = () => {
    if (tipTimer !== null) {
      clearTimeout(tipTimer);
      tipTimer = null;
    }
  };
  const showTipSoon = () => {
    clearTip();
    tipTimer = setTimeout(() => {
      tipOpen.set(true);
      tipTimer = null;
    }, 150);
  };
  const hideTip = () => {
    clearTip();
    tipOpen.set(false);
  };
  const clearHoverOpen = () => {
    if (hoverOpenTimer !== null) {
      clearTimeout(hoverOpenTimer);
      hoverOpenTimer = null;
    }
  };
  const clearHoverClose = () => {
    if (hoverCloseTimer !== null) {
      clearTimeout(hoverCloseTimer);
      hoverCloseTimer = null;
    }
  };
  const showHoverSoon = () => {
    clearHoverOpen();
    clearHoverClose();
    hoverOpenTimer = setTimeout(() => {
      hoverOpen.set(true);
      hoverOpenTimer = null;
    }, 120);
  };
  const hideHoverSoon = (delay = 280) => {
    clearHoverOpen();
    clearHoverClose();
    hoverCloseTimer = setTimeout(() => {
      hoverOpen.set(false);
      hoverCloseTimer = null;
    }, delay);
  };
  const keepHover = () => {
    clearHoverClose();
    hoverOpen.set(true);
  };
  cleanup(() => {
    clearTip();
    clearHoverOpen();
    clearHoverClose();
  });
  const answerAlert = (value: string) => {
    alertAnswer.set(value);
    alertOpen.set(false);
  };
  return (
    <Card w={props.w} title="浮层与反馈" note="Dialog / AlertDialog / Sheet / Popover / HoverCard / Tooltip / Menu / Toast">
      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Dialog / AlertDialog / Sheet</Text>
        <Row wrap>
          <GButton label="打开 Dialog" tone="primary" onPress={() => dialogOpen.set(true)} />
          <GButton label="打开 AlertDialog" tone="danger" onPress={() => alertOpen.set(true)} />
          <GButton label="打开 Sheet" tone="secondary" onPress={() => sheetOpen.set(true)} />
        </Row>
        <Text style={tx(11.5, "400", SUB())}>AlertDialog 结果：{alertAnswer()}</Text>
        <Text style={tx(11.5, "400", SUB())}>AlertDialog 关闭记录：{alertDone()}</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Popover / HoverCard / Tooltip</Text>
        <Row wrap>
          <Popover
            offset={6}
            margin={8}
            trigger={<GButton label="详情 Popover" size="sm" />}
            popupStyle={{ padding: 0, backgroundColor: "transparent" }}
          >
            <GlassSurface variant="popup" radius={16} style={{ width: 236, padding: 14, gap: 5 }}>
              <Text style={tx(12.5, "700", TXT())}>订单 #1024</Text>
              <Text style={tx(11.5, "400", SUB())}>昨天已发货，预计周五送达。浮层本身也使用同一套材质。</Text>
            </GlassSurface>
          </Popover>
          <HoverCard
            open={hoverOpen()}
            offset={8}
            openDelay={120}
            onOpenChange={(e) => hoverOpen.set(e.open)}
            popupStyle={{ padding: 0, backgroundColor: "transparent" }}
            trigger={
              <View
                role="button"
                accessibilityLabel="@ada"
                focusable
                hitSlop={8}
                onMouseEnter={showHoverSoon}
                onMouseLeave={() => hideHoverSoon()}
                onFocusIn={() => keepHover()}
                onFocusOut={() => hideHoverSoon(0)}
                onPress={() => keepHover()}
                focusVisibleStyle={{ ...focusRing(2), borderRadius: 8 }}
                style={{ paddingHorizontal: 8, paddingVertical: 5 }}
              >
                <Text style={tx(12.5, "600", ACCENT())}>@ada</Text>
              </View>
            }
          >
            <View onMouseEnter={keepHover} onMouseLeave={() => hideHoverSoon()} style={{ borderRadius: 16 }}>
              <GlassSurface variant="popup" radius={16} style={{ width: 250, padding: 14, gap: 5 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Avatar name="Ada Lovelace" style={{ width: 30, height: 30 }} imageStyle={{ borderRadius: 15 }} fallback={<AvatarInitials name="Ada Lovelace" />} fallbackStyle={{ alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: glassFillFloat() }} />
                  <View>
                    <Text style={tx(12.5, "700", TXT())}>Ada Lovelace</Text>
                    <Text style={tx(10.5, "400", SUB())}>计算科学先驱</Text>
                  </View>
                </View>
                <Text style={tx(11.5, "400", SUB())}>为分析机写下了第一段程序，也留下了诗意科学。</Text>
              </GlassSurface>
            </View>
          </HoverCard>
          <View
            style={{ borderRadius: 10, alignSelf: "flex-start" }}
            onMouseEnter={showTipSoon}
            onMouseLeave={hideTip}
            onFocusIn={() => tipOpen.set(true)}
            onFocusOut={hideTip}
            tooltip={
              <Tooltip open={tipOpen()} delay={120} placement="top" style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9, backgroundColor: glassPopup(), borderWidth: 1, borderColor: HAIR() }}>
                <Text style={tx(11, "500", TXT())}>保存到本地草稿（⌘S）</Text>
              </Tooltip>
            }
          >
            <GButton label="悬停看 Tooltip" size="sm" />
          </View>
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Menu / MenuItem / MenuSeparator / Toast</Text>
        <Row wrap>
          <Menu
            offset={4}
            trigger={
              <View
                role="button"
                accessibilityLabel="更多操作"
                focusable
                hitSlop={8}
                focusVisibleStyle={{ ...focusRing(2), borderRadius: 10 }}
                style={{ height: 32, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 10, borderWidth: 1, borderColor: HAIR(), backgroundColor: FILL() }}
              >
                <Text style={tx(12, "600", TXT())}>更多操作 ▾</Text>
              </View>
            }
            popupStyle={{ padding: 0, backgroundColor: "transparent" }}
          >
            <GlassSurface variant="popup" radius={16} style={{ width: 200, padding: 5, gap: 2 }}>
              <MenuItem onSelect={() => menuAnswer.set("菜单：新建文件")} style={{ paddingHorizontal: 10, paddingVertical: 12, minHeight: 44, justifyContent: "center", borderRadius: 9 }}>
                <Text style={tx(12, "500", TXT())}>新建文件</Text>
              </MenuItem>
              <MenuItem onSelect={() => menuAnswer.set("菜单：重命名")} style={{ paddingHorizontal: 10, paddingVertical: 12, minHeight: 44, justifyContent: "center", borderRadius: 9 }}>
                <Text style={tx(12, "500", TXT())}>重命名…</Text>
              </MenuItem>
              <MenuSeparator style={{ height: 1, backgroundColor: HAIR(), marginVertical: 3 }} />
              <MenuItem destructive onSelect={() => menuAnswer.set("菜单：删除")} style={{ paddingHorizontal: 10, paddingVertical: 12, minHeight: 44, justifyContent: "center", borderRadius: 9 }}>
                <Text style={tx(12, "500", glassDanger())}>删除</Text>
              </MenuItem>
            </GlassSurface>
          </Menu>
          <GButton label="显示 Toast" size="sm" onPress={showToast} />
          <Text style={tx(11, "400", SUB())}>点 Menu 项会更新下方结果：{menuAnswer()}</Text>
        </Row>
      </View>

      <Dialog
        open={dialogOpen()}
        animation="fade"
        onOpenChange={(e) => dialogOpen.set(e.open)}
        accessibilityLabel="同步完成"
        backdropStyle={{ backgroundColor: glassScrim() }}
        class="m-auto"
        style={{ width: Math.min(340, windowSize().width - 36) }}
      >
        <GlassSurface variant="popup" radius={22} style={{ padding: 20, gap: 12 }}>
          <Text style={tx(15, "700", TXT())}>同步完成</Text>
          <Text style={tx(12, "400", SUB())}>这是官方 Dialog 包在 GlassSurface 里的结果：背景层、焦点锁定、Esc 关闭都由 nsh/base 处理。</Text>
          <Row gap={8}>
            <View style={{ flex: 1 }} />
            <GButton label="取消" tone="ghost" size="sm" onPress={() => dialogOpen.set(false)} />
            <GButton label="知道了" tone="primary" size="sm" onPress={() => dialogOpen.set(false)} />
          </Row>
        </GlassSurface>
      </Dialog>

      <Dialog
        open={alertOpen()}
        animation="fade"
        role="alertdialog"
        onOpenChange={(e) => {
          if (!e.open) alertDone.set("未选择操作（Esc / 点击遮罩关闭）");
          alertOpen.set(e.open);
        }}
        accessibilityLabel="删除这个项目？"
        backdropStyle={{ backgroundColor: glassScrim() }}
        class="m-auto"
        style={{ width: Math.min(340, windowSize().width - 36) }}
      >
        <GlassSurface variant="popup" radius={22} style={{ padding: 20, gap: 12 }}>
          <Text style={tx(15, "700", TXT())}>删除这个项目？</Text>
          <Text style={tx(12, "400", SUB())}>删除后无法恢复，项目内的 12 个文件会一并移除。</Text>
          <Row gap={8}>
            <View style={{ flex: 1 }} />
            <GButton label="取消" tone="ghost" size="sm" onPress={() => answerAlert("已取消（保留项目）")} />
            <GButton label="删除" tone="danger" size="sm" onPress={() => answerAlert("已删除（AlertDialog 返回值）")} />
          </Row>
        </GlassSurface>
      </Dialog>

      <Sheet
        open={sheetOpen()}
        onOpenChange={(e) => sheetOpen.set(e.open)}
        side="right"
        closeOnSwipe
        accessibilityLabel="筛选条件"
        backdropStyle={{ backgroundColor: glassScrimSoft() }}
        popupStyle={{ width: Math.min(300, windowSize().width - 20), padding: 0, backgroundColor: "transparent", borderWidth: 0 }}
      >
        <GlassSurface variant="popup" radius={24} style={{ flex: 1, width: "100%", padding: 20, gap: 12 }}>
          <Text style={tx(15, "700", TXT())}>筛选</Text>
          <Text style={tx(12, "400", SUB())}>Sheet 支持滑动关闭、Esc 与焦点锁；面板本身改用共享液态玻璃 popup 材质，而不是平涂底色。</Text>
          <Row wrap>
            <HintChip label="全部" />
            <HintChip label="进行中" />
            <HintChip label="已完成" />
          </Row>
          <View style={{ flex: 1 }} />
          <GButton label="应用筛选" tone="primary" onPress={() => sheetOpen.set(false)} />
        </GlassSurface>
      </Sheet>

      <Overlay style={{ position: "absolute", left: 0, right: 0, bottom: windowSize().width < 720 ? 128 : 86, alignItems: "center", zIndex: 30, pointerEvents: "box-none" }}>
        <ToastStack placement="bottomCenter" style={{ width: Math.min(290, windowSize().width - 24) }} onExpandedChange={(e) => expanded.set(e.expanded)} onCancel={() => {
          const newest = shownToast().filter((t) => t.status !== "ending").at(-1);
          if (newest) {
            toastManager.dismiss(newest.id);
            sync();
          }
        }}>
          <Each of={shownToast()} key={(t: ToastEntry) => t.id}>
            {(t) => (
              <Toast
                testID="toast-item"
                transitionStatus={t().status}
                accessibilityLabel={(t().value as { title: string }).title}
                onDismissRequest={() => {
                  toastManager.dismiss(t().id);
                  sync();
                }}
                class="rounded-xl px-4 py-3 transition-all duration-200" style={{ backgroundColor: glassToast(), borderWidth: 1, borderColor: glassToastHair() }}
                startingClass="opacity-0 translate-y-4"
                endingClass="opacity-0 scale-95"
              >
                <Text style={tx(12.5, "600", TXT())}>{(t().value as { title: string }).title}</Text>
              </Toast>
            )}
          </Each>
        </ToastStack>
      </Overlay>
    </Card>
  );
}

// ─────────────────────────────────────────────── 6. 展示与数据
function DisplayCard(props: { w: number }) {
  const progress = signal(64);
  const slide = signal(0);
  const SLIDES = [
    { name: "Harbor 晨雾", color: "#102a46" },
    { name: "Dunes 流沙", color: "#4a2a12" },
    { name: "Glacier 冰原", color: "#123b38" },
  ];
  return (
    <Card w={props.w} title="展示与数据" note="Avatar / AvatarGroup / Progress / Table / Carousel">
      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Avatar / AvatarGroup</Text>
        <Row>
          <Avatar name="Ada Lovelace" style={{ width: 36, height: 36 }} imageStyle={{ borderRadius: 18 }} fallback={<AvatarInitials name="Ada Lovelace" />} fallbackStyle={{ alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: glassFillFloat() }} />
          <AvatarGroup limit={3} total={5} style={{ flexDirection: "row", alignItems: "center" }} overflow={<Text style={tx(11, "600", TXT())}>+2</Text>} overflowStyle={{ width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: glassHairPanel() }}>
            {["Alan Turing", "Grace Hopper", "Linus Torvalds", "Margaret Hamilton", "Ken Thompson"].map((name) => (
              <Avatar name={name} style={{ width: 30, height: 30, marginLeft: -6 }} imageStyle={{ borderRadius: 15 }} fallback={<AvatarInitials name={name} />} fallbackStyle={{ alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: glassFillFloat() }} />
            ))}
          </AvatarGroup>
          <Text style={tx(11.5, "400", SUB())}>头像组共 5 人，展示前 3 个</Text>
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Progress</Text>
        <Progress
          value={progress()}
          accessibilityLabel="上传进度"
          style={{ gap: 6 }}
          trackStyle={{ height: 7, borderRadius: 4, backgroundColor: glassTrack() }}
          indicatorStyle={{ height: 7, borderRadius: 4, backgroundColor: ACCENT() }}
        >
          <Text style={tx(11, "400", SUB())}>正在同步素材… {progress()}%</Text>
        </Progress>
        <Row>
          <GButton label="推进进度" size="sm" tone="secondary" onPress={() => progress.set((progress() + 12) % 108 || 12)} />
          <Progress indeterminate accessibilityLabel="不确定进度" style={{ flex: 1, minWidth: 120 }} trackStyle={{ height: 4, borderRadius: 2, backgroundColor: glassFillAside() }} indicatorStyle={{ height: 4, borderRadius: 2, backgroundColor: ACCENT() }} />
        </Row>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Table / TableHeader / TableBody / TableRow</Text>
        <Table accessibilityLabel="最近账单" style={{ width: "100%" }}>
          <TableHeader>
            <TableRow style={{ borderBottomWidth: 1, borderBottomColor: HAIR() }}>
              <TableHead style={{ width: 90, paddingHorizontal: 8, paddingVertical: 6 }}><Text style={tx(11, "600", SUB())}>账单</Text></TableHead>
              <TableHead style={{ width: 100, paddingHorizontal: 8, paddingVertical: 6 }}><Text style={tx(11, "600", SUB())}>日期</Text></TableHead>
              <TableHead style={{ paddingHorizontal: 8, paddingVertical: 6 }}><Text style={tx(11, "600", SUB())}>金额</Text></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[
              { id: "INV-001", date: "12-24", amt: "¥250.00" },
              { id: "INV-002", date: "12-18", amt: "¥1,280.00" },
              { id: "INV-003", date: "12-05", amt: "¥68.00" },
            ].map((r) => (
              <TableRow style={{ borderBottomWidth: 1, borderBottomColor: glassHairFaint() }}>
                <TableCell style={{ width: 90, paddingHorizontal: 8, paddingVertical: 6 }}><Text style={tx(12, "500", TXT())}>{r.id}</Text></TableCell>
                <TableCell style={{ width: 100, paddingHorizontal: 8, paddingVertical: 6 }}><Text style={tx(12, "400", SUB())}>{r.date}</Text></TableCell>
                <TableCell style={{ paddingHorizontal: 8, paddingVertical: 6 }}><Text style={tx(12, "600", TXT())}>{r.amt}</Text></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Carousel</Text>
        <Carousel index={slide()} onChange={({ index: next }) => slide.set(next)} accessibilityLabel="精选图片" focusVisibleStyle={{ ...focusRing(2), borderRadius: 16 }} focusWithinStyle={{ ...focusRing(2), borderRadius: 16 }} style={{ gap: 8 }}>
            <CarouselContent focusable={false} style={{ height: 84, width: "100%", gap: 8 }}>
              {SLIDES.map((s, i) => (
                <CarouselItem accessibilityLabel={s.name + "，" + (i + 1) + " / " + SLIDES.length} style={{ width: "100%", height: 84, borderRadius: 16, backgroundColor: s.color }}>
                  <View style={{ width: "100%", height: 84, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: s.color }}>
                    <Text style={tx(13, "600", glassTextInverse())}>{s.name}</Text>
                  </View>
                </CarouselItem>
              ))}
            </CarouselContent>
            <Row>
              <CarouselPrevious accessibilityLabel="上一张" focusVisibleStyle={{ ...focusRing(2), borderRadius: 22 }} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" }}>
                <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: FILL(), borderWidth: 1, borderColor: HAIR() }}>
                  <Text style={tx(14, "600", TXT())}>‹</Text>
                </View>
              </CarouselPrevious>
              <CarouselPagination style={{ flexDirection: "row", gap: 0, flex: 1, justifyContent: "center" }}>
                {SLIDES.map((s, i) => (
                  <CarouselPaginationItem index={i} accessibilityLabel={"第 " + (i + 1) + " 张"} focusVisibleStyle={{ ...focusRing(2), borderRadius: 22 }} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: slide() === i ? ACCENT() : glassHairStrong() }} />
                  </CarouselPaginationItem>
                ))}
              </CarouselPagination>
              <CarouselNext accessibilityLabel="下一张" focusVisibleStyle={{ ...focusRing(2), borderRadius: 22 }} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" }}>
                <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: FILL(), borderWidth: 1, borderColor: HAIR() }}>
                  <Text style={tx(14, "600", TXT())}>›</Text>
                </View>
              </CarouselNext>
            </Row>
        </Carousel>
      </View>
    </Card>
  );
}

// ─────────────────────────────────────────────── 7. 日历、树与分栏
const FILES: TreeItem[] = [
  {
    id: "src",
    label: "src",
    children: [
      { id: "src/App.tsx", label: "App.tsx" },
      { id: "src/ui", label: "ui", children: [{ id: "src/ui/Glass.tsx", label: "Glass.tsx" }] },
    ],
  },
  { id: "README.md", label: "README.md" },
  { id: "nsh.json", label: "nsh.json" },
];
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const MONTHS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

function DataCard(props: { w: number }) {
  const due = signal<CalendarValue>(null);
  const expanded = signal(["src"]);
  const selected = signal<string | null>("src/App.tsx");
  const side = signal(120);
  return (
    <Card w={props.w} title="日历、树与分栏" note="Calendar / Tree / ResizablePanelGroup">
      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Calendar（禁用周末）</Text>
        <Calendar
          value={due()}
          onChange={({ value }) => due.set(value)}
          disabledMatcher={[0, 6]}
          previousAccessibilityLabel="上个月"
          nextAccessibilityLabel="下个月"
          style={{ width: 320, gap: 6, padding: 6, borderRadius: 14, backgroundColor: glassFillSoft(), borderWidth: 1, borderColor: glassHairSoft() }}
          headerStyle={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 }}
          rowStyle={{ flexDirection: "row", justifyContent: "space-between" }}
          itemClass="h-11 min-w-11 items-center justify-center rounded-lg text-[12px] text-white/85 hover:bg-white/10 focus-visible:outline-2 selected:bg-white/10 selected:text-white disabled:opacity-25"
          renderItem={(item: CalendarEntry) => (
            <Text style={tx(item.today ? 12 : 12, item.today ? "700" : "400", TXT())}>
              {item.kind === "weekday"
                ? WEEKDAYS[item.value]
                : item.kind === "month" || item.kind === "monthToggle"
                  ? MONTHS[item.value - 1]
                  : item.kind === "previous"
                    ? "‹"
                    : item.kind === "next"
                      ? "›"
                      : String(item.value)}
            </Text>
          )}
        />
        <Text style={tx(11, "400", SUB())}>已选：{typeof due() === "string" ? (due() as string) : "未选择"}</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>Tree</Text>
        <Tree
          items={FILES}
          expanded={expanded()}
          selected={selected()}
          onExpandedChange={({ expanded: next }) => expanded.set(next)}
          onSelectedChange={({ selected: next }) => selected.set(next)}
          accessibilityLabel="示例工程文件"
          focusVisibleStyle={{ ...focusRing(2), borderRadius: 14 }}
          style={{ width: 230, padding: 4, borderRadius: 14, backgroundColor: glassFillSoft(), borderWidth: 1, borderColor: glassHairSoft() }}
          itemClass="h-11 rounded-md hover:bg-white/10 focus-visible:outline-2"
          renderItem={(entry) => (
            <View style={{ height: 44, width: "100%", flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 8 + entry.depth * 16, borderRadius: 8, backgroundColor: selected() === entry.id ? FILL() : "transparent" }}>
              <Text style={tx(10, "500", FAINT())}>{entry.folder ? (expanded().includes(entry.id) ? "▾" : "▸") : "·"}</Text>
              <Text style={tx(12, selected() === entry.id ? "600" : "400", selected() === entry.id ? TXT() : SUB())}>{entry.label}</Text>
            </View>
          )}
        />
        <Text style={tx(11, "400", SUB())}>当前选中：{selected() ?? "—"}</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>ResizablePanelGroup（拖动中间分隔条）</Text>
        <ResizablePanelGroup
          axis="horizontal"
          handleStyle={{ width: 6, backgroundColor: HAIR(), borderRadius: 3 }}
          handleAccessibilityLabel="调整侧栏宽度"
        >
          <ResizablePanel size={side()} minSize={90} maxSize={220} onResize={({ size }) => side.set(size)} style={{ padding: 10 }}>
            <Text style={tx(12, "500", TXT())}>侧栏 {Math.round(side())}pt</Text>
          </ResizablePanel>
          <ResizablePanel style={{ padding: 10 }}>
            <Text style={tx(12, "400", SUB())}>内容区：可拖动左侧分隔条改变宽度，布局实时重排。</Text>
          </ResizablePanel>
        </ResizablePanelGroup>
      </View>
    </Card>
  );
}

// ─────────────────────────────────────────────── 液态玻璃控件（更多参考 bilalgursen/liquid-glass 的设计）
const TAB_OPTS = ["日", "周", "月"];

function KitCard(props: { w: number }) {
  const tab = signal(1);
  const night = signal(true);
  const air = signal(false);
  const acted = signal(0);
  return (
    <Card w={props.w} title="液态玻璃控件" note="参考 bilalgursen/liquid-glass：分段镜头 / 鼓胀旋钮 / 一体化按钮组">
      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>GlassTabs · 选中片是滑行的通透镜片（当前分段：{TAB_OPTS[tab()]}）</Text>
        <GlassTabs options={TAB_OPTS} value={tab()} onChange={(i) => tab.set(i)} />
      </View>
      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>Switch · 旋钮穿过轨道时鼓成通透镜片</Text>
        <View style={{ gap: 10 }}>
          <GlassSwitch label={"夜间模式 · " + (night() ? "开" : "关")} on={night()} onChange={(v) => night.set(v)} />
          <GlassSwitch label={"隔空投送 · " + (air() ? "开" : "关")} on={air()} onChange={(v) => air.set(v)} />
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>GlassButtonGroup · 一组动作共用一块玻璃，整块随指针鼓胀</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <GlassButtonGroup
            items={[
              { label: "复制文本", onPress: () => acted.update((n) => n + 1) },
              { label: "分享链接", onPress: () => acted.update((n) => n + 1) },
              { label: "删除草稿", onPress: () => acted.update((n) => n + 1) },
            ]}
          />
          <HintChip label={"已操作 " + acted() + " 次"} />
        </View>
      </View>
    </Card>
  );
}

function MaterialHero(props: { w: number }) {
  const hits = signal(0);
  return (
    <GlassSurface testID="hero-surface" variant="card" radius={26} style={{ width: props.w, padding: 20, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        <View style={{ gap: 3, flex: 1, minWidth: 220 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 4, height: 16, borderRadius: 2, backgroundColor: ACCENT() }} />
            <Text style={tx(16, "700", TXT())}>主操作按钮 · 液态玻璃 + 弹簧手感</Text>
          </View>
          <Text style={tx(11.5, "400", SUB(), { paddingLeft: 12 })}>
            同一份液态玻璃 WGSL：悬停像液滴一样鼓胀回弹、棱边最亮一段跟着指针走、按住向外生长。已触发 {hits()} 次
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <GlassButton testID="hero-primary-btn" label="确认操作" tone="primary" onPress={() => hits.update((n) => n + 1)} />
        <GlassButton testID="hero-ghost-btn" label="次要操作" tone="ghost" onPress={() => hits.update((n) => n + 1)} />
        <HintChip label="悬停 / 按住 / 松开 试试手感" />
      </View>
    </GlassSurface>
  );
}

// ─────────────────────────────────────────────── 8. 覆盖清单
const COVERED = "Button / Link / Checkbox / Radio / RadioGroup / Switch / Tabs / Tab / Toggle / ToggleGroup / Toolbar / ToolbarGroup / ToolbarSeparator / Select / Pagination / Accordion / Collapsible / Avatar / AvatarGroup / Progress / Slider / NumberInput / OtpInput / TimeField / DatePicker / Calendar / Carousel / Tree / Dialog / AlertDialog / Sheet / Popover / HoverCard / Tooltip / Menu / MenuItem / MenuSeparator / Toast / ToastStack / Table / ResizablePanelGroup / Input";
const PENDING = "DataTable / DiffView / Editor / RichEditor / TextView / Terminal / DockArea / SplitView / NavStack / NavPage / TitleBar / MenuBar / Submenu / ContextMenu / Command / Combobox / ColorPicker 家族 / EmojiPicker / Scrollbar / ShortcutInput / Plot";

function Chip(props: { label: string; done?: boolean }) {
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: props.done ? glassChipDone() : glassFillSoft(), borderWidth: 1, borderColor: props.done ? glassChipDoneHair() : glassHairPanel() }}>
      <Text style={tx(10.5, "500", props.done ? TXT() : SUB())}>{props.label}</Text>
    </View>
  );
}

function CoverageCard(props: { w: number }) {
  return (
    <Card w={props.w} title="官方组件覆盖清单" note="本页已覆盖的组件 + 尚未纳入的重型 / 平台专属组件">
      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>本页已覆盖（{COVERED.split(" / ").length} 个导出）</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
          {COVERED.split(" / ").map((c) => (
            <Chip label={c} done />
          ))}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={tx(11, "500", FAINT())}>尚未纳入本轮（{PENDING.split(" / ").length} 类，下一阶段按需接入）</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
          {PENDING.split(" / ").map((c) => (
            <Chip label={c} />
          ))}
        </View>
      </View>
      <Text style={tx(11, "400", SUB())}>说明：重型组件（编辑器、终端、差异视图、数据表格）与平台专属组件（窗口标题栏、Dock、导航栈）需要单独的交互与性能标定，不放进这轮材质评审页；本页目标是把所有日常控件的材质观感一次看全。</Text>
    </Card>
  );
}

// ─────────────────────────────────────────────── 根组件
function Header(props: { w: number }) {
  return (
    <GlassSurface variant="card" radius={26} style={{ width: props.w, padding: 18, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <View style={{ gap: 4, flex: 1, minWidth: 220 }}>
          <Text style={tx(21, "700", TXT())}>NSH 官方组件 · 材质 Gallery</Text>
          <Text style={tx(12, "400", SUB())}>官方组件负责行为与语义，整页统一为液态玻璃材质；保留沉浸光感阶段的分层受光、指针光与弹性形变。</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 2, padding: 3, borderRadius: 999, backgroundColor: FILL(), borderWidth: 1, borderColor: HAIR() }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 9, paddingRight: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ACCENT() }} />
            <Text style={tx(12, "600", TXT())}>液态玻璃</Text>
          </View>
          <Each of={SURFACES} key={(s) => s.key}>
            {(s) => (
              <View
                role="button"
                accessibilityLabel={"表面：" + s().label}
                accessibilityState={{ selected: glassMode() === s().key }}
                onPress={() => glassMode.set(s().key)}
                hitSlop={8}
                focusVisibleStyle={{ ...focusRing(2), borderRadius: 999 }}
                style={{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: glassMode() === s().key ? ACCENT() : "transparent" }}
                activeStyle={{ opacity: 0.75 }}
              >
                <Text style={tx(12, "600", glassMode() === s().key ? ACCENT_INK() : SUB())}>{s().label}</Text>
              </View>
            )}
          </Each>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Text style={tx(11, "500", FAINT())}>外观</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 2, padding: 3, borderRadius: 999, backgroundColor: FILL(), borderWidth: 1, borderColor: HAIR() }}>
          <Each of={APPEARANCES} key={(a) => a.key}>
            {(a) => (
              <View
                role="button"
                accessibilityLabel={"外观：" + a().label}
                accessibilityState={{ selected: appearance() === a().key }}
                onPress={() => chooseAppearance(a().key)}
                hitSlop={8}
                focusVisibleStyle={{ ...focusRing(2), borderRadius: 999 }}
                style={{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: appearance() === a().key ? ACCENT() : "transparent" }}
                activeStyle={{ opacity: 0.75 }}
              >
                <Text style={tx(12, "600", appearance() === a().key ? ACCENT_INK() : SUB())}>{a().label}</Text>
              </View>
            )}
          </Each>
        </View>
        <Text style={tx(11.5, "500", SUB())}>外观状态 · {colorScheme() === "light" ? "浅色" : "深色"} / 选择 {appearanceChoiceLabel()}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <HintChip label="nsh/base 官方组件" />
        <HintChip label="液态玻璃 · 共享 WGSL" />
        <HintChip label="Web WASM 构建" />
        <HintChip label="所有示例可交互" />
        <HintChip label={"表面 · " + (SURFACES.find((s) => s.key === glassMode())?.label ?? "混合")} />
        <HintChip label={"底图 · " + bgNow().label + "（页底切换）"} />
      </View>
    </GlassSurface>
  );
}

function AuroraWallpaper() {
  const w = windowSize().width;
  const STRIPES = ["#f8fafc", "#0b1220", "#ff7a2f", "#111827", "#22d3ee", "#f8fafc", "#f43f5e", "#0b1220", "#facc15", "#111827", "#38bdf8", "#e2e8f0", "#a855f7", "#0b1220"];
  return (
    <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, pointerEvents: "none", overflow: "hidden" }}>
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "#060a16" }} />
      <View style={{ position: "absolute", left: -140, top: -150, width: 520, height: 520, borderRadius: 260, backgroundColor: "#ff7a2f", opacity: 0.88 }} />
      <View style={{ position: "absolute", right: -170, top: 40, width: 500, height: 500, borderRadius: 250, backgroundColor: "#1b6cff", opacity: 0.82 }} />
      <View style={{ position: "absolute", left: -120, bottom: -190, width: 560, height: 560, borderRadius: 280, backgroundColor: "#b02a8f", opacity: 0.58 }} />
      <View style={{ position: "absolute", right: -40, bottom: -80, width: 360, height: 360, borderRadius: 180, backgroundColor: "#1fd6a0", opacity: 0.55 }} />
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, flexDirection: "row", opacity: 0.46 }}>
        {STRIPES.map((c) => (
          <View style={{ flex: 1, backgroundColor: c }} />
        ))}
      </View>
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
        {Array.from({ length: 46 }).map((_, i) => (
          <View style={{ position: "absolute", left: 0, right: 0, top: i * 28, height: 1, backgroundColor: "rgba(255,255,255,0.09)" }} />
        ))}
      </View>
      <View style={{ position: "absolute", left: w / 2 - 330, top: 70, width: 660, height: 660, borderRadius: 330, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" }} />
      <View style={{ position: "absolute", left: w / 2 - 250, top: 150, width: 500, height: 500, borderRadius: 250, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }} />
      <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "rgba(5,9,20,0.10)" }} />
    </View>
  );
}

function Wallpaper() {
  return (
    <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, pointerEvents: "none", overflow: "hidden", backgroundColor: "#060a16" }}>
      {bgNow().src ? (
        <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
          <Image src={bgNow().src} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "rgba(5,9,20,0.12)" }} />
        </View>
      ) : (
        <AuroraWallpaper />
      )}
    </View>
  );
}

function BackdropBar() {
  const barOpen = signal(true);
  const toggleLabel = () => (barOpen() ? "收起底图栏" : "展开底图栏");
  return (
    <If
      when={barOpen()}
      else={
        <Overlay style={{ position: "absolute", left: 0, right: 0, bottom: 14, alignItems: "center", pointerEvents: "box-none", zIndex: 10 }}>
          {/* 外层 44×44 命中容器承接点击；内层玻璃胶囊保持 36 高视觉尺寸 */}
          <View
            role="button"
            accessibilityLabel="展开底图栏"
            accessibilityState={{ expanded: false }}
            focusable
            focusVisibleStyle={{ ...focusRing(2), borderRadius: 999 }}
            onPress={() => barOpen.set(true)}
            style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 999 }}
          >
            <GlassSurface testID="backdrop-bar" variant="popup" radius={20} style={{ paddingHorizontal: 10, paddingVertical: 6, pointerEvents: "none" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 6, paddingVertical: 4 }}>
                <Text style={tx(11.5, "600", TXT())}>底图 · {bgNow().label}</Text>
                <Text style={tx(11, "600", SUB())}>▴</Text>
              </View>
            </GlassSurface>
          </View>
        </Overlay>
      }
    >
      <Overlay style={{ position: "absolute", left: 0, right: 0, bottom: 14, alignItems: "center", pointerEvents: "box-none", zIndex: 10 }}>
        <GlassSurface testID="backdrop-bar" variant="popup" radius={20} style={{ paddingHorizontal: 10, paddingVertical: 0, maxWidth: Math.max(windowSize().width - 24, 200), alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 6 }}>
            <Text style={tx(11, "600", SUB(), { marginRight: 2 })}>底图</Text>
            <Each of={BACKGROUNDS} key={(b) => b.key}>
              {(b) => (
                <View
                  role="button"
                  accessibilityLabel={"切换底图：" + b().label}
                  accessibilityState={{ selected: backdrop() === b().key }}
                  onPress={() => chooseBg(b().key)}
                  focusVisibleStyle={{ ...focusRing(2), borderRadius: 8 }}
                  style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                  activeStyle={{ opacity: 0.7, transform: [{ scale: 0.94 }] }}
                >
                  {/* 视觉缩略图仍为 44×28；overflow hidden 移到内层，不再裁掉外层命中区 */}
                  <View style={{ width: 44, height: 28, borderRadius: 8, overflow: "hidden", borderWidth: backdrop() === b().key ? 2 : 1, borderColor: backdrop() === b().key ? ACCENT() : glassHairThumb(), backgroundColor: "#0b1220", alignItems: "center", justifyContent: "center" }}>
                    {b().src ? (
                      <Image src={b().src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <View style={{ width: "100%", height: "100%", backgroundImage: "linear-gradient(135deg,#ff7a2f 0%,#1b6cff 48%,#b02a8f 78%,#1fd6a0 100%)" }} />
                    )}
                  </View>
                </View>
              )}
            </Each>
            <Text style={tx(11.5, "600", TXT(), { marginLeft: 2 })}>{bgNow().label}</Text>
            <View
              role="button"
              accessibilityLabel={toggleLabel()}
              accessibilityState={{ expanded: true }}
              focusable
              focusVisibleStyle={{ ...focusRing(2), borderRadius: 999 }}
              onPress={() => barOpen.set(false)}
              style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            >
              <View style={{ paddingHorizontal: 7, paddingVertical: 4, borderRadius: 999, backgroundColor: FILL() }}>
                <Text style={tx(11, "600", SUB())}>▾</Text>
              </View>
            </View>
          </View>
        </GlassSurface>
      </Overlay>
    </If>
  );
}

function App() {
  const w = windowSize().width;
  const wide = w >= 1040;
  const cardW = Math.min(w - 24, wide ? 508 : 820);
  const contentW = wide ? Math.min(w - 24, 1032) : cardW;
  const h = 10;
  return (
    <View style={{ flex: 1, backgroundColor: "#070b16" }}>
      <Wallpaper />
      <Scroll style={{ flex: 1, width: "100%" }}>
        <View style={{ width: "100%", alignItems: "center", paddingTop: 18, paddingBottom: windowSize().width < 720 ? 140 : 104, gap: 16 }}>
          <Header w={contentW} />
          <MaterialHero w={contentW} />
          <KitCard w={contentW} />
          <View style={{ width: contentW, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 16 }}>
            <ActionsCard w={cardW} />
            <ChoiceCard w={cardW} />
            <InputCard w={cardW} />
            <NavCard w={cardW} />
            <OverlayCard w={cardW} />
            <DisplayCard w={cardW} />
            <DataCard w={cardW} />
            <CoverageCard w={cardW} />
          </View>
          <GlassSurface variant="popup" radius={16} style={{ maxWidth: Math.max(contentW - 24, 200), padding: 4 }}>
            <View style={{ backgroundColor: glassPopup(), borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text testID="page-footer" style={tx(10.5, "500", TXT(), { textAlign: "center" })}>
                NSH 0.11 · 全部示例使用 nsh/base 官方组件 · 统一液态玻璃材质（自研共享 WGSL Shader）· 未在本页的重型组件：DataTable / DiffView / Editor / RichEditor / Terminal / TextView / DockArea / SplitView / NavStack / Command / Combobox / EmojiPicker / ColorPicker / Plot
              </Text>
            </View>
          </GlassSurface>
        </View>
      </Scroll>
      <BackdropBar />
    </View>
  );
}

mount(App);
