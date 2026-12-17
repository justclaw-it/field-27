import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import type { Env } from "../src/env";
import { readClientLink } from "../src/lib/links";

// "Email me my link" on the business's website (routes/clientLink.ts).

const current = vi.hoisted(() => ({ db: null as unknown, ready: true, background: [] as Array<Promise<unknown>>, emails: [] as Array<Record<string, any>> }));
vi.mock("../src/lib/supabase", async (original) => ({ ...(await original<typeof import("../src/lib/supabase")>()), adminClient: () => current.db }));
vi.mock("../src/lib/background", () => ({ runInBackground: (_c: unknown, work: Promise<unknown>) => void current.background.push(work), kickAutomations: () => undefined }));
vi.mock("../src/lib/notify", async (original) => ({
  ...(await original<typeof import("../src/lib/notify")>()),
  emailReady: async () => current.ready,
  sendEmail: async (_env: unknown, message: Record<string, any>) => {
    current.emails.push(message);
    return { sent: true, id: "e1" };
  },
}));

const env: Env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  ENCRYPTION_KEY: btoa(String.fromCharCode(...new Uint8Array(32).map((_, i) => i * 7))),
  APP_URL: "https://crm.greenlawn.example",
};
const COMPANY = "00000000-0000-4000-8000-000000000001";
const JANE = { id: "00000000-0000-4000-8000-0000000000c1", display_name: "Jane Smith", email: "Jane@Example.com" };
const GREEN_LAWN = { id: COMPANY, name: "Green Lawn", email: "office@greenlawn.example", phone: null, address: null, settings: {} };

interface Setup {
  clients?: unknown[];
  company?: unknown;
  limit?: (key: string) => boolean;
}

function setup({ clients = [JANE], company = GREEN_LAWN, limit = () => true }: Setup = {}) {
  const calls: Array<{ table: string; name: string; args: any[] }> = [];
  const rows: Record<string, unknown> = { companies: company, clients };
  const chain = (table: string): unknown =>
    new Proxy(
      {},
      {
        get: (_, name) =>
          name === "then"
            ? (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows[table] ?? null, error: null }).then(resolve)
            : (...args: any[]) => {
                calls.push({ table, name: String(name), args });
                return chain(table);
              },
      },
    );
  current.db = { from: chain, rpc: async (_: string, args: { p_key: string }) => ({ data: limit(args.p_key), error: null }) };
  return calls;
}

// Asked at another address than APP_URL, as a forged Host header would.
const ask = async (email: unknown, withEnv: Env = env) => {
  const res = await app.request(
    "http://evil.example/api/public/client-link/green-lawn",
    { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.greenlawn.example" }, body: JSON.stringify({ email }) },
    withEnv,
  );
  const answer = (await res.json()) as Record<string, unknown>;
  await Promise.all(current.background);
  return { status: res.status, answer, cors: res.headers.get("access-control-allow-origin") };
};

afterEach(() => {
  current.ready = true;
  current.background.length = 0;
  current.emails.length = 0;
});

describe("a client asking for their link", () => {
  it("emails the address on file a working link of the client's own, at APP_URL", async () => {
    const calls = setup();
    const res = await ask(" jane@example.COM ");
    expect(res).toMatchObject({ status: 200, cors: "*" });
    expect(JSON.stringify(res.answer)).not.toContain("/hub/");
    expect(current.emails).toHaveLength(1);
    expect(current.emails[0]!.to).toBe("Jane@Example.com");
    const token = /https:\/\/crm\.greenlawn\.example\/hub\/(\S+)/.exec(current.emails[0]!.text)![1]!;
    expect(await readClientLink(env, token)).toMatchObject({ c: COMPANY, t: "client", id: JANE.id, own: 1 });
    const kept = calls.find((x) => x.table === "messages" && x.name === "insert")!.args[0];
    expect(kept).toHaveLength(1);
    expect(kept[0].body).toContain("[Client Hub link]");
    expect(kept[0].body).not.toContain("/hub/");
  });

  it("answers the same when nobody has the address, and emails no one", async () => {
    setup();
    const found = await ask("jane@example.com");
    current.emails.length = 0;
    setup({ clients: [] });
    expect(await ask("nobody@example.com")).toEqual(found);
    expect(current.emails).toHaveLength(0);
  });

  it("looks in its own business only, and treats % and _ as themselves", async () => {
    const calls = setup();
    await ask("j%n_@example.com");
    expect(calls).toContainEqual({ table: "clients", name: "eq", args: ["company_id", COMPANY] });
    expect(calls).toContainEqual({ table: "clients", name: "ilike", args: ["email", "j\\%n\\_@example.com"] });
    // Whatever the database matched, only the very same address is written to.
    expect(current.emails).toHaveLength(0);
  });

  it("sends one email with each client's link when they share the address", async () => {
    const calls = setup({ clients: [JANE, { id: "00000000-0000-4000-8000-0000000000c2", display_name: "Rental on Oak", email: "jane@example.com" }] });
    await ask("jane@example.com");
    expect(current.emails).toHaveLength(1);
    expect(current.emails[0]!.text.match(/\/hub\//g)).toHaveLength(2);
    const kept = calls.find((x) => x.table === "messages" && x.name === "insert")!.args[0];
    expect(kept).toHaveLength(2);
    expect(kept[0].body).not.toContain("Rental on Oak");
  });

  it("says so when the business can't send email, or the server doesn't know its own address", async () => {
    setup();
    current.ready = false;
    expect((await ask("jane@example.com")).status).toBe(503);
    current.ready = true;
    expect((await ask("jane@example.com", { ...env, APP_URL: undefined })).status).toBe(503);
    expect(current.emails).toHaveLength(0);
  });

  it("stops a visitor's flood, and quietly stops a flood at one address", async () => {
    setup({ limit: (key) => !key.startsWith("client-link:ip:") });
    expect((await ask("jane@example.com")).status).toBe(429);
    setup({ limit: (key) => !key.startsWith("client-link:to:") });
    expect((await ask("jane@example.com")).status).toBe(200);
    expect(current.emails).toHaveLength(0);
  });

  it("refuses what isn't an email, and a business it doesn't know", async () => {
    setup();
    expect((await ask("jane")).status).toBe(400);
    expect((await ask({ a: 1 })).status).toBe(400);
    setup({ company: null });
    expect((await ask("jane@example.com")).status).toBe(404);
  });
});
