import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { docsPages, helpTools, readHelp } from "../src/assistant-tools/help";

const folders: string[] = [];
/** A built app's folder with these files under help/. */
function builtApp(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "help-"));
  folders.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, "help", path, ".."), { recursive: true });
    writeFileSync(join(root, "help", path), text);
  }
  return root;
}
afterEach(() => {
  for (const f of folders.splice(0)) rmSync(f, { recursive: true, force: true });
});

describe("Field-27's help pages", () => {
  it("lists the pages from llms.txt, and nothing else it links", () => {
    const llms = [
      "5. Run one test job: /help/getting-started/run-your-first-job/",
      "- [Get started](/help/getting-started/start-here.md): The first things to set up.",
      "- [Invoices](/help/billing/invoices.md)",
      "- [Elsewhere](https://example.com/help/a/b.md): Not one of ours.",
      `- [Long](/help/a/b.md): ${"x".repeat(400)}`,
    ].join("\n");
    const pages = docsPages(llms);
    expect(pages.map((p) => p.page)).toEqual(["getting-started/start-here", "billing/invoices", "a/b"]);
    expect(pages[0]).toEqual({ page: "getting-started/start-here", title: "Get started", about: "The first things to set up." });
    expect(pages[1]!.about).toBe("");
    expect(pages[2]!.about).toHaveLength(218);
  });

  it("reads the list, and a page, from the built app", async () => {
    const root = builtApp({ "llms.txt": "- [Invoices](/help/billing/invoices.md): Bill clients.\n", "billing/invoices.md": "# Invoices\n\nBill clients.\n" });
    expect(await readHelp(undefined, root)).toEqual({ pages: [{ page: "billing/invoices", title: "Invoices", about: "Bill clients." }] });
    expect(await readHelp("billing/invoices", root)).toEqual({ page: "billing/invoices", url: "/help/billing/invoices/", text: "# Invoices\n\nBill clients.\n" });
  });

  it("says so when there's no such page, or no help built in", async () => {
    const root = builtApp({ "llms.txt": "" });
    await expect(readHelp("billing/nothing", root)).rejects.toThrow(/no help page by that name/);
    await expect(readHelp(undefined, builtApp({}))).rejects.toThrow(/no help pages built in/);
  });

  it("takes only a page name, never an address or a path out of the help", () => {
    const input = helpTools.read_crewtavo_docs.input;
    expect(input.safeParse({ page: "billing/invoices" }).success).toBe(true);
    expect(input.safeParse({}).success).toBe(true);
    for (const page of ["../admin", "https://evil.example/x", "billing//invoices", "billing/invoices.md", "/billing"]) expect(input.safeParse({ page }).success).toBe(false);
  });
});
