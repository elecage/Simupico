import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BookDialog } from "./book/BookDialog";
import { bookIndex, chapterTitle, newProject, openProgram, originalText } from "./book/files";
import { circuit } from "./book/circuits";
import { CodePanel } from "./code/CodePanel";
import { Console } from "./console/Console";
import { errorPlace } from "./console/screen";
import { Canvas, type Tap } from "./editor/Canvas";
import { CATEGORY_LABEL, freeSpot, WIRE_COLORS } from "./editor/edits";
import { useCircuitHistory } from "./editor/history";
import { Inspector } from "./editor/Inspector";
import { newId, pinKey, type PinRef, type Project, type SourceFile } from "./editor/model";
import { projectNets } from "./editor/nets";
import { download, lastProject, myProjects, newProjectId, parse, saveInBrowser, serialize, type Saved } from "./editor/store";
import { typingIn } from "./editor/typing";
import { t } from "./i18n";
import { LangSelect } from "./i18n/LangSelect";
import { NetPanel } from "./net/NetPanel";
import { LESSON_BY_ID } from "./lessons/lessons";
import { LessonPanel, lessonProject } from "./lessons/LessonPanel";
import { netTab, type NetTab } from "./net/uses";
import { PART_BY_KIND, PARTS } from "./parts";
import { partVisuals, useRunner } from "./sim/useRunner";
import { warningText } from "./sim/warnings";
import { useNarrow } from "./useNarrow";

const fresh = (p: Project, name: string): Saved => ({ ...p, id: newProjectId(), name, edited: 0 });
const SAVE_MS = 500;
const CATEGORIES = [...new Set(PARTS.map((p) => p.category))];

type View = "lesson" | "circuit" | "code" | "console" | "net";

