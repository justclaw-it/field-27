/**
 * Every app in the Apps directory links to a help page of its own on this server (/help/..., built from
 * docs/help by apps/web/help.ts): none to a missing page, and none off the server.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../src/integrations/registry";

const HELP = join(dirname(fileURLToPath(import.meta.url)), "../../../docs/help");

describe("the Apps directory's help links", () => {
  it("has a page behind every app's link", () => {
    expect(CATALOG.length).toBeGreaterThan(25);
    for (const app of CATALOG) {
      const page = app.docs.match(/^\/help\/([a-z0-9-]+\/[a-z0-9-]+)\/$/)?.[1];
      expect(page, `${app.id}: ${app.docs}`).toBeTruthy();
      expect(existsSync(join(HELP, `${page}.md`)), `${app.id}: ${app.docs}`).toBe(true);
    }
  });

  it("gives each app that connects to something its own connections page", () => {
    const docs = (id: string) => CATALOG.find((a) => a.id === id)!.docs;
    expect(docs("stripe")).toBe("/help/connections/stripe/");
    expect(docs("twilio")).toBe("/help/connections/texting-with-twilio/");
    expect(docs("quo")).toBe("/help/connections/texting-with-quo/");
    expect(docs("google_business")).toBe("/help/connections/google-business-profile/");
    expect(docs("meta")).toBe("/help/connections/facebook-and-instagram/");
    expect(docs("google_calendar")).toBe("/help/connections/google-calendar/");
  });
});
