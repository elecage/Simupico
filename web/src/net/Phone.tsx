// The phone: which Wi-Fi it is on, and a browser that shows the board's pages.
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import type { NetView, PhoneAnswer, PhoneRequest } from "../sim/protocol";
import type { Runner } from "../sim/useRunner";
import { address, framed, parseHeaders, type FrameMessage } from "./bridge";

/** What Android asks on a new network, to find a page it must show first. */
const PROBE = "http://connectivitycheck.gstatic.com/generate_204";
const MAX_REDIRECTS = 5;
const METHODS = ["GET", "POST", "PUT", "DELETE"];

interface Page {
  url: string;
  status: number;
  ms: number;
  html: boolean;
  text: string;
  seq: number;
}

const FAILURES: Record<string, string> = {
  name: t("이 이름을 가진 장치를 찾지 못했습니다."),
  refused: t("연결이 거절되었습니다. 그 포트에서 기다리는 프로그램이 없습니다."),
  timeout: t("응답이 없습니다. 피코가 켜져 있고 같은 Wi-Fi에 있는지 확인하세요."),
};
const failure = (error: string) => FAILURES[error] ?? t("연결이 끊겨 응답을 받지 못했습니다.");

const JOIN_FAILURES = {
  password: t("비밀번호가 맞지 않습니다."),
  gone: t("AP가 꺼졌습니다."),
  address: t("주소를 받지 못했습니다."),
};

function pretty(text: string, type: string) {
  if (!type.includes("json")) return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

export function Phone({ runner, net }: { runner: Runner; net: NetView }) {
  const { phoneFetch, phoneJoin, act } = runner;
  const [bar, setBar] = useState("");
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState("GET");
  const [headers, setHeaders] = useState("");
  const [body, setBody] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const turn = useRef(0);
  const shown = useRef("");
  shown.current = page?.url ?? address(bar) ?? "";

  // The board's address, as soon as it has one.
  const ip = net.phone.onAp ? "192.168.4.1" : net.board.ip;
  const suggested = useRef("");
  useEffect(() => {
    if (!ip) return;
    const url = `http://${ip}/`;
    setBar((b) => (b === "" || b === suggested.current ? url : b));
    suggested.current = url;
  }, [ip]);

  const go = useCallback(
    async (request: PhoneRequest) => {
      const mine = ++turn.current;
      setBusy(true);
      setError(null);
      let next: PhoneRequest = request;
      let answer: PhoneAnswer;
      for (let i = 0; ; i++) {
        setBar(next.url);
        answer = await phoneFetch(next);
        if (turn.current !== mine) return;
        const to = "status" in answer && [301, 302, 303, 307, 308].includes(answer.status) ? address(answer.headers.location ?? "", next.url) : null;
        if (!to || i >= MAX_REDIRECTS) break;
        next = { url: to };
      }
      setBusy(false);
      if ("error" in answer) {
        setPage(null);
        setError(failure(answer.error));
        return;
      }
      const type = answer.headers["content-type"] ?? "";
      const text = new TextDecoder().decode(answer.body);
      const html = type ? type.includes("html") : /^\s*<(!doctype|html)/i.test(text);
      setPage({ url: next.url, status: answer.status, ms: answer.ms, html, text: html ? text : pretty(text, type), seq: mine });
    },
    [phoneFetch],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent<FrameMessage>) => {
      const from = frame.current?.contentWindow;
      if (!from || e.source !== from || !e.data?.simupico) return;
      const m = e.data;
      const url = address(m.request.url, shown.current);
      if (m.simupico === "go") {
        if (url) void go({ ...m.request, url });
        return;
      }
      const answer = url ? phoneFetch({ ...m.request, url }) : Promise.resolve({ error: "name" });
      void answer.then((a) => frame.current?.contentWindow === from && from.postMessage({ id: m.id, answer: a }, "*"));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [go, phoneFetch]);

  const join = async () => {
    setBusy(true);
    setError(null);
    const problem = await phoneJoin(password);
    setBusy(false);
    if (problem) return setError(JOIN_FAILURES[problem]);
    setPage(null);
    const probe = await phoneFetch({ url: PROBE });
    // An answer to this name means: here is a page to be shown first.
    if ("status" in probe && probe.status !== 204) void go({ url: PROBE });
  };

  return (
    <>
      <div className="net-form">
        <span>{net.phone.onAp ? t("휴대폰 Wi-Fi: {ssid}", { ssid: net.ap?.ssid ?? "" }) : t("휴대폰 Wi-Fi: {ssid} (집)", { ssid: net.router.ssid })}</span>
        {net.phone.onAp && <button onClick={() => act({ do: "home" })}>{t("집 Wi-Fi로")}</button>}
      </div>
      {net.ap && !net.phone.onAp && (
        <form className="net-form" onSubmit={(e) => (e.preventDefault(), void join())}>
          <b>{net.ap.ssid}</b>
          {!net.ap.open && <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("AP 비밀번호")} aria-label={t("AP 비밀번호")} autoCapitalize="off" spellCheck={false} />}
          <button disabled={busy}>{t("피코의 AP에 접속")}</button>
        </form>
      )}
      <form
        className="net-form"
        onSubmit={(e) => {
          e.preventDefault();
          const url = address(bar);
          if (!url) return setError(t("http:// 주소만 열 수 있습니다."));
          void go({ url, method, headers: parseHeaders(headers), ...(method === "GET" || !body ? {} : { body }) });
        }}
      >
        <input className="address" value={bar} onChange={(e) => setBar(e.target.value)} placeholder="http://192.168.0.23/" aria-label={t("휴대폰 브라우저 주소")} autoCapitalize="off" spellCheck={false} inputMode="url" />
        <button disabled={!bar}>{method === "GET" ? t("이동") : method}</button>
      </form>
      <details className="request">
        <summary>{t("요청 바꾸기")}</summary>
        <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label={t("요청 방법")}>
          {METHODS.map((m) => <option key={m}>{m}</option>)}
        </select>
        <textarea value={headers} onChange={(e) => setHeaders(e.target.value)} rows={2} placeholder={"X-Token: change-this-token"} aria-label={t("헤더")} spellCheck={false} />
        {method !== "GET" && <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} placeholder={'{"on": true}'} aria-label={t("본문")} spellCheck={false} />}
      </details>
      {error && <p className="error" role="alert">{error}</p>}
      {busy && !error && <p className="hint">{t("기다리는 중…")}</p>}
      {page && (
        <>
          <small className="hint" data-testid="http-status">{page.status} · {Math.round(page.ms)} ms</small>
          {page.html ? (
            <iframe key={page.seq} ref={frame} title={t("피코가 보낸 웹 페이지")} sandbox="allow-scripts allow-forms allow-modals" srcDoc={framed(page.text)} />
          ) : (
            <pre data-testid="http-body">{page.text}</pre>
          )}
        </>
      )}
    </>
  );
}
