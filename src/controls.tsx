// nsh-glass 玻璃控件：GlassButton / GlassTabs / GlassSwitch / GlassButtonGroup
// 行为与语义复用 nsh/base 官方组件，材质来自共享 WGSL 或静态降级。
import {
  colorScheme,
  createAnimatedValue,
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
  glassDanger,
  glassDangerTint,
  glassFallbackBg,
  glassFocusRing,
  glassHair,
  glassHairStrong,
  glassText,
  glassTextSub,
  glassTintButton,
  glassTintButtonGhost,
  glassTintChip,
  glassTintLens,
  glassTintKnob,
  glassTintTabs,
  glassTrack,
  glassSwitchOff,
  glassSwitchOffHair,
  glassSwitchOn,
  glassSwitchOnHair,
  glassShadowButton,
  glassTextShadow,
  surfaceNum,
} from "./theme";
import type { GlassMode } from "./theme";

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
export function GlassButton(props: GlassButtonProps) {
  const tone = props.tone ?? "primary";
  const W = tone === "primary" ? 176 : 148;
  const H = 48;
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
  let lx = 0;
  let ly = 0;
  const move = (px: number, py: number) => {
    if (still()) return;
    const nx = px - W / 2;
    const ny = py - H / 2;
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
    go(bulge, 0, soft);
    go(growX, 1, hoverX);
    go(growY, 1, hoverY);
    if (still()) return;
    lx = 0;
    ly = 0;
    x.spring(0, { stiffness: 300, damping: 26, frameRate: 60 });
    y.spring(0, { stiffness: 300, damping: 26, frameRate: 60 });
  };
  const face = (shader: boolean) => {
    const inner = (
      <Button
        testID={props.testID}
        accessibilityLabel={props.accessibilityLabel ?? props.label ?? ""}
        disabled={props.disabled === true}
        onPress={props.onPress}
        onPressDown={() => {
          go(press, 1, pressSpring);
          go(bulge, 1.35, soft);
        }}
        onPressUp={() => {
          go(press, 0, pressSpring);
          go(bulge, over ? 0.9 : 0, soft);
        }}
        onMouseMove={(e: { position: { x: number; y: number } }) => move(e.position.x, e.position.y)}
        onMouseLeave={leave}
        style={{
          width: W,
          height: H,
          borderRadius: H / 2,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          backgroundColor: "transparent",
        }}
        focusVisibleStyle={{ outlineStyle: "solid", outlineWidth: 2, outlineColor: glassFocusRing(), outlineOffset: 3 }}
      >
        {props.children ?? (
          <View>
            <Text
              style={{
                fontSize: tone === "primary" ? 15 : 14,
                lineHeight: tone === "primary" ? 21 : 20,
                fontWeight: "600",
                color: tone === "primary" ? glassButtonText() : glassButtonTextGhost(),
                letterSpacing: 0.5,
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
    if (!shader) return inner;
    return inner;
  };
  const fallback = (
    <View
      style={[
        {
          width: W,
          height: H,
          borderRadius: H / 2,
          overflow: "hidden",
          backgroundColor: glassFallbackBg(),
          backdropFilter: "blur(20px)",
          borderWidth: 1,
          borderColor: glassHair(),
          boxShadow: "0 12px 26px " + glassShadowButton(),
        },
        props.style ?? {},
      ]}
    >
      {face(false)}
    </View>
  );
  return (
    <If when={shadersAvailable()} else={fallback}>
      <Shader
        testID={props.testID}
        source={GLASS}
        renderScale={0.65}
        uniforms={{
          press,
          bulge,
          touch: [x, y],
          half: [W / 2, H / 2],
          radius: H / 2,
          tint: tone === "primary" ? glassTintButton() : glassTintButtonGhost(),
          light: [x, y],
          surface: surfaceNum(props.surface),
          appearance: colorScheme() === "light" ? 1 : 0,
        }}
        style={[
          {
            width: W,
            height: H,
            borderRadius: H / 2,
            overflow: "hidden",
            transform: [{ scaleX: growX }, { scaleY: growY }],
            boxShadow: "0 12px 26px " + glassShadowButton(),
          },
          props.style ?? {},
        ]}
      >
        {face(true)}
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
};

/// 分段控件：选中片是一枚通透镜片，切换时带弹簧滑到新选项。
export function GlassTabs(props: GlassTabsProps) {
  const tabW = 84;
  const tabH = 40;
  const pad = 4;
  const idx = signal(props.value);
  const lensX = createAnimatedValue(pad + props.value * tabW);
  const pick = (i: number) => {
    idx.set(i);
    props.onChange(i);
    if (reduceMotion()) lensX.set(pad + i * tabW);
    else lensX.spring(pad + i * tabW, { stiffness: 300, damping: 24 });
  };
  return (
    <View testID={props.testID} style={[{ width: tabW * props.options.length + pad * 2, height: tabH + pad * 2 }, props.style ?? {}]}>
      <View style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        <GlassSurface variant="popup" radius={24} tint={glassTintTabs()} style={{ width: "100%", height: "100%" }} />
      </View>
      <View style={{ position: "absolute", left: 0, top: pad, width: tabW, height: tabH, pointerEvents: "none", transform: [{ translateX: lensX }] }}>
        <GlassSurface variant="chip" radius={20} tint={glassTintLens()} style={{ width: tabW, height: tabH }} />
      </View>
      <View style={{ position: "absolute", left: pad, top: pad, flexDirection: "row" }}>
        <Each of={props.options} key="index">
          {(label, i) => (
            <Button
              accessibilityLabel={"分段：" + label()}
              accessibilityState={{ selected: i() === idx() }}
              onPress={() => pick(i())}
              style={{ width: tabW, height: tabH, borderRadius: 20, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" }}
            >
              <Text
                style={{
                  fontSize: 14,
                  lineHeight: 20,
                  fontWeight: i() === idx() ? "600" : "500",
                  color: i() === idx() ? glassText() : glassTextSub(),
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
};

/// 玻璃开关：旋钮穿过轨道时鼓成 1.55× 的通透镜片再落回。
export function GlassSwitch(props: GlassSwitchProps) {
  const W = 56;
  const H = 32;
  const K = 26;
  const on = signal(props.on);
  const x = createAnimatedValue(props.on ? W - K - 3 : 3);
  const lens = createAnimatedValue(1);
  let timer = 0;
  const flip = () => {
    const next = !on();
    const to = next ? W - K - 3 : 3;
    on.set(next);
    props.onChange(next);
    if (reduceMotion()) {
      x.set(to);
      return;
    }
    x.spring(to, { stiffness: 256, damping: 15 });
    lens.spring(1.55, { stiffness: 440, damping: 24 });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      lens.spring(1, { stiffness: 240, damping: 18 });
      timer = 0;
    }, 140);
  };
  return (
    <View testID={props.testID} style={[{ flexDirection: "row", alignItems: "center", gap: 10 }, props.style ?? {}]}>
      <View
        role="switch"
        accessibilityLabel={props.label}
        accessibilityState={{ checked: on() }}
        onPress={flip}
        style={{
          width: W,
          height: H,
          borderRadius: H / 2,
          backgroundColor: on() ? glassSwitchOn() : glassSwitchOff(),
          borderWidth: 1,
          borderColor: on() ? glassSwitchOnHair() : glassSwitchOffHair(),
        }}
      >
        <View style={{ position: "absolute", left: 0, top: 2, width: K, height: K, transform: [{ translateX: x }, { scale: lens }] }}>
          <GlassSurface variant="chip" radius={K / 2} tint={glassTintKnob()} style={{ width: K, height: K }} />
        </View>
      </View>
      <Text style={{ fontSize: 12.5, lineHeight: 18, fontWeight: "500", color: glassText() }}>{props.label}</Text>
    </View>
  );
}

export type GlassButtonGroupItem = { label: string; onPress: () => void };

export type GlassButtonGroupProps = {
  items: GlassButtonGroupItem[];
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/// 一体化按钮组：一组动作共用一块玻璃，细分隔线，整块在指针下鼓胀。
export function GlassButtonGroup(props: GlassButtonGroupProps) {
  return (
    <GlassSurface variant="chip" radius={24} swell pressable testID={props.testID} style={[{ flexDirection: "row", alignItems: "center", height: 48, paddingHorizontal: 4 }, props.style ?? {}]}>
      {props.items.map((it, i) => (
        <Button
          accessibilityLabel={it.label}
          onPress={it.onPress}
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

// 引用未使用的 token 访问器以免 tree-shake 警告（保留公共语义）
export const _glassControlsTokens = { glassDanger, glassDangerTint, glassHairStrong, glassTextSub, glassTrack, glassTintChip };
