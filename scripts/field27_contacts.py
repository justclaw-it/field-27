#!/usr/bin/env python3
"""Field-27 support contacts (Two7 Design). Run after field27_rebrand.py; safe to re-run.

- Owners and admins: "Report a problem" and the error screen email mike@two7.design (was a GitHub issue).
- Clients (Client Hub footer): help@, login@ and info@two7.design, beside the business's own contact.
Usage: python3 scripts/field27_contacts.py <repo-root>
"""
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()

# The problem-report test, rewritten for email (kept in brand/field27).
(ROOT / "apps/web/test/problemReport.test.ts").write_text((ROOT / "brand/field27/problemReport.test.ts").read_text("utf-8"), "utf-8")


def patch(rel: str, old: str, new: str) -> None:
    f = ROOT / rel
    t = f.read_text("utf-8")
    if new in t:
        print("already:", rel)
        return
    if t.count(old) != 1:
        raise SystemExit(f"{rel}: expected one match, found {t.count(old)}")
    f.write_text(t.replace(old, new), "utf-8")
    print("patched:", rel)


patch(
    "apps/web/src/lib/problemReport.ts",
    "  return `${ISSUES}?${new URLSearchParams(params)}`;\n}",
    """  // Field-27: problem reports go to Two7 Design support by email, not to a public GitHub issue.
  const subject = params.title ?? "Field-27 problem report";
  const body = [
    params.what ?? "What happened:\\n",
    params.version && `Version: ${params.version}`,
    params.device && `Device: ${params.device}`,
    params.logs && `\\n${params.logs}`,
  ].filter(Boolean).join("\\n");
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}""",
)
patch(
    "apps/web/src/lib/problemReport.ts",
    'const ISSUES = "https://github.com/jviars/crewtavo/issues/new";',
    '/** Two7 Design support for business owners and admins. */\nexport const SUPPORT_EMAIL = "mike@two7.design";',
)
patch(
    "apps/web/src/components/shell/Help.tsx",
    't("Public on GitHub, with no promise of a reply. Leave out client details.")',
    't("Emails Two7 Design support at mike@two7.design. Leave out client details.")',
)
patch(
    "apps/web/src/components/shell/RouteError.tsx",
    '{t("Report on GitHub")}',
    '{t("Email Two7 Design support")}',
)
patch(
    "apps/web/src/features/hub/HubPage.tsx",
    '              <span className="hub-powered">Powered by <BrandMark size={13} /> <strong>Field-27</strong></span>\n            </footer>',
    '              <span>Need help? <a href="mailto:help@two7.design">help@two7.design</a> · Trouble signing in? <a href="mailto:login@two7.design">login@two7.design</a> · <a href="mailto:info@two7.design">info@two7.design</a></span>\n'
    '              <span className="hub-powered">Powered by <BrandMark size={13} /> <strong>Field-27</strong> from <a href="https://two7.design" target="_blank" rel="noopener noreferrer">two7.design</a></span>\n            </footer>',
)

# The i18n check lets brand names stand untranslated; "Field-27" has a digit and a hyphen, so take it out first.
patch(
    "scripts/i18n.mjs",
    "const readable = (text) => {\n  const s = text.trim();",
    "const readable = (text) => {\n  const s = text.replaceAll(\"Field-27\", \"\").trim();",
)
patch(
    "scripts/i18n.mjs",
    "const reads = /[A-Za-z]{2,}/.test(text) && !SAME_EVERYWHERE.has(text.replace(/[^A-Za-z-]/g, \"\"))",
    "const reads = /[A-Za-z]{2,}/.test(text.replaceAll(\"Field-27\", \"\")) && !SAME_EVERYWHERE.has(text.replace(/[^A-Za-z-]/g, \"\"))",
)

# Spanish catalog: the two support lines.
patch(
    "packages/core/src/i18n/es/common.ts",
    '  "Public on GitHub, with no promise of a reply. Leave out client details.": "Es público en GitHub y no se promete respuesta. No pongas datos de clientes.",',
    '  "Emails Two7 Design support at mike@two7.design. Leave out client details.": "Envía un correo al soporte de Two7 Design en mike@two7.design. No pongas datos de clientes.",',
)
patch(
    "packages/core/src/i18n/es/common.ts",
    '  "Report on GitHub": "Reportarlo en GitHub",',
    '  "Email Two7 Design support": "Escribir al soporte de Two7 Design",',
)
