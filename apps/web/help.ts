/**
 * Field-27's own help pages. The source is Markdown in docs/help/<section>/<page>.md (one file a
 * page, a small header with `title:` and `summary:`), and the web build turns it into static files
 * the server hands out like any other part of the built app, with no sign-in:
 *
 *   /help/                     the index, grouped by section
 *   /help/<section>/<page>/    a page as HTML (also at /help/<section>/<page>)
 *   /help/<section>/<page>.md  the same page as plain Markdown, for an AI assistant to read
 *   /help/llms.txt             the list of every page, for the same purpose
 *
 * The screens' Help button (components/shell/Help.tsx) points at these, so a page's path is also
 * its key in that file's tables. To add a page: add one .md file. The build stops on a link to a page
 * that isn't there, or to a heading that isn't on its page.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type { Plugin } from "vite";

/** The sections of the index, in order. A folder not listed here goes last, under its own name. */
const SECTIONS: Array<[string, string]> = [
  ["getting-started", "Getting started"],
  ["sales", "Requests, quotes and prices"],
  ["clients", "Clients and marketing"],
  ["jobs", "Jobs and scheduling"],
  ["measuring", "Measuring"],
  ["billing", "Invoices and money"],
  ["team", "Your team"],
  ["field", "In the field"],
  ["connections", "Apps and connections"],
  ["hosting", "Storage and your data"],
  ["support", "Getting help"],
];

export interface HelpPage {
  /** "billing/invoices". */
  path: string;
  title: string;
  summary: string;
  section: string;
  order: number;
  /** The Markdown after the header. */
  body: string;
  words: number;
  /** The headings' addresses on the page ("large-files"). */
  anchors: string[];
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Instant updates with Google sign-in" -> "instant-updates-with-google-sign-in". */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function walk(dir: string): string[] {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
}

/** The words people read: the body without its Markdown marks. */
export function countWords(body: string): number {
  return body
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*`#>|]/g, " ")
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

/** Every page under dir, without index.md (which is the index's own introduction). */
export function readPages(dir: string): HelpPage[] {
  const pages: HelpPage[] = [];
  for (const file of walk(dir)) {
    if (!file.endsWith(".md")) continue;
    const rel = file.slice(dir.length + 1).replace(/\.md$/, "");
    if (rel === "index") continue;
    const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    const m = text.match(/^---\n([\s\S]*?)\n---\n+([\s\S]*)$/);
    if (!m) throw new Error(`${rel}.md has no header (--- title: … ---)`);
    const meta: Record<string, string> = {};
    for (const line of m[1]!.split("\n")) {
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (kv) meta[kv[1]!] = kv[2]!.trim();
    }
    if (!meta.title || !meta.summary) throw new Error(`${rel}.md needs a title and a summary in its header`);
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(rel)) throw new Error(`${rel}.md: a page is <section>/<name>, in lower case with hyphens`);
    const body = m[2]!.trim();
    pages.push({
      path: rel,
      title: meta.title,
      summary: meta.summary,
      section: rel.split("/")[0]!,
      order: Number(meta.order ?? 50),
      body,
      words: countWords(body),
      anchors: [...body.matchAll(/^#{2,3} (.+)$/gm)].map((h) => slug(h[1]!)),
    });
  }
  return pages;
}

const sectionRank = (section: string) => {
  const i = SECTIONS.findIndex(([key]) => key === section);
  return i < 0 ? SECTIONS.length : i;
};
export const sectionTitle = (section: string) => SECTIONS.find(([key]) => key === section)?.[1] ?? section.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Pages in the order the index shows them, grouped by section. */
export function grouped(pages: HelpPage[]): Array<{ section: string; title: string; pages: HelpPage[] }> {
  const sorted = [...pages].sort((a, b) => sectionRank(a.section) - sectionRank(b.section) || a.section.localeCompare(b.section) || a.order - b.order || a.title.localeCompare(b.title));
  const out: Array<{ section: string; title: string; pages: HelpPage[] }> = [];
  for (const page of sorted) {
    const last = out[out.length - 1];
    if (last?.section === page.section) last.pages.push(page);
    else out.push({ section: page.section, title: sectionTitle(page.section), pages: [page] });
  }
  return out;
}

/** An address a page may link to: an outside web address, an email, or one of these help pages. */
function checkLink(href: string, from: string, pages: HelpPage[]): void {
  if (/^(https:\/\/|mailto:)/.test(href)) return;
  const m = href.match(/^\/help\/(?:([a-z0-9-]+\/[a-z0-9-]+))?(?:#([a-z0-9-]+))?$/);
  if (!m) throw new Error(`${from}: a help page may only link to https:, mailto: or /help/ addresses, not "${href}"`);
  if (!m[1]) return;
  const target = pages.find((p) => p.path === m[1]);
  if (!target) throw new Error(`${from}: links to /help/${m[1]}, which isn't a page`);
  if (m[2] && !target.anchors.includes(m[2])) throw new Error(`${from}: links to #${m[2]} on ${target.path}, which has no such heading`);
}

