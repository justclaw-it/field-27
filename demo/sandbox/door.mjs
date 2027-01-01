/**
 * The demo's front door, on port 8080: the only port a gateway should pass visitors to.
 *   - Signs a visitor in as the sample company's owner, and lets them switch to other roles.
 *   - Keeps every email and text the app sends, and shows them on /demo/outbox.
 *   - Passes everything else to the app, adding a bar at the bottom of its pages.
 * It doesn't check who the visitor is: put a gateway that does in front of it.
 */
import http from "node:http";

const SOURCE = "https://github.com/justclaw-it/field-27";
const AUTH = "http://127.0.0.1:9999";
const MAX_BODY = 10 * 1024 * 1024; // Uploads too.
const MAX_MESSAGES = 200;
const ROLES = {
  owner: ["Owner", "Dana Hale", "demo@crewtavo.test", "Everything: quotes, jobs, invoices, marketing and settings"],
  office: ["Office", "Tasha Brooks", "tasha@crewtavo.test", "The schedule, clients and paperwork"],
  lead: ["Crew lead", "Marcus Hale", "marcus@crewtavo.test", "Runs the paving crew's day"],
  crew: ["Crew member", "Luis Ortega", "luis@crewtavo.test", "My day, time clock and job notes, best on a phone"],
  sub: ["Subcontractor", "Ray Lines", "sub-5ab00000-0000-4000-8000-000000000001@subs.invalid", "Job offers and pay for an outside striping company"],
};
const messages = [];

