#!/usr/bin/env python3
"""像素级回归检查：解码 verify-cdp.mjs 产出的 PNG，计算帧差统计并维护基线。

输入：--run 指定某个 docs/verification/cdp-<ts>/（默认取最新）；读取 cdp-report.json 与 PNG。
检查：
  1. 同状态重复截图确定性（determinism-<vp>-a/b.png）；
  2. 亮/暗切换差异度（应有明显差异）；
  3. 三表面差异度（hybrid/liquid/frosted 两两应有可辨差异）；
  4. GlassButton 悬停/按住/松开过程帧差异（裁到按钮区域，证明按压有真实视觉反馈）；
  5. 回归基线：docs/verification/baseline/（缺失或 --update-baseline 时写入）。
仅依赖 Python 标准库（zlib/struct），不依赖 PIL/numpy。
退出码：0 全部通过；1 有检查失败或输入缺失。
"""
import argparse
import datetime
import hashlib
import json
import pathlib
import shutil
import struct
import sys
import zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

# 固定阈值（像素通道差 0-255）
DETERMINISM_MAX = 2          # 同状态两次截图允许的最大通道差
DETERMINISM_BIG_PCT = 0.05   # 通道差 > 8 的像素占比上限（%）
APPEARANCE_MIN_MEAN = 2.0    # 亮/暗整体平均差下限
APPEARANCE_MIN_BIG_PCT = 5.0
SURFACE_MIN_MEAN = 0.15      # 不同表面整体平均差下限
SURFACE_MIN_BIG_PCT = 1.0
PRESS_CROP_PAD = 36
PRESS_MIN_MEAN = 0.5         # 按钮区域（含阴影）悬停→按住平均差下限
PRESS_MIN_BIG_PCT = 3.0
PRESS_RELEASE_MEAN = 0.3     # 松开 ~35ms 后仍处于回弹过程的最低变化（相对悬停）
PRESS_RELEASE_BIG_PCT = 1.0
BASELINE_MAX_MEAN = 1.0      # 与基线比对的平均差上限
BASELINE_MAX_BIG_PCT = 0.5
BASELINE_FILES = [
    "light-hybrid-1280x900.png", "dark-hybrid-1280x900.png",
    "light-liquid-1280x900.png", "dark-liquid-1280x900.png",
    "light-frosted-1280x900.png", "dark-frosted-1280x900.png",
    "light-hybrid-390x844.png", "dark-hybrid-390x844.png",
]


def read_png(path):
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"不是 PNG：{path}")
    pos = 8
    idat = []
    w = h = bpp = None
    while pos < len(data):
        length, ctype = struct.unpack(">I4s", data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            w, h, bitdepth, ctype_num, comp, filt, interlace = struct.unpack(">IIBBBBB", chunk)
            if bitdepth != 8 or ctype_num not in (2, 6) or interlace != 0:
                raise ValueError(f"不支持的 PNG 格式（bd={bitdepth}, ct={ctype_num}, interlace={interlace}）：{path}")
            bpp = 3 if ctype_num == 2 else 4
        elif ctype == b"IDAT":
            idat.append(chunk)
        elif ctype == b"IEND":
            break
    raw = zlib.decompress(b"".join(idat))
    stride = w * bpp
    out = bytearray(h * stride)
    prev = bytearray(stride)
    for y in range(h):
        base = y * (stride + 1)
        ft = raw[base]
        row = bytearray(raw[base + 1:base + 1 + stride])
        if ft == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 255
        elif ft == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 255
        elif ft == 3:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((a + prev[i]) >> 1)) & 255
        elif ft == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa = p - a if p >= a else a - p
                pb = p - b if p >= b else b - p
                pc = p - c if p >= c else c - p
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 255
        elif ft != 0:
            raise ValueError(f"未知 PNG filter {ft}：{path}")
        out[y * stride:(y + 1) * stride] = row
        prev = row
    return {"w": w, "h": h, "bpp": bpp, "data": bytes(out)}


