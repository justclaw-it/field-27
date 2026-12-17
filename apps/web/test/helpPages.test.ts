/**
 * The help pages (docs/help, built by apps/web/help.ts into /help/ on the server): the real pages all
 * build, each screen's Help button and each app's help link lands on one, and a page that breaks the
 * rules (a link to nowhere, a heading that isn't there, too long) stops the build.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { helpFiles, markdownOf, readPages, renderBody, slug } from "../help";
import { HELP_PAGES_LINKED } from "../src/components/shell/Help";

const REAL = join(dirname(fileURLToPath(import.meta.url)), "../../../docs/help");

const folders: string[] = [];
/** A help folder with these pages, each as its text after the header. */
function pages(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "help-src-"));
  folders.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, `${path}.md`), text);
  }
  return dir;
}
const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const page = (title: string, body: string) => `---\ntitle: ${title}\nsummary: About ${title}.\n---\n\n${body}\n`;
afterEach(() => {
  for (const f of folders.splice(0)) rmSync(f, { recursive: true, force: true });
});

describe("the real help pages", () => {
  const files = helpFiles(REAL);
  const all = readPages(REAL);

  it("builds each page as HTML and as Markdown, with an index and llms.txt", () => {
    expect(files.has("index.html")).toBe(true);
    expect(files.has("llms.txt")).toBe(true);
    for (const p of all) {
      expect(files.has(`${p.path}/index.html`), p.path).toBe(true);
      expect(files.has(`${p.path}.md`), p.path).toBe(true);
      expect(files.get("llms.txt")).toContain(`(/help/${p.path}.md)`);
    }
  });

  it("has a page behind every screen's and Settings tab's Help button", () => {
    for (const p of HELP_PAGES_LINKED) expect(files.has(`${p}.md`), p).toBe(true);
  });

  it("keeps each page to a few hundred words", () => {
    for (const p of all) {
      expect(p.words, p.path).toBeGreaterThanOrEqual(120);
      expect(p.words, p.path).toBeLessThanOrEqual(400);
    }
  });

  it("keeps the large-files and Google Drive import headings the app links to", () => {
    expect(all.find((p) => p.path === "jobs/plans-and-files")!.anchors).toContain("large-files");
    expect(all.find((p) => p.path === "connections/drive")!.anchors).toContain("import-from-google-drive");
  });

  it("names the project Field-27 is based on once, on the index, and links nowhere off this server's docs", () => {
    // Written in two halves: the rebrand (scripts/field27_rebrand.py) would turn the name into Field-27 here.
    const upstream = ["Crew", "tavo"].join("");
    const text = [...files.entries()].filter(([name]) => !name.endsWith(".woff2"));
    expect(text.filter(([, body]) => body.includes(upstream)).map(([name]) => name)).toEqual(["index.html"]);
    expect(files.get("index.html")).toContain(`Field-27 is based on ${upstream}.`);
    for (const [name, body] of text) expect(body, name).not.toContain(`${upstream.toLowerCase()}.com`);
  });

  it("is plain static HTML a signed-out visitor can read", () => {
    const html = files.get("connections/stripe/index.html")!;
    expect(html).toContain('<link rel="stylesheet" href="/help/help.css">');
    expect(html).toContain('href="/"');
    expect(html).not.toMatch(/<script src=/);
  });
});

describe("the rules a page has to keep", () => {
  it("stops on a link to a page that isn't there", () => {
    const dir = pages({ "a/one": page("One", `${words(150)} [Two](/help/a/two)`) });
    expect(() => helpFiles(dir)).toThrow(/links to \/help\/a\/two, which isn't a page/);
  });

  it("stops on a link to a heading that isn't on its page", () => {
    const dir = pages({ "a/one": page("One", `${words(150)} [Two](/help/a/two#nope)`), "a/two": page("Two", `${words(150)}\n\n## Real one`) });
    expect(() => helpFiles(dir)).toThrow(/no such heading/);
    const ok = pages({ "a/one": page("One", `${words(150)} [Two](/help/a/two#real-one)`), "a/two": page("Two", `${words(150)}\n\n## Real one`) });
    expect(() => helpFiles(ok)).not.toThrow();
  });

  it("allows only web, email and help addresses", () => {
    const dir = pages({ "a/one": page("One", `${words(150)} [Out](http://example.com)`) });
    expect(() => helpFiles(dir)).toThrow(/may only link to/);
  });

  it("stops on a page that's far too short or too long", () => {
    expect(() => helpFiles(pages({ "a/one": page("One", words(20)) }))).toThrow(/20 words/);
    expect(() => helpFiles(pages({ "a/one": page("One", words(600)) }))).toThrow(/600 words/);
  });

  it("needs a title and summary", () => {
    expect(() => helpFiles(pages({ "a/one": `${words(150)}\n` }))).toThrow(/no header/);
  });
});

describe("the Markdown it reads", () => {
  it("renders headings with addresses, lists, bold, code and links, and escapes the rest", () => {
    const html = renderBody("Hello <b> & **bold** and `a<b`.\n\n## Instant updates\n\n1. First\n2. Second [x](/help/a/b#c)\n\n- One\n\n## Instant updates");
    expect(html).toContain("<p>Hello &lt;b&gt; &amp; <strong>bold</strong> and <code>a&lt;b</code>.</p>");
    expect(html).toContain('<h2 id="instant-updates">Instant updates</h2>');
    expect(html).toContain('<h2 id="instant-updates-2">Instant updates</h2>');
    expect(html).toContain('<ol><li>First</li><li>Second <a href="/help/a/b/#c">x</a></li></ol>');
    expect(html).toContain("<ul><li>One</li></ul>");
  });

  it("names a heading the way a link to it does", () => {
    expect(slug("Import from Google Drive")).toBe("import-from-google-drive");
    expect(slug("Instant updates with Google sign-in")).toBe("instant-updates-with-google-sign-in");
  });

  it("points the Markdown copy's links at the other Markdown pages", () => {
    const [p] = readPages(pages({ "a/one": page("One", `See [Two](/help/a/two#x) and [Index](/help/) or [Out](https://example.com).`) }));
    expect(markdownOf(p!)).toContain("[Two](/help/a/two.md#x) and [Index](/help/llms.txt) or [Out](https://example.com)");
    expect(markdownOf(p!).startsWith("# One\n\nAbout One.\n\n")).toBe(true);
  });
});
