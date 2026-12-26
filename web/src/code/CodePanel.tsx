// The project's files and the editor. Each file keeps its own undo history
// and cursor until another project is opened.
import { memo, useEffect, useRef, useState, type FormEvent } from "react";
import { isolateHistory, redo, redoDepth, undo, undoDepth } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { t } from "../i18n";
import type { SourceFile } from "../editor/model";
import { goodPath } from "../editor/store";
import { editorSetup, markLine } from "./cm";

export interface CodePanelProps {
  projectId: string;
  files: SourceFile[];
  entry: string;
  /** Line of a file to show and mark; `seq` grows with every request. */
  place: { path: string; line: number; seq: number } | null;
  onFiles: (files: SourceFile[], entry: string) => void;
  /** The textbook's text of a file, if the project began as one of its programs. */
  original?: (path: string) => Promise<string | null>;
  onError: (message: string) => void;
}

type Naming = { what: "add" | "rename"; name: string; problem?: string } | null;

export const CodePanel = memo(function CodePanel({ projectId, files, entry, place, onFiles, original, onError }: CodePanelProps) {
  const [shown, setShown] = useState(entry);
  const [naming, setNaming] = useState<Naming>(null);
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const states = useRef(new Map<string, EditorState>());
  const path = files.some((f) => f.path === shown) ? shown : entry;
  const latest = useRef({ files, entry, path, onFiles });
  latest.current = { files, entry, path, onFiles };
  /** File whose text the view holds. */
  const inView = useRef<string | null>(null);

  const stateOf = (file: SourceFile) => {
    const kept = states.current.get(file.path);
    if (kept && kept.doc.toString() === file.text) return kept;
    return EditorState.create({
      doc: file.text,
      extensions: [
        ...editorSetup(t("{file} 편집", { file: file.path })),
        EditorView.updateListener.of((u) => {
          setDepth({ undo: undoDepth(u.state), redo: redoDepth(u.state) });
          if (!u.docChanged) return;
          const { files, entry, onFiles } = latest.current;
          const text = u.state.doc.toString();
          onFiles(files.map((f) => (f.path === inView.current ? { ...f, text } : f)), entry);
        }),
      ],
    });
  };

  useEffect(() => {
    const v = new EditorView({ parent: host.current! });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
      inView.current = null;
    };
  }, []);

  // Another project: nothing of the old files is kept.
  useEffect(() => {
    states.current.clear();
    inView.current = null;
    setShown(latest.current.entry);
    setNaming(null);
  }, [projectId]);

  useEffect(() => {
    const v = view.current;
    const file = files.find((f) => f.path === path);
    if (!v || !file) return;
    if (inView.current === path && v.state.doc.toString() === file.text) return;
    if (inView.current !== null) states.current.set(inView.current, v.state);
    inView.current = path;
    v.setState(stateOf(file));
    setDepth({ undo: undoDepth(v.state), redo: redoDepth(v.state) });
  }, [path, files, projectId]);

  // Show where a program failed.
  useEffect(() => {
    if (place) setShown(place.path);
  }, [place]);
  useEffect(() => {
    const v = view.current;
    if (!v || !place || inView.current !== place.path) return;
    const line = v.state.doc.line(Math.min(place.line, v.state.doc.lines));
    v.dispatch({ effects: [markLine.of(place.line), EditorView.scrollIntoView(line.from, { y: "center" })] });
  }, [place, path]);

  const finishNaming = (e: FormEvent) => {
    e.preventDefault();
    if (!naming) return;
    let name = naming.name.trim().replace(/^\/+/, "");
    if (name && !/\.[a-z0-9]+$/i.test(name)) name += ".py";
    if (!goodPath(name)) return setNaming({ ...naming, problem: t("글자, 숫자, _, -, .만 쓸 수 있습니다.") });
    if (files.some((f) => f.path === name) && !(naming.what === "rename" && name === path)) {
      return setNaming({ ...naming, problem: t("같은 이름의 파일이 있습니다.") });
    }
    if (naming.what === "add") onFiles([...files, { path: name, text: "" }], entry);
    else if (name !== path) onFiles(files.map((f) => (f.path === path ? { ...f, path: name } : f)), entry === path ? name : entry);
    setShown(name);
    setNaming(null);
    view.current?.focus();
  };

  const remove = () => {
    if (!window.confirm(t("{file|을/를} 지울까요? 되돌릴 수 없습니다.", { file: path }))) return;
    states.current.delete(path);
    onFiles(files.filter((f) => f.path !== path), entry);
    setShown(entry);
  };

  const restore = async () => {
    try {
      const text = await original?.(path);
      const v = view.current;
      if (typeof text !== "string" || !v || inView.current !== path) return;
      // An edit like any other, so undo brings the student's text back.
      if (text !== v.state.doc.toString()) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text }, annotations: isolateHistory.of("full") });
    } catch (e) {
      onError((e as Error).message);
    }
  };

  return (
    <section className="code" aria-label={t("코드")}>
      <div className="code-tabs" role="tablist" aria-label={t("파일")}>
        {files.map((f) => (
          <button key={f.path} role="tab" aria-selected={f.path === path} onClick={() => setShown(f.path)}>
            {f.path === entry && <span className="entry-mark" title={t("실행할 파일")}>▶</span>}
            {f.path}
          </button>
        ))}
        <button onClick={() => setNaming({ what: "add", name: "" })} aria-label={t("파일 추가")} title={t("파일 추가")}>＋</button>
      </div>
      {naming && (
        <form className="code-name" onSubmit={finishNaming}>
          <input
            autoFocus
            value={naming.name}
            onChange={(e) => setNaming({ what: naming.what, name: e.target.value })}
            placeholder="lib/button.py"
            aria-label={t("파일 이름")}
            autoCapitalize="off"
            spellCheck={false}
          />
          <button type="submit">{naming.what === "add" ? t("추가") : t("바꾸기")}</button>
          <button type="button" onClick={() => setNaming(null)}>{t("취소")}</button>
          {naming.problem && <span className="error">{naming.problem}</span>}
        </form>
      )}
      <div className="code-tools">
        <button disabled={!depth.undo} onClick={() => view.current && undo(view.current)}>{t("되돌리기")}</button>
        <button disabled={!depth.redo} onClick={() => view.current && redo(view.current)}>{t("다시 하기")}</button>
        {original && <button onClick={() => void restore()} title={t("이 파일을 교재에 있던 내용으로 되돌립니다")}>{t("원래대로")}</button>}
        <span className="spacer" />
        {path !== entry && path.endsWith(".py") && <button onClick={() => onFiles(files, path)}>{t("실행할 파일로")}</button>}
        <button onClick={() => setNaming({ what: "rename", name: path })}>{t("이름 바꾸기")}</button>
        <button disabled={path === entry} onClick={remove}>{t("삭제")}</button>
      </div>
      <div className="code-view" ref={host} data-testid="code-view" />
    </section>
  );
});