export function App() {
  const narrow = useNarrow();
  const [project, setRaw] = useState<Saved>(() => fresh(newProject(), t("새 프로젝트")));
  const [fitKey, setFitKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("circuit");
  const [dialog, setDialog] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [wireColor, setWireColor] = useState(WIRE_COLORS[1]);
  const [query, setQuery] = useState("");
  const [reveal, setReveal] = useState<{ id: string; seq: number }>();
  const [place, setPlace] = useState<{ path: string; line: number; seq: number } | null>(null);
  /** On a phone: the circuit is being changed, not operated. */
  const [editing, setEditing] = useState(false);
  /** While editing on a phone: taps pick pins for wires, not parts. */
  const [wiring, setWiring] = useState(false);
  const [adding, setAdding] = useState(false);
  const [wireFrom, setWireFrom] = useState<PinRef | null>(null);
  /** Open or closed by the student; until then as the project needs it. */
  const [netOpen, setNetOpen] = useState<boolean | null>(null);
  const [netAt, setNetAt] = useState<NetTab | null>(null);
  const viewCenter = useRef({ x: 30, y: 10 });
  const runner = useRunner(project);
  const { screen, state, erase, newNet } = runner;

  /** A change by the student: kept in "my projects". */
  const setProject = useCallback((f: Saved | ((p: Saved) => Saved)) => {
    setRaw((p) => {
      const next = typeof f === "function" ? f(p) : f;
      return next === p ? p : { ...next, edited: Date.now() };
    });
  }, []);
  const setCircuit = useCallback((f: (p: Project) => Project) => setProject((p) => ({ ...p, ...f(p) })), [setProject]);
  const { undo, redo, clearHistory, canUndo, canRedo } = useCircuitHistory(project, setCircuit);

  // ------------------------------------------------------------- opening, saving

  const open = useCallback(
    (p: Saved) => {
      runner.stop();
      erase();
      newNet();
      setNetOpen(null);
      setNetAt(null);
      clearHistory();
      setRaw(p);
      setFitKey((k) => k + 1);
      setSelected(null);
      setWireFrom(null);
      setPlace(null);
      setDialog(false);
      setNotice(null);
      screen.clear();
    },
    [runner.stop, erase, newNet, clearHistory, screen],
  );

  /** False until the project of the last visit (or of the address) is there: nothing is saved over it. */
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let gone = false;
    void (async () => {
      const wanted = new URLSearchParams(location.search).get("p");
      const task = LESSON_BY_ID[new URLSearchParams(location.search).get("l") ?? ""];
      if (task) {
        await openLesson(task.id);
        if (!gone) setLoaded(true);
        return;
      }
      let first: Saved | undefined;
      if (wanted) {
        try {
          for (const c of await bookIndex()) {
            const p = c.programs.find((q) => q.entry === wanted || q.entry === `${wanted}.py` || q.app === wanted);
            if (p) first = fresh(await openProgram(c, p), p.app ?? p.entry);
          }
          if (!first && !gone) setNotice(t("교재에 {name|이/가} 없습니다.", { name: wanted }));
        } catch (e) {
          if (!gone) setNotice((e as Error).message);
        }
      }
      first ??= await lastProject();
      if (gone) return;
      if (first) open(first);
      setLoaded(true);
    })();
    return () => void (gone = true);
  }, []);

  /** Goes on with the student's last answer, if there is one. */
  const openLesson = useCallback(
    async (id: string, again = false) => {
      const lesson = LESSON_BY_ID[id];
      const mine = again ? undefined : (await myProjects()).find((p) => p.lesson === id);
      open(mine ?? fresh(lessonProject(lesson), lesson.title));
      setView("lesson");
    },
    [open],
  );
  const lesson = project.lesson ? LESSON_BY_ID[project.lesson] : undefined;

  const latest = useRef(project);
  latest.current = project;
  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => void saveInBrowser(project), SAVE_MS);
    return () => clearTimeout(timer);
  }, [project, loaded]);
  useEffect(() => {
    if (!loaded) return;
    // The last half second of typing, when the page goes away.
    const onHide = () => document.visibilityState === "hidden" && void saveInBrowser(latest.current);
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [loaded]);

  const openFile = async (f: File) => {
    try {
      const text = await f.text();
      if (f.name.endsWith(".py")) open({ ...fresh({ ...circuit("bare"), files: [{ path: f.name, text }], entry: f.name }, f.name), edited: Date.now() });
      else open(parse(text));
    } catch (e) {
      setNotice((e as Error).message);
      setDialog(false);
    }
  };

  // ------------------------------------------------------------- circuit

  const netOf = useMemo(() => {
    const sets = new Map<string, Set<string>>();
    for (const net of projectNets(project)) {
      const keys = new Set(net.map(pinKey));
      for (const k of keys) sets.set(k, keys);
    }
    return (pin: PinRef) => sets.get(pinKey(pin)) ?? new Set([pinKey(pin)]);
  }, [project.parts, project.wires]);

  const addPart = (kind: string) => {
    const def = PART_BY_KIND[kind];
    if (def.category === "board" && project.parts.some((p) => p.kind === kind)) return setNotice(t("보드는 하나만 놓을 수 있습니다."));
    const id = newId(kind.split("-")[0], new Set([...project.parts, ...project.wires].map((x) => x.id)));
    setProject((p) => ({ ...p, parts: [...p.parts, { id, kind, ...freeSpot(p.parts, kind, viewCenter.current), props: { ...def.props } }] }));
    tapMode(false);
    setSelected(id);
    setReveal((r) => ({ id, seq: (r?.seq ?? 0) + 1 }));
    setAdding(false);
  };

  const deleteSelected = useCallback(() => {
    if (!selected) return;
    setProject((p) => ({
      ...p,
      parts: p.parts.filter((x) => x.id !== selected),
      wires: p.wires.filter((w) => w.id !== selected && w.a.part !== selected && w.b.part !== selected),
    }));
    setSelected(null);
  }, [selected, setProject]);

  const addWire = useCallback(
    (a: PinRef, b: PinRef, points: { x: number; y: number }[] = []) =>
      setProject((p) => {
        const exists = (r: PinRef) => p.parts.some((q) => q.id === r.part);
        if (!exists(a) || !exists(b)) return p;
        const id = newId("w", new Set([...p.parts, ...p.wires].map((x) => x.id)));
        return { ...p, wires: [...p.wires, { id, a, b, color: wireColor, ...(points.length ? { points } : {}) }] };
      }),
    [setProject, wireColor],
  );

  const tapMode = (wires: boolean) => {
    setWiring(wires);
    setSelected(null);
    setWireFrom(null);
  };
  const onTap = (hit: Tap) => {
    // On a breadboard a hole is always near: a tap cannot mean both the hole and the part in it.
    if (!wiring) return setSelected(hit.wire ?? hit.part);
    if (hit.pin && wireFrom && pinKey(hit.pin) !== pinKey(wireFrom)) addWire(wireFrom, hit.pin);
    setWireFrom(wireFrom ? null : hit.pin);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typingIn(e.target) || (e.target instanceof Element && e.target.closest("dialog"))) return;
      if (e.key === "Delete" || e.key === "Backspace") deleteSelected();
      const z = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase();
      if (z === "z" || z === "y") {
        e.preventDefault();
        if (z === "y" || e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteSelected, undo, redo]);

  // ------------------------------------------------------------- running

  const boardId = project.parts.find((p) => p.kind === "pico-2-w")?.id;
  const visuals = useMemo(() => partVisuals(runner.frame, boardId), [runner.frame, boardId]);
  const { press, rotate } = runner;
  const onPartAction = useCallback(
    (part: string, action: string, down: boolean) => {
      if (action === "bootsel") press("BOOTSEL", down);
      else if (action === "press") press(part, down);
      else if (action.startsWith("key:")) press(`${part}:${action.slice(4)}`, down);
      else if ((action === "cw" || action === "ccw") && down) rotate(part, action === "cw" ? 1 : -1);
    },
    [press, rotate],
  );

  const start = () => {
    setPlace(null);
    setWireFrom(null);
    setEditing(false);
    void runner.run(project);
  };
  const active = state !== "off" || runner.starting;

  // Where the program failed, once it is back at the prompt.
  useSyncExternalStore(screen.subscribe, () => (state === "prompt" ? screen.version : 0));
  const failed = state === "prompt" ? errorPlace(screen.text, project.files.map((f) => f.path)) : null;
  const failedAt = failed && `${failed.path}:${failed.line}`;
  const showError = useCallback(
    (go: boolean) => {
      if (!failedAt) return;
      const [path, line] = failedAt.split(":");
      setPlace((p) => ({ path, line: Number(line), seq: (p?.seq ?? 0) + 1 }));
      if (go) setView("code");
    },
    [failedAt],
  );
  useEffect(() => showError(false), [showError]);

  const onFiles = useCallback(
    (files: SourceFile[], entry: string) => {
      const paths = (list: SourceFile[]) => list.map((f) => f.path).join();
      // A file that is gone here must not stay on the board and be imported.
      if (paths(files) !== paths(latest.current.files)) erase();
      setProject((p) => ({ ...p, files, entry }));
    },
    [setProject, erase],
  );
  const original = useCallback(async (path: string) => {
    const p = latest.current;
    return p.lesson ? (path === "main.py" ? (LESSON_BY_ID[p.lesson]?.code ?? null) : null) : originalText(p, path);
  }, []);

  const usedNet = useMemo(() => netTab(project.files), [project.files]);
  const showNet = narrow ? view === "net" : (netOpen ?? usedNet !== null);

  const status = runner.failure
    ? t("오류: {message}", { message: runner.failure })
    : !runner.ready
      ? t("시뮬레이터를 불러오는 중…")
      : runner.starting
        ? t("보드를 켜는 중…")
        : state === "off"
          ? t("꺼짐")
          : runner.paused
            ? t("일시정지")
            : state === "sleep"
              ? t("딥 슬립")
              : `${state === "prompt" ? t("프로그램 끝, >>> 대기") : t("실행 중")} · ${((runner.frame?.timeMs ?? 0) / 1000).toFixed(1)} s`;
  const speed = runner.frame && state === "running" && !runner.paused && runner.frame.speed < 0.9 ? Math.round(runner.frame.speed * 100) : null;

  const warnings = runner.frame?.warnings ?? [];
  const phoneEdit = narrow && editing;

  const partList = (
    <>
      <input type="search" className="part-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("부품 찾기")} aria-label={t("부품 찾기")} />
      {CATEGORIES.map((cat) => {
        const q = query.trim().toLowerCase();
        const list = PARTS.filter((p) => p.category === cat && (!q || `${p.name} ${p.kind} ${p.description ?? ""}`.toLowerCase().includes(q)));
        return list.length ? (
          <section key={cat}>
            <h3>{CATEGORY_LABEL[cat]}</h3>
            {list.map((p) => <button key={p.kind} onClick={() => addPart(p.kind)}>{p.name}</button>)}
          </section>
        ) : null;
      })}
    </>
  );
  const colors = (
    <div className="swatches">
      {WIRE_COLORS.map((c) => (
        <button key={c} className={c === wireColor ? "swatch on" : "swatch"} style={{ background: c }} aria-label={t("새 점퍼선 색 {color}", { color: c })} aria-pressed={c === wireColor} onClick={() => setWireColor(c)} />
      ))}
    </div>
  );
  const inspector = <Inspector project={project} setProject={setProject} selected={selected} onDelete={deleteSelected} />;

  const lessonPanel = lesson && <LessonPanel key={project.id} lesson={lesson} project={project} onOpen={(id, again) => void openLesson(id, again)} />;

  return (
    <div className={`app ${narrow ? "narrow" : "wide"}${showNet ? " with-net" : ""}`} data-view={view} data-state={state}>
      <header className="toolbar">
        <h1>Simupico</h1>
        <button onClick={() => setDialog(true)}>{t("열기")}</button>
        <input
          className="project-name"
          value={project.name}
          onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))}
          aria-label={t("프로젝트 이름")}
          title={project.from ? `${chapterTitle(project.from.chapter)}: ${project.from.title}` : undefined}
        />
        <button className="wide-only" onClick={() => download(`${project.name.replace(/[^\w가-힣.-]+/g, "_")}.simupico.json`, new Blob([serialize(project)], { type: "application/json" }))}>{t("저장")}</button>
        <span className="run-buttons">
          <button className="run" onClick={start} disabled={!runner.ready} title={t("파일을 보드에 넣고 처음부터 실행합니다")}>▶ {active ? t("다시 실행") : t("실행")}</button>
          <button onClick={() => runner.pause(!runner.paused)} disabled={state === "off"} aria-pressed={runner.paused}>{runner.paused ? t("계속") : t("일시정지")}</button>
          <button onClick={runner.stop} disabled={!active}>{t("정지")}</button>
        </span>
        <span className="status" role="status" data-testid="status">
          {status}
          {speed !== null && <b title={t("이 기기가 실제 시간을 따라가지 못합니다")}> · {t("속도 {n}%", { n: speed })}</b>}
        </span>
        {state === "sleep" && <button onClick={runner.wake} title={t("잠든 시간이 다 지난 것처럼 바로 다시 시작합니다")}>{t("지금 깨우기")}</button>}
        <span className="spacer" />
        <button className="wide-only" aria-pressed={showNet} onClick={() => setNetOpen(!showNet)}>{t("네트워크")}{(runner.net?.board.ip || runner.net?.ble.conn) && <span className="dot on" />}</button>
        <LangSelect />
      </header>

      {!narrow && <aside className="library" aria-label={t("부품")}>{partList}<h3>{t("점퍼선 색")}</h3>{colors}</aside>}

      {(!narrow || view === "circuit") && (
        <main className={phoneEdit ? "editing" : undefined}>
          <Canvas
            project={project}
            netOf={netOf}
            selected={selected}
            onSelect={setSelected}
            onMovePart={(id, x, y) => setProject((p) => ({ ...p, parts: p.parts.map((q) => (q.id === id ? { ...q, x, y } : q)) }))}
            visuals={visuals}
            onPartAction={onPartAction}
            fitKey={fitKey}
            onViewCenter={(p) => (viewCenter.current = p)}
            reveal={reveal}
            onAddWire={addWire}
            onPropChange={(id, key, value) => setProject((p) => ({ ...p, parts: p.parts.map((q) => (q.id === id ? { ...q, props: { ...q.props, [key]: value } } : q)) }))}
            onMoveWireEnd={(id, end, pin) => setProject((p) => ({ ...p, wires: p.wires.map((w) => (w.id === id ? { ...w, [end]: pin } : w)) }))}
            onUpdateWire={(id, points) => setProject((p) => ({ ...p, wires: p.wires.map((w) => (w.id === id ? { ...w, points } : w)) }))}
            operate={narrow}
            onTap={phoneEdit ? onTap : undefined}
            aim={phoneEdit ? { at: wireFrom, from: wireFrom } : undefined}
          />
          <div className="canvas-tools">
            {narrow && (
              <button aria-pressed={editing} onClick={() => (setEditing(!editing), tapMode(false))}>
                {editing ? t("수정 끝") : t("회로 수정")}
              </button>
            )}
            {(!narrow || editing) && (
              <>
                <button onClick={undo} disabled={!canUndo} title={t("회로 되돌리기 (Ctrl+Z)")} aria-label={t("되돌리기")}>{narrow ? "↶" : t("되돌리기")}</button>
                <button onClick={redo} disabled={!canRedo} title={t("회로 다시 하기 (Ctrl+Y)")} aria-label={t("다시 하기")}>{narrow ? "↷" : t("다시 하기")}</button>
              </>
            )}
            {phoneEdit && <button onClick={() => setAdding(true)} aria-label={t("부품 추가")}>+ {t("부품")}</button>}
            {phoneEdit && (
              <span className="tap-mode" role="group" aria-label={t("누르면")}>
                <button aria-pressed={!wiring} onClick={() => tapMode(false)}>{t("선택")}</button>
                <button aria-pressed={wiring} onClick={() => tapMode(true)}>{t("배선")}</button>
              </span>
            )}
          </div>
          {warnings.length > 0 && (
            <ul className="warnings" role="alert">
              {warnings.map((w) => <li key={w}>{warningText(w)}</li>)}
            </ul>
          )}
          {phoneEdit && (
            <div className="sheet" data-testid="sheet">
              {wireFrom ? (
                <>
                  <p>{t("{pin}에서 점퍼선을 뺍니다. 연결할 핀을 누르세요.", { pin: `${wireFrom.part}.${wireFrom.pin}` })}</p>
                  {colors}
                  <button onClick={() => setWireFrom(null)}>{t("취소")}</button>
                </>
              ) : selected ? (
                inspector
              ) : (
                <p>{wiring ? t("점퍼선을 시작할 핀을 누르세요. 두 손가락으로 확대할 수 있습니다.") : t("부품이나 점퍼선을 누르면 선택합니다. 선택한 부품은 끌어서 옮깁니다. 점퍼선은 '배선'을 누르고 연결합니다.")}</p>
              )}
            </div>
          )}
        </main>
      )}

      {!narrow && selected && <aside className="inspector" aria-label={t("속성")}>{inspector}</aside>}

      <div className="side" hidden={narrow && view === "circuit"}>
        {narrow && lesson && <div className="side-lesson" hidden={view !== "lesson"}>{lessonPanel}</div>}
        <div className="side-code" hidden={narrow && view !== "code"}>
          {!narrow && lessonPanel}
          <CodePanel
            projectId={project.id}
            files={project.files}
            entry={project.entry}
            place={place}
            onFiles={onFiles}
            original={project.from || lesson ? original : undefined}
            onError={setNotice}
          />
        </div>
        <div className="side-console" hidden={narrow && view !== "console"}>
          <Console
            runner={runner}
            error={failed ? t("{file}의 {line}번째 줄에서 오류가 발생했습니다", { file: failed.path, line: failed.line }) : null}
            onError={() => showError(true)}
          />
        </div>
        {(showNet || narrow) && (
          <div className="side-net" hidden={!showNet}>
            <NetPanel runner={runner} project={project} tab={netAt ?? usedNet ?? "router"} setTab={setNetAt} />
          </div>
        )}
      </div>

      {narrow && (
        <nav className="tabs" style={{ gridTemplateColumns: `repeat(${lesson ? 5 : 4}, 1fr)` }}>
          {([...(lesson ? ([["lesson", t("실습")]] as const) : []), ["circuit", t("회로")], ["code", t("코드")], ["console", t("시리얼")], ["net", t("네트워크")]] as const).map(([v, label]) => (
            <button key={v} aria-current={view === v ? "page" : undefined} onClick={() => setView(v)}>
              {label}
              {v === "code" && failed && view !== "code" && <span className="dot" />}
            </button>
          ))}
        </nav>
      )}

      {notice && (
        <div className="notice" role="alert">
          {notice}
          <button onClick={() => setNotice(null)}>{t("닫기")}</button>
        </div>
      )}
      {dialog && (
        <BookDialog
          onOpen={(p, name) => open(fresh(p, name))}
          onOpenSaved={open}
          onLesson={(id) => void openLesson(id)}
          onNew={() => open(fresh(newProject(), t("새 프로젝트")))}
          onFile={(f) => void openFile(f)}
          onClose={() => setDialog(false)}
        />
      )}
      {adding && (
        <div className="add-part" role="dialog" aria-label={t("부품 추가")}>
          <header><h2>{t("부품 추가")}</h2><button onClick={() => setAdding(false)} aria-label={t("닫기")}>✕</button></header>
          <div className="library">{partList}</div>
        </div>
      )}
    </div>
  );
}
