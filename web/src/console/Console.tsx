// The serial console: what the board prints, and a line to answer it with.
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { t } from "../i18n";
import type { Runner } from "../sim/useRunner";

const CTRL_C = "\x03";
const CTRL_D = "\x04";

export function Console({ runner, error, onError }: { runner: Runner; error: string | null; onError: () => void }) {
  const { screen, state, send } = runner;
  useSyncExternalStore(screen.subscribe, screen.snapshot);
  const [line, setLine] = useState("");
  const history = useRef<string[]>([]);
  const at = useRef(0);
  const box = useRef<HTMLPreElement>(null);
  /** Follows the end until the student scrolls up to read. */
  const follow = useRef(true);
  const text = screen.text;
  useEffect(() => {
    const el = box.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [text]);

  const on = state === "running" || state === "prompt";
  const submit = () => {
    if (!on) return;
    send(`${line}\r`);
    if (line && history.current.at(-1) !== line) history.current.push(line);
    at.current = history.current.length;
    follow.current = true;
    setLine("");
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey && e.key === "c" && !window.getSelection()?.toString()) {
      e.preventDefault();
      send(CTRL_C);
    } else if (e.ctrlKey && e.key === "d") {
      e.preventDefault();
      send(CTRL_D);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const next = at.current + (e.key === "ArrowUp" ? -1 : 1);
      if (next < 0 || next > history.current.length) return;
      e.preventDefault();
      at.current = next;
      setLine(history.current[next] ?? "");
    }
  };

  return (
    <section className="console" aria-label={t("시리얼 콘솔")}>
      <div className="console-bar">
        <b>{t("시리얼 콘솔")}</b>
        <span className="spacer" />
        <button onClick={() => send(CTRL_C)} disabled={!on} title={t("도는 프로그램을 멈추고 >>>로 돌아갑니다")}>Ctrl+C</button>
        <button onClick={() => send(CTRL_D)} disabled={state !== "prompt"} title={t("소프트 리셋: main.py가 있으면 다시 시작합니다")}>Ctrl+D</button>
        <button onClick={() => screen.clear()}>{t("지우기")}</button>
      </div>
      <pre
        ref={box}
        data-testid="console-text"
        tabIndex={0}
        aria-live="off"
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
      >
        {text || <span className="dim">{t("print()로 출력한 글자가 여기에 나옵니다.")}</span>}
      </pre>
      {error && (
        <button className="console-error" onClick={onError}>
          {error}
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={line}
          onChange={(e) => setLine(e.target.value)}
          onKeyDown={onKey}
          disabled={!on}
          placeholder={state === "prompt" ? t(">>> 파이썬 명령") : state === "running" ? t("프로그램에 보낼 글자") : t("실행하면 입력할 수 있습니다")}
          aria-label={t("보드로 보낼 글자")}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" disabled={!on}>{t("보내기")}</button>
      </form>
    </section>
  );
}
