// nsh-glass 玻璃控件：GlassButton / GlassTabs / GlassSwitch / GlassButtonGroup
// 行为与语义复用 nsh/base 官方组件，材质来自共享 WGSL 或静态降级。
import {
  cleanup,
  colorScheme,
  createAnimatedValue,
  effect,
  reduceMotion,
  Shader,
  shadersAvailable,
  signal,
  Text,
  View,
} from "nsh";
import { Button } from "nsh/base";
import type { JSX, StyleProp, ViewStyle } from "nsh";
import { GLASS, GlassSurface } from "./surface";
import {
  glassButtonText,
  glassButtonTextGhost,
  glassFallbackBg,
  glassFocusRing,
  glassHair,
  glassShadowButton,
  glassSwitchOff,
  glassSwitchOffHair,
  glassSwitchOn,
  glassSwitchOnHair,
  glassText,
  glassTextSub,
  glassTextShadow,
  glassTintButton,
  glassTintButtonGhost,
  glassTintLens,
  glassTintKnob,
  glassTintTabs,
  surfaceNum,
} from "./theme";
import type { GlassMode } from "./theme";

const focusRing = (offset = 3) => ({
  outlineStyle: "solid" as const,
  outlineWidth: 2,
  outlineColor: glassFocusRing(),
  outlineOffset: offset,
});

export type GlassButtonProps = {
  label?: string;
  children?: JSX.Element;
  tone?: "primary" | "ghost";
  onPress?: () => void;
  testID?: string;
  surface?: GlassMode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  disabled?: boolean;
};

/// 液态玻璃按钮：悬停鼓胀回弹、棱边最亮一段跟随指针、按住向外生长。
/// 视觉与交互与 Gallery 现状一致；颜色全部来自主题 token。
/// 宽度按内容自适应（minWidth 176/148 + 内边距），height 由实测布局驱动 shader half/radius。
export function GlassButton(props: GlassButtonProps) {
  const toneNow = (): "primary" | "ghost" => props.tone ?? "primary";
  const minW = (): number => (toneNow() === "primary" ? 176 : 148);
  const size = signal({ w: 0, h: 0 });
  const radiusNow = (): number => (size().h > 0 ? size().h / 2 : 24);
  const x = createAnimatedValue(0);
  const y = createAnimatedValue(0);
  const bulge = createAnimatedValue(0);
  const press = createAnimatedValue(0);
  const growX = createAnimatedValue(1);
  const growY = createAnimatedValue(1);
  let over = false;
  const still = () => reduceMotion();
  // 柔和的跟随 / 鼓胀声明 60Hz（NSH 动画帧率上限），按压保持屏幕最高帧率
  const soft = { stiffness: 160, damping: 22, frameRate: 60 };
  const hoverX = { stiffness: 289, damping: 14.3, frameRate: 60 };
  const hoverY = { stiffness: 144, damping: 8.2, frameRate: 60 };
  const pressSpring = { stiffness: 256, damping: 19.2 };
  const followX = { stiffness: 520, damping: 36, frameRate: 60 };
  const go = (v: any, to: number, o: object) => {
    if (still()) v.set(to);
    else v.spring(to, o);
  };
  // 禁用时收回到静息态并抑制 hover/press 动效
  effect(() => {
    if (props.disabled === true) {
      over = false;
      press.set(0);
      bulge.set(0);
      growX.set(1);
      growY.set(1);
      x.set(0);
      y.set(0);
    }
  });
  let lx = 0;
  let ly = 0;
  const move = (px: number, py: number) => {
    if (props.disabled === true || still()) return;
    const w = size().w || minW();
    const h = size().h || 48;
    const nx = px - w / 2;
    const ny = py - h / 2;
    // 小于 0.75pt 的抖动不重开弹簧，避免指针停留时每帧重绘
    if (Math.abs(nx - lx) > 0.75 || Math.abs(ny - ly) > 0.75) {
      lx = nx;
      ly = ny;
      x.spring(nx, followX);
      y.spring(ny, followX);
    }
    if (!over) {
      over = true;
      go(bulge, 0.9, soft);
      go(growX, 1.04, hoverX);
      go(growY, 1.028, hoverY);
    }
  };
  const leave = () => {
    over = false;
    if (still()) {
      bulge.set(0);
      growX.set(1);
      growY.set(1);
      x.set(0);
      y.set(0);
      lx = 0;
      ly = 0;
      return;
    }
    go(bulge, 0, soft);
    go(growX, 1, hoverX);
    go(growY, 1, hoverY);
    lx = 0;
    ly = 0;
    x.spring(0, { stiffness: 300, damping: 26, frameRate: 60 });
    y.spring(0, { stiffness: 300, damping: 26, frameRate: 60 });
  };
  const onLayout = (e: { bounds: { size: { width: number; height: number } } }) => {
    const w = e.bounds.size.width;
    const h = e.bounds.size.height;
    if (Math.abs(w - size().w) > 0.5 || Math.abs(h - size().h) > 0.5) size.set({ w, h });
  };
  // testID 只放在最外层（Shader 与降级 View 的同一位置），内层 Button 不放
  const content = (
    <Button
      accessibilityLabel={props.accessibilityLabel ?? props.label ?? ""}
      disabled={props.disabled === true}
      onPress={props.onPress}
      onPressDown={() => {
        if (props.disabled === true || still()) return;
        go(press, 1, pressSpring);
        go(bulge, 1.35, soft);
      }}
      onPressUp={() => {
        if (props.disabled === true || still()) return;
        go(press, 0, pressSpring);
        go(bulge, over ? 0.9 : 0, soft);
      }}
      onMouseMove={(e: { position: { x: number; y: number } }) => move(e.position.x, e.position.y)}
      onMouseLeave={leave}
      style={{
        minWidth: minW(),
        minHeight: 48,
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: radiusNow(),
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        backgroundColor: "transparent",
      }}
      focusVisibleStyle={{ ...focusRing(3), borderRadius: radiusNow() }}
      disabledStyle={{ opacity: 1 }}
      activeStyle={{ backgroundColor: "transparent" }}
    >
      {props.children ?? (
        <View style={{ pointerEvents: "none" }}>
          <Text
            style={{
              fontSize: toneNow() === "primary" ? 15 : 14,
              lineHeight: toneNow() === "primary" ? 21 : 20,
              fontWeight: "600",
              color: toneNow() === "primary" ? glassButtonText() : glassButtonTextGhost(),
              letterSpacing: 0.5,
              textAlign: "center",
              pointerEvents: "none",
              textShadow: "0 1px 3px " + glassTextShadow(),
            }}
          >
            {props.label ?? ""}
          </Text>
        </View>
      )}
    </Button>
  );
  const shellStyle = () => [
    {
      minWidth: minW(),
      minHeight: 48,
      borderRadius: radiusNow(),
      // 焦点环画在内层 Button 上，外层不裁剪才能完整显示 3pt 外扩描边
      overflow: "visible" as const,
      boxShadow: "0 12px 26px " + glassShadowButton(),
    },
    props.style ?? {},
  ];
  return (
    <If
      when={shadersAvailable()}
      else={
        <View
          testID={props.testID}
          onLayout={onLayout}
          disabled={props.disabled === true}
          disabledStyle={{ opacity: 0.42 }}
          style={[
            {
              minWidth: minW(),
              minHeight: 48,
              borderRadius: radiusNow(),
              overflow: "visible",
              backgroundColor: glassFallbackBg(),
              backdropFilter: "blur(20px)",
              borderWidth: 1,
              borderColor: glassHair(),
              boxShadow: "0 12px 26px " + glassShadowButton(),
            },
            props.style ?? {},
          ]}
        >
          {content}
        </View>
      }
    >
      <Shader
        testID={props.testID}
        source={GLASS}
        renderScale={0.65}
        disabled={props.disabled === true}
        disabledStyle={{ opacity: 0.42 }}
        uniforms={{
          press,
          bulge,
          touch: [x, y],
          half: [size().w / 2, size().h / 2],
          radius: radiusNow(),
          tint: toneNow() === "primary" ? glassTintButton() : glassTintButtonGhost(),
          light: [x, y],
          surface: surfaceNum(props.surface),
          appearance: colorScheme() === "light" ? 1 : 0,
          bright: 0,
        }}
        onLayout={onLayout}
        style={[
          shellStyle(),
          { transform: [{ scaleX: growX }, { scaleY: growY }] },
        ]}
      >
        {content}
      </Shader>
    </If>
  );
}

