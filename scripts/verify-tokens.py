#!/usr/bin/env python3
"""校验 nsh-glass 主题 token 契约，防止三处来源漂移。

检查：
1. src/theme.ts 导出 GLASS_CORE_TOKENS（库组件实际使用 22 项）与 GLASS_EXAMPLE_TOKENS（Gallery/自定义配方 36 项），
   两者无重复、合计 58 项；已删除 3 个死 token（glass-danger-hair / glass-fill-disabled-strong / glass-fill-stronger）；
2. 每个 token 都有对应 glass*() 访问函数，src/ 中的 read() 只引用契约内 token；
   每个 core token 的访问函数确实被库组件源码（surface/controls/index）使用（无死 token）；
3. preview/theme.json 与 theme.tokens.json 的 light/dark 都恰好包含全部 58 项且成对、值逐项相等；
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
DEAD_TOKENS = ["glass-danger-hair", "glass-fill-disabled-strong", "glass-fill-stronger"]


def strip_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"//[^\n]*", "", text)
    return text


def load_tokens(path: pathlib.Path):
    data = json.loads(path.read_text())
    if "cssVars" in data:
        data = data["cssVars"]
    return data.get("light", {}), data.get("dark", {})


def parse_list(theme_src: str, name: str):
    m = re.search(rf"export const {name} = \[(.*?)\] as const;", theme_src, re.S)
    return re.findall(r'"([^"]+)"', m.group(1)) if m else [], bool(m)


def token_fn(name: str) -> str:
    return "glass" + "".join(part.capitalize() for part in name.split("-")[1:])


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
    core, has_core = parse_list(theme_src, "GLASS_CORE_TOKENS")
    example, has_example = parse_list(theme_src, "GLASS_EXAMPLE_TOKENS")
    required = core + example
    if not has_core:
        errors.append("src/theme.ts 中未找到 GLASS_CORE_TOKENS")
    if not has_example:
        errors.append("src/theme.ts 中未找到 GLASS_EXAMPLE_TOKENS")
    if len(core) != 22:
        errors.append(f"GLASS_CORE_TOKENS 应有 22 项，实际 {len(core)}")
    if len(example) != 36:
        errors.append(f"GLASS_EXAMPLE_TOKENS 应有 36 项，实际 {len(example)}")
    if len(set(required)) != len(required):
        dups = sorted({t for t in required if required.count(t) > 1})
        errors.append(f"GLASS_CORE/EXAMPLE_TOKENS 存在重复项: {dups}")
    overlap = sorted(set(core) & set(example))
    if overlap:
        errors.append(f"GLASS_CORE_TOKENS 与 GLASS_EXAMPLE_TOKENS 重叠: {overlap}")
    for dead in DEAD_TOKENS:
        if dead in required:
            errors.append(f"死 token 仍在契约中: {dead}")

    # 每个 token 都有访问函数；read() 只引用契约内 token
    for name in required:
        fn = token_fn(name)
        if not re.search(rf"export const {fn}\s*=\s*\(\)\s*=>\s*read\(\"{re.escape(name)}\"\)", theme_src):
            errors.append(f"缺少 token 访问函数 {fn}() -> {name}")
    read_names = set(re.findall(r'read\("([^"]+)"\)', theme_src))
    extra_reads = sorted(read_names - set(required))
    if extra_reads:
        errors.append(f"read() 引用了契约外 token: {extra_reads}")

    # core token 必须被库组件实际使用（非死 token）
    comp_src = ""
    for rel in ("src/surface.tsx", "src/controls.tsx", "src/index.tsx"):
        comp_src += strip_comments((ROOT / rel).read_text()) + "\n"
    # 组件可用 glassTint(variant) 间接读取 tint token（其访问函数在 theme.ts 内调用）
    theme_rest = re.sub(r'export const \w+\s*=\s*\(\)\s*=>\s*read\("[^"]+"\);', "", strip_comments(theme_src))
    unused_core = []
    for name in core:
        fn = token_fn(name)
        if not re.search(rf"\b{fn}\b", comp_src) and not re.search(rf"\b{fn}\b", theme_rest):
            unused_core.append(name)
    if unused_core:
        errors.append(f"core token 未被库组件源码使用: {unused_core}")

    preview_light, preview_dark = load_tokens(ROOT / "preview" / "theme.json")
    tokens_light, tokens_dark = load_tokens(ROOT / "theme.tokens.json")

    for mode, d in (("light", preview_light), ("dark", preview_dark)):
        missing = [t for t in required if t not in d]
        if missing:
            errors.append(f"preview/theme.json {mode} 缺少契约 token: {missing}")
        extra_glass = sorted(k for k in d if k.startswith("glass-") and k not in required)
        if extra_glass:
            errors.append(f"preview/theme.json {mode} 有契约外 glass-* token: {extra_glass}")
        for dead in DEAD_TOKENS:
            if dead in d:
                errors.append(f"preview/theme.json {mode} 仍含已删除 token: {dead}")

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
            errors.append(f"theme.tokens.json {mode} 缺少契约 token: {missing}")
        extra = sorted(set(td) - set(required))
        if extra:
            errors.append(f"theme.tokens.json {mode} 有契约外额外项: {extra}")
        for dead in DEAD_TOKENS:
            if dead in td:
                errors.append(f"theme.tokens.json {mode} 仍含已删除 token: {dead}")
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
        "contract": {
            "core_count": len(core),
            "example_count": len(example),
            "total_count": len(required),
            "core": core,
            "example": example,
            "removed_dead_tokens": DEAD_TOKENS,
        },
        # 兼容旧字段：total 作为 required_count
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
    print(f"core={len(core)} example={len(example)} total={len(required)} preview_glass={len(glass_l)}/{len(glass_d)} tokens={len(tokens_light)}/{len(tokens_dark)} raw_hex={len(raw_hex)}")
    if errors:
        for e in errors:
            print("ERROR:", e, file=sys.stderr)
        try:
            rel = out_path.relative_to(ROOT)
        except ValueError:
            rel = out_path
        print(f"token check FAILED -> {rel}", file=sys.stderr)
        return 1
    try:
        rel = out_path.relative_to(ROOT)
    except ValueError:
        rel = out_path
    print(f"token check OK -> {rel}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
