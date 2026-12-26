// The page's side of the simulation: the worker, what it shows now, and
// what the student does to the board.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toCircuit, type Project } from "../editor/model";
import { boardSignals, busCatalog } from "../parts";
import type { VisualState } from "../parts/types";
import { boardFiles, packages } from "../book/files";
import { Screen } from "../console/screen";
import type { FromWorker, NetAction, NetView, PhoneAnswer, PhoneRequest, RunState, SimFrame, ToWorker } from "./protocol";
import { takeTftPixels } from "./tftStore";

export interface Runner {
  state: RunState;
  /** The simulator's files are loaded. */
  ready: boolean;
  /** A run was asked for and its files are on their way. */
  starting: boolean;
  paused: boolean;
  frame: SimFrame | null;
  failure: string | null;
  screen: Screen;
  run(project: Project): Promise<void>;
  stop(): void;
  pause(on: boolean): void;
  erase(): void;
  send(text: string): void;
  press(part: string, down: boolean): void;
  rotate(part: string, detents: number): void;
  /** Ends a deep sleep now. */
  wake(): void;
  net: NetView | null;
  act(action: NetAction): void;
  /** Another project's network. */
  newNet(): void;
  /** A request from the phone's browser. */
  phoneFetch(request: PhoneRequest): Promise<PhoneAnswer>;
  /** The phone joins the board's access point: null, or why not. */
  phoneJoin(password: string): Promise<"gone" | "password" | "address" | null>;
}

const encoder = new TextEncoder();

export function useRunner(project: Project): Runner {
  const [state, setState] = useState<RunState>("off");
  const [ready, setReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [paused, setPaused] = useState(false);
  const [frame, setFrame] = useState<SimFrame | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [screen] = useState(() => new Screen());
  const [net, setNet] = useState<NetView | null>(null);
  const asked = useRef({ last: 0, waiting: new Map<number, (answer: never) => void>() });
  const worker = useRef<Worker | null>(null);
  const send = useCallback((m: ToWorker, transfer: Transferable[] = []) => worker.current?.postMessage(m, transfer), []);
  const wanted = useRef(0);

  const circuit = useMemo(() => JSON.stringify(toCircuit(project)), [project.parts, project.wires]);
  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;

  useEffect(() => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
      if (m.type === "ready") setReady(true);
      else if (m.type === "net") setNet(m.net);
      else if (m.type === "answer") {
        asked.current.waiting.get(m.id)?.(m.answer as never);
        asked.current.waiting.delete(m.id);
      }
      else if (m.type === "failed") setFailure(m.message);
      else if (m.type === "state") {
        setState(m.state);
        setStarting(false);
        if (m.state === "off") setFrame(null);
      } else {
        takeTftPixels(m.frame);
        setFrame(m.frame);
        if (m.out) screen.write(m.out);
      }
    };
    w.onerror = (e) => setFailure(e.message || "worker");
    return () => {
      w.terminate();
      worker.current = null;
    };
  }, [screen]);

  // The circuit follows every edit, also while a program runs.
  useEffect(() => {
    send({ type: "circuit", circuit, catalog: JSON.stringify(busCatalog()), signals: JSON.stringify(boardSignals()) });
  }, [circuit, send]);

  const run = useCallback(
    async (p: Project) => {
      const turn = ++wanted.current;
      setStarting(true);
      setFailure(null);
      setPaused(false);
      send({ type: "stop" });
      screen.clear();
      try {
        const [files, found] = await Promise.all([boardFiles(p), packages()]);
        if (wanted.current !== turn) return;
        send({ type: "packages", packages: found });
        send({ type: "run", files, program: p.entry }, files.map((f) => f.data.buffer));
      } catch (e) {
        if (wanted.current !== turn) return;
        setStarting(false);
        setFailure(String((e as Error)?.message ?? e));
      }
    },
    [send, screen],
  );

  const ask = useCallback(
    <T,>(make: (id: number) => NetAction) =>
      new Promise<T>((resolve) => {
        const id = ++asked.current.last;
        asked.current.waiting.set(id, resolve);
        send({ type: "net", action: make(id) });
      }),
    [send],
  );

  return {
    net,
    act: useCallback((action: NetAction) => send({ type: "net", action }), [send]),
    newNet: useCallback(() => send({ type: "newNet" }), [send]),
    phoneFetch: useCallback((request: PhoneRequest) => ask<PhoneAnswer>((id) => ({ do: "fetch", request, id })), [ask]),
    phoneJoin: useCallback((password: string) => ask<"gone" | "password" | "address" | null>((id) => ({ do: "join", password, id })), [ask]),
    wake: useCallback(() => send({ type: "wake" }), [send]),
    state,
    ready,
    starting,
    paused,
    frame,
    failure,
    screen,
    run,
    stop: useCallback(() => {
      wanted.current++;
      setStarting(false);
      setPaused(false);
      send({ type: "stop" });
    }, [send]),
    pause: useCallback((on: boolean) => {
      setPaused(on);
      send({ type: "pause", paused: on });
    }, [send]),
    erase: useCallback(() => send({ type: "erase" }), [send]),
    send: useCallback((text: string) => send({ type: "stdin", data: encoder.encode(text) }), [send]),
    press: useCallback((part: string, down: boolean) => send({ type: "press", part, down }), [send]),
    rotate: useCallback((part: string, detents: number) => send({ type: "rotate", part, detents }), [send]),
  };
}

/** The frame's state for the drawings, by part id; the board's LED on the board. */
export function partVisuals(frame: SimFrame | null, boardId: string | undefined): Record<string, VisualState> {
  const out: Record<string, VisualState> = {};
  for (const { tft, brightness, ...v } of frame?.parts ?? []) {
    out[v.id] = { ...v, brightness: brightness?.[0], channels: brightness, tft: tft && { ...tft, id: v.id } };
  }
  if (frame && boardId) out[boardId] = { ...out[boardId], brightness: frame.led };
  return out;
}
