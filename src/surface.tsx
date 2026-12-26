// GlassSurface：液态玻璃共享材质层（WGSL）与静态降级
// 光学要点：边缘厚玻璃折射与色散、受光弧段的镜面高光、背光侧回升光、
// 顶部冷色天光、指针柔光斑、按压弹簧形变。
// 无 shader 平台降级为静态毛玻璃；reduceMotion 下只保留静态光学。
import { colorScheme, createAnimatedValue, reduceMotion, Shader, shadersAvailable, signal, View } from "nsh";
import type { JSX, StyleProp, ViewStyle } from "nsh";
import {
  glassFallbackBg,
  glassHair,
  glassShadowCard,
  glassTint,
  surfaceNum,
} from "./theme";
import type { GlassMode, GlassVariant } from "./theme";

/** 三种玻璃表面（取自参考 kit 的 GlassSurface）：默认 hybrid，一页只用一种。 */
export type { GlassMode, GlassVariant };

export const GLASS = /* wgsl */ `
struct Uniforms {
  press: f32,
  bulge: f32,
  touch: vec2f,
  half: vec2f,
  radius: f32,
  tint: vec4f,
  light: vec2f,
  surface: f32,
  appearance: f32,
  bright: f32,
}
const LUMA = vec3f(0.2126, 0.7152, 0.0722);
const KEY = vec2f(-0.5, -0.866);
const TOP = vec2f(0.0, -1.0);
const FILL_LIGHT = vec2f(0.6, 0.8);

fn behind(p: vec2f, inv: vec2f) -> vec3f {
  return sample_backdrop(p * inv + 0.5).rgb;
}
fn luminance(c: vec3f) -> f32 {
  return dot(c * c, LUMA);
}
/** 把太亮的背后内容压低，保证中间文字对比。 */
fn calm(c: vec3f, most: f32) -> vec3f {
  return c * min(1.0, sqrt(most / max(luminance(c), 0.0003)));
}
/** 圆角矩形 SDF：内缩矩形 box 与圆角 rr 预先算好，避免每次调用重复 min。 */
fn sdf2(p: vec2f, box: vec2f, rr: f32) -> f32 {
  let q = abs(p) - box;
  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - rr;
}
fn grad(p: vec2f, box: vec2f, rr: f32) -> vec2f {
  let g = vec2f(sdf2(p + vec2f(0.5, 0.0), box, rr) - sdf2(p - vec2f(0.5, 0.0), box, rr),
                sdf2(p + vec2f(0.0, 0.5), box, rr) - sdf2(p - vec2f(0.0, 0.5), box, rr));
  return g / max(length(g), 0.001);
}
/** 从轮廓向内衰减：轮廓处 1，bezel 以内 0。 */
fn thrown(depth: f32, bezel: f32) -> f32 {
  let x = 1.0 - clamp(depth / bezel, 0.0, 1.0);
  return mix(x * x * x, 1.0 - sqrt(max(1.0 - x * x, 0.0)), 0.7);
}
/** 逐通道色散折射：R/G/B 各取一次，弯折量略有差异（3 抽头）。 */
fn through(p: vec2f, bend: vec2f, blur: f32, inv: vec2f) -> vec3f {
  let q = p + vec2f(0.0, 0.5) * blur;
  let r = behind(q + bend * 0.985, inv).r;
  let g = behind(q + bend * 1.000, inv).g;
  let b = behind(q + bend * 1.015, inv).b;
  return vec3f(r, g, b);
}
/** 棱边高光剖面：轮廓内 ~2.4px 的亮线 + 向内衰减的柔晕；x 是离轮廓的深度。 */
fn rimLine(x: f32) -> f32 {
  let k = (x - 2.2) / 1.15;
  let core = exp(-k * k);
  let halo = exp(-max(x, 0.0) / 7.0) * 0.16 * smoothstep(-0.5, 1.0, x);
  return core + halo;
}

fn shade(uv: vec2f) -> vec4f {
  if (uniforms.half.x < 1.0 || uniforms.half.y < 1.0) {
    return vec4f(0.0);
  }
  // 材质：0 hybrid · 1 liquid（通透）· 2 frosted（磨砂）
  let liquid = clamp(1.0 - abs(uniforms.surface - 1.0), 0.0, 1.0);
  let frosted = clamp(uniforms.surface - 1.5, 0.0, 1.0);
  // 外观：0 暗色（保持原视觉）· 1 亮色（减弱天光叠加、加深投影）
  let lightMode = clamp(uniforms.appearance, 0.0, 1.0);
  let lightDim = 1.0 - 0.55 * lightMode;

  // 按压时向外鼓胀（kit：swells under the pointer and grows when pressed）
  let grow = 1.0 + 0.024 * uniforms.press;
  var p = (uv - 0.5) * nsh.size / grow;
  let inv = 1.0 / nsh.size;
  let pixel = 1.0 / (nsh.scale * grow);
  let r = uniforms.radius;
  let shortSide = min(uniforms.half.x, uniforms.half.y);
  let rr = min(r, shortSide);
  let box = uniforms.half - vec2f(rr);
  let d = sdf2(p, box, rr);
  let inside = 1.0 - smoothstep(-0.75 * pixel, 0.75 * pixel, d);
  let depth = max(-d, 0.0);
  let q = p - uniforms.touch;
  let reach = max(4200.0, 0.10 * dot(uniforms.half, uniforms.half));
  let touchN = exp(-dot(q, q) / reach);

  // 指针方向的光：悬停时棱边最亮的一段转向指针所在的一侧；磨砂的光始终来自正上方
  let follow = clamp(uniforms.bulge, 0.0, 1.0) * (1.0 - frosted);
  let plen = length(uniforms.light);
  let ptrDir = select(TOP, uniforms.light / max(plen, 0.0001), plen > 0.0001);
  let L = normalize(mix(KEY, ptrDir, follow));

  // 边缘透镜折射：只在 bezel 带内做 3 抽头逐通道色散采样，内部单点采样
  let bezel = min(shortSide * (0.40 + 0.14 * liquid), 30.0 + 10.0 * liquid);
  let far = thrown(depth, bezel);
  let sp = p - q * 0.10 * min(uniforms.bulge, 1.6) * touchN;
  var c = vec3f(0.0);
  // 法线只在棱边带内需要（折射弯折 + 边缘光学）；带外为 0，省掉每像素 4 次 SDF
  var n = vec2f(0.0);
  if (depth < bezel * 1.3 + 6.0) {
    n = grad(p, box, rr);
  }
  if (far > 0.003) {
    let bend = -n * far * bezel * (2.7 + 0.8 * liquid) * (1.0 + 0.12 * uniforms.bulge);
    let blurAmt = 0.7 + 2.0 * smoothstep(0.0, 0.14, far) * smoothstep(1.0, 0.45, far);
    c = through(sp, bend, blurAmt, inv);
  } else {
    c = behind(sp, inv);
  }

  // 磨砂：把背后压成奶玻璃的色调（kit FROSTED.dark 的 lift/gain/curve/saturation）
  if (frosted > 0.001) {
    let l = dot(c, LUMA);
    let tone = clamp(0.1176 + l * (0.83 - 0.405 * l), 0.0, 1.0);
    let milky = clamp(vec3f(tone) + (c - vec3f(l)) * 1.3, vec3f(0.0), vec3f(1.0));
    c = mix(c, milky, frosted);
  }

  // 棱边折射到的真实环境色（含逐通道色散），边缘光只从这里取色，不另加白线
  let edgeRaw = c;
  // 保住中间文字对比，再叠玻璃底色；饱和度略提，让透出的背后色彩更像玻璃
  // 暗色保持原 calm 上限（不回归既有暗色观感）；亮色由下面的亮度下限单独保底
  let held = calm(c, 0.085 + 0.06 * frosted * lightMode);
  c = mix(c, held, smoothstep(4.0, 28.0, depth) * (0.92 - 0.42 * liquid + 0.06 * frosted));
  let gw = dot(c, LUMA);
  c = mix(vec3f(gw), c, 1.16);
  c = mix(c, uniforms.tint.rgb, uniforms.tint.a * (1.0 - 0.72 * liquid));
  // 亮色表面亮度保底：按 hybrid / liquid / frosted 分档托住最低亮度，
  // 避免通透档在暗底图上被压成深色导致深墨文字不可读；只抬到下限，不铺成白卡。
  if (lightMode > 0.001) {
    let floorL = mix(0.44, 0.43, liquid) + 0.04 * frosted;
    let curL = luminance(c);
    if (curL < floorL) {
      let k = clamp(1.0 - sqrt(max(curL, 0.0001) / max(floorL, 0.0001)), 0.0, 1.0);
      let lift = mix(uniforms.tint.rgb, vec3f(0.94, 0.97, 1.0), 0.5);
      c = mix(c, lift, k * lightMode);
    }
  }

  // 体积受光：顶部与左上角冷色天光 + 斜向柔光带（亮色外观减弱叠加）
  let topness = clamp((0.0 - p.y) / uniforms.half.y, 0.0, 1.0);
  c += vec3f(0.74, 0.88, 1.0) * 0.08 * topness * topness * lightDim;
  let reachCorner = max(2400.0, 0.22 * dot(uniforms.half, uniforms.half));
  let corner = p - vec2f(-uniforms.half.x * 0.55, -uniforms.half.y * 0.7);
  c += vec3f(0.80, 0.90, 1.0) * 0.07 * exp(-dot(corner, corner) / reachCorner) * lightDim;
  let diag = (p.x * 0.55 + p.y * 0.83) / max(uniforms.half.x * 0.55 + uniforms.half.y * 0.83, 1.0);
  c += vec3f(0.90, 0.95, 1.0) * 0.045 * smoothstep(0.10, -0.85, diag) * mix(1.0, 0.5, lightMode);
  // 底部内暗，给出厚度与体积
  c *= 1.0 - 0.10 * smoothstep(0.35, 1.0, p.y / max(uniforms.half.y, 1.0));

  // 指针跟随高光（玻璃表面的柔光斑 + 亮核）
  c += vec3f(1.0, 0.99, 0.97) * touchN * (0.08 + 0.20 * uniforms.bulge);
  let t3 = touchN * touchN * touchN;
  c += vec3f(1.0) * t3 * 0.14;

  // 暗色表面亮度上限（含受光后）：亮底图（雪峰等）上白字/标签仍需 AA；
  // 暗底图下多数像素低于上限，既有暗色观感基本不变。开关白色旋钮用 bright=1 跳过。
  if (lightMode < 0.001 && uniforms.bright < 0.001) {
    let ceilL = 0.10;
    let curL2 = luminance(c);
    if (curL2 > ceilL) {
      let k = clamp(1.0 - sqrt(ceilL / max(curL2, 0.0001)), 0.0, 1.0);
      let dark = vec3f(0.03, 0.05, 0.09);
      c = mix(c, dark, k);
    }
  }

  // ── 边缘光学：玻璃的光 = 环境折射色 + 色散棱线，不做纯白描边 ──
  // 只在棱边带内计算（带外这些项都为 0）：省掉内部像素的全部 exp / smoothstep。
  if (depth < max(bezel * 1.3, 28.0)) {
  let rimSoft = smoothstep(bezel * 1.3, 0.0, depth);
  let rimHair = smoothstep(3.2, 0.0, depth);
  let rimCore = smoothstep(1.6, 0.0, depth);
  let facing = dot(n, L);
  let face = max(facing, 0.0);
  let back = max(dot(n, FILL_LIGHT), 0.0);
  let env = clamp(edgeRaw, vec3f(0.0), vec3f(1.6));
  let envLum = dot(env, LUMA);
  let envMax = max(max(env.r, env.g), env.b);
  let hue = env / max(envMax, 0.0001);
  let envLit = smoothstep(0.03, 0.55, envLum);
  // 受光弧：跟随指针时，指针一侧更亮（≈2.8×），背面只回应（0.6×）
  let litArc = min(face * face * face * mix(1.0, select(0.6, 2.8, facing > 0.0), follow), 1.8);
  // 光线沿边从左上向右下衰减，避免整圈一样亮；跟随后由 facing 选边
  let fixedSide = 0.62 + 0.38 * (1.0 - smoothstep(-uniforms.half.x * 0.25, uniforms.half.x * 0.9, p.x));
  let sideFall = mix(fixedSide, 1.0, follow);
  let rimDim = 1.0 - 0.30 * frosted;
  // 1) 内缘体积光：折射来的环境色在棱边聚拢提亮（饱和后保留底图冷暖）
  var glow = vec3f(1.0) - exp(-env * (1.2 + 1.8 * litArc));
  let glowL = dot(glow, LUMA);
  glow = clamp(mix(vec3f(glowL), glow, 1.35), vec3f(0.0), vec3f(1.0));
  c = mix(c, max(c, glow), rimSoft * rimSoft * (0.10 + 0.46 * face * face) * (0.40 + 0.60 * envLit));
  // 2) 色散棱线：同一条内缘高光在 R/G/B 上沿法线错开 ~1.5px，自然分出冷暖色边
  let prism = vec3f(rimLine(depth + 1.5), rimLine(depth), rimLine(depth - 1.5));
  let glassTint = mix(hue, vec3f(1.0), 0.18) * (0.35 + 0.65 * envLit);
  c += prism * glassTint * (0.05 + 1.05 * litArc * sideFall) * rimDim;
  // 受光最强处一点窄亮核
  let f2 = face * face;
  c += mix(glassTint, vec3f(1.0), 0.22) * (f2 * f2 * f2 * f2 * f2) * sideFall * exp(-depth / 1.5) * 0.50 * rimDim;
  // 3) 背光侧：底图色沿暗边回升成细细一线 + 细暗边给厚度
  c += hue * back * back * rimHair * 0.16 * (0.25 + 0.75 * envLit);
  c *= 1.0 - 0.22 * back * rimHair * (1.0 - 0.35 * face);
  // 4) 外沿极细的菲涅尔冷反光：暗底也有轮廓，不再是整圈白线
  c += vec3f(0.58, 0.72, 0.96) * rimCore * (0.04 + 0.13 * face) * sideFall * (0.45 + 0.55 * envLit);
  }

  // 暗色：棱边柔光在内容区（depth>8）也不得把背景抬过亮度上限，
  // 只保留最外 8px 的亮核/色散棱线；否则卡片内边距/面板里的白字会落到亮灰上不可读。
  if (lightMode < 0.001 && uniforms.bright < 0.001 && depth > 8.0) {
    let ceilL2 = 0.10;
    let curL3 = luminance(c);
    if (curL3 > ceilL2) {
      let k3 = clamp(1.0 - sqrt(ceilL2 / max(curL3, 0.0001)), 0.0, 1.0);
      c = mix(c, vec3f(0.03, 0.05, 0.09), k3);
    }
  }

  let body = clamp(c, vec3f(0.0), vec3f(1.0));
  // 形状内部的像素不画投影（原来也只有混入 body）：直接返回，省掉一次 SDF 与两次 exp
  if (inside >= 1.0) {
    return vec4f(body, 1.0);
  }

  // 外部柔和投影（浮动感），不做外发光描边
  let out0 = max(d, 0.0);
  let s1 = 0.34 * exp(-max(sdf2(p - vec2f(0.0, 12.0), box, rr), 0.0) / 14.0);
  let s2 = 0.16 * exp(-out0 / 2.2);
  let fade = 1.0 - smoothstep(18.0, 44.0, out0);
  let shadow = clamp((s1 + s2) * fade * mix(1.0, 1.35, lightMode), 0.0, mix(0.68, 0.78, lightMode));
  let mixed = mix(vec4f(0.0, 0.0, 0.0, shadow), vec4f(body, 1.0), inside);
  if (mixed.a <= 0.0005) {
    return vec4f(0.0);
  }
  return vec4f(mixed.rgb / mixed.a, mixed.a);
}
`;

