/**
 * Field-27's own help: the pages this server carries under /help/ (built from docs/help, see
 * apps/web/help.ts), read as Markdown straight from the built app's files: the list of pages from
 * help/llms.txt, then a page. Nothing leaves the server, and nothing about the company or person
 * goes with the ask, only the page's name.
 */
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { tool } from "./tool";

const PAGE = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;
const PAGE_CHARS = 40_000;

/** Where the built web app is: the server's own folder of it (server.ts reads the same two places). */
const staticDir = () => process.env.CREWTAVO_STATIC_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "public");

export interface DocsPage {
  page: string;
  title: string;
  about: string;
}

/** The pages listed in help/llms.txt: "- [Title](/help/<page>.md): what it covers". */
export function docsPages(llms: string): DocsPage[] {
  const out: DocsPage[] = [];
  for (const m of llms.matchAll(/^- \[([^\]]+)\]\(\/help\/([a-z0-9/-]+)\.md\)(?::\s*(.*))?$/gm)) {
    const about = (m[3] ?? "").trim();
    out.push({ page: m[2]!, title: m[1]!, about: about.length > 220 ? `${about.slice(0, 217)}…` : about });
  }
  return out;
}

/** A file of the help (its path under /help/), or null when there isn't one. `root` is the built app's folder. */
async function read(rel: string, root = staticDir()): Promise<string | null> {
  try {
    return await readFile(join(root, "help", rel), "utf8");
  } catch {
    return null;
  }
}

/** What the tool answers: the list, or one page. Separate from the tool so a test can point it at a folder. */
export async function readHelp(page: string | undefined, root?: string): Promise<{ pages: DocsPage[] } | { page: string; url: string; text: string }> {
  if (!page) {
    const llms = await read("llms.txt", root);
    if (llms === null) throw new Error("This server has no help pages built in. Answer from what you know, and say so.");
    return { pages: docsPages(llms) };
  }
  const text = await read(`${page}.md`, root);
  if (text === null) throw new Error("There's no help page by that name. Call read_crewtavo_docs without a page for the list.");
  return { page, url: `/help/${page}/`, text: text.length > PAGE_CHARS ? `${text.slice(0, PAGE_CHARS)}\n\n(The rest is on the page.)` : text };
}

export const helpTools = {
  read_crewtavo_docs: tool({
    description:
      "Field-27's own help pages (on this server, under /help/): how a screen or feature works, where a setting is, how to set something up. Without page: the list of pages, each with what it covers. With page: that page in full. Use it for how-to questions about Field-27 before answering from memory, and link the person to the page (/help/<page>/).",
    input: z.object({
      page: z.string().trim().regex(PAGE, "A page from the list, like billing/invoices").max(120).optional().describe('A page from the list, like "billing/invoices". Leave out for the list.'),
    }),
    run: async (_ctx, a) => readHelp(a.page),
  }),
};