/** Bold, code and links in one line, as HTML. `href` turns a link's address into the one to print. */
function inline(source: string, href: (to: string) => string): string {
  const codes: string[] = [];
  let s = source.replace(/`([^`]+)`/g, (_, c: string) => `\u0000${codes.push(c) - 1}\u0000`);
  s = escapeHtml(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, to: string) => `<a href="${escapeHtml(href(to.replace(/&amp;/g, "&")))}">${label}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => `<code>${escapeHtml(codes[Number(i)]!)}</code>`);
}

/** The HTML address of a link written in a page: /help/billing/invoices -> /help/billing/invoices/. */
const htmlHref = (to: string) => (to.startsWith("/help/") ? to.replace(/^(\/help\/[a-z0-9-]+\/[a-z0-9-]+)(#.*)?$/, "$1/$2") : to);
/** The same link in the Markdown copy, which an assistant follows to the next Markdown page. */
const markdownHref = (to: string) => {
  if (to === "/help/") return "/help/llms.txt";
  return to.replace(/^(\/help\/[a-z0-9-]+\/[a-z0-9-]+)(#.*)?$/, "$1.md$2");
};

/** The small Markdown the pages use: ## and ### headings, paragraphs, - and 1. lists, **bold**, `code` and links. */
export function renderBody(body: string, href: (to: string) => string = htmlHref): string {
  const seen = new Map<string, number>();
  const html: string[] = [];
  const lines = body.split("\n");
  const isItem = (l: string) => /^(- |\d+\. )/.test(l);
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = line.match(/^(#{2,3}) (.+)$/);
    if (h) {
      const base = slug(h[2]!);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      html.push(`<h${h[1]!.length} id="${n ? `${base}-${n + 1}` : base}">${inline(h[2]!, href)}</h${h[1]!.length}>`);
      i++;
    } else if (isItem(line)) {
      const ordered = /^\d/.test(line);
      const items: string[] = [];
      while (i < lines.length && isItem(lines[i]!) && /^\d/.test(lines[i]!) === ordered) {
        let text = lines[i]!.replace(/^(- |\d+\. )/, "");
        i++;
        while (i < lines.length && /^ {2,}\S/.test(lines[i]!)) text += ` ${lines[i++]!.trim()}`;
        items.push(`<li>${inline(text, href)}</li>`);
      }
      html.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i]!.trim() && !/^#{2,3} /.test(lines[i]!) && !isItem(lines[i]!)) para.push(lines[i++]!.trim());
      html.push(`<p>${inline(para.join(" "), href)}</p>`);
    }
  }
  return html.join("\n");
}

/** A page's Markdown for an assistant: its title, then its body, with links to the Markdown copies. */
export function markdownOf(page: HelpPage): string {
  const body = page.body.replace(/\]\((\/help\/[^)\s]*)\)/g, (_, to: string) => `](${markdownHref(to)})`);
  return `# ${page.title}\n\n${page.summary}\n\n${body}\n`;
}

/** /help/llms.txt: the pages an assistant can read, each with what it covers. Addresses are relative to the server's own. */
export function llmsTxt(pages: HelpPage[]): string {
  const out = [
    "# Field-27 help",
    "",
    "> Short guides to the screens and settings of this Field-27 server, written for small service businesses and their crews.",
    "",
    "Every address below is on this server: put the address you fetched this file from in front of it. Each page is plain Markdown.",
  ];
  for (const g of grouped(pages)) {
    out.push("", `## ${g.title}`, "");
    for (const p of g.pages) out.push(`- [${p.title}](/help/${p.path}.md): ${p.summary}`);
  }
  return `${out.join("\n")}\n`;
}

const CSS = `
:root { color-scheme: light; --font: "Figtree Variable", "Figtree", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --ink: #0f2a35; --text-2: #4e6169; --text-3: #5f6f76; --page: #ffffff; --ground: #f6f5f1; --border: #e3e2dd; --divider: #ecebe6;
  --green: #3a7b22; --green-dark: #2c611a; --green-tint: #ebf4e5; --code: #f2f1ed; }
:root.dark { color-scheme: dark; --ink: #eeeeec; --text-2: #b5b3ad; --text-3: #9a9891; --page: #111110; --ground: #191918; --border: #3a3a37;
  --divider: #2a2a28; --green: #7fc85a; --green-dark: #a0dc80; --green-tint: #1f2a1a; --code: #222220; }
@media (prefers-color-scheme: dark) { :root:not(.light) { color-scheme: dark; --ink: #eeeeec; --text-2: #b5b3ad; --text-3: #9a9891; --page: #111110;
  --ground: #191918; --border: #3a3a37; --divider: #2a2a28; --green: #7fc85a; --green-dark: #a0dc80; --green-tint: #1f2a1a; --code: #222220; } }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--page); color: var(--ink); font: 16px/1.55 var(--font); -webkit-font-smoothing: antialiased; }
a { color: var(--green); text-decoration: none; }
a:hover { color: var(--green-dark); text-decoration: underline; text-underline-offset: 2px; }
.top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 16px; background: var(--ground); border-bottom: 1px solid var(--border); }
.brand { display: flex; align-items: center; gap: 10px; color: var(--ink); font-weight: 800; letter-spacing: -0.02em; }
.brand:hover { color: var(--ink); text-decoration: none; }
.brand .mark { display: inline-block; width: 18px; height: 24px; background: var(--ink); -webkit-mask: url(/two7-mark.png) center / contain no-repeat; mask: url(/two7-mark.png) center / contain no-repeat; }
.top .spacer { flex: 1; }
.top a.back { font-weight: 600; font-size: 14px; }
main { max-width: 44rem; margin: 0 auto; padding: 24px 16px 40px; }
.crumbs { margin: 0 0 8px; font-size: 14px; color: var(--text-3); }
h1 { margin: 0 0 8px; font-size: 30px; line-height: 1.15; letter-spacing: -0.025em; font-weight: 700; }
h2 { margin: 32px 0 8px; font-size: 20px; line-height: 1.25; letter-spacing: -0.01em; font-weight: 700; }
h3 { margin: 24px 0 6px; font-size: 16px; font-weight: 650; }
.lede { margin: 0 0 8px; color: var(--text-2); font-size: 18px; }
p, ul, ol { margin: 0 0 14px; }
ul, ol { padding-left: 1.4rem; }
li { margin: 0 0 6px; }
strong { font-weight: 650; }
code { padding: 1px 5px; border-radius: 4px; background: var(--code); font-size: 0.92em; }
.more { margin-top: 36px; padding-top: 18px; border-top: 1px solid var(--divider); }
.more h2 { margin-top: 0; font-size: 15px; color: var(--text-2); }
.more ul { list-style: none; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; }
.help-me { margin-top: 28px; padding: 14px 16px; border-radius: 12px; background: var(--green-tint); }
.help-me p { margin: 0; }
.groups { display: grid; gap: 8px 32px; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); margin-top: 24px; }
.group h2 { margin: 24px 0 8px; font-size: 16px; }
.group ul { list-style: none; padding: 0; }
.group li { margin: 0 0 8px; }
.group li a { font-weight: 600; }
.group li span { display: block; font-size: 14px; color: var(--text-3); }
footer { max-width: 44rem; margin: 0 auto; padding: 0 16px 32px; font-size: 14px; color: var(--text-3); }
@media (max-width: 600px) { h1 { font-size: 26px; } main { padding-top: 16px; } .groups { grid-template-columns: 1fr; } }
@media print { .top, .more, .help-me { display: none; } }
`;

/** Light or dark as the app is (src/lib/theme.ts keeps its choice in this key), before the first paint. */
const THEME = `try{var t=localStorage.getItem("crewtavo.theme");if(t==="dark")document.documentElement.classList.add("dark");else if(t==="light")document.documentElement.classList.add("light")}catch(e){}`;

function shell(title: string, description: string, bodyHtml: string, extraFooter = ""): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="description" content="${escapeHtml(description)}">
<title>${escapeHtml(title)}</title>
<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="/help/help.css">
<script>${THEME}</script>
</head>
<body>
<header class="top">
<a class="brand" href="/help/"><span class="mark" aria-hidden="true"></span><span>Field-27 Help</span></a>
<span class="spacer"></span>
<a class="back" href="/">Back to Field-27</a>
</header>
${bodyHtml}
${extraFooter}
</body>
</html>
`;
}

const helpMe = `<div class="help-me"><p><strong>Still stuck?</strong> Email <a href="mailto:help@two7.design">help@two7.design</a>. <a href="/help/support/getting-help/">What to send us</a>.</p></div>`;

export function pageHtml(page: HelpPage, pages: HelpPage[]): string {
  const siblings = grouped(pages).find((g) => g.section === page.section)!.pages.filter((p) => p.path !== page.path);
  const more = siblings.length ? `<div class="more"><h2>More in ${escapeHtml(sectionTitle(page.section))}</h2><ul>${siblings.map((p) => `<li><a href="/help/${p.path}/">${escapeHtml(p.title)}</a></li>`).join("")}</ul></div>` : "";
  return shell(
    `${page.title} · Field-27 Help`,
    page.summary,
    `<main>
<p class="crumbs"><a href="/help/">Help</a> / ${escapeHtml(sectionTitle(page.section))}</p>
<h1>${escapeHtml(page.title)}</h1>
<p class="lede">${escapeHtml(page.summary)}</p>
${renderBody(page.body)}
${helpMe}
${more}
</main>`,
  );
}

export function indexHtml(intro: string, pages: HelpPage[]): string {
  const groups = grouped(pages)
    .map((g) => `<section class="group"><h2>${escapeHtml(g.title)}</h2><ul>${g.pages.map((p) => `<li><a href="/help/${p.path}/">${escapeHtml(p.title)}</a><span>${escapeHtml(p.summary)}</span></li>`).join("")}</ul></section>`)
    .join("\n");
  return shell(
    "Field-27 Help",
    "Short guides to Field-27's screens and settings.",
    `<main>
<h1>Field-27 Help</h1>
${renderBody(intro)}
<div class="groups">
${groups}
</div>
${helpMe}
</main>`,
    `<footer><p>Field-27 is based on Crewtavo.</p></footer>`,
  );
}

/** Every file of the help, by its address under /help/: the HTML pages and their Markdown, the index, llms.txt and the stylesheet. */
export function helpFiles(dir: string, fontCss = ""): Map<string, string> {
  const pages = readPages(dir);
  if (!pages.length) throw new Error(`No help pages in ${dir}`);
  for (const p of pages) {
    for (const m of p.body.matchAll(/\]\(([^)\s]+)\)/g)) checkLink(m[1]!, `${p.path}.md`, pages);
    if (p.words < 120 || p.words > 400) throw new Error(`${p.path}.md has ${p.words} words: a page is about 150 to 350`);
  }
  const indexFile = join(dir, "index.md");
  const intro = existsSync(indexFile) ? readFileSync(indexFile, "utf8").replace(/^---\n[\s\S]*?\n---\n+/, "").trim() : "";
  for (const m of intro.matchAll(/\]\(([^)\s]+)\)/g)) checkLink(m[1]!, "index.md", pages);
  const files = new Map<string, string>();
  files.set("index.html", indexHtml(intro, pages));
  files.set("llms.txt", llmsTxt(pages));
  files.set("help.css", `${fontCss}${CSS.trim()}\n`);
  for (const p of pages) {
    files.set(`${p.path}/index.html`, pageHtml(p, pages));
    files.set(`${p.path}.md`, markdownOf(p));
  }
  return files;
}

const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", md: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8", css: "text/css; charset=utf-8" };

/** Writes the help into the built app (dist/help), and in `npm run dev` answers /help/ from memory. */
export function help(): Plugin {
  let root = process.cwd();
  const source = () => resolve(root, "../../docs/help");
  return {
    name: "field27-help",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0]!;
        if (!url.startsWith("/help/")) return next();
        const files = helpFiles(source());
        const rel = url.slice("/help/".length).replace(/\/$/, "");
        const file = files.get(rel === "" ? "index.html" : files.has(rel) ? rel : `${rel}/index.html`);
        if (file === undefined) return next();
        res.setHeader("Content-Type", TYPES[(rel.match(/\.(\w+)$/)?.[1] ?? "html")] ?? TYPES.html!);
        res.end(file);
      });
    },
    generateBundle() {
      // The app's own font, so the pages read like the app. Without it they use the system's.
      let fontCss = "";
      try {
        const pkg = createRequire(join(root, "package.json")).resolve("@fontsource-variable/figtree/package.json");
        const font = join(dirname(pkg), "files/figtree-latin-wght-normal.woff2");
        if (existsSync(font)) {
          this.emitFile({ type: "asset", fileName: "help/figtree.woff2", source: readFileSync(font) });
          fontCss = `@font-face { font-family: "Figtree Variable"; font-style: normal; font-weight: 300 900; font-display: swap; src: url(/help/figtree.woff2) format("woff2"); }\n`;
        }
      } catch {
        // No font package to read: the pages use the system's font.
      }
      for (const [name, source_] of helpFiles(source(), fontCss)) this.emitFile({ type: "asset", fileName: `help/${name}`, source: source_ });
    },
  };
}
