// An exercise beside the student's code: the goal, hints one at a time, and
// the check with what each goal lacks.
import { useEffect, useRef, useState } from "react";
import { circuit } from "../book/circuits";
import { boardFiles, chapterTitle } from "../book/files";
import { toCircuit, type Project } from "../editor/model";
import { t } from "../i18n";
import { boardSignals, busCatalog } from "../parts";
import type { Task } from "../../../host/judge.mjs";
import type { CheckAnswer } from "./check.worker";
import SECRETS from "../../board/secrets.py?raw";
import { doneLessons, markDone } from "./done";
import { chapterOf, grade, LESSONS, story, type Lesson, type Result } from "./lessons";
import { Rec } from "./record";

/** A program that takes longer than this to simulate is given up (ms). */
const PATIENCE_MS = 60_000;

export const lessonProject = (l: Lesson): Project => ({ ...circuit(l.circuit), files: [{ path: "main.py", text: l.code }, ...(l.secrets ? [{ path: "secrets.py", text: SECRETS }] : [])], entry: "main.py", lesson: l.id });

interface Props {
  lesson: Lesson;
  project: Project;
  onOpen: (id: string, again?: boolean) => void;
}

export function LessonPanel({ lesson, project, onOpen }: Props) {
  const [hints, setHints] = useState(0);
  const [results, setResults] = useState<Result[] | null>(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const [done, setDone] = useState(() => doneLessons().has(lesson.id));
  const stop = useRef(() => {});
  useEffect(() => () => stop.current(), []);

  // What was found belongs to the program and circuit it was found with.
  const { files, parts, wires, entry } = project;
  useEffect(() => {
    stop.current();
    setResults(null);
    setFailure("");
  }, [files, parts, wires, entry]);

  const check = async () => {
    stop.current();
    setBusy(true);
    setResults(null);
    setFailure("");
    const worker = new Worker(new URL("./check.worker.ts", import.meta.url), { type: "module" });
    let over = false;
    const finish = (then: () => void) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      worker.terminate();
      stop.current = () => {};
      setBusy(false);
      then();
    };
    const timer = setTimeout(() => finish(() => setFailure(t("확인하는 데 너무 오래 걸려 멈췄습니다."))), PATIENCE_MS);
    stop.current = () => finish(() => {});
    worker.onerror = (e) => finish(() => setFailure(e.message || "worker"));
    worker.onmessage = ({ data }: MessageEvent<CheckAnswer>) =>
      finish(() => {
        if ("failure" in data) return setFailure(data.failure);
        const list = grade(lesson, new Rec(data.recording, files.map((f) => f.text).join("\n")));
        setResults(list);
        if (list.every((r) => !r.problem)) {
          markDone(lesson.id);
          setDone(true);
        }
      });
    try {
      const task: Task = {
        files: await boardFiles(project),
        program: entry,
        circuit: JSON.stringify(toCircuit(project)),
        catalog: JSON.stringify(busCatalog()),
        signals: JSON.stringify(boardSignals()),
        seconds: lesson.seconds,
        script: lesson.script,
      };
      if (!over) worker.postMessage(task);
    } catch (e) {
      finish(() => setFailure((e as Error).message));
    }
  };

  const chapter = chapterOf(lesson.id);
  const next = LESSONS[LESSONS.indexOf(lesson) + 1];
  const passed = results?.every((r) => !r.problem);
  return (
    <section className="lesson" aria-label={t("실습")}>
      <header>
        <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span aria-hidden="true">{open ? "▾" : "▸"}</span> <b>{lesson.title}</b>
        </button>
        {done && <em className="done">✓ {t("해냄")}</em>}
        <button className="check" onClick={() => void check()} disabled={busy}>{busy ? t("확인하는 중…") : t("확인하기")}</button>
      </header>
      {open && (
        <div className="lesson-body">
          <p className="hint">{t("{n}장 {title}, 실습 {k}", { n: Number(chapter.slice(2)), title: chapterTitle(chapter), k: lesson.id.split("-")[1] })}</p>
          <p>{lesson.goal}</p>
          <div role="status">
            {failure && <p className="error">{failure}</p>}
            {results && (
              <ul className="results" data-testid="results">
                {results.map((r) => (
                  <li key={r.label} className={r.problem ? "no" : "yes"}>
                    <span aria-label={r.problem ? t("아직") : t("됨")}>{r.problem ? "✕" : "✓"}</span>
                    <div>{r.label}{r.problem && <small>{r.problem}</small>}</div>
                  </li>
                ))}
              </ul>
            )}
            {results && !passed && lesson.script.length > 0 && <p className="hint" data-testid="story">{t("시험한 순서")}: {story(lesson).join(", ")}</p>}
            {passed && <p className="passed">{t("다 됐습니다.")}{next && <> <button onClick={() => onOpen(next.id)}>{t("다음: {title}", { title: next.title })}</button></>}</p>}
          </div>
          {lesson.hints.slice(0, hints).map((h, i) => <p key={h} className="lesson-hint"><b>{t("힌트 {n}", { n: i + 1 })}</b> {h}</p>)}
          <p className="lesson-more">
            {hints < lesson.hints.length && <button onClick={() => setHints(hints + 1)}>{t("힌트 보기 ({a}/{b})", { a: hints, b: lesson.hints.length })}</button>}
            <button onClick={() => window.confirm(t("코드와 회로를 처음 상태로 새로 열까요? 지금 것은 '내가 고친 프로젝트'에 남습니다.")) && onOpen(lesson.id, true)}>{t("처음부터 다시")}</button>
          </p>
        </div>
      )}
    </section>
  );
}
