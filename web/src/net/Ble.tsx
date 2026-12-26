// The phone's Bluetooth app: finds devices, connects, and shows services as
// nRF Connect does; and what Home Assistant hears of BTHome sensors.
import { useState } from "react";
import { PROP } from "../../../host/net/ble.mjs";
import { t } from "../i18n";
import type { BleChar, BleConnection, BleDevice, BleOp, NetView } from "../sim/protocol";
import type { Runner } from "../sim/useRunner";
import { UART, advLines, asText, hex, meaning, properties, shortUuid, toBytes, uuidName } from "./gatt";

type Do = (...op: BleOp) => void;

const QUANTITIES: Record<string, string> = {
  temperature: t("온도"),
  humidity: t("습도"),
  pressure: t("기압"),
  illuminance: t("조도"),
  battery: t("배터리"),
  voltage: t("전압"),
  moisture: t("수분"),
  motion: t("움직임"),
};

export function Ble({ runner, net }: { runner: Runner; net: NetView }) {
  const { ble } = net;
  const act: Do = (...op) => runner.act({ do: "ble", op });
  return (
    <>
      {ble.bthome.map((d) => (
        <div className="ha-card" key={d.addr} data-testid="bthome">
          <h3>{d.added ? t("홈 어시스턴트: {device}", { device: d.name }) : t("홈 어시스턴트가 발견함: BTHome")}</h3>
          {d.added ? (
            <>
              {d.values.map((v) => (
                <div className="ha-row" key={v.name}>
                  <span>{QUANTITIES[v.name] ?? v.name}</span>
                  <b>{v.binary ? (v.state === "ON" ? t("켜짐") : t("꺼짐")) : `${v.state} ${v.unit}`}</b>
                </div>
              ))}
              <small className="hint">{t("{n}초 전", { n: Math.max(0, Math.round((net.now - d.at) / 1000)) })}</small>
            </>
          ) : (
            <div className="ha-row"><span>{d.name}</span><button onClick={() => act("add", d.addr)}>{t("추가")}</button></div>
          )}
        </div>
      ))}
      {ble.conn ? <Connection conn={ble.conn} act={act} /> : <Scan net={net} act={act} />}
    </>
  );
}

function Scan({ net, act }: { net: NetView; act: Do }) {
  const { ble } = net;
  return (
    <>
      <div className="net-form">
        <button aria-pressed={ble.scanning} onClick={() => act("scan", !ble.scanning)}>{ble.scanning ? t("스캔 중지") : t("스캔")}</button>
        <span className="hint inline">{ble.scanning ? t("휴대폰이 주변의 광고를 듣고 있습니다.") : t("휴대폰의 BLE 앱입니다. 스캔해서 피코를 찾으세요.")}</span>
      </div>
      {ble.ended && <p className="error" role="alert">{ble.ended === "gone" ? t("기기가 응답하지 않아 연결이 끊겼습니다.") : t("기기가 연결을 끊었습니다.")}</p>}
      <ul className="net-log" data-testid="ble-found">
        {ble.found.map((d) => <Device key={d.addr} device={d} now={net.now} connect={() => act("connect", d.addr)} />)}
      </ul>
      {!ble.on && <p className="hint">{t("피코의 블루투스가 꺼져 있습니다. 광고하는 프로그램을 실행하세요.")}</p>}
    </>
  );
}

function Device({ device: d, now, connect }: { device: BleDevice; now: number; connect: () => void }) {
  const lines = [...advLines(d.data), ...advLines(d.rsp)];
  const old = now - d.last > 5000;
  return (
    <li className={old ? "old" : undefined}>
      <div className="ha-row">
        <b>{d.name || "N/A"}</b>
        {d.connectable && <button onClick={connect}>{t("연결")}</button>}
      </div>
      <small>{d.addr} · {d.rssi} dBm · {t("간격 {n} ms", { n: Math.round(d.intervalMs) })}{!d.connectable && ` · ${t("연결을 받지 않음")}`}</small>
      <details>
        <summary>{t("광고 내용")}</summary>
        <dl className="adv">{lines.map(([what, content], i) => <div key={i}><dt>{what}</dt><dd>{content}</dd></div>)}</dl>
      </details>
    </li>
  );
}

