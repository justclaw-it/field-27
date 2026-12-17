#!/usr/bin/env python3
"""Rebrand a Crewtavo checkout as Field-27 (Two7 Design). Re-run after each upstream merge.

- Visible name: the word "Crewtavo" becomes "Field-27" in app, API and package sources and tests,
  except Crewtavo's own Terms, copyright and licence notices, which must keep naming Crewtavo.
- Logo: two7design wordmark and 7 mark (masks that follow the theme's ink colour), and app icons.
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

# Logo component: CSS masks, so the marks take the theme's ink colour like the original SVG did.
brand = ROOT / "apps/web/src/components/shell/BrandMark.tsx"
brand.write_text('''/** The Field-27 mark: the 7 from the two7design logo (public/two7-mark.png, used as a mask). */
const MARK_RATIO = 108 / 144;
const WORD_RATIO = 667 / 156;

function masked(src: string, width: number, height: number, className?: string) {
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        display: "inline-block",
        flex: "none",
        width,
        height,
        background: "var(--brand-ink, #182430)",
        WebkitMask: `url(${src}) center / contain no-repeat`,
        mask: `url(${src}) center / contain no-repeat`,
      }}
    />
  );
}

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return masked("/two7-mark.png", Math.round(size * MARK_RATIO), size, className);
}

/** The two7design wordmark, for the sidebar and sign-in pages. */
export function BrandLockup({ size = 28 }: { size?: number }) {
  const h = Math.round(size * 0.8);
  return (
    <>
      {masked("/two7-wordmark.png", Math.round(h * WORD_RATIO), h)}
      <span className="brand-name" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Field-27</span>
    </>
  );
}
''', "utf-8")
print("BrandMark: rewritten")

pub = ROOT / "apps/web/public"
for name in ["two7-mark.png", "two7-wordmark.png", "favicon-32.png", "apple-touch-icon.png", "icon-192.png",
             "icon-512.png", "icon-maskable-192.png", "icon-maskable-512.png"]:
    shutil.copyfile(ASSETS / name, pub / name)
icon = base64.b64encode((ASSETS / "icon-192.png").read_bytes()).decode()
svg = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 192 192"><image width="192" height="192" href="data:image/png;base64,{icon}"/></svg>'
(pub / "favicon.svg").write_text(svg, "utf-8")
(pub / "crewtavo-mark.svg").write_text(svg, "utf-8")
print("icons: copied")
