// The network around the board: the home router, a phone, the home server
// with its MQTT broker, and the PC. All of it runs in the simulator.
import { useEffect, useState } from "react";
import { t } from "../i18n";
import type { Project } from "../editor/model";
import type { Entity, NetView } from "../sim/protocol";
import type { Runner } from "../sim/useRunner";
import { RELEASE } from "../book/files";
import { Ble } from "./Ble";
import { Ai, Telegram } from "./Chat";
import { Phone } from "./Phone";
import type { NetTab } from "./uses";

const TABS: [NetTab, string][] = [
  ["router", t("공유기")],
  ["phone", t("휴대폰")],
  ["ble", t("블루투스")],
  ["mqtt", "MQTT"],
  ["telegram", t("텔레그램")],
  ["ai", "AI"],
  ["pc", "PC"],
];

export function NetPanel({ runner, project, tab, setTab }: { runner: Runner; project: Project; tab: NetTab; setTab: (tab: NetTab) => void }) {
  const { net } = runner;
  return (
    <section className="net" aria-label={t("네트워크")}>
      <div className="code-tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {net && (
        <div className="net-body">
          {tab === "router" && <Router runner={runner} net={net} />}
          {/* Stays: its page goes on while another tab is open. */}
          <div className="phone" hidden={tab !== "phone"}><Phone key={project.from?.title} runner={runner} net={net} /></div>
          {tab === "ble" && <Ble runner={runner} net={net} />}
          {tab === "mqtt" && <Mqtt runner={runner} net={net} />}
          {tab === "telegram" && <Telegram runner={runner} net={net} />}
          {tab === "ai" && <Ai runner={runner} net={net} />}
          {tab === "pc" && <Pc runner={runner} net={net} project={project} />}
        </div>
      )}
    </section>
  );
}

export const seconds = (net: NetView, at: number) => t("{n}초 전", { n: Math.max(0, Math.round((net.now - at) / 1000)) });

/** A text that takes effect when it is finished. */
function Setting({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const done = () => text !== value && onChange(text);
  return (
    <label className="prop">
      {label}
      <input value={text} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} autoCapitalize="off" autoComplete="off" spellCheck={false} />
    </label>
  );
}

function Router({ runner, net }: { runner: Runner; net: NetView }) {
  const { router, board, ap } = net;
  const change = (c: Partial<NetView["router"]>) => runner.act({ do: "router", change: c });
  return (
    <>
      <p data-testid="net-status">
        {board.joined
          ? board.ip
            ? t("피코가 접속해 있습니다: {ip}", { ip: board.ip })
            : t("피코가 접속해 주소를 받는 중입니다.")
          : t("피코가 접속해 있지 않습니다.")}
        {board.joined && board.name && ` (${board.name})`}
      </p>
      {ap && <p>{t("피코가 AP를 켰습니다: {ssid}. 휴대폰 탭에서 접속할 수 있습니다.", { ssid: ap.ssid })}</p>}
      <button aria-pressed={router.on} onClick={() => change({ on: !router.on })}>{router.on ? t("공유기 끄기") : t("공유기 켜기")}</button>{" "}
      <button aria-pressed={router.wan} onClick={() => change({ wan: !router.wan })}>{router.wan ? t("인터넷 선 빼기") : t("인터넷 선 꽂기")}</button>
      <div className="net-row">
        <Setting label={t("Wi-Fi 이름(SSID)")} value={router.ssid} onChange={(ssid) => ssid && change({ ssid })} />
        <Setting label={t("비밀번호")} value={router.password} onChange={(password) => change({ password })} />
      </div>
      <label className="prop">
        {t("피코가 받는 신호 세기: {n} dBm", { n: router.rssi })}
        <input type="range" min={-95} max={-30} value={router.rssi} onChange={(e) => change({ rssi: Number(e.target.value) })} />
      </label>
      <p className="hint">{t("시뮬레이터 안에만 있는 공유기입니다. 여러분의 Wi-Fi와 인터넷에는 접속하지 않습니다. 시각은 이 기기의 시각이고, 날씨는 지어낸 값입니다.")}</p>
    </>
  );
}

