#!/usr/bin/env python3
"""按 WCAG 2.1 计算 nsh-glass 关键文字/控件/焦点/危险色配对的对比度。

输入：preview/theme.json 与 theme.tokens.json（两者必须一致，否则脚本报错）。
说明：真实玻璃叠在底图上，最终像素由 WGSL 决定；这里做 token 级保守估算：
用 preview/theme.json 的 background 作为页面基底，按 alpha 逐层合成
tint/popup/fallback/button 等半透明底色，再计算前景文字对比度。
任何一项低于阈值都在报告中标为 fail，并以退出码 1 结束。

用法：python3 scripts/verify-contrast.py [--out-prefix docs/verification/contrast-<ts>]
"""
import argparse
import datetime
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def parse_color(value: str):
    v = value.strip()
    m = re.fullmatch(r"#([0-9a-fA-F]{3,8})", v)
    if m:
        h = m.group(1)
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return (r, g, b, a)
    m = re.fullmatch(r"rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?\s*\)", v)
    if m:
        r, g, b = float(m.group(1)), float(m.group(2)), float(m.group(3))
        a = float(m.group(4)) if m.group(4) is not None else 1.0
        return (r, g, b, a)
    raise ValueError(f"无法解析颜色：{value!r}")


def blend(fg, bg):
    r, g, b, a = fg
    br, bgc, bb = bg[0], bg[1], bg[2]
    return (r * a + br * (1 - a), g * a + bgc * (1 - a), b * a + bb * (1 - a), 1.0)


def over(base_rgb, *layers):
    cur = (base_rgb[0], base_rgb[1], base_rgb[2], 1.0)
    for layer in layers:
        cur = blend(layer, cur)
    return (cur[0], cur[1], cur[2])


