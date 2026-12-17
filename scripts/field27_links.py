#!/usr/bin/env python3
"""Point Field-27's links at Two7 Design and its own source. Safe to run more than once.
Usage: python3 scripts/field27_links.py <repo-root>
"""
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()
BRAND = ROOT / "brand/field27"
SOURCE = "https://github.com/justclaw-it/field-27"


def sub(path: str, pattern: str, new: str) -> None:
    f = ROOT / path
    text = f.read_text("utf-8")
    out, n = re.subn(pattern, lambda _: new, text)
    if n:
        f.write_text(out, "utf-8")
    elif new not in text:
        sys.exit(f"not found in {path}: {pattern}")
    print(f"{path}: {n}")


# The app pages' Website line. Setup guides still open Crewtavo's docs, where they are written.
sub("apps/web/src/features/apps/catalog.ts", r'website: "https://crewtavo\.com/[^"]*"', 'website: "https://two7.design/"')
sub("apps/web/test/marketing.test.ts", r'expect\(info\.website\)\.toBe\("https://crewtavo\.com/[^"]*"\)', 'expect(info.website).toBe("https://two7.design/")')
# AGPL section 13: this version's own source.
sub("apps/web/src/features/legal/License.tsx", r'SOURCE_URL = "https://github\.com/jviars/crewtavo"', f'SOURCE_URL = "{SOURCE}"')
sub("apps/api/src/services/external.ts", r"Field-27 \(https://github\.com/jviars/crewtavo\)", f"Field-27 ({SOURCE})")
# Clients who only see the portal can reach the license and source too.
sub(
    "apps/web/src/features/hub/HubPage.tsx",
    r'from <a href="https://two7\.design" target="_blank" rel="noopener noreferrer">two7\.design</a></span>',
    'from <a href="https://two7.design" target="_blank" rel="noopener noreferrer">two7.design</a> · <a href="/license" target="_blank" rel="noopener noreferrer">License and source code</a></span>',
)
for name in ("README.md", "SECURITY.md"):
    shutil.copyfile(BRAND / name, ROOT / name)
# Upstream's own project files: releases, mirroring, sponsorship and contributions.
for name in (".github/FUNDING.yml", ".github/pull_request_template.md", ".github/ISSUE_TEMPLATE", "CONTRIBUTING.md",
             ".github/workflows/release.yml", ".github/workflows/mirror-gitlab.yml", ".github/workflows/close-pull-requests.yml"):
    p = ROOT / name
    if p.is_dir():
        shutil.rmtree(p)
    else:
        p.unlink(missing_ok=True)
