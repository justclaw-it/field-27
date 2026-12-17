import { describe, expect, it } from "vitest";
import { bugReportUrl, deviceName, SUPPORT_EMAIL } from "../src/lib/problemReport";

// Field-27: problem reports are an email to Two7 Design support, not a public GitHub issue.
const CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

function mail(url: string) {
  expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
  const q = new URLSearchParams(url.slice(url.indexOf("?") + 1));
  return { subject: q.get("subject") ?? "", body: q.get("body") ?? "" };
}

describe("reporting a problem to Two7 Design support", () => {
  it("names the browser and the device in a few words", () => {
    expect(deviceName(CHROME_WINDOWS)).toBe("Chrome on Windows");
    expect(deviceName(SAFARI_IPHONE)).toBe("Safari on iPhone");
    expect(deviceName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0")).toBe("Edge on Mac");
    expect(deviceName("curl/8.0")).toBe("");
  });

  it("goes to mike@two7.design", () => {
    expect(SUPPORT_EMAIL).toBe("mike@two7.design");
  });

  it("from Help, fills in the version and the device", () => {
    const m = mail(bugReportUrl({ version: "0.5.75" }, CHROME_WINDOWS));
    expect(m.subject).toBe("Field-27 problem report");
    expect(m.body).toContain("Version: 0.5.75");
    expect(m.body).toContain("Device: Chrome on Windows");
  });

  it("from the error screen, fills in what it said, with the screen's ids and personal details taken out", () => {
    const url = bugReportUrl(
      {
        version: "0.5.75",
        pathname: "/clients/8b3e6c1d-2f4a-4b5c-9d6e-7f8a9b0c1d2e",
        error: "TypeError: can't read 'name' of undefined (helen@example.com, 540-555-0199, /hub/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc)",
        at: new Date("2026-12-10T15:04:05Z"),
      },
      SAFARI_IPHONE,
    );
    const m = mail(url);
    expect(m.subject).toBe("Something went wrong on /clients/:id");
    expect(m.body).toContain('Field-27 showed "Something went wrong" on the /clients/:id screen.');
    expect(m.body).toContain("Screen: /clients/:id");
    expect(m.body).toContain("Time: 2026-12-10T15:04:05.000Z");
    expect(m.body).toContain("TypeError: can't read 'name' of undefined");
    expect(m.body).toContain("Device: Safari on iPhone");
    for (const secret of ["helen@example.com", "540-555-0199", "eyJhbGci", "8b3e6c1d"]) expect(m.body).not.toContain(secret);
  });

  it("keeps a long error short enough for a mail link", () => {
    const m = mail(bugReportUrl({ pathname: "/jobs", error: "x".repeat(10_000) }, CHROME_WINDOWS));
    expect(m.body.length).toBeLessThanOrEqual(3200);
  });
});
