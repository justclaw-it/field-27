#!/usr/bin/env python3
"""Point every help link in Field-27 at the help pages the app carries itself (/help/), not at
crewtavo.com/docs. Safe to run more than once, and meant to be run again after upstream is merged:
a link upstream adds to crewtavo.com/docs is rewritten, or this stops and says which one has no page.

Usage: python3 scripts/field27_help.py <repo-root>

The pages themselves (docs/help/**.md), their build (apps/web/help.ts, registered in vite.config.ts) and
the assistant's reader of them (apps/api/src/assistant-tools/help.ts) belong to this branch and are
only checked for here. What this does is the wiring and the links, which upstream keeps writing:
  - Help.tsx: the Ask buttons and the Help menu use this server's own /help/ (from window.location.origin)
  - each app's help address (integrations/registry.ts), one /help/connections/<app> page for every app
  - the other in-app help links (Settings, Setup, Drive, Plans, Usage reports, website analytics)
  - the service worker leaves /help/ to the server, and the server names the Markdown copies' type
Links that are not help (the usage report's address, Railway's setup code, sample data in tests) are left.
"""
import re
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()

# What a page needs to be here. A fresh checkout of upstream doesn't have them: merge this branch first.
for name in ("docs/help/index.md", "docs/help/getting-started/start-here.md", "apps/web/help.ts", "apps/api/src/assistant-tools/help.ts"):
    if not (ROOT / name).exists():
        sys.exit(f"missing {name}: this script is run on the field27 branch, which has the help pages")


def sub(path: str, pattern: str, new: str, flags: int = 0) -> None:
    """Replace pattern in path with new. Finding neither the pattern nor the result is an error."""
    f = ROOT / path
    text = f.read_text("utf-8")
    out, n = re.subn(pattern, lambda _: new, text, count=1, flags=flags)
    if n:
        f.write_text(out, "utf-8")
    elif new not in text:
        sys.exit(f"not found in {path}: {pattern}")
    print(f"{path}: {n}")


# --- Help beside the bell -------------------------------------------------------------------------------
HELP = "apps/web/src/components/shell/Help.tsx"
sub(HELP, r'const DOCS = "https://crewtavo\.com/docs/";',
    "/** This server's help pages, as an assistant on the internet reaches them: from the address this app is open on. */\n"
    "const helpOrigin = () => `${window.location.origin}/help/`;")
sub(HELP, r'  hosting: "hosting/settings",', '  hosting: "hosting/storage",')
sub(HELP, r'export function askUrl\(ai: "claude" \| "chatgpt", page: string \| null, question: string\): string \{\n'
    r'  const docs = page \? `\$\{DOCS\}\$\{page\}\.md` : "https://crewtavo\.com/llms\.txt";',
    'export function askUrl(ai: "claude" | "chatgpt", page: string | null, question: string, base = helpOrigin()): string {\n'
    "  const docs = page ? `${base}${page}.md` : `${base}llms.txt`;")
sub(HELP, r'title=\{page \? t\("Docs for this screen"\) : t\("Field-27 docs"\)\} href=\{`\$\{DOCS\}\$\{page \? `\$\{page\}/` : ""\}`\}',
    'title={page ? t("Help for this screen") : t("Field-27 help")} href={`/help/${page ? `${page}/` : ""}`}')
sub(HELP, r"It reads Field-27's docs to answer\.", "It reads Field-27's help pages to answer.")
sub(HELP, r"(?m)^/\*\* The docs page about this screen",
    "/** Every page the Help button can open, for the test that each is there. */\n"
    'export const HELP_PAGES_LINKED = [...new Set([...Object.values(PAGES), ...Object.values(SETTINGS), "field/subcontractor-guide"])];\n\n'
    "/** The help page about this screen")
ES = "packages/core/src/i18n/es/common.ts"
sub(ES, r'"It reads Field-27\'s docs to answer\. Leave out client names\.": "Lee la documentación de Field-27 para responder\. No pongas nombres de clientes\."',
    '"It reads Field-27\'s help pages to answer. Leave out client names.": "Lee las páginas de ayuda de Field-27 para responder. No pongas nombres de clientes."')
sub(ES, r'"Docs for this screen": "Documentación de esta pantalla"', '"Help for this screen": "Ayuda de esta pantalla"')
sub(ES, r'"Field-27 docs": "Documentación de Field-27"', '"Field-27 help": "Ayuda de Field-27"')

