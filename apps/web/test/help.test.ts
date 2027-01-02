/**
 * Help beside the bell (components/shell/Help.tsx): each screen opens its own help page, and Ask
 * Claude or ChatGPT is sent the same page (or the list of them all) from this server's own address.
 */
import { describe, expect, it } from "vitest";
import { askUrl, docsPage } from "../src/components/shell/Help";

describe("docsPage", () => {
  it("finds the page for a screen, a record on it, and a Settings tab", () => {
    expect(docsPage("/", "")).toBe("getting-started/home-screen");
    expect(docsPage("/invoices/8c1d", "")).toBe("billing/invoices");
    expect(docsPage("/settings", "?tab=roles")).toBe("team/roles-and-permissions");
    expect(docsPage("/settings", "?tab=hosting")).toBe("hosting/storage");
  });
  it("sends a sub to their own guide, and has none for a screen without a page", () => {
    expect(docsPage("/field/paperwork", "", true)).toBe("field/subcontractor-guide");
    expect(docsPage("/field", "")).toBe("field/your-day-in-the-field");
    expect(docsPage("/settings", "")).toBeNull();
    expect(docsPage("/license", "")).toBeNull();
  });
});

describe("askUrl", () => {
  it("attaches the page's Markdown, or the list of pages when there's no page, from the address given", () => {
    const base = "https://hone.example.com/help/";
    expect(decodeURIComponent(askUrl("claude", "billing/invoices", "late fees?", base))).toBe(
      "https://claude.ai/new?q=Read https://hone.example.com/help/billing/invoices.md and help me with this question about Field-27: late fees?",
    );
    expect(askUrl("chatgpt", null, "a & b", base)).toBe(
      `https://chatgpt.com/?q=${encodeURIComponent("Read https://hone.example.com/help/llms.txt and help me with this question about Field-27: a & b")}`,
    );
  });
  it("uses the address the app is open on", () => {
    (globalThis as { window?: unknown }).window = { location: { origin: "https://field.example.org" } };
    try {
      expect(decodeURIComponent(askUrl("claude", "sales/quotes", "q"))).toContain("Read https://field.example.org/help/sales/quotes.md ");
    } finally {
      delete (globalThis as { window?: unknown }).window;
    }
  });
});