const escape = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (res, status, body) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
const page = (res, title, body, status = 200) =>
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" }).end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>
body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px 16px 80px;color:#1d2319;background:#f6f7f4}h1{font-size:24px}a{color:#2c611a}
.card{display:block;background:#fff;border:1px solid #d9ddd3;border-radius:10px;padding:14px 16px;margin:12px 0;color:inherit;text-decoration:none}a.card:hover,a.card:focus{border-color:#2c611a}
.muted{color:#5b6455;font-size:14px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:8px 0 0}</style><body>${body}</body></html>`);

async function read(req, max) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new Error("too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** A new session for one of the sample people, made with the server's key. */
async function signIn(email) {
  const post = async (path, body, headers = {}) => {
    const res = await fetch(`${AUTH}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Auth ${path}: ${res.status}`);
    return res.json();
  };
  const link = await post("/admin/generate_link", { type: "magiclink", email }, { Authorization: `Bearer ${process.env.SERVICE_KEY}` });
  return post("/verify", { type: "magiclink", token_hash: link.hashed_token });
}

const bar = (role) => `<style>#demo-bar{bottom:8px}@media(max-width:760px){#demo-bar{bottom:76px}}</style><div id="demo-bar" style="position:fixed;z-index:2147483000;left:50%;transform:translateX(-50%);display:flex;gap:14px;white-space:nowrap;background:#1d2319;color:#fff;font:13px/1 system-ui,sans-serif;padding:10px 14px;border-radius:999px;box-shadow:0 2px 10px #0005">
<span>Demo: ${escape(ROLES[role]?.[0] ?? "sample data")}</span><a style="color:#b9e6a5" href="/demo">Switch role</a><a style="color:#b9e6a5" href="/demo/outbox" target="_blank">Outbox</a><a style="color:#b9e6a5" href="${SOURCE}" target="_blank" rel="noopener">Source</a></div>`;

function forward(req, res, role) {
  if (Number(req.headers["content-length"] ?? 0) > MAX_BODY) {
    // Read and dropped, so the browser gets the answer rather than a broken connection.
    req.resume();
    return req.on("end", () => json(res, 413, { statusCode: "413", error: "Too large", message: "Files in the demo can be up to 10 MB." }));
  }
  const wantsPage = req.method === "GET" && (req.headers.accept ?? "").includes("text/html");
  const headers = { ...req.headers, "x-forwarded-for": req.headers["x-forwarded-for"] ?? req.socket.remoteAddress };
  if (wantsPage) {
    delete headers["accept-encoding"]; // So the bar can be added.
    delete headers["if-none-match"];
  }
  const upstream = http.request({ host: "127.0.0.1", port: 3000, method: req.method, path: req.url, headers }, async (reply) => {
    const isPage = wantsPage && reply.statusCode === 200 && (reply.headers["content-type"] ?? "").includes("text/html") && !req.url.startsWith("/book/");
    if (!isPage) {
      res.writeHead(reply.statusCode, reply.headers);
      return reply.pipe(res);
    }
    const html = (await read(reply, 50 * 1024 * 1024)).toString("utf8");
    const at = html.lastIndexOf("</body>");
    const out = { ...reply.headers };
    for (const name of ["content-length", "transfer-encoding", "etag", "last-modified"]) delete out[name];
    res.writeHead(200, out).end(at < 0 ? html : html.slice(0, at) + bar(role) + html.slice(at));
  });
  upstream.on("error", () => (res.headersSent ? res.destroy() : page(res, "Starting", "<h1>The demo is starting</h1><p>Reload in a few seconds.</p>", 503)));
  res.on("close", () => upstream.destroy());
  let size = 0;
  req.on("data", (chunk) => {
    if ((size += chunk.length) > MAX_BODY) upstream.destroy(); // Sent without saying how big it is.
  });
  req.pipe(upstream);
}

http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://door");
    const role = /(?:^|;\s*)demo_role=(\w+)/.exec(req.headers.cookie ?? "")?.[1];
    if (pathname === "/demo/ready") {
      const ok = await fetch("http://127.0.0.1:3000/api/health", { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
      return json(res, ok ? 200 : 503, { ok });
    }
    if (pathname === "/" && req.method === "GET" && !role) return res.writeHead(302, { Location: "/demo/as/owner", "Cache-Control": "no-store" }).end();
    if (pathname === "/demo") {
      return page(res, "Choose a role", `<h1>Look around as…</h1><p class="muted">Acme Paving is made up. Change anything you like: this copy is yours alone and is deleted when the demo ends.</p>${Object.entries(ROLES).map(([id, [label, name, , about]]) => `<a class="card" href="/demo/as/${id}"><strong>${label}</strong> · ${name}${id === role ? " (you now)" : ""}<br><span class="muted">${about}</span></a>`).join("")}<p><a href="/demo/outbox">Outbox</a> · <a href="${SOURCE}">Source code</a></p>`);
    }
    const as = /^\/demo\/as\/(\w+)$/.exec(pathname)?.[1];
    if (as && Object.hasOwn(ROLES, as)) {
      const session = JSON.stringify(await signIn(ROLES[as][2])).replace(/</g, "\\u003c");
      res.setHeader("Set-Cookie", `demo_role=${as}; Path=/; SameSite=Lax; HttpOnly`);
      // Where supabase-js keeps a sign-in (apps/web/src/lib/api.ts).
      return page(res, "Signing in", `<p>Signing you in…</p><script>localStorage.clear();localStorage.setItem("sb-"+location.hostname.split(".")[0]+"-auth-token",JSON.stringify(${session}));location.replace("/")</script>`);
    }
    if (pathname === "/demo/outbox") {
      return page(res, "Demo outbox", `<h1>Outbox</h1><p class="muted">Every email and text the demo would have sent. Nothing leaves this sandbox.</p>${messages.map((m) => `<div class="card"><strong>${escape(m.subject)}</strong><br><span class="muted">${m.text ? "Text" : "Email"} to ${escape(m.to)} · ${m.at}</span><pre>${escape(m.body).replace(/https?:\/\/[^\s<]+/g, (link) => `<a href="${link}" target="_blank" rel="noopener">${link}</a>`)}</pre></div>`).join("") || "<p>Nothing yet. Send a quote or an invoice, then reload this page.</p>"}<p><a href="/">Back to the app</a></p>`);
    }
    forward(req, res, role);
  } catch (error) {
    console.error("door:", error.message);
    if (!res.headersSent) page(res, "Something went wrong", "<h1>That didn't work</h1><p><a href='/demo'>Try again</a></p>", 500);
  }
}).listen(8080, "0.0.0.0");

// Where the app sends email and texts (its Mailpit setting), and where its calls to outside services end.
http.createServer(async (req, res) => {
  try {
    if (req.method !== "POST" || req.url !== "/api/v1/send") {
      req.resume();
      console.log(`Turned down a call to an outside service: ${req.method} ${req.url.split("?")[0]}`);
      return json(res, 503, { error: { message: "Outside services are switched off in the demo." }, message: "Outside services are switched off in the demo." });
    }
    const mail = JSON.parse(await read(req, 30 * 1024 * 1024));
    const to = mail.To?.[0]?.Email ?? "";
    const text = to.endsWith("@sms.local");
    messages.unshift({ at: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC", to: text ? mail.Subject.replace(/^Text to /, "") : to, subject: text ? "Text message" : mail.Subject, body: mail.Text, text });
    messages.length = Math.min(messages.length, MAX_MESSAGES);
    json(res, 200, { ID: crypto.randomUUID() });
  } catch {
    if (!res.headersSent) json(res, 400, { error: "unreadable" });
  }
}).listen(8025, "127.0.0.1");