export type GlassTabsProps = {
  options: string[];
  value: number;
  onChange: (index: number) => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
};

/// 分段控件：选中片是一枚通透镜片，切换时带弹簧滑到新选项。
/// 受控组件：props.value 是唯一状态源，点击只上报 onChange。
export function GlassTabs(props: GlassTabsProps) {
  const tabW = 84;
  const tabH = 40;
  const pad = 4;
  const lensX = createAnimatedValue(pad + props.value * tabW);
  let mounted = false;
  effect(() => {
    const to = pad + props.value * tabW;
    if (!mounted) {
      mounted = true;
      lensX.set(to);
      return;
    }
    if (reduceMotion()) lensX.set(to);
    else lensX.spring(to, { stiffness: 300, damping: 24 });
  });
  const pick = (i: number) => {
    if (props.disabled === true) return;
    props.onChange(i);
  };
  return (
    <View
      testID={props.testID}
      style={[{ width: tabW * props.options.length + pad * 2, height: tabH + pad * 2 }, props.style ?? {}]}
    >
      <View style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        <GlassSurface variant="popup" radius={24} tint={glassTintTabs()} style={{ width: "100%", height: "100%" }} />
      </View>
      <View style={{ position: "absolute", left: 0, top: pad, width: tabW, height: tabH, pointerEvents: "none", transform: [{ translateX: lensX }] }}>
        <GlassSurface variant="chip" radius={20} tint={glassTintLens()} style={{ width: tabW, height: tabH, pointerEvents: "none" }} />
      </View>
      <View style={{ position: "absolute", left: pad, top: pad, flexDirection: "row" }}>
        <Each of={props.options} key="index">
          {(label, i) => (
            <Button
              accessibilityLabel={"分段：" + label()}
              accessibilityState={{ selected: i() === props.value, disabled: props.disabled === true }}
              disabled={props.disabled === true}
              hitSlop={8}
              onPress={() => pick(i())}
              focusVisibleStyle={{ ...focusRing(2), borderRadius: 20 }}
              disabledStyle={{ opacity: 0.45 }}
              style={{ width: tabW, height: tabH, borderRadius: 20, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" }}
            >
              <Text
                style={{
                  fontSize: 14,
                  lineHeight: 20,
                  fontWeight: i() === props.value ? "600" : "500",
                  color: i() === props.value ? glassText() : glassTextSub(),
                }}
              >
                {label()}
              </Text>
            </Button>
          )}
        </Each>
      </View>
    </View>
  );
}

export type GlassSwitchProps = {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
};

/// 玻璃开关：旋钮穿过轨道时鼓成 1.55× 的通透镜片再落回。
/// 受控组件：props.on 是唯一状态源；整块开关与标签行由外层 role=switch 承接点击。
export function GlassSwitch(props: GlassSwitchProps) {
  const W = 56;
  const H = 32;
  const K = 26;
  const x = createAnimatedValue(props.on ? W - K - 3 : 3);
  const lens = createAnimatedValue(1);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  cleanup(clearTimer);
  let mounted = false;
  effect(() => {
    const to = props.on ? W - K - 3 : 3;
    if (!mounted) {
      mounted = true;
      x.set(to);
      return;
    }
    if (reduceMotion()) {
      clearTimer();
      x.set(to);
      lens.set(1);
      return;
    }
    x.spring(to, { stiffness: 256, damping: 15 });
    lens.spring(1.55, { stiffness: 440, damping: 24 });
    clearTimer();
    timer = setTimeout(() => {
      lens.spring(1, { stiffness: 240, damping: 18 });
      timer = null;
    }, 140);
    return () => clearTimer();
  });
  const flip = () => {
    if (props.disabled === true) return;
    props.onChange(!props.on);
  };
  return (
    <View
      testID={props.testID}
      role="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.on, disabled: props.disabled === true }}
      disabled={props.disabled === true}
      disabledStyle={{ opacity: 0.45 }}
      hitSlop={8}
      focusable
      onPress={flip}
      focusVisibleStyle={{ ...focusRing(3), borderRadius: 16 }}
      style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, marginVertical: -6 }, props.style ?? {}]}
    >
      <View
        style={{
          width: W,
          height: H,
          borderRadius: H / 2,
          backgroundColor: props.on ? glassSwitchOn() : glassSwitchOff(),
          borderWidth: 1,
          borderColor: props.on ? glassSwitchOnHair() : glassSwitchOffHair(),
          pointerEvents: "none",
        }}
      >
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 2,
            width: K,
            height: K,
            pointerEvents: "none",
            transform: [{ translateX: x }, { scale: lens }],
          }}
        >
          <GlassSurface
            variant="chip"
            radius={K / 2}
            tint={glassTintKnob()}
            allowBright
            style={{ width: K, height: K, pointerEvents: "none" }}
          />
        </View>
      </View>
      <Text style={{ fontSize: 12.5, lineHeight: 18, fontWeight: "500", color: glassText(), pointerEvents: "none" }}>{props.label}</Text>
    </View>
  );
}

