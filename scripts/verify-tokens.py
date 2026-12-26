#!/usr/bin/env python3
"""校验 nsh-glass 主题 token 契约，防止三处来源漂移。

检查：
1. src/theme.ts 的 GLASS_REQUIRED_TOKENS 共 61 项、无重复；
2. 必填 token 在 preview/theme.json 与 theme.tokens.json 的 light/dark 中都存在且成对；
3. theme.tokens.json 的值与 preview/theme.json 完全一致；
4. src/ 源码（忽略注释）中没有 raw hex 颜色（颜色必须走 token()）。

用法：python3 scripts/verify-tokens.py [--out docs/verification/tokens-<ts>.json]
退出码：0 通过；1 有错误。
"""
import argparse
import datetime
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def strip_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"//[^\n]*", "", text)
    return text


def load_tokens(path: pathlib.Path):
    data = json.loads(path.read_text())
    if "cssVars" in data:
        data = data["cssVars"]
    return data.get("light", {}), data.get("dark", {})


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_path = pathlib.Path(args.out) if args.out else ROOT / "docs" / "verification" / f"tokens-{ts}.json"
    if not out_path.is_absolute():
        out_path = ROOT / out_path

    errors = []
    warnings = []
    theme_src = (ROOT / "src" / "theme.ts").read_text()
    m = re.search(r"export const GLASS_REQUIRED_TOKENS = \[(.*?)\] as const;", theme_src, re.S)
    required = re.findall(r'"([^"]+)"', m.group(1)) if m else []

    if not m:
        errors.append("src/theme.ts 中未找到 GLASS_REQUIRED_TOKENS")
    if len(required) != 61:
        errors.append(f"GLASS_REQUIRED_TOKENS 应有 61 项，实际 {len(required)}")
    if len(set(required)) != len(required):
        errors.append("GLASS_REQUIRED_TOKENS 存在重复项")

    preview_light, preview_dark = load_tokens(ROOT / "preview" / "theme.json")
    tokens_light, tokens_dark = load_tokens(ROOT / "theme.tokens.json")

    for mode, d in (("light", preview_light), ("dark", preview_dark)):
        missing = [t for t in required if t not in d]
        if missing:
            errors.append(f"preview/theme.json {mode} 缺少必填 token: {missing}")

    glass_l = {k for k in preview_light if k.startswith("glass-")}
    glass_d = {k for k in preview_dark if k.startswith("glass-")}
    only_light = sorted(glass_l - glass_d)
    only_dark = sorted(glass_d - glass_l)
    if only_light:
        errors.append(f"preview/theme.json 只有 light 没有 dark 的 glass token: {only_light}")
    if only_dark:
        errors.append(f"preview/theme.json 只有 dark 没有 light 的 glass token: {only_dark}")

    for mode, pd, td in (("light", preview_light, tokens_light), ("dark", preview_dark, tokens_dark)):
        missing = [t for t in required if t not in td]
        if missing:
            errors.append(f"theme.tokens.json {mode} 缺少必填 token: {missing}")
        extra = sorted(set(td) - set(required))
        if extra:
            errors.append(f"theme.tokens.json {mode} 有未计入 GLASS_REQUIRED_TOKENS 的额外项: {extra}")
        for t in required:
            if t in td and t in pd and td[t] != pd[t]:
                errors.append(f"theme.tokens.json 与 preview/theme.json 的 {mode}.{t} 不一致: {td[t]} != {pd[t]}")

    raw_hex = []
    for path in sorted((ROOT / "src").glob("*")):
        if path.suffix not in (".ts", ".tsx"):
            continue
        code = strip_comments(path.read_text())
        for i, line in enumerate(code.splitlines(), 1):
            for hit in re.finditer(r"#[0-9a-fA-F]{3,8}\b", line):
                raw_hex.append({"file": str(path.relative_to(ROOT)), "line": i, "match": hit.group(0)})
    if raw_hex:
        errors.append(f"src/ 中发现 raw hex 颜色: {raw_hex}")
    if not list((ROOT / "src").glob("*")):
        errors.append("src/ 为空")

    report = {
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "command": "python3 scripts/verify-tokens.py",
        "required_count": len(required),
        "required": required,
        "preview_light_glass_count": len(glass_l),
        "preview_dark_glass_count": len(glass_d),
        "tokens_light_count": len(tokens_light),
        "tokens_dark_count": len(tokens_dark),
        "raw_hex_in_src": raw_hex,
        "warnings": warnings,
        "errors": errors,
        "ok": not errors,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(f"required={len(required)} preview_glass={len(glass_l)}/{len(glass_d)} tokens={len(tokens_light)}/{len(tokens_dark)} raw_hex={len(raw_hex)}")
    if errors:
        for e in errors:
            print("ERROR:", e, file=sys.stderr)
        print(f"token check FAILED -> {out_path}", file=sys.stderr)
        return 1
    print(f"token check OK -> {out_path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