function Connection({ conn, act }: { conn: BleConnection; act: Do }) {
  const uart = conn.services.find((s) => s.uuid === UART.service);
  return (
    <>
      <div className="ha-row">
        <b data-testid="ble-conn">{conn.name || conn.addr}</b>
        <button onClick={() => act("disconnect")}>{t("연결 끊기")}</button>
      </div>
      {conn.state === "connecting" ? (
        <p className="hint">{t("연결하고 서비스를 찾는 중…")}</p>
      ) : (
        <>
          <p className="hint">
            {t("MTU {n}: 한 번에 {m}바이트까지", { n: conn.mtu, m: conn.mtu - 3 })}{" "}
            {conn.mtu === 23 && <button onClick={() => act("requestMtu")}>{t("MTU 늘리기")}</button>}
          </p>
          {uart && <Uart conn={conn} chars={uart.chars} act={act} />}
          {conn.services.map((s, i) => (
            <details key={i} open={s.uuid !== "1800" && s.uuid !== "1801" && s !== uart} className="service">
              <summary><b>{uuidName(s.uuid)}</b> <small>{shortUuid(s.uuid)}</small></summary>
              {s.chars.map((c) => <Characteristic key={c.handle} c={c} max={conn.mtu - 3} act={act} />)}
            </details>
          ))}
        </>
      )}
    </>
  );
}

function Characteristic({ c, max, act }: { c: BleChar; max: number; act: Do }) {
  const told = c.props & (PROP.NOTIFY | PROP.INDICATE);
  const says = c.value && meaning(c.uuid, c.value);
  return (
    <div className="char" data-testid={`char-${c.uuid}`}>
      <span>{uuidName(c.uuid)}</span>
      <small>{shortUuid(c.uuid)} · {properties(c.props)}</small>
      <div className="net-form">
        {(c.props & PROP.READ) !== 0 && <button onClick={() => act("read", c.handle)}>{t("읽기")}</button>}
        {told !== 0 && <button aria-pressed={c.subscribed} onClick={() => act("subscribe", c.handle, !c.subscribed)}>{c.subscribed ? t("알림 끄기") : t("알림 켜기")}</button>}
        {c.value && (
          <output>{says && <b>{says} </b>}<code>{c.value.length ? `0x${hex(c.value)}` : t("(빈 값)")}</code></output>
        )}
      </div>
      {(c.props & (PROP.WRITE | PROP.WRITE_NO_RESPONSE)) !== 0 && <Write max={max} label={t("쓸 값")} send={(b) => act("write", c.handle, b)} />}
    </div>
  );
}

function Write({ max, label, send }: { max: number; label: string; send: (bytes: Uint8Array) => void }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"text" | "hex">("text");
  const bytes = toBytes(text, kind);
  const problem = !text ? null : !bytes ? t("01 0A처럼 두 자리씩 쓰세요.") : bytes.length > max ? t("{n}바이트입니다. 한 번에 {m}바이트까지 보냅니다.", { n: bytes.length, m: max }) : null;
  return (
    <form
      className="net-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!bytes || problem || !text) return;
        send(bytes);
      }}
    >
      <select value={kind} onChange={(e) => setKind(e.target.value as "text")} aria-label={t("형식")}>
        <option value="text">{t("글자")}</option>
        <option value="hex">{t("16진수")}</option>
      </select>
      <input value={text} onChange={(e) => setText(e.target.value)} aria-label={label} autoCapitalize="off" autoComplete="off" spellCheck={false} />
      <button disabled={!text || !!problem}>{t("쓰기")}</button>
      {problem && <small className="error">{problem}</small>}
    </form>
  );
}

/** The chat window of apps that know the Nordic UART service. */
function Uart({ conn, chars, act }: { conn: BleConnection; chars: BleChar[]; act: Do }) {
  const [text, setText] = useState("");
  const rx = chars.find((c) => c.uuid === UART.rx);
  const tx = chars.find((c) => c.uuid === UART.tx);
  if (!rx || !tx) return null;
  const lines = conn.log.filter((l) => (l.handle === rx.handle && l.how === "write") || (l.handle === tx.handle && l.how !== "write"));
  return (
    <div className="ha-card uart">
      <h3>UART</h3>
      {!tx.subscribed && <p className="hint">{t("답을 받으려면 TX의 알림을 켜야 합니다.")} <button onClick={() => act("subscribe", tx.handle, true)}>{t("알림 켜기")}</button></p>}
      <ul className="net-log" data-testid="uart-log">
        {lines.slice(-30).map((l, i) => (
          <li key={conn.log.length - lines.length + i} className={l.how === "write" ? "sent" : "got"}>
            <span>{asText(l.value) ?? new TextDecoder().decode(l.value)}</span>
          </li>
        ))}
      </ul>
      <form
        className="net-form"
        onSubmit={(e) => {
          e.preventDefault();
          // As such apps do: a long text goes in pieces that fit.
          const bytes = new TextEncoder().encode(text);
          for (let i = 0; i < bytes.length; i += conn.mtu - 3) act("write", rx.handle, bytes.slice(i, i + conn.mtu - 3));
          setText("");
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="led on" aria-label={t("피코에 보낼 글자")} autoCapitalize="off" autoComplete="off" spellCheck={false} />
        <button disabled={!text}>{t("보내기")}</button>
      </form>
    </div>
  );
}