# --- The in-app links to one page --------------------------------------------------------------------------
# (file, constant, the help address it gets). Setup troubleshooting and Railway's costs have no page of their
# own here (Railway and hosting aren't covered): getting help, and the index.
LINKS = [
    ("apps/web/src/features/settings/ApiSettings.tsx", "API_DOCS", "/help/connections/api/"),
    ("apps/web/src/features/settings/ApiSettings.tsx", "WEBHOOK_DOCS", "/help/connections/webhooks/"),
    ("apps/web/src/features/plans/plans.ts", "PLAN_LIMIT_DOCS", "/help/jobs/plans-and-files/#large-files"),
    ("apps/web/src/features/setup/SetupFrame.tsx", "SETUP_HELP", "/help/getting-started/first-sign-in/"),
    ("apps/web/src/features/setup/RailwaySetupPage.tsx", "COSTS_HELP", "/help/"),
    ("apps/web/src/features/apps/AppDetailPage.tsx", "GOOGLE_SIGNIN_GUIDE", "/help/connections/google-calendar/#instant-updates-with-google-sign-in"),
    ("apps/web/src/features/apps/DrivePanel.tsx", "GOOGLE_IMPORT_DOCS", "/help/connections/drive/#import-from-google-drive"),
    ("apps/api/src/services/analytics.ts", "ANALYTICS_DOCS", "/help/connections/website-analytics/"),
    ("packages/core/src/usageReport.ts", "USAGE_REPORTS_DOCS", "/help/hosting/usage-reports/"),
]
for path, name, to in LINKS:
    sub(path, rf'(\b{name} = )"https://crewtavo\.com/[^"]*"', f'{name} = "{to}"')
# The two setup troubleshooting links, in one table.
sub("apps/web/src/features/setup/SetupPage.tsx", r'railway: "https://crewtavo\.com/docs/[^"]*"', 'railway: "/help/support/getting-help/"')
sub("apps/web/src/features/setup/SetupPage.tsx", r'other: "https://crewtavo\.com/docs/[^"]*"', 'other: "/help/support/getting-help/"')
# The comment in the script on a business's website names the help page on this server, which the script is served from.
sub("apps/api/src/services/analytics.ts", r"counts visits without cookies\. \$\{ANALYTICS_DOCS\} \*/",
    "counts visits without cookies. ${new URL(ANALYTICS_DOCS, endpoint).href} */")

# --- Each app's help link (the Apps directory) -----------------------------------------------------------------
# One page for each app in the directory, /help/<page>/. Calendars share one page, as do the AI apps.
APPS = {
    "team_chat": "connections/team-chat",
    "website_analytics": "connections/website-analytics",
    "website_forms": "connections/website-forms",
    "careers": "connections/careers",
    "drive": "connections/drive",
    "marketing": "clients/marketing",
    "paving": "measuring/paving-takeoffs",
    "roofing": "measuring/roofing-estimates",
    "snow": "jobs/snow-plowing-and-salting",
    "inventory": "jobs/inventory",
    "google_business": "connections/google-business-profile",
    "meta": "connections/facebook-and-instagram",
    "google_calendar": "connections/google-calendar",
    "zoho_calendar": "connections/google-calendar",
    "outlook_calendar": "connections/google-calendar",
    "apple_calendar": "connections/google-calendar",
    "ics_calendar": "connections/google-calendar",
    "anthropic": "connections/field-27-ai",
    "chatgpt": "connections/field-27-ai",
    "openrouter": "connections/field-27-ai",
    "ollama": "connections/field-27-ai",
    "open_meteo": "connections/open-meteo",
    "fal": "connections/fal",
    "quickbooks": "connections/quickbooks",
    "zoho_books": "connections/zoho-books",
    "stripe": "connections/stripe",
    "abc_supply": "connections/abc-supply",
    "twilio": "connections/texting-with-twilio",
    "quo": "connections/texting-with-quo",
    "lob": "connections/lob",
    "sveltia": "connections/sveltia-cms",
}
REGISTRY = "apps/api/src/integrations/registry.ts"
registry = (ROOT / REGISTRY).read_text("utf-8")
ids = re.findall(r'^    id: "([a-z_]+)",$', registry, flags=re.M)
if sorted(ids) != sorted(APPS):
    sys.exit(f"{REGISTRY} lists apps this script has no help page for (or the reverse): {sorted(set(ids) ^ set(APPS))}")