def diff_stats(a, b, crop=None):
    if a["w"] != b["w"] or a["h"] != b["h"] or a["bpp"] != b["bpp"]:
        raise ValueError("尺寸/格式不一致，不能比较")
    w, h, bpp = a["w"], a["h"], a["bpp"]
    x0, y0, x1, y1 = 0, 0, w, h
    if crop:
        x0 = max(0, int(crop[0]))
        y0 = max(0, int(crop[1]))
        x1 = min(w, int(crop[2]))
        y1 = min(h, int(crop[3]))
    if x1 <= x0 or y1 <= y0:
        raise ValueError("crop 区域为空")
    da, db = a["data"], b["data"]
    total = 0
    maxd = 0
    n_pixels = 0
    gt2 = 0
    gt8 = 0
    for y in range(y0, y1):
        ra = y * w * bpp
        for x in range(x0, x1):
            ia = ra + x * bpp
            d0 = abs(da[ia] - db[ia])
            d1 = abs(da[ia + 1] - db[ia + 1])
            d2 = abs(da[ia + 2] - db[ia + 2])
            m = d0 if d0 >= d1 else d1
            if d2 > m:
                m = d2
            total += d0 + d1 + d2
            if m > maxd:
                maxd = m
            if m > 2:
                gt2 += 1
            if m > 8:
                gt8 += 1
            n_pixels += 1
    return {
        "pixels": n_pixels,
        "crop": [x0, y0, x1, y1],
        "mean_abs": round(total / (n_pixels * 3), 4),
        "max_diff": maxd,
        "pct_gt2": round(gt2 * 100.0 / n_pixels, 3),
        "pct_gt8": round(gt8 * 100.0 / n_pixels, 3),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", default=None, help="CDP 运行目录（默认最新 cdp-*）")
    ap.add_argument("--baseline", default=str(ROOT / "docs" / "verification" / "baseline"))
    ap.add_argument("--update-baseline", action="store_true")
    ap.add_argument("--out-prefix", default=None)
    args = ap.parse_args()
    ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    prefix = pathlib.Path(args.out_prefix) if args.out_prefix else ROOT / "docs" / "verification" / f"pixels-{ts}"
    prefix.parent.mkdir(parents=True, exist_ok=True)

    verification_dir = ROOT / "docs" / "verification"
    if args.run:
        run_dir = pathlib.Path(args.run)
        if not run_dir.is_absolute():
            run_dir = ROOT / run_dir
    else:
        candidates = sorted(p for p in verification_dir.glob("cdp-*") if p.is_dir())
        if not candidates:
            print("ERROR: 找不到 cdp-* 运行目录，请先运行 node scripts/verify-cdp.mjs", file=sys.stderr)
            return 1
        run_dir = candidates[-1]
    report_path = run_dir / "cdp-report.json"
    if not report_path.exists():
        print(f"ERROR: {report_path} 不存在", file=sys.stderr)
        return 1
    cdp = json.loads(report_path.read_text())

    cache = {}

    def img(name):
        if name not in cache:
            p = run_dir / name
            if not p.exists():
                raise FileNotFoundError(f"缺少截图 {p}")
            cache[name] = read_png(p)
        return cache[name]

    checks = []
    results = {}

    def record(key, ok, stats, detail=""):
        checks.append({"name": key, "pass": ok, "detail": detail, "stats": stats})
        results[key] = stats
        print(f"{'PASS' if ok else 'FAIL'} {key} mean={stats.get('mean_abs')} max={stats.get('max_diff')} gt2%={stats.get('pct_gt2')} gt8%={stats.get('pct_gt8')} {detail}")

    errors = []
    sizes = sorted({f"{v['width']}x{v['height']}" for v in cdp.get("viewports", [])})
    # 1. 确定性
    for size in sizes:
        a, b = f"determinism-{size}-a.png", f"determinism-{size}-b.png"
        if not (run_dir / a).exists() or not (run_dir / b).exists():
            errors.append(f"缺少确定性截图 {a}/{b}")
            continue
        st = diff_stats(img(a), img(b))
        ok = st["max_diff"] <= DETERMINISM_MAX and st["pct_gt8"] <= DETERMINISM_BIG_PCT
        record(f"determinism-{size}", ok, st, f"(阈值 max<={DETERMINISM_MAX}, gt8%<={DETERMINISM_BIG_PCT})")

    # 2. 亮/暗差异
    for size in sizes:
        for surface in ("hybrid", "liquid", "frosted"):
            l, d = f"light-{surface}-{size}.png", f"dark-{surface}-{size}.png"
            if not ((run_dir / l).exists() and (run_dir / d).exists()):
                errors.append(f"缺少亮/暗截图 {l}/{d}")
                continue
            st = diff_stats(img(l), img(d))
            ok = st["mean_abs"] >= APPEARANCE_MIN_MEAN and st["pct_gt8"] >= APPEARANCE_MIN_BIG_PCT
            record(f"appearance-light-vs-dark-{surface}-{size}", ok, st, f"(阈值 mean>={APPEARANCE_MIN_MEAN}, gt8%>={APPEARANCE_MIN_BIG_PCT})")

    # 3. 三表面两两差异
    for size in sizes:
        for appearance in ("light", "dark"):
            for a, b in (("hybrid", "liquid"), ("hybrid", "frosted"), ("liquid", "frosted")):
                fa, fb = f"{appearance}-{a}-{size}.png", f"{appearance}-{b}-{size}.png"
                if not ((run_dir / fa).exists() and (run_dir / fb).exists()):
                    continue
                st = diff_stats(img(fa), img(fb))
                ok = st["mean_abs"] >= SURFACE_MIN_MEAN and st["pct_gt8"] >= SURFACE_MIN_BIG_PCT
                record(f"surface-{a}-vs-{b}-{appearance}-{size}", ok, st, f"(阈值 mean>={SURFACE_MIN_MEAN}, gt8%>={SURFACE_MIN_BIG_PCT})")

    # 4. 按住过程帧（裁到按钮区域）
    frames = {f["name"]: f for f in cdp.get("pressFrames", [])}
    if "press-hover.png" in frames and "press-down-2.png" in frames:
        rect = frames["press-hover.png"]["rect"]
        crop = [rect["left"] - PRESS_CROP_PAD, rect["top"] - PRESS_CROP_PAD, rect["left"] + rect["width"] + PRESS_CROP_PAD, rect["top"] + rect["height"] + PRESS_CROP_PAD]
        hover = img("press-hover.png")
        for label, name, expect_change in (
            ("press-down-1", "press-down-1.png", True),
            ("press-down-2", "press-down-2.png", True),
            ("press-release-1", "press-release-1.png", True),
            ("press-release-2", "press-release-2.png", False),
        ):
            if not (run_dir / name).exists():
                errors.append(f"缺少过程帧 {name}")
                continue
            st = diff_stats(hover, img(name), crop)
            if label == "press-down-2":
                ok = st["mean_abs"] >= PRESS_MIN_MEAN and st["pct_gt8"] >= PRESS_MIN_BIG_PCT
                record(f"press-{label}-vs-hover", ok, st, f"(裁切按钮区域；阈值 mean>={PRESS_MIN_MEAN}, gt8%>={PRESS_MIN_BIG_PCT})")
            elif label == "press-release-1":
                ok = st["mean_abs"] >= PRESS_RELEASE_MEAN and st["pct_gt8"] >= PRESS_RELEASE_BIG_PCT
                record(f"press-{label}-vs-hover", ok, st, f"(松开后仍在回弹；阈值 mean>={PRESS_RELEASE_MEAN}, gt8%>={PRESS_RELEASE_BIG_PCT})")
            elif expect_change:
                ok = st["max_diff"] >= 10 and st["pct_gt2"] >= 1.0
                record(f"press-{label}-vs-hover", ok, st, "(早期过程帧；阈值 max>=10 且 gt2%>=1.0)")
            else:
                ok = st["mean_abs"] <= 2.0 and st["pct_gt8"] <= BASELINE_MAX_BIG_PCT
                record(f"press-{label}-settled-back", ok, st, "(松开后 ~385ms 应基本回弹到悬停态；阈值 mean<=2.0 且 gt8%<=0.5)")
    else:
        errors.append("cdp-report.json 缺少 pressFrames 或过程帧缺失")

    # 5. 基线
    baseline_dir = pathlib.Path(args.baseline)
    baseline_meta_path = baseline_dir / "baseline.json"
    baseline_actions = []
    if args.update_baseline or not baseline_meta_path.exists():
        baseline_dir.mkdir(parents=True, exist_ok=True)
        for name in BASELINE_FILES:
            src = run_dir / name
            if src.exists():
                shutil.copy2(src, baseline_dir / name)
                baseline_actions.append({"action": "saved", "file": name})
        meta = {
            "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "source_run": str(run_dir.relative_to(ROOT)),
            "source_url": cdp.get("url"),
            "note": "无头 Chrome + SwiftShader 基线；仅作同环境回归对比，不代表真机 GPU 像素。",
            "files": [f for f in BASELINE_FILES if (baseline_dir / f).exists()],
        }
        baseline_meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
        record("baseline-created", True, {"files": len(meta["files"])}, f"写入 {baseline_dir.relative_to(ROOT)}/baseline.json")
    else:
        for name in BASELINE_FILES:
            base = baseline_dir / name
            cur = run_dir / name
            if not base.exists() or not cur.exists():
                continue
            st = diff_stats(read_png(base), read_png(cur))
            ok = st["mean_abs"] <= BASELINE_MAX_MEAN and st["pct_gt8"] <= BASELINE_MAX_BIG_PCT
            record(f"baseline-{name}", ok, st, f"(阈值 mean<={BASELINE_MAX_MEAN}, gt8%<={BASELINE_MAX_BIG_PCT})")
            if ok and name in BASELINE_FILES:
                baseline_actions.append({"action": "compared", "file": name, "mean_abs": st["mean_abs"]})

    real_failures = [c for c in checks if not c["pass"]]
    summary = {
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "command": "python3 scripts/verify-pixels.py" + (f" --run {run_dir.relative_to(ROOT)}" if run_dir.is_relative_to(ROOT) else ""),
        "run_dir": str(run_dir.relative_to(ROOT)) if run_dir.is_relative_to(ROOT) else str(run_dir),
        "thresholds": {
            "determinism_max_diff": DETERMINISM_MAX, "determinism_gt8_pct_max": DETERMINISM_BIG_PCT,
            "appearance_mean_min": APPEARANCE_MIN_MEAN, "appearance_gt8_pct_min": APPEARANCE_MIN_BIG_PCT,
            "surface_mean_min": SURFACE_MIN_MEAN, "surface_gt8_pct_min": SURFACE_MIN_BIG_PCT,
            "press_mean_min": PRESS_MIN_MEAN, "press_gt8_pct_min": PRESS_MIN_BIG_PCT,
            "press_release_mean_min": PRESS_RELEASE_MEAN, "press_release_gt8_pct_min": PRESS_RELEASE_BIG_PCT,
            "baseline_mean_max": BASELINE_MAX_MEAN, "baseline_gt8_pct_max": BASELINE_MAX_BIG_PCT,
        },
        "baseline_actions": baseline_actions,
        "errors": errors,
        "checks": checks,
        "failed": len(real_failures),
        "ok": not errors and not real_failures,
    }
    prefix.with_suffix(".json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    lines = [
        "# 像素对比记录",
        "",
        f"- 时间（UTC）：{summary['timestamp']}",
        f"- 命令：`{summary['command']}`",
        f"- 输入运行目录：`{summary['run_dir']}`",
        f"- 结论：{'PASS' if summary['ok'] else 'FAIL'}（{len(checks) - len(real_failures)}/{len(checks)} 通过，输入错误 {len(errors)}）",
        "",
        "阈值（通道差 0–255，像素差取 RGB 三通道最大绝对差）：",
        "",
        f"- 确定性：max ≤ {DETERMINISM_MAX}，差 > 8 像素占比 ≤ {DETERMINISM_BIG_PCT}%",
        f"- 亮/暗差异：mean ≥ {APPEARANCE_MIN_MEAN}，差 > 8 占比 ≥ {APPEARANCE_MIN_BIG_PCT}%",
        f"- 三表面差异：mean ≥ {SURFACE_MIN_MEAN}，差 > 8 占比 ≥ {SURFACE_MIN_BIG_PCT}%",
        f"- 按压变化（按钮区域裁切）：按住 mean ≥ {PRESS_MIN_MEAN}，差 > 8 占比 ≥ {PRESS_MIN_BIG_PCT}%；松开回弹中 mean ≥ {PRESS_RELEASE_MEAN}，差 > 8 占比 ≥ {PRESS_RELEASE_BIG_PCT}%",
        f"- 基线回归：mean ≤ {BASELINE_MAX_MEAN}，差 > 8 占比 ≤ {BASELINE_MAX_BIG_PCT}%",
        "",
        "| 检查 | 结果 | mean_abs | max_diff | 像素差>2 (%) | 像素差>8 (%) | 区域像素 | 说明 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for c in checks:
        s = c["stats"]
        lines.append(f"| {c['name']} | {'PASS' if c['pass'] else 'FAIL'} | {s.get('mean_abs', '-')} | {s.get('max_diff', '-')} | {s.get('pct_gt2', '-')} | {s.get('pct_gt8', '-')} | {s.get('pixels', '-')} | {c['detail']} |")
    if errors:
        lines += ["", "## 输入错误", ""] + [f"- {e}" for e in errors]
    lines += ["", "## 说明", "", "- 像素统计由纯 Python PNG 解码计算（8-bit RGB/RGBA，非隔行 PNG）。", "- 基线位于 `docs/verification/baseline/`，用 `--update-baseline` 可显式更新。"]
    prefix.with_suffix(".md").write_text("\n".join(lines) + "\n")

    print(f"pixels checks={len(checks)} failed={len(real_failures)} input_errors={len(errors)}")
    for e in errors:
        print("ERROR:", e, file=sys.stderr)
    try:
        shown = prefix.with_suffix(".json").resolve().relative_to(ROOT)
    except ValueError:
        shown = prefix.with_suffix(".json")
    print(f"report -> {shown} / .md")
    return 0 if summary["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
