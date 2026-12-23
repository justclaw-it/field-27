#!/usr/bin/env python3
"""Rebrand a Crewtavo checkout as Field-27 (Two7 Design). Re-run after each upstream merge.

- Visible name: the word "Crewtavo" becomes "Field-27" in app, API and package sources and tests,
  except Crewtavo's own Terms, copyright and licence notices, which must keep naming Crewtavo.
- Logo: the Field27 tile (7 and tick, field27-mark.svg) with the Field27 name, and app icons.
Usage: python3 scripts/field27_rebrand.py <repo-root> <assets-dir>
"""
import base64
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()
ASSETS = Path(sys.argv[2]).resolve()
NAME = "Field-27"

ROOTS = ["apps/web/src", "apps/web/test", "apps/api/src", "apps/api/test", "packages", "apps/web/index.html",
         "apps/web/public/manifest.webmanifest",
         "apps/web/public/sw.js", "scripts/i18n.mjs"]
EXTS = {".ts", ".tsx", ".mts", ".mjs", ".js", ".html", ".webmanifest"}
SKIP_FILES = {
    "apps/web/src/features/legal/License.tsx",       # Crewtavo Terms, copyright, AGPL notices
    "apps/web/src/features/settings/LicenseSettings.tsx",
}
SKIP_DIRS = {"node_modules", "dist", ".git"}
# "Crewtavo" followed by these stays: it names Crewtavo's Terms, which the business agrees to.
# Also "Crewtavo-Signature"-style header names: machine names other systems already check.
KEEP_AFTER = re.compile(r"\s+(Terms|terms)\b| includes Google Maps features and content\.|-[A-Z]")
WORD = re.compile(r"\bCrewtavo\b")


def files():
    for r in ROOTS:
        p = ROOT / r
        if p.is_file():
            yield p
            continue
        for f in p.rglob("*"):
            if f.is_file() and f.suffix in EXTS and not (SKIP_DIRS & set(f.parts)):
                yield f


def swap(text: str) -> str:
    def repl(m: re.Match) -> str:
        return m.group(0) if KEEP_AFTER.match(text, m.end()) else NAME
    return WORD.sub(repl, text)


changed = total = 0
for f in files():
    rel = f.relative_to(ROOT).as_posix()
    if rel in SKIP_FILES:
        continue
    raw = f.read_bytes()
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        continue
    new = swap(text)
    if new != text:
        total += len(WORD.findall(text)) - len(WORD.findall(new))
        f.write_bytes(new.encode("utf-8"))
        changed += 1
print(f"name: {total} mentions in {changed} files")

# Licence notice: mark this as a modified version, as Crewtavo's NOTICE (section 7(c)) requires.
lic = ROOT / "apps/web/src/features/legal/License.tsx"
t = lic.read_text("utf-8")
marker = "Field-27 by Two7 Design is a modified version of Crewtavo"
if marker not in t:
    t = t.replace("Copyright (C) 2026 Joshua Viars.",
                  f"{marker}, not an official Crewtavo release. Copyright (C) 2026 Joshua Viars.", 1)
    lic.write_text(t, "utf-8")
print("licence notice:", marker in lic.read_text("utf-8"))

# Logo component: the tile image plus the name (brand/field27/BrandMark.tsx).
brand = ROOT / "apps/web/src/components/shell/BrandMark.tsx"
shutil.copyfile(ASSETS / "BrandMark.tsx", brand)
print("BrandMark: rewritten")

pub = ROOT / "apps/web/public"
for name in ["field27-mark.svg", "favicon.svg", "favicon-32.png", "apple-touch-icon.png", "icon-192.png",
             "icon-512.png", "icon-maskable-192.png", "icon-maskable-512.png"]:
    shutil.copyfile(ASSETS / name, pub / name)
shutil.copyfile(ASSETS / "favicon.svg", pub / "crewtavo-mark.svg")
print("icons: copied")
