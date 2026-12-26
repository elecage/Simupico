// The console's text: what a terminal would show of the board's USB serial.
// Handles what MicroPython's line editor sends (\b, ESC[K, ESC[nD) and keeps
// the last lines.
const MAX_LINES = 2000;

export class Screen {
  lines: string[] = [""];
  /** Column in the last line, in characters. */
  #at = 0;
  /** Length of the last line, in characters. */
  #length = 0;
  #escape = "";
  /** Grows with every change. */
  version = 0;
  #listeners = new Set<() => void>();

  subscribe = (f: () => void) => {
    this.#listeners.add(f);
    return () => void this.#listeners.delete(f);
  };
  snapshot = () => this.version;

  clear() {
    this.lines = [""];
    this.#at = this.#length = 0;
    this.#escape = "";
    this.#changed();
  }

  write(text: string) {
    for (const ch of text) this.#put(ch);
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
    this.#changed();
  }

  get text(): string {
    return this.lines.join("\n");
  }

  #changed() {
    this.version++;
    for (const f of this.#listeners) f();
  }

  #put(ch: string) {
    if (this.#escape) {
      this.#escape += ch;
      const m = /^\x1b\[(\d*)([A-Za-z])$/.exec(this.#escape);
      if (m) this.#command(m[2], Number(m[1] || (m[2] === "K" ? 0 : 1)));
      // (Not a sequence this knows: forget it once it ends or grows too long.)
      if (m || this.#escape.length > 12 || (this.#escape.length === 2 && ch !== "[")) this.#escape = "";
      return;
    }
    const last = this.lines.length - 1;
    if (ch === "\x1b") this.#escape = ch;
    else if (ch === "\n") {
      this.lines.push("");
      this.#at = this.#length = 0;
    } else if (ch === "\r") this.#at = 0;
    else if (ch === "\b") this.#at = Math.max(0, this.#at - 1);
    else if (ch >= " " || ch === "\t") {
      if (this.#at === this.#length) {
        this.lines[last] += ch;
        this.#length++;
      } else {
        const line = [...this.lines[last]];
        while (line.length < this.#at) line.push(" ");
        line[this.#at] = ch;
        this.lines[last] = line.join("");
        this.#length = line.length;
      }
      this.#at++;
    }
  }

  #command(what: string, n: number) {
    const last = this.lines.length - 1;
    if (what === "K" && n === 0) {
      const kept = [...this.lines[last]].slice(0, this.#at);
      this.lines[last] = kept.join("");
      this.#length = kept.length;
    }
    else if (what === "D") this.#at = Math.max(0, this.#at - n);
    else if (what === "C") this.#at += n;
  }
}

/** Where a traceback in the text says the program failed: the last place in one of `files`. */
export function errorPlace(text: string, files: string[]): { path: string; line: number } | null {
  const from = text.lastIndexOf("Traceback (most recent call last):");
  if (from < 0) return null;
  // Stopped by the student (Ctrl+C): nothing went wrong there.
  if (/^KeyboardInterrupt/m.test(text.slice(from))) return null;
  let found: { path: string; line: number } | null = null;
  for (const m of text.slice(from).matchAll(/File "\/?([^"]+)", line (\d+)/g)) {
    if (files.includes(m[1])) found = { path: m[1], line: Number(m[2]) };
  }
  return found;
}
