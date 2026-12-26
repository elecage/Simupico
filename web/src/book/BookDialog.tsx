// Choosing what to work on: the textbook's programs by chapter, the
// student's own projects, a new one or a file.
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import type { Project } from "../editor/model";
import { myProjects, removeProject, type Saved } from "../editor/store";
import { chapterOf, LESSONS } from "../lessons/lessons";
import { doneLessons } from "../lessons/done";
import { boardOnly, bookIndex, chapterTitle, openProgram, ownWiring, wired, type Chapter, type Program } from "./files";

const NEEDS: Record<NonNullable<Program["needs"]>, string> = {
  viper: t("viper 코드 준비 중"),
};

interface Props {
  onOpen: (p: Project, name: string) => void;
  onOpenSaved: (p: Saved) => void;
  onLesson: (id: string) => void;
  onNew: () => void;
  onFile: (f: File) => void;
  onClose: () => void;
}

export function BookDialog({ onOpen, onOpenSaved, onLesson, onNew, onFile, onClose }: Props) {
  const [done] = useState(doneLessons);
  const dialog = useRef<HTMLDialogElement>(null);
  const [chapters, setChapters] = useState<Chapter[] | null>(null);
  const [mine, setMine] = useState<Saved[]>([]);
  const [query, setQuery] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    bookIndex().then(setChapters, (e: Error) => setFailure(e.message));
    void myProjects().then(setMine);
  }, []);

  const q = query.trim().toLowerCase();
  const found = (c: Chapter) =>
    !q || `${c.id} ${chapterTitle(c.id)}`.toLowerCase().includes(q)
      ? c.programs
      : c.programs.filter((p) => `${p.app ?? ""} ${p.entry} ${p.title}`.toLowerCase().includes(q));

  const open = async (c: Chapter, p: Program) => {
    setBusy(`${c.id}/${p.app ?? ""}/${p.entry}`);
    try {
      onOpen(await openProgram(c, p), p.app ? `${p.app}/${p.entry}` : p.entry);
    } catch (e) {
      setFailure((e as Error).message);
      setBusy("");
    }
  };

  return (
    <dialog ref={dialog} className="book" onClose={onClose} aria-label={t("프로젝트 열기")}>
      <header>
        <h2>{t("프로젝트 열기")}</h2>
        <button onClick={() => dialog.current?.close()} aria-label={t("닫기")}>✕</button>
      </header>
      <div className="book-start">
        <button onClick={onNew}>{t("새 프로젝트")}</button>
        <label className="file-btn">
          {t("파일 열기")}
          <input type="file" accept=".json,.py" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("장이나 프로그램 찾기")} aria-label={t("장이나 프로그램 찾기")} />
      </div>
      {failure && <p className="error">{failure}</p>}
      {mine.length > 0 && !q && (
        <details>
          <summary>{t("내가 고친 프로젝트 {n}개", { n: mine.length })}</summary>
          <ul>
            {mine.map((p) => (
              <li key={p.id}>
                <button className="program" onClick={() => onOpenSaved(p)}>
                  <b>{p.name}</b>
                  <span>{new Date(p.edited).toLocaleString()}</span>
                </button>
                <button
                  aria-label={t("{name} 지우기", { name: p.name })}
                  onClick={() => {
                    if (!window.confirm(t("{name|을/를} 지울까요? 되돌릴 수 없습니다.", { name: p.name }))) return;
                    void removeProject(p.id).then(() => setMine((m) => m.filter((x) => x.id !== p.id)));
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <h3>{t("「라즈베리파이 피코 2W 레이드」의 프로그램")}</h3>
      {!chapters && !failure && <p className="hint">{t("불러오는 중…")}</p>}
      {chapters?.map((c) => {
        const programs = found(c);
        const all = LESSONS.filter((l) => chapterOf(l.id) === c.id);
        const tasks = programs === c.programs ? all : all.filter((l) => l.title.toLowerCase().includes(q));
        if (!programs.length && !tasks.length) return null;
        const ready = wired(c.id) || boardOnly(c.id);
        return (
          <details key={c.id} open={q ? true : undefined}>
            <summary>
              <span className="chapter-no">{Number(c.id.slice(2))}</span> {chapterTitle(c.id)}
              {all.length > 0 && <em className="count">{t("실습 {a}/{b}", { a: all.filter((l) => done.has(l.id)).length, b: all.length })}</em>}
              {!ready && <em>{t("배선 준비 중")}</em>}
            </summary>
            <ul>
              {tasks.map((l) => (
                <li key={l.id}>
                  <button className="program lesson-item" onClick={() => onLesson(l.id)}>
                    <b>{t("실습 {n}", { n: l.id.split("-")[1] })}</b>
                    <span>{l.title}</span>
                    {done.has(l.id) && <em className="done">✓ {t("해냄")}</em>}
                  </button>
                </li>
              ))}
              {programs.map((p) => (
                <li key={`${p.app}/${p.entry}`}>
                  <button className="program" disabled={!!busy} onClick={() => void open(c, p)}>
                    <b>{p.app ? `${p.app}/${p.entry}` : p.entry}</b>
                    <span>{p.title}</span>
                    {p.needs && <em>{NEEDS[p.needs]}</em>}
                    {ownWiring(p) && <em>{t("배선을 바꿔야 함")}</em>}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      <p className="hint">
        <a href="./book/licenses.txt" target="_blank" rel="noreferrer">{t("오픈소스 라이선스")}</a>
      </p>
    </dialog>
  );
}