def luminance(rgb):
    def lin(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb[0], rgb[1], rgb[2]
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def contrast(fg_rgba, bg_rgb):
    """前景可为半透明：合成到背景上再算。背景必须不透明。"""
    fg = blend(fg_rgba, (bg_rgb[0], bg_rgb[1], bg_rgb[2], 1.0)) if fg_rgba[3] < 1 else fg_rgba
    l1, l2 = luminance(fg), luminance(bg_rgb)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def _rgb(v):
    return (v[0], v[1], v[2])


def _mix(a, b, t):
    return (a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t)


def _shader_luminance(c):
    """与 WGSL 的 luminance(c) = dot(c*c, LUMA) 一致（0..1）。"""
    return 0.2126 * c[0] * c[0] + 0.7152 * c[1] * c[1] + 0.0722 * c[2] * c[2]


def _smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def shader_surface_bg(t, mode, surface, backdrop, tint_key, allow_bright=False):
    """按 src/surface.tsx 的 GLASS 内部光学公式近似合成真实玻璃表面颜色。

    取最大深度（depth>=28）的稳定内部结果：calm/held、饱和度、tint、亮色亮度保底、
    暗色亮度上限；暗色再叠加顶部/左上最亮处约 0.095 的受光增量作为最坏估计。
    这是保守的 token 级估计，仍不能替代截图逐像素采样；它与 shader 同步更新。
    """
    liquid = 1.0 if surface == "liquid" else 0.0
    frosted = 1.0 if surface == "frosted" else 0.0
    light_mode = 1.0 if mode == "light" else 0.0
    c = _rgb(backdrop)
    if frosted > 0.001:
        l = _shader_luminance(c)
        tone = max(0.0, min(1.0, 0.1176 + l * (0.83 - 0.405 * l)))
        milky = tuple(max(0.0, min(1.0, tone + (c[i] - l) * 1.3)) for i in range(3))
        c = _mix(c, milky, frosted)
    most = 0.085 + 0.06 * frosted * light_mode
    cur_l = _shader_luminance(c)
    k_calm = min(1.0, (most / max(cur_l, 0.0003)) ** 0.5)
    held = (c[0] * k_calm, c[1] * k_calm, c[2] * k_calm)
    factor = _smoothstep(4.0, 28.0, 20.0) * (0.92 - 0.42 * liquid + 0.06 * frosted)
    c = _mix(c, held, factor)
    gw = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    c = _mix((gw, gw, gw), c, 1.16)
    tint_raw = parse_color(t[tint_key])
    tint = ((tint_raw[0] / 255.0, tint_raw[1] / 255.0, tint_raw[2] / 255.0), tint_raw[3])
    c = _mix(c, tint[0], tint[1] * (1.0 - 0.72 * liquid))
    if light_mode > 0.001:
        floor_l = (0.44 * (1.0 - liquid) + 0.43 * liquid) + 0.04 * frosted
        cur_l = _shader_luminance(c)
        if cur_l < floor_l:
            k = max(0.0, min(1.0, 1.0 - (cur_l / max(floor_l, 0.0001)) ** 0.5))
            lift = _mix(tint[0], (0.94, 0.97, 1.0), 0.5)
            c = _mix(c, lift, k)
    elif not allow_bright:
        # 暗色最大受光增量（顶部 + 左上 + 斜向带），作为最坏可读性估计；随后再套亮度上限
        c = tuple(min(1.0, c[i] + 0.095) for i in range(3))
        ceil_l = 0.10
        cur_l = _shader_luminance(c)
        if cur_l > ceil_l:
            k = max(0.0, min(1.0, 1.0 - (ceil_l / max(cur_l, 0.0001)) ** 0.5))
            c = _mix(c, (0.03, 0.05, 0.09), k)
    return (c[0] * 255.0, c[1] * 255.0, c[2] * 255.0)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-prefix", default=None)
    args = ap.parse_args()
    ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    prefix = pathlib.Path(args.out_prefix) if args.out_prefix else ROOT / "docs" / "verification" / f"contrast-{ts}"
    if not prefix.is_absolute():
        prefix = ROOT / prefix
    prefix.parent.mkdir(parents=True, exist_ok=True)

    theme = json.loads((ROOT / "preview" / "theme.json").read_text())["cssVars"]
    tokens = json.loads((ROOT / "theme.tokens.json").read_text())["cssVars"]
    errors = []
    for mode in ("light", "dark"):
        for k, v in tokens[mode].items():
            if theme[mode].get(k) != v:
                errors.append(f"theme.tokens.json 与 preview/theme.json 的 {mode}.{k} 不一致")
    if errors:
        for e in errors:
            print("ERROR:", e, file=sys.stderr)
        return 1

    # 每个 mode 下的配对：fg token, bg 复合链（从页面 background 起逐层叠加），阈值，类别
    PAIRS = [
        # 正文/标题
        ("glass-text on popup", "glass-text", ["glass-popup"], 4.5, "正文（浮层）"),
        ("glass-text on fallback", "glass-text", ["glass-fallback-bg"], 4.5, "正文（无 shader 降级）"),
        ("glass-text on sheet", "glass-text", ["glass-sheet"], 4.5, "正文（Sheet）"),
        ("glass-text on toast", "glass-text", ["glass-toast"], 4.5, "正文（Toast）"),
        ("glass-text on card tint", "glass-text", ["glass-tint-card"], 4.5, "正文（玻璃卡片近似）"),
        ("glass-text on tabs lens", "glass-text", ["glass-tint-tabs", "glass-tint-lens"], 4.5, "正文（分段选中片）"),
        # 次级/弱化文字
        ("glass-text-sub on popup", "glass-text-sub", ["glass-popup"], 4.5, "次级说明（浮层）"),
        ("glass-text-sub on card tint", "glass-text-sub", ["glass-tint-card"], 4.5, "次级说明（卡片）"),
        ("glass-text-sub on tabs lens", "glass-text-sub", ["glass-tint-tabs", "glass-tint-lens"], 4.5, "次级说明（分段未选中）"),
        ("glass-text-faint on popup", "glass-text-faint", ["glass-popup"], 4.5, "弱化标签（浮层）"),
        ("glass-text-faint on card tint", "glass-text-faint", ["glass-tint-card"], 4.5, "弱化标签（卡片）"),
        ("glass-text-faint on fallback", "glass-text-faint", ["glass-fallback-bg"], 4.5, "弱化标签（降级）"),
        # 玻璃按钮
        ("glass-button-text on primary button", "glass-button-text", ["glass-tint-card", "glass-tint-button"], 4.5, "主按钮文字"),
        ("glass-button-text-ghost on ghost button", "glass-button-text-ghost", ["glass-tint-card", "glass-tint-button-ghost"], 4.5, "次要按钮文字"),
        # 强调
        ("glass-accent-ink on glass-accent", "glass-accent-ink", ["glass-tint-card", "glass-accent"], 4.5, "强调填充上的文字"),
        ("glass-accent on glass-tint-card", "glass-accent", ["glass-tint-card"], 3.0, "强调色图形/UI"),
        # 危险色
        ("glass-danger on popup", "glass-danger", ["glass-popup"], 4.5, "危险文字（浮层）"),
        ("glass-danger on fallback", "glass-danger", ["glass-fallback-bg"], 4.5, "危险文字（降级）"),
        ("glass-danger on card tint", "glass-danger", ["glass-tint-card"], 4.5, "危险文字（卡片）"),
        # 焦点/控件 UI
        ("glass-focus-ring on popup", "glass-focus-ring", ["glass-popup"], 3.0, "焦点环（浮层）"),
        ("glass-focus-ring on card tint", "glass-focus-ring", ["glass-tint-card"], 3.0, "焦点环（卡片）"),
        ("glass-focus-ring on fallback", "glass-focus-ring", ["glass-fallback-bg"], 3.0, "焦点环（降级）"),
        ("glass-switch-on vs card tint", "glass-switch-on", ["glass-tint-card"], 3.0, "开关轨道（开）"),
        ("glass-knob on glass-switch-on", "glass-knob", ["glass-tint-card", "glass-switch-on"], 3.0, "开关旋钮（开）"),
        ("glass-switch-off vs card tint", "glass-switch-off", ["glass-tint-card"], 3.0, "开关轨道（关）"),
        ("glass-knob on glass-switch-off", "glass-knob", ["glass-tint-card", "glass-switch-off"], 3.0, "开关旋钮（关）"),
        # 芯片/完成态
        ("glass-text on chip done", "glass-text", ["glass-tint-card", "glass-chip-done"], 4.5, "完成态芯片文字"),
    ]

    results = []
    failures = []
    for mode in ("light", "dark"):
        t = theme[mode]
        base = parse_color(t["background"])[:3]
        for name, fg_key, chain, threshold, category in PAIRS:
            try:
                bg = over(base, *[parse_color(t[k]) for k in chain])
                fg = parse_color(t[fg_key])
            except KeyError as e:
                failures.append({"mode": mode, "pair": name, "error": f"缺少 token {e}"})
                continue
            ratio = contrast(fg, bg)
            ok = ratio >= threshold
            item = {
                "mode": mode,
                "pair": name,
                "category": category,
                "foreground": f"{fg_key} = {t[fg_key]}",
                "background_chain": ["background=" + t["background"]] + [f"{k}={t[k]}" for k in chain],
                "composited_bg": "#%02x%02x%02x" % tuple(int(round(c)) for c in bg),
                "ratio": round(ratio, 2),
                "threshold": threshold,
                "pass": ok,
            }
            results.append(item)
            if not ok:
                failures.append(item)

        # 真实合成表面：三表面 × 最亮/最暗底图 × 正文/标签/强调/危险色
        backdrops = [("亮底图", (0.96, 0.97, 0.98)), ("暗底图", (0.02, 0.03, 0.06))]
        for surface in ("hybrid", "liquid", "frosted"):
            for bd_name, bd in backdrops:
                bg = shader_surface_bg(t, mode, surface, bd, "glass-tint-card")
                bg_hex = "#%02x%02x%02x" % tuple(int(round(v)) for v in bg)
                for fg_key, thr, cat in (
                    ("glass-text", 4.5, "正文（合成表面）"),
                    ("glass-text-sub", 4.5, "次级文字（合成表面）"),
                    ("glass-text-faint", 4.5, "弱化标签（合成表面）"),
                    ("glass-accent", 4.5, "强调文字（合成表面）"),
                    ("glass-danger", 4.5, "危险文字（合成表面）"),
                ):
                    fg = parse_color(t[fg_key])
                    ratio = contrast(fg, bg)
                    ok = ratio >= thr
                    item = {
                        "mode": mode,
                        "pair": f"{fg_key} on {surface} surface × {bd_name}",
                        "category": cat,
                        "foreground": f"{fg_key} = {t[fg_key]}",
                        "background_chain": [f"shader({mode}/{surface}) over {bd_name} rgb{bd} + {t['glass-tint-card']}"],
                        "composited_bg": bg_hex,
                        "ratio": round(ratio, 2),
                        "threshold": thr,
                        "pass": ok,
                    }
                    results.append(item)
                    if not ok:
                        failures.append(item)
                for tone, tint_key, fg_key in (
                    ("primary", "glass-tint-button", "glass-button-text"),
                    ("ghost", "glass-tint-button-ghost", "glass-button-text-ghost"),
                ):
                    bbg = shader_surface_bg(t, mode, surface, bd, tint_key)
                    bbg_hex = "#%02x%02x%02x" % tuple(int(round(v)) for v in bbg)
                    fg = parse_color(t[fg_key])
                    ratio = contrast(fg, bbg)
                    ok = ratio >= 4.5
                    item = {
                        "mode": mode,
                        "pair": f"{fg_key} on {tone} button × {surface} × {bd_name}",
                        "category": f"{'主' if tone == 'primary' else '幽灵'}按钮文字（合成表面）",
                        "foreground": f"{fg_key} = {t[fg_key]}",
                        "background_chain": [f"shader({mode}/{surface}) button tint {t[tint_key]} over {bd_name} rgb{bd}"],
                        "composited_bg": bbg_hex,
                        "ratio": round(ratio, 2),
                        "threshold": 4.5,
                        "pass": ok,
                    }
                    results.append(item)
                    if not ok:
                        failures.append(item)

    summary = {
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "command": "python3 scripts/verify-contrast.py",
        "method": "WCAG 2.1 relative luminance；token 级配对按 background + 半透明 token 逐层 alpha 合成；另按 src/surface.tsx 的 GLASS 内部公式（calm/held/tint/亮色亮度保底/暗色亮度上限）在亮/暗底图极值上合成 hybrid/liquid/frosted 表面与按钮，阈值不放宽；仍为估算，真实像素见 CDP 截图与逐像素检查",
        "thresholds": {"normal_text": 4.5, "large_text_or_ui": 3.0},
        "total_pairs": len(results),
        "passed": len(results) - len([f for f in failures if "ratio" in f]),
        "failed": len([f for f in failures if "ratio" in f]),
        "failures": failures,
        "results": results,
        "ok": len(failures) == 0,
    }
    (prefix.with_suffix(".json")).write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")

    lines = [
        "# 对比度检查（WCAG 2.1 近似）",
        "",
        f"- 时间（UTC）：{summary['timestamp']}",
        f"- 命令：`{summary['command']}`",
        f"- 方法：{summary['method']}",
        f"- 配对：{summary['total_pairs']}，通过 {summary['passed']}，未通过 {summary['failed']}",
        "",
        "## 未达 AA",
        "",
        "| 外观 | 配对 | 类别 | 对比度 | 阈值 | 前景 | 合成底色 |",
        "|---|---|---|---|---|---|---|",
    ]
    for f in failures:
        if "ratio" not in f:
            lines.append(f"| - | {f.get('pair')} | error | - | - | - | - |")
            continue
        lines.append(f"| {f['mode']} | {f['pair']} | {f['category']} | {f['ratio']:.2f} | {f['threshold']} | {f['foreground']} | {f['composited_bg']} |")
    if not failures:
        lines.append("| - | 全部通过 | - | - | - | - | - |")
    lines += ["", "## 全部配对", "", "| 外观 | 配对 | 前景 | 合成底色 | 对比度 | 阈值 | 结果 |", "|---|---|---|---|---|---|---|"]
    for r in results:
        lines.append(f"| {r['mode']} | {r['pair']} | {r['foreground'].split(' = ')[0]} | {r['composited_bg']} | {r['ratio']:.2f} | {r['threshold']} | {'PASS' if r['pass'] else 'FAIL'} |")
    (prefix.with_suffix(".md")).write_text("\n".join(lines) + "\n")

    failed_n = summary["failed"] + len([f for f in failures if "ratio" not in f])
    print(f"contrast pairs={summary['total_pairs']} passed={summary['passed']} failed={failed_n}")
    for f in failures:
        if "ratio" in f:
            print(f"FAIL {f['mode']}: {f['pair']} ratio={f['ratio']} < {f['threshold']} ({f['foreground']} on {f['composited_bg']})")
        else:
            print(f"ERROR {f['mode']}: {f.get('pair')} {f.get('error')}")
    try:
        rel = prefix.with_suffix('.json').relative_to(ROOT)
    except ValueError:
        rel = prefix.with_suffix('.json')
    print(f"report -> {rel} / .md")
    return 1 if failed_n else 0


if __name__ == "__main__":
    sys.exit(main())