export type GlassButtonGroupItem = { label: string; onPress: () => void; disabled?: boolean };

export type GlassButtonGroupProps = {
  items: GlassButtonGroupItem[];
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/// 一体化按钮组：一组动作共用一块玻璃，细分隔线，整块在指针下鼓胀。
export function GlassButtonGroup(props: GlassButtonGroupProps) {
  return (
    <GlassSurface
      variant="chip"
      radius={24}
      swell
      pressable
      testID={props.testID}
      style={[{ flexDirection: "row", alignItems: "center", height: 48, paddingHorizontal: 4 }, props.style ?? {}]}
    >
      {props.items.map((it, i) => (
        <Button
          accessibilityLabel={it.label}
          accessibilityState={{ disabled: it.disabled === true }}
          disabled={it.disabled === true}
          hitSlop={8}
          onPress={() => {
            if (it.disabled === true) return;
            it.onPress();
          }}
          focusVisibleStyle={{ ...focusRing(-3), borderRadius: 18 }}
          disabledStyle={{ opacity: 0.4 }}
          style={{
            height: 40,
            paddingHorizontal: 18,
            borderRadius: 20,
            backgroundColor: "transparent",
            alignItems: "center",
            justifyContent: "center",
            borderLeftWidth: i > 0 ? 1 : 0,
            borderColor: glassHair(),
          }}
          activeStyle={{ opacity: 0.75 }}
        >
          <Text style={{ fontSize: 13.5, lineHeight: 19, fontWeight: "600", color: glassText() }}>{it.label}</Text>
        </Button>
      ))}
    </GlassSurface>
  );
}
