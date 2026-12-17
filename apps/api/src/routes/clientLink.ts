/**
 * "Email me my link" (Field-27): a client types their email on the business's own website and gets a
 * fresh link to their Client Hub, so they don't have to look for an old email or call the office.
 *
 *   POST    /api/public/client-link/:company   { email }, sent with fetch() from any website
 *   OPTIONS /api/public/client-link/:company
 *
 * The link only ever goes to the email address on file, never to the page that asked, and the answer
 * is the same whether or not anyone has that address: it can't be used to find out who the
 * business's clients are. The link opens at APP_URL, never at the address the request came to.
 */
import { emailKey } from "@crewtavo/core/email";
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { AppEnv, Env } from "../env";
import { runInBackground } from "../lib/background";
import { companyAddress, firstName, renderEmail } from "../lib/email";
import { dbError, signInHome } from "../lib/http";
import { allowStrict } from "../lib/limit";
import { clientLinks } from "../lib/links";
import { reportError } from "../lib/monitoring";
import { emailReady, sendEmail } from "../lib/notify";
import { adminClient } from "../lib/supabase";
import { clientIp } from "../lib/visitor";
import { logoImage } from "../services/logo";

export const clientLinkRoutes = new Hono<AppEnv>();

/** Any website may ask: there's no sign-in to protect, and the answer says nothing about anyone. */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Accept", "Access-Control-Max-Age": "86400" };

export const LINK_SENT = "If that email is on your account, your link is on its way. Check your inbox and spam folder.";
export const LINK_UNAVAILABLE = "We can't email links right now. Please call or text us and we'll send yours.";
const HOUR = 60 * 60;
/** One address can be on a few clients (a landlord's homes); more than this is the office's to sort out. */
const MOST_CLIENTS = 5;

const body = z.object({ email: z.string().max(300) });

interface LinkCompany {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: unknown;
  settings: unknown;
}

const refuse = (c: Context<AppEnv>, status: 400 | 404 | 429 | 503, error: string) => c.json({ ok: false, error }, status, CORS);

/** The address as a pattern that matches only itself, in any case. */
const literal = (email: string) => email.replace(/[\\%_]/g, "\\$&");

clientLinkRoutes.options("/public/client-link/:company", (c) => c.body(null, 204, CORS));

clientLinkRoutes.post("/public/client-link/:company", async (c) => {
  if (!(await allowStrict(c.env, `client-link:ip:${clientIp(c)}`, 8, HOUR))) return refuse(c, 429, "Too many tries. Wait an hour, or call or text us.");
  const read = body.safeParse(await c.req.json().catch(() => null));
  const email = read.success ? emailKey(read.data.email) : null;
  if (!email) return refuse(c, 400, "Enter the email address on your account.");

  const { data: company, error } = await adminClient(c.env).from("companies").select("id, name, email, phone, address, settings").eq("slug", c.req.param("company")).maybeSingle();
  if (error) throw dbError(error);
  if (!company) return refuse(c, 404, "We couldn't find that business.");
  // Said to everyone alike, before looking anyone up.
  if (!c.env.APP_URL || !(await emailReady(c.env, company.id))) return refuse(c, 503, LINK_UNAVAILABLE);
  if (!(await allowStrict(c.env, `client-link:company:${company.id}`, 60, HOUR))) return refuse(c, 429, LINK_UNAVAILABLE);

  // After the answer, so how long it takes doesn't say whether the address was found.
  runInBackground(c, emailLink(c.env, company as LinkCompany, email, signInHome(c.env)));
  return c.json({ ok: true, message: LINK_SENT }, 200, CORS);
});

/** Emails the address its clients' links, when it has any and hasn't just been sent them. */
async function emailLink(env: Env, company: LinkCompany, email: string, base: string): Promise<void> {
  if (!(await allowStrict(env, `client-link:to:${company.id}:${email}`, 3, HOUR))) return;
  const admin = adminClient(env);
  const { data, error } = await admin
    .from("clients")
    .select("id, display_name, email")
    .eq("company_id", company.id)
    .neq("status", "archived")
    .ilike("email", literal(email))
    .order("created_at", { ascending: true })
    .limit(MOST_CLIENTS);
  if (error) throw dbError(error);
  const clients = (data ?? []).filter((client) => emailKey(client.email) === email);
  const first = clients[0];
  if (!first) return;

  const links = await Promise.all(clients.map((client) => clientLinks(env, base, { c: company.id, t: "client", id: client.id })));
  const subject = `Your ${company.name} account`;
  const words = (linkLines: string[]) =>
    [
      `Hi ${firstName(first.display_name)},`,
      "Here's the link to your account: your visits, quotes and invoices, and a way to ask for work.",
      ...linkLines,
      "It opens your account without a password, so please don't forward it. If you didn't ask for it, you can ignore this email.",
      `Thanks,\n${company.name}`,
    ].join("\n\n");
  // Each link on its own line is a button; with several, the client's name above says which is which.
  const own = clients.flatMap((client, i) => (clients.length > 1 ? [client.display_name, links[i]!.own] : [links[i]!.own]));
  const footer = [company.name, companyAddress(company.address as Record<string, string>), company.phone].filter(Boolean).join(" · ");
  const result = await sendEmail(
    env,
    {
      to: first.email!.trim(),
      subject,
      ...renderEmail({ companyName: company.name, logo: logoImage(base, company.id, company.settings), text: words(own), footer, button: "Open my account", base }),
      replyTo: company.email ?? undefined,
      fromName: company.name,
    },
    company.id,
  );
  if (!result.sent) throw new Error(`A client's link wasn't emailed: ${result.reason ?? "unknown"}`);

  // On each client's timeline, without a working link (lib/links KEPT_LINK).
  const note = await admin.from("messages").insert(
    clients.map((client, i) => ({ company_id: company.id, client_id: client.id, channel: "email", direction: "out", status: "sent", subject, body: words([links[i]!.kept]), external_id: result.id ?? null })),
  );
  if (note.error) reportError(new Error(`Couldn't note a client's link on their timeline: ${note.error.message}`), { feature: "client-links" });
}