function Mqtt({ runner, net }: { runner: Runner; net: NetView }) {
  const [broker, setBroker] = useState<"home" | "public">("home");
  const [topic, setTopic] = useState("");
  const [payload, setPayload] = useState("");
  const [retain, setRetain] = useState(false);
  const devices = [...new Set(net.entities.map((e) => e.device))];
  return (
    <>
      {devices.map((d) => (
        <div className="ha-card" key={d}>
          <h3>{t("홈 어시스턴트: {device}", { device: d })}</h3>
          {net.entities.filter((e) => e.device === d).map((e) => <EntityRow key={e.id} entity={e} runner={runner} />)}
        </div>
      ))}
      <form
        className="net-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (topic) runner.act({ do: "publish", broker, topic, payload, retain });
        }}
      >
        <select value={broker} onChange={(e) => setBroker(e.target.value as "home")} aria-label={t("브로커")}>
          <option value="home">192.168.0.50</option>
          <option value="public">test.mosquitto.org</option>
        </select>
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={t("토픽")} aria-label={t("토픽")} autoCapitalize="off" spellCheck={false} />
        <input value={payload} onChange={(e) => setPayload(e.target.value)} placeholder={t("메시지")} aria-label={t("메시지")} autoCapitalize="off" spellCheck={false} />
        <label><input type="checkbox" checked={retain} onChange={(e) => setRetain(e.target.checked)} /> retain</label>
        <button disabled={!topic}>{t("발행")}</button>
      </form>
      <h3>{t("오간 메시지")}</h3>
      {!net.messages.length && <p className="hint">{t("아직 없습니다. 집 브로커는 192.168.0.50, 사용자는 pico, 비밀번호는 pico-password입니다.")}</p>}
      <ul className="net-log" data-testid="mqtt-log">
        {net.messages.slice(-80).reverse().map((m, i) => (
          <li key={net.messages.length - i}>
            <button className="topic" title={t("이 토픽으로 발행하기")} onClick={() => (setTopic(m.topic), setBroker(m.broker))}>{m.topic}</button>
            <code>{m.payload.length > 160 ? `${m.payload.slice(0, 160)}…` : m.payload || t("(빈 메시지)")}</code>
            <small>{m.from === "page" ? t("이 화면") : m.from}{m.retain && " · retain"} · {seconds(net, m.at)}</small>
          </li>
        ))}
      </ul>
      <label className="hint">
        <input type="checkbox" checked={net.anonymous} onChange={(e) => runner.act({ do: "anonymous", on: e.target.checked })} />{" "}
        {t("집 브로커에 로그인하지 않아도 접속을 허용합니다")}
      </label>
    </>
  );
}

function EntityRow({ entity: e, runner }: { entity: Entity; runner: Runner }) {
  const [moving, setMoving] = useState<string | null>(null);
  const isOn = e.state === e.on;
  const set = (value: boolean | string) => runner.act({ do: "command", id: e.id, value });
  return (
    <div className="ha-row" data-testid={`ha-${e.component}`}>
      <span>{e.name}</span>
      {!e.online ? (
        <em>{t("사용할 수 없음")}</em>
      ) : e.component === "switch" ? (
        <button aria-pressed={isOn} onClick={() => set(!isOn)}>{isOn ? t("켜짐") : t("꺼짐")}</button>
      ) : e.component === "cover" ? (
        <label>
          <input
            type="range" min={0} max={100} aria-label={e.name}
            value={moving ?? e.state ?? 0}
            onChange={(ev) => setMoving(ev.target.value)}
            onPointerUp={() => moving !== null && (set(moving), setMoving(null))}
            onKeyUp={() => moving !== null && (set(moving), setMoving(null))}
          />{" "}
          {moving ?? e.state ?? "?"}%
        </label>
      ) : (
        <b>{e.state === null ? t("알 수 없음") : e.component === "binary_sensor" ? (isOn ? t("켜짐") : t("꺼짐")) : `${e.state} ${e.unit}`}</b>
      )}
    </div>
  );
}

function Pc({ runner, net, project }: { runner: Runner; net: NetView; project: Project }) {
  const [version, setVersion] = useState("1.0.0");
  const [key, setKey] = useState("change-this-key");
  const release = project.files.filter((f) => f.path.startsWith(RELEASE));
  return (
    <>
      <p className="hint">{t("주소가 192.168.0.10인 PC입니다. 포트 8000의 웹 서버와 모든 UDP 포트로 받습니다.")}</p>
      {release.length > 0 && (
        <form
          className="net-form"
          onSubmit={(e) => {
            e.preventDefault();
            runner.act({ do: "release", version, key, files: Object.fromEntries(release.map((f) => [f.path.slice(RELEASE.length), f.text])) });
          }}
        >
          <h3>{t("새 버전 배포")}</h3>
          <p className="hint">{t("코드 탭의 {files}에 버전과 서명을 붙여 웹 서버에 올립니다.", { files: release.map((f) => f.path).join(", ") })}</p>
          <input value={version} onChange={(e) => setVersion(e.target.value)} aria-label={t("버전")} size={8} />
          <input value={key} onChange={(e) => setKey(e.target.value)} aria-label={t("서명 키")} spellCheck={false} />
          <button disabled={!version}>{t("배포")}</button>
          <span className="hint">{net.version ? t("지금 배포된 버전: {version}", { version: net.version }) : t("아직 배포한 버전이 없습니다.")}</span>
        </form>
      )}
      {net.streams.map((s) => (
        <p key={s.port} data-testid="udp">
          <b>UDP {s.port}</b> {t("{ip}에서 {n}개, {kb} KB", { ip: s.from, n: s.packets, kb: (s.bytes / 1024).toFixed(1) })}
          <br />
          <code>{[...s.last].map((b) => b.toString(16).padStart(2, "0")).join(" ")}…</code>
        </p>
      ))}
      <h3>{t("웹 서버가 받은 요청")}</h3>
      {!net.pcLog.length && <p className="hint">{t("아직 없습니다.")}</p>}
      <ul className="net-log" data-testid="pc-log">
        {net.pcLog.slice(-80).reverse().map((l, i) => (
          <li key={net.pcLog.length - i}><code>{l.text}</code><small>{l.from} · {seconds(net, l.at)}</small></li>
        ))}
      </ul>
    </>
  );
}
