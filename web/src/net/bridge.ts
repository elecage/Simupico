// A web page the board serves, shown in a frame that can reach nothing but
// the board: its requests, links and forms go through the virtual phone.
import type { PhoneRequest } from "../sim/protocol";

/** From the frame: a request it makes itself (`id`), or a page to go to. */
export type FrameMessage = { simupico: "fetch"; id: number; request: PhoneRequest } | { simupico: "go"; request: PhoneRequest };

/** Runs in the frame, before the page's own scripts. */
function inFrame() {
  const waiting = new Map<number, [(r: Response) => void, (e: Error) => void]>();
  let last = 0;
  const say = (m: unknown) => window.parent.postMessage(m, "*");
  window.addEventListener("message", (e) => {
    if (e.source !== window.parent) return;
    const { id, answer } = e.data;
    const [good, bad] = waiting.get(id) ?? [];
    waiting.delete(id);
    if (!answer || "error" in answer) return bad?.(new TypeError("Failed to fetch"));
    const empty = [204, 205, 304].includes(answer.status);
    good?.(new Response(empty ? null : answer.body, { status: answer.status, headers: answer.headers }));
  });
  window.fetch = async (input, init) => {
    const from = input instanceof Request ? input : undefined;
    const headers = Object.fromEntries(new Headers(init?.headers ?? from?.headers));
    const raw = init?.body;
    const body = raw == null ? (from && from.method !== "GET" ? await from.text() : undefined) : await new Response(raw).text();
    const id = ++last;
    // (Request gives a relative address as an absolute one of this frame.)
    const request = { url: String(from?.url ?? input), method: (init?.method ?? from?.method ?? "GET").toUpperCase(), headers, body };
    return new Promise<Response>((good, bad) => {
      waiting.set(id, [good, bad]);
      say({ simupico: "fetch", id, request });
    });
  };
  document.addEventListener("click", (e) => {
    const a = e.target instanceof Element && e.target.closest("a[href]");
    if (!a || e.defaultPrevented) return;
    const url = a.getAttribute("href")!;
    if (url.startsWith("#")) return;
    e.preventDefault();
    say({ simupico: "go", request: { url } });
  });
  document.addEventListener("submit", (e) => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const data = new FormData(form, e.submitter);
    const text = new URLSearchParams([...data].map(([k, v]) => [k, String(v)])).toString();
    const url = form.getAttribute("action") ?? "";
    if (form.method === "post") say({ simupico: "go", request: { url, method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: text } });
    else say({ simupico: "go", request: { url: `${url.split("?")[0]}?${text}` } });
  });
}

const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:";

export const framed = (html: string) =>
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>(${inFrame})()</script>${html}`;

/** Lines like `X-Token: abc`. */
export function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) out[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return out;
}

/** What was typed into the address bar, as an address. */
export function address(typed: string, base?: string): string | null {
  const s = typed.trim();
  try {
    const u = base && !/^\w+:\/\//.test(s) ? new URL(s, base) : new URL(/^\w+:\/\//.test(s) ? s : `http://${s}`);
    return u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}
