// Two conversations: Telegram's chat with the board's bot (chapter 46), and the
// agent on the PC that uses a board's tools (chapter 36). The model behind both
// is an imitation that looks for a few words (host/net/model.mjs).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "../i18n";
import type { NetView } from "../sim/protocol";
import type { Runner } from "../sim/useRunner";
import { seconds } from "./NetPanel";

/** Chat ids of `host/net/telegram.mjs`. */
const OWNER = 1001;
const STRANGER = 4242;
const TOKEN = "change-this-token";

const IDEAS = [t("조명 켜 줘"), t("블라인드 반만 열어 줘"), t("아까 켠 조명 꺼 줘"), t("지금 온도 몇 도야?"), t("28도 넘으면 블라인드 닫아 줘"), t("전열기 10분 켜 줘")];

/** Bubbles that stay at the newest one, unless the reader scrolled up. */
function Bubbles({ count, children }: { count: number; children: ReactNode }) {
  const box = useRef<HTMLUListElement>(null);
  const end = useRef(true);
  useEffect(() => {
    if (end.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count]);
  return (
    <ul
      className="chat" ref={box} data-testid="chat" aria-live="polite"
      onScroll={(e) => (end.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 30)}
    >
      {children}
    </ul>
  );
}

function Say({ ideas, disabled, onSay, children }: { ideas: string[]; disabled?: boolean; onSay: (text: string) => void; children?: ReactNode }) {
  const [text, setText] = useState("");
  return (
    <>
      <form
        className="net-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || disabled) return;
          onSay(text.trim());
          setText("");
        }}
      >
        {children}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("메시지")} aria-label={t("메시지")} autoComplete="off" />
        <button disabled={disabled || !text.trim()}>{t("보내기")}</button>
      </form>
      <div className="ideas">
        {ideas.map((x) => <button key={x} disabled={disabled} onClick={() => onSay(x)}>{x}</button>)}
      </div>
    </>
  );
}

export function Telegram({ runner, net }: { runner: Runner; net: NetView }) {
  const [chat, setChat] = useState(OWNER);
  const { messages, waiting, polling } = net.telegram;
  const shown = messages.filter((m) => m.chat === chat);
  return (
    <>
      <p className="hint" data-testid="bot-status">
        {polling ? t("봇이 새 메시지를 기다리고 있습니다.") : t("지금은 메시지를 가져가는 봇이 없습니다.")}
        {waiting > 0 && ` ${t("가져가지 않은 메시지 {n}개", { n: waiting })}`}
      </p>
      <Bubbles count={shown.length} key={chat}>
        {!shown.length && <li className="hint">{t("봇에게 보낸 메시지가 여기에 보입니다. 피코가 꺼져 있을 때 보내면 서버에 쌓입니다.")}</li>}
        {shown.map((m, i) => (
          <li key={i} className={m.bot ? "them" : "me"}><span>{m.text}</span></li>
        ))}
      </Bubbles>
      <Say ideas={[...IDEAS, "/status", "/rules"]} onSay={(text) => runner.act({ do: "telegram", chat, text })}>
        <select value={chat} onChange={(e) => setChat(Number(e.target.value))} aria-label={t("보내는 사람")}>
          <option value={OWNER}>{t("나 ({id})", { id: OWNER })}</option>
          <option value={STRANGER}>{t("모르는 사람 ({id})", { id: STRANGER })}</option>
        </select>
      </Say>
      <p className="hint">{t("시뮬레이터 안에만 있는 텔레그램입니다. 실제 계정이나 서버에는 접속하지 않습니다. 토큰과 chat_id는 secrets.json에 넣어 두었습니다.")}</p>
    </>
  );
}

export function Ai({ runner, net }: { runner: Runner; net: NetView }) {
  const [token, setToken] = useState(TOKEN);
  const { models, agent, board } = net;
  return (
    <>
      <p className="hint">{t("진짜 AI가 아닙니다. 조명, 블라인드, 전열기, 온도, 규칙에 관한 정해 둔 낱말만 찾아 도구를 고르고, 토큰 수와 걸리는 시간은 어림한 값입니다.")}</p>
      <h3>{t("PC의 에이전트 (36장)")}</h3>
      <Bubbles count={agent.log.length}>
        {!agent.log.length && <li className="hint">{t("피코에서 ch36_tool_server.py를 실행하고 말을 걸면, PC의 에이전트가 피코의 도구를 호출합니다.")}</li>}
        {agent.log.map((m, i) => (
          <li key={i} className={m.who === "me" ? "me" : m.who === "agent" ? "them" : "note"}>
            <span>{m.who === "error" ? problem(m.text) : m.text}</span>
          </li>
        ))}
      </Bubbles>
      <Say ideas={IDEAS.slice(0, 4)} disabled={agent.busy || !board.ip} onSay={(text) => runner.act({ do: "agent", ip: board.ip!, token, text })}>
        <input value={token} onChange={(e) => setToken(e.target.value)} aria-label="TOOL_TOKEN" spellCheck={false} autoCapitalize="off" />
      </Say>
      <h3>{t("LLM이 받은 요청 (46장)")}</h3>
      <button aria-pressed={models.up} onClick={() => runner.act({ do: "models", up: !models.up })}>{models.up ? t("Claude API 멈추기") : t("Claude API 다시 켜기")}</button>
      {!models.log.length && <p className="hint">{t("아직 없습니다. Claude API는 api.anthropic.com, Ollama는 192.168.0.10의 gemma4:e4b입니다.")}</p>}
      <ul className="net-log" data-testid="model-log">
        {models.log.slice().reverse().map((l, i) => (
          <li key={models.log.length - i}>
            <span>{l.asked}</span>
            <code>→ {l.answered}</code>
            <small>{l.who}{l.status === 200 ? ` · ${t("입력 {a}토큰, 출력 {b}토큰", { a: l.input, b: l.output })}` : ` · ${l.status}`} · {seconds(net, l.at)}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

const problem = (what: string) =>
  what === "HTTP 401" ? t("피코가 토큰을 받아들이지 않았습니다(401).")
  : what === "refused" ? t("연결이 거절되었습니다. 피코에서 도구 서버가 돌고 있는지 확인하세요.")
  : what === "steps" ? t("도구를 너무 여러 번 호출해 멈췄습니다.")
  : t("피코와 이야기하지 못했습니다: {what}", { what });
