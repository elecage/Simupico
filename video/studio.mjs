// Drives the page like a student would, with the mouse and the keyboard, and
// records it. A script is a list of steps; see scripts/ and README.md.
import fs from "node:fs";
import path from "node:path";

/** 1280 x 720 at 1.5. Not Playwright's deviceScaleFactor: with that, clicks miss what is in a frame (the phone's page). */
export const WINDOW = ["--force-device-scale-factor=1.5", "--window-size=1280,806", "--hide-scrollbars"];
export const STEPS = ["부품", "배선", "코드", "실행", "디버깅", "확인"];
const BAR = 74;

/** What is drawn over the page: pointer, captions, cards. In the top layer, so that dialogs do not hide it. */
function overlay({ bar, steps }) {
  if (window !== top) return;
  const css = `
    .app { height: calc(100dvh - ${bar}px) !important; }
    dialog.book { max-height: calc(88dvh - ${bar}px) !important; margin-top: 24px !important; }
    .app, dialog.book { font-family: "Noto Sans CJK KR", sans-serif; }
    .cm-editor .cm-scroller, .console pre, .console form input { font-family: "DejaVu Sans Mono", "Noto Sans Mono CJK KR", monospace !important; }
    #vid { position: fixed; inset: 0; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: none; overflow: hidden; pointer-events: none; font-family: "Noto Sans CJK KR", sans-serif; color: #fff; }
    #vid .bar { position: absolute; left: 0; right: 0; bottom: 0; height: ${bar}px; background: #10231f; display: flex; align-items: center; }
    #vid .steps { width: 226px; flex: none; display: flex; flex-wrap: wrap; gap: 5px 5px; padding-left: 12px; font-size: 14px; }
    #vid .steps span { padding: 3px 9px; border-radius: 12px; background: #ffffff14; color: #9fb8b1; }
    #vid .steps .on { background: #2dd4a7; color: #06281f; font-weight: 700; }
    #vid .say { flex: 1; padding: 0 120px 0 16px; text-align: center; font-size: 23px; line-height: 1.32; word-break: keep-all; text-wrap: balance; }
    #vid .bar.plain .say { padding: 0 60px; }
    #vid .ptr { position: absolute; left: 0; top: 0; width: 30px; height: 30px; filter: drop-shadow(0 1px 2px #0007); }
    #vid .rip { position: absolute; width: 44px; height: 44px; margin: -22px; border-radius: 50%; border: 4px solid #f59e0b; animation: rip .5s ease-out forwards; }
    @keyframes rip { from { transform: scale(.2); opacity: 1 } to { transform: scale(1.2); opacity: 0 } }
    #vid .ring { position: absolute; box-sizing: border-box; border: 4px solid #f59e0b; border-radius: 10px; box-shadow: 0 0 0 4px #f59e0b44; animation: ring 1s ease-in-out infinite alternate; }
    @keyframes ring { to { box-shadow: 0 0 0 10px #f59e0b22 } }
    #vid .card { position: absolute; left: 190px; top: 84px; width: 610px; box-sizing: border-box; padding: 20px 26px 22px; border-radius: 16px; background: #10231ff5; box-shadow: 0 12px 40px #0006; animation: in .25s ease-out; }
    @keyframes in { from { transform: translateY(14px); opacity: 0 } }
    #vid .card code { display: block; margin: 0 0 12px; font: 600 25px/1.4 "DejaVu Sans Mono", "Noto Sans Mono CJK KR", monospace; color: #fde68a; white-space: pre-wrap; }
    #vid .card p { margin: 7px 0 0; font-size: 20px; line-height: 1.45; word-break: keep-all; }
    #vid .full { position: absolute; inset: 0; background: linear-gradient(135deg, #0b3b31, #10231f 70%); display: flex; flex-direction: column; justify-content: center; padding: 0 110px ${bar}px; box-sizing: border-box; }
    #vid .full small { font-size: 22px; color: #2dd4a7; font-weight: 700; }
    #vid .full h1 { color: #fff; margin: 10px 0 26px; font-size: 54px; line-height: 1.2; word-break: keep-all; }
    #vid .full p { margin: 6px 0; font-size: 25px; line-height: 1.5; color: #d6e7e2; word-break: keep-all; }
  `;
  const make = () => {
    if (document.getElementById("vid")) return;
    document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
    const v = Object.assign(document.createElement("div"), { id: "vid", popover: "manual" });
    v.innerHTML = `<div class="ring" hidden></div><div class="card" hidden></div><div class="full" hidden></div>
      <div class="bar"><div class="steps">${steps.map((s) => `<span>${s}</span>`).join("")}</div><div class="say"></div></div>
      <svg class="ptr" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9 3.9 7-2.9 1.5-3.8-7.1L4 20.6z" fill="#fff" stroke="#111" stroke-width="1.5"/></svg>`;
    document.body.append(v);
    v.showPopover();
    const ptr = v.querySelector(".ptr");
    // A dialog that opens later would cover it: go on top again.
    new MutationObserver(() => {
      v.hidePopover();
      v.showPopover();
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
    const q = (s) => v.querySelector(s);
    // (Moved from outside: over a phone's page the mouse events stay in its frame.)
    window.vid = {
      ptr: ([x, y]) => (ptr.style.transform = `translate(${x - 4}px,${y - 2}px)`),
      rip: ([x, y]) => {
        const r = Object.assign(document.createElement("div"), { className: "rip" });
        r.style.left = `${x}px`;
        r.style.top = `${y}px`;
        v.append(r);
        setTimeout(() => r.remove(), 600);
      },
      say: (t) => (q(".say").textContent = t),
      step: (name) => {
        q(".bar").classList.toggle("plain", !name);
        q(".steps").hidden = !name;
        q(".steps").style.display = name ? "" : "none";
        for (const s of v.querySelectorAll(".steps span")) s.className = s.textContent === name ? "on" : "";
      },
      card: (c) => {
        const el = q(".card");
        el.hidden = true;
        if (!c) return;
        el.replaceChildren(...[["code", c.code], ...(c.lines ?? []).map((l) => ["p", l])].filter((x) => x[1]).map(([tag, t]) => Object.assign(document.createElement(tag), { textContent: t })));
        el.style.left = c.left === undefined ? "" : `${c.left}px`;
        void el.offsetWidth;
        el.hidden = false;
      },
      full: (c) => {
        const el = q(".full");
        el.hidden = !c;
        ptr.style.display = c ? "none" : "";
        if (c) el.replaceChildren(...[["small", c.small], ["h1", c.title], ...(c.lines ?? []).map((l) => ["p", l])].filter((x) => x[1]).map(([tag, t]) => Object.assign(document.createElement(tag), { textContent: t })));
      },
      ring: (r) => {
        const el = q(".ring");
        el.hidden = !r;
        if (r) Object.assign(el.style, { left: `${r.x - 6}px`, top: `${r.y - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
      },
    };
    window.vid.step(null);
  };
  if (document.body) make();
  else addEventListener("DOMContentLoaded", make);
}

/** A rehearsal: the same actions without the waiting, to find mistakes in a script. */
export const FAST = !!process.env.REHEARSE;
const sleep = (ms) => new Promise((r) => setTimeout(r, FAST ? ms / 15 : ms));

export class Studio {
  ids = { bb: "bb1", pico: "pico" };
  #at = { x: 640, y: 400 };

  constructor(page) {
    this.page = page;
  }
  static async open(browser, url, steps = STEPS) {
    const context = await browser.newContext({ viewport: null, locale: "ko-KR" });
    const page = await context.newPage();
    page.on("pageerror", (e) => console.error("page:", e.message));
    await page.addInitScript(overlay, { bar: BAR, steps });
    await page.goto(url);
    const size = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio].join());
    if (!/^1280,(719|720),1.5$/.test(size)) throw new Error(`the window is ${size}`);
    await page.locator(".run:enabled").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const v = new Studio(page);
    await v.glide(640, 330, 1);
    return v;
  }
  wait = sleep;
  #vid(name, arg) {
    return this.page.evaluate(([n, a]) => window.vid[n](a), [name, arg]);
  }
  caption = (t) => this.#vid("say", t);
  step = (name) => this.#vid("step", name);
  card = (c) => this.#vid("card", c ?? null);
  full = (c) => this.#vid("full", c ?? null);

  // ------------------------------------------------------------- the pointer

  async glide(x, y, ms) {
    const from = this.#at;
    const d = Math.hypot(x - from.x, y - from.y);
    const time = FAST ? 40 : ms ?? Math.min(900, 250 + d * 0.9);
    const t0 = Date.now();
    for (let k = 0; k < 1; ) {
      k = Math.min(1, (Date.now() - t0) / time);
      const e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
      const at = [from.x + (x - from.x) * e, from.y + (y - from.y) * e];
      await Promise.all([this.page.mouse.move(...at), this.#vid("ptr", at)]);
      await sleep(10);
    }
    this.#at = { x, y };
  }
  async #down() {
    await this.#vid("rip", [this.#at.x, this.#at.y]);
    await this.page.mouse.down();
  }
  async clickAt(x, y) {
    await this.glide(x, y);
    await sleep(120);
    await this.#down();
    await sleep(70);
    await this.page.mouse.up();
    await sleep(150);
  }
  locate = (what) => (typeof what === "string" ? this.page.locator(what).first() : what.first());
  button = (name, exact = true) => this.page.getByRole("button", { name, exact });
  async center(what) {
    const l = this.locate(what);
    await l.scrollIntoViewIfNeeded();
    const b = await l.boundingBox();
    if (!b) throw new Error(`not on the page: ${what}`);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }
  async click(what) {
    const p = await this.center(what);
    await this.clickAt(p.x, p.y);
  }
  async hover(what) {
    const p = await this.center(what);
    await this.glide(p.x, p.y);
  }
  /** Draws a ring round something for a while (or until the next one). */
  async ring(what, ms) {
    if (!what) return this.#vid("ring", null);
    const l = this.locate(what);
    await l.scrollIntoViewIfNeeded();
    await this.#vid("ring", await l.boundingBox());
    if (ms) {
      await sleep(ms);
      await this.#vid("ring", null);
    }
  }
  async hold(what, ms) {
    await this.hover(what);
    await this.#down();
    await sleep(ms);
    await this.page.mouse.up();
  }

  /** Holds a push button down until release(); a program sees it for at least a tenth of a second. */
  async press(name) {
    await this.hover(this.page.locator(`[data-id="${this.ids[name]}"] [data-action="press"]`));
    await this.#down();
    await new Promise((r) => setTimeout(r, 150));
  }
  async release() {
    await this.page.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
  }
  async tap(name, ms = 250) {
    await this.press(name);
    await sleep(ms);
    await this.release();
  }

  /** Turns a wire's end, a knob or a slider: from one place to another with the button down. */
  async drag(a, b, ms = 900) {
    await this.glide(a.x, a.y);
    await this.#down();
    await sleep(120);
    await this.glide(b.x, b.y, ms);
    await this.page.mouse.up();
    await sleep(150);
  }

  // ------------------------------------------------------------- the circuit

  /** "a31" is a hole of the breadboard, "led.A" a pin of a part added as `led`. */
  #pin(ref) {
    const [part, pin] = ref.includes(".") ? ref.split(".") : ["bb", ref];
    return this.page.locator(`[data-pins="${this.ids[part]}"] [data-pin="${pin}"]`);
  }
  part = (name) => this.page.locator(`[data-id="${this.ids[name]}"]`);
  pin = (ref) => this.#pin(ref);
  async pinAt(ref) {
    const b = await this.#pin(ref).boundingBox();
    if (!b) throw new Error(`no pin ${ref}`);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }
  async point(ref) {
    const p = await this.pinAt(ref);
    await this.glide(p.x, p.y);
  }
  #parts = () => this.page.evaluate(() => [...document.querySelectorAll("[data-id]")].map((e) => e.dataset.id));
  #wires = () => this.page.locator("[data-wire]").count();

  /** Clicks a part in the list; it is `name` from now on. */
  async add(kind, name) {
    const before = new Set(await this.#parts());
    await this.click(this.page.locator(".library").getByRole("button", { name: kind, exact: true }));
    await sleep(200);
    const id = (await this.#parts()).find((x) => !before.has(x));
    if (!id) throw new Error(`${kind} was not added`);
    this.ids[name] = id;
  }
  /** Where a part can be taken hold of: not on a pin, nor on something that works when pressed. */
  async #grip(name) {
    const p = await this.page.evaluate((id) => {
      const r = document.querySelector(`[data-id="${id}"]`).getBoundingClientRect();
      let best = null;
      for (let i = 1; i < 16; i++)
        for (let j = 1; j < 16; j++) {
          const [x, y] = [r.left + (r.width * i) / 16, r.top + (r.height * j) / 16];
          const el = document.elementFromPoint(x, y);
          if (el?.closest("[data-id]")?.getAttribute("data-id") !== id || el.closest("[data-action], [data-drag], [data-pin]")) continue;
          const d = Math.hypot(i - 8, j - 8);
          if (!best || d < best.d) best = { x, y, d };
        }
      return best;
    }, this.ids[name]);
    if (!p) throw new Error(`cannot take hold of ${name}`);
    return p;
  }
  /** Drags a part until its pin is in a hole. */
  async plug(name, pin, hole) {
    const g = await this.#grip(name);
    const [a, b] = [await this.pinAt(`${name}.${pin}`), await this.pinAt(hole)];
    await this.glide(g.x, g.y);
    await this.#down();
    await sleep(120);
    await this.glide(g.x + b.x - a.x, g.y + b.y - a.y, 1100);
    await this.page.mouse.up();
    await sleep(150);
    const [c, d] = [await this.pinAt(`${name}.${pin}`), await this.pinAt(hole)];
    if (Math.hypot(c.x - d.x, c.y - d.y) > 2) throw new Error(`${name}.${pin} is not in ${hole}`);
  }
  /** Sets a property of the selected part. At once: "2" on the way to "2.2k" would be a resistor of 2 Ω. */
  async set(name, value) {
    await this.click(this.page.getByLabel(name, { exact: true }));
    await this.page.keyboard.press("ControlOrMeta+a");
    await sleep(400);
    await this.page.keyboard.insertText(value);
    await sleep(300);
    // Out of the way: the pointer would hide what is written under the field.
    const b = await this.page.getByLabel(name, { exact: true }).boundingBox();
    await this.glide(b.x - 30, b.y + b.height / 2);
  }
  color = (c) => this.click(this.page.getByRole("button", { name: `새 점퍼선 색 ${c}` }));
  /** Clicks from pin to pin; `points` are bends, in breadboard steps from the first pin. */
  async wire(a, b, points = []) {
    const n = await this.#wires();
    const p = await this.pinAt(a);
    const [o, q] = [await this.pinAt("a1"), await this.pinAt("a11")];
    const step = (q.x - o.x) / 10;
    await this.clickAt(p.x, p.y);
    for (const [dx, dy] of points) await this.clickAt(p.x + dx * step, p.y + dy * step);
    const e = await this.pinAt(b);
    await this.clickAt(e.x, e.y);
    if ((await this.#wires()) !== n + 1) throw new Error(`no wire from ${a} to ${b}`);
  }
  fit = () => this.click(this.button("⤢ 맞춤"));
  /** Turns the wheel until these pins fill the view. */
  async look(...pins) {
    const box = await this.page.locator("svg.canvas").first().boundingBox();
    const at = await Promise.all(pins.map((x) => this.pinAt(x)));
    const [p, q] = [Math.min, Math.max].map((f) => ({ x: f(...at.map((o) => o.x)), y: f(...at.map((o) => o.y)) }));
    const k = Math.min((box.width * 0.86) / Math.abs(p.x - q.x), ((box.height - 44) * 0.86) / Math.max(1, Math.abs(p.y - q.y)));
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    const to = { x: box.x + box.width / 2, y: box.y + 44 + (box.height - 44) / 2 };
    const fixed = (c, v, lo, hi) => Math.min(hi, Math.max(lo, (k * c - v) / (k - 1)));
    await this.glide(fixed(mid.x, to.x, box.x + 8, box.x + box.width - 8), fixed(mid.y, to.y, box.y + 50, box.y + box.height - 8));
    const n = 14;
    for (let i = 0; i < n; i++) {
      await this.page.mouse.wheel(0, -Math.log(k) / 0.0015 / n);
      await sleep(45);
    }
  }
  /** An empty place of the circuit: nothing is selected any more. */
  async nothing() {
    const find = () => this.page.evaluate(() => {
      const svg = document.querySelector("svg.canvas");
      const r = svg.getBoundingClientRect();
      for (let y = r.bottom - 12; y > r.top + 60; y -= 9) for (let x = r.left + 14; x < r.right - 10; x += 12) if (document.elementFromPoint(x, y) === svg) return { x, y };
      return null;
    });
    let p = await find();
    if (!p) {
      await this.fit();
      p = await find();
    }
    if (!p) throw new Error("no empty place in view");
    await this.clickAt(p.x, p.y);
  }

  // ------------------------------------------------------------- the code

  #cm = () => this.page.locator(".cm-content");
  code = () => this.page.evaluate(() => [...document.querySelectorAll(".cm-line")].map((l) => l.textContent).join("\n"));
  async clearCode() {
    await this.click(this.#cm());
    await this.page.keyboard.press("ControlOrMeta+a");
    await sleep(500);
    await this.page.keyboard.press("Delete");
  }
  /** Types at the cursor, whatever the editor indents by itself. */
  async type(text, ms = 55) {
    const lines = text.split("\n");
    for (const [i, line] of lines.entries()) {
      if (i) {
        await this.page.keyboard.press("Escape");
        await this.page.keyboard.press("Enter");
        const want = line.match(/^ */)[0].length;
        // Only the spaces: a closing bracket or the rest of the line may have come along.
        const spaces = () => this.page.evaluate(() => document.querySelector(".cm-activeLine").textContent.match(/^ */)[0].length);
        let have = await spaces();
        while (have > want) {
          await this.page.keyboard.press("Backspace");
          have = await spaces();
        }
        if (line.trim()) await this.page.keyboard.insertText(" ".repeat(want - have));
      }
      for (const ch of i ? line.trimStart() : line) {
        await this.page.keyboard.type(ch);
        await sleep(ms);
      }
    }
    await this.page.keyboard.press("Escape");
  }
  /** The place of a text in the editor, on the page. */
  async textAt(text) {
    const r = await this.page.evaluate((t) => {
      // A long line that was typed last leaves the start of the others out of sight.
      document.querySelector(".cm-scroller").scrollLeft = 0;
      for (const line of document.querySelectorAll(".cm-line")) {
        const i = line.textContent.indexOf(t);
        if (i < 0) continue;
        const spot = (n) => {
          const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
          for (let node; (node = walk.nextNode()); n -= node.length) if (n <= node.length) return [node, n];
        };
        const range = document.createRange();
        range.setStart(...spot(i));
        range.setEnd(...spot(i + t.length));
        const b = range.getBoundingClientRect();
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      }
      return null;
    }, text);
    if (!r) throw new Error(`not in the program: ${text}`);
    return r;
  }
  async ringText(text) {
    await this.#vid("ring", await this.textAt(text));
  }
  /** Clicks before a text, selects exactly it, and types another in its place. */
  async replace(text, by) {
    const r = await this.textAt(text);
    const y = r.y + r.height / 2;
    await this.clickAt(r.x + 0.5, y);
    // Not a drag: near the edge of the editor it scrolls, and takes in more than the text.
    for (const _ of text) {
      await this.page.keyboard.press("Shift+ArrowRight");
      await sleep(450 / text.length);
    }
    await sleep(250);
    if (by) await this.type(by, 90);
    else await this.page.keyboard.press("Backspace");
  }
  /** Puts a whole program in at once (one that was typed before). */
  async paste(code) {
    await this.click(this.#cm());
    await this.page.keyboard.press("ControlOrMeta+a");
    await sleep(300);
    await this.#cm().fill(code);
  }

  // ------------------------------------------------------------- running

  run = () => this.click(".run");
  stop = () => this.click(this.button("정지"));
  /** Waits until the console shows a text; the recording is wrong if it never does. */
  async printed(text) {
    await this.page.getByTestId("console-text").filter({ hasText: text }).waitFor({ timeout: 15_000 });
  }
  async status(text) {
    await this.page.getByTestId("status").filter({ hasText: text }).waitFor({ timeout: 15_000 });
  }
  /** Waits for a LED to be lit or dark, for the same reason. */
  async lit(name, on = true) {
    const l = this.page.locator(`[data-id="${this.ids[name]}"] [data-brightness]`).first();
    for (let i = 0; ; i++) {
      if (Number(await l.getAttribute("data-brightness")) > 0.05 === on) return;
      if (i > (FAST ? 1500 : 60)) throw new Error(`${name} is ${on ? "dark" : "lit"}`);
      await sleep(100);
    }
  }
  /** Waits for a LED to be between two brightnesses (0 to 1). */
  async glow(name, low, high) {
    const l = this.page.locator(`[data-id="${this.ids[name]}"] [data-brightness]`).first();
    for (let i = 0; ; i++) {
      const b = Number(await l.getAttribute("data-brightness"));
      if (b >= low && b <= high) return;
      if (i > (FAST ? 1500 : 60)) throw new Error(`${name} shines at ${b}, not ${low} to ${high}`);
      await sleep(100);
    }
  }
  async console(line) {
    await this.click(".console form input");
    await this.page.keyboard.type(line, { delay: 70 });
    await sleep(250);
    await this.page.keyboard.press("Enter");
  }
  /** Opens an exercise or a program of the book in the dialog. */
  async openBook(chapter, name) {
    await this.click(this.button("열기"));
    const dialog = this.page.getByRole("dialog", { name: "프로젝트 열기" });
    await sleep(400);
    await this.click(dialog.locator("summary", { hasText: chapter }));
    await sleep(500);
    await this.click(dialog.getByRole("button", { name }));
    await dialog.waitFor({ state: "hidden" });
    await this.page.locator(".run:enabled").waitFor();
    // The parts of the new project keep the names the book gives them.
    this.ids = new Proxy({ bb: "bb1" }, { get: (o, k) => o[k] ?? k });
  }
  async check() {
    await this.click(this.button("확인하기"));
    await this.page.locator(".passed").waitFor({ timeout: 40_000 });
  }
}

/** Frames as they come, each with its time. */
export async function film(page, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  const writing = [];
  cdp.on("Page.screencastFrame", (f) => {
    const file = path.join(dir, `${String(frames.length).padStart(6, "0")}.jpg`);
    frames.push({ file, at: f.metadata.timestamp * 1000 });
    writing.push(fs.promises.writeFile(file, Buffer.from(f.data, "base64")));
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 93, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 2 });
  return async () => {
    await cdp.send("Page.stopScreencast");
    await Promise.all(writing);
    return frames;
  };
}