export type GlassSurfaceProps = {
  children?: JSX.Element;
  variant?: GlassVariant;
  radius?: number;
  tint?: string;
  /** 覆盖全页表面：hybrid 混合 / liquid 通透 / frosted 磨砂 */
  surface?: GlassMode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** 默认卡片 0.8、浮层 1；越小越省像素 */
  renderScale?: number;
  /** 是否启用指针追随高光 */
  sheen?: boolean;
  /** 悬停时像液滴一样鼓胀回弹（宽高用不同弹簧，先宽后高错开） */
  swell?: boolean;
  /** 按下时鼓胀（配合 swell 的按钮 / 按钮组） */
  pressable?: boolean;
  /** 暗色下允许高亮 tint 跳过表面亮度上限（用于开关白色旋钮等发光件） */
  allowBright?: boolean;
};

/// 任意尺寸的液态玻璃容器：按布局尺寸更新 half/radius，内容画在材质之上。
/// 无 shader 平台回退为静态毛玻璃；reduceMotion 下材质静态。
export function GlassSurface(props: GlassSurfaceProps) {
  const size = signal({ w: 0, h: 0 });
  // props 在 JSX / 事件中按需读取，保证 variant / radius / tint 等响应式更新
  const variantNow = (): GlassVariant => props.variant ?? "card";
  const radiusNow = (): number => props.radius ?? 24;
  const tintNow = (): string => props.tint ?? glassTint(variantNow());
  const renderScaleNow = (): number => props.renderScale ?? (variantNow() === "card" ? 0.8 : 0.85);
  const sx = createAnimatedValue(0);
  const sy = createAnimatedValue(0);
  const sheen = createAnimatedValue(0);
  const press = createAnimatedValue(0);
  const growX = createAnimatedValue(1);
  const growY = createAnimatedValue(1);
  let over = false;
  let tx = 0;
  let ty = 0;
  // NSH：给柔和的跟随动效声明最高帧率 60Hz，ProMotion 屏上不必每帧都重绘 shader；动画时长与曲线不变
  const soft = { stiffness: 160, damping: 22, frameRate: 60 };
  const follow = { stiffness: 240, damping: 28, frameRate: 60 };
  // 参考 kit 的悬停鼓胀弹簧：宽快、高慢，阻尼不同 → 像液滴一样晃一下（omega 17/12, zeta .42/.34）
  const hoverX = { stiffness: 289, damping: 14.3, frameRate: 60 };
  const hoverY = { stiffness: 144, damping: 8.2, frameRate: 60 };
  // 参考 kit 的按压弹簧（omega 16, zeta .6）：反馈要跟手，保持屏幕最高帧率
  const pressSpring = { stiffness: 256, damping: 19.2 };
  const still = () => reduceMotion();
  return (
    <If
      when={shadersAvailable()}
      else={
        <View
          testID={props.testID}
          style={[
            {
              borderRadius: radiusNow(),
              overflow: "hidden",
              backgroundColor: glassFallbackBg(),
              backdropFilter: "blur(20px)",
              borderWidth: 1,
              borderColor: glassHair(),
              boxShadow: "0 12px 34px " + glassShadowCard(),
            },
            props.style ?? {},
          ]}
        >
          {props.children}
        </View>
      }
    >
      <Shader
        testID={props.testID}
        source={GLASS}
        renderScale={renderScaleNow()}
        uniforms={{
          press,
          bulge: sheen,
          touch: [sx, sy],
          half: [size().w / 2, size().h / 2],
          radius: radiusNow(),
          tint: tintNow(),
          light: [sx, sy],
          surface: surfaceNum(props.surface),
          appearance: colorScheme() === "light" ? 1 : 0,
          bright: props.allowBright === true ? 1 : 0,
        }}
        onLayout={(e: { bounds: { size: { width: number; height: number } } }) => {
          const w = e.bounds.size.width;
          const h = e.bounds.size.height;
          if (Math.abs(w - size().w) > 0.5 || Math.abs(h - size().h) > 0.5) size.set({ w, h });
        }}
        onMouseMove={(e: { position: { x: number; y: number } }) => {
          if (still()) return;
          const sheenOn = props.sheen !== false;
          if (sheenOn) {
            const nx = e.position.x - size().w / 2;
            const ny = e.position.y - size().h / 2;
            // 小于 0.75pt 的抖动不重开弹簧，避免指针停留时每帧重绘
            if (Math.abs(nx - tx) > 0.75 || Math.abs(ny - ty) > 0.75) {
              tx = nx;
              ty = ny;
              sx.spring(nx, follow);
              sy.spring(ny, follow);
            }
          }
          if (!over) {
            over = true;
            if (sheenOn) sheen.spring(0.85, soft);
            if (props.swell) {
              growX.spring(1.03, hoverX);
              growY.spring(1.02, hoverY);
            }
          }
        }}
        onMouseLeave={() => {
          if (still()) return;
          over = false;
          const sheenOn = props.sheen !== false;
          if (sheenOn) {
            sheen.spring(0, soft);
            sx.spring(0, follow);
            sy.spring(0, follow);
            tx = 0;
            ty = 0;
          }
          if (props.swell) {
            growX.spring(1, hoverX);
            growY.spring(1, hoverY);
          }
        }}
        onPressDown={() => {
          if (props.pressable === true && !still()) press.spring(1, pressSpring);
        }}
        onPressUp={() => {
          if (props.pressable === true && !still()) press.spring(0, pressSpring);
        }}
        style={[
          {
            borderRadius: radiusNow(),
            overflow: "hidden",
            boxShadow: "0 12px 34px " + glassShadowCard(),
          },
          // 只有需要鼓胀的玻璃才绑定变换（其余卡片不建合成层）
          props.swell ? { transform: [{ scaleX: growX }, { scaleY: growY }] } : {},
          props.style ?? {},
        ]}
      >
        {props.children}
      </Shader>
    </If>
  );
}