for app, page in APPS.items():
    # The app's own block, from its id to its docs line.
    pattern = rf'(    id: "{app}",\n(?:(?!\n  \}},).)*?\n    docs: )"([^"]*)"'
    text = (ROOT / REGISTRY).read_text("utf-8")
    m = re.search(pattern, text, flags=re.S)
    if not m:
        sys.exit(f"{REGISTRY}: no docs line for {app}")
    to = f"/help/{page}/"
    if m.group(2) != to:
        (ROOT / REGISTRY).write_text(text[: m.start()] + m.group(1) + f'"{to}"' + text[m.end():], "utf-8")
        print(f"{REGISTRY}: {app} -> {to}")

# --- The server and the service worker -------------------------------------------------------------------------
sub("apps/web/public/sw.js", r"\(api\|mcp\|\\\.well-known\|storage\|auth\|rest\|f\|hub\|book\|u\|refer\|s\|g\)\(\\/\|\$\)",
    r"(api|mcp|\.well-known|storage|auth|rest|f|hub|book|u|refer|s|g|help)(\/|$)")
sub("apps/api/src/server.ts", r'(?m)^  if \(c\.res\.status !== 200\) return;\n(?!  // The help pages)',
    "  if (c.res.status !== 200) return;\n"
    "  // The help pages' Markdown copies (/help/<section>/<page>.md), for an assistant to read: the static handler has no name for the type.\n"
    '  if (c.req.path.startsWith("/help/") && c.req.path.endsWith(".md")) c.res.headers.set("Content-Type", "text/markdown; charset=utf-8");\n')
sub("apps/web/vite.config.ts", r'(?<!import \{ help \} from "\./help";\n)import \{ licenses \} from "\./licenses";', 'import { help } from "./help";\nimport { licenses } from "./licenses";')
sub("apps/web/vite.config.ts", r"plugins: \[react\(\), licenses\(\), firstStyles\(\)\]", "plugins: [react(), licenses(), help(), firstStyles()]")

# --- What a webhook's receiver sees ----------------------------------------------------------------------------
# The User-Agent keeps its product name (receivers may check it) and points at this version's source, not at crewtavo.com's docs.
WH = "Crewtavo-Webhooks/1 (+https://github.com/justclaw-it/field-27)"
sub("apps/api/src/services/webhooks.ts", r'"Crewtavo-Webhooks/1 \(\+https://crewtavo\.com/[^)]*\)"', f'"{WH}"')
sub("docs/webhooks.md", r"`Crewtavo-Webhooks/1 \(\+https://crewtavo\.com/[^)]*\)`", f"`{WH}`")

# --- Tests that said the old addresses ----------------------------------------------------------------------------
sub("apps/web/test/appsDirectory.test.ts", r'docs: "https://crewtavo\.com/docs/connections/stripe/"', 'docs: "/help/connections/stripe/"')
sub("apps/api/test/usageReports.test.ts", r'docs: "https://crewtavo\.com/docs/hosting/usage-reports/"', 'docs: "/help/hosting/usage-reports/"')

# --- Checks: every address written above is a page, and no help link is left on crewtavo.com ---------------------
pages = {p.relative_to(ROOT / "docs/help").with_suffix("").as_posix() for p in (ROOT / "docs/help").rglob("*.md")}
for page in set(APPS.values()) | {to.split("#")[0].strip("/").removeprefix("help/") for _, _, to in LINKS if to != "/help/"}:
    if page and page not in pages:
        sys.exit(f"docs/help has no page {page}")
left = []
for base in ("apps/web/src", "apps/api/src", "packages/core/src", "apps/web/index.html"):
    for f in ([ROOT / base] if (ROOT / base).is_file() else (ROOT / base).rglob("*")):
        if f.is_file() and f.suffix in {".ts", ".tsx", ".html", ".js", ".json"}:
            for n, line in enumerate(f.read_text("utf-8", errors="ignore").splitlines(), 1):
                if re.search(r"crewtavo\.com/(docs|llms|kb)", line) and not line.lstrip().startswith(("*", "//", "/*")):
                    left.append(f"{f.relative_to(ROOT)}:{n}: {line.strip()[:120]}")
if left:
    sys.exit("still pointing at crewtavo.com's docs:\n" + "\n".join(left))
print("help links: done")
