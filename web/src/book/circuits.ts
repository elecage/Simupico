// The circuits of the textbook's chapters, laid out like its wiring figures:
// the Pico at the right end of an 830-hole breadboard, USB to the right.
import type { PinRef, PlacedPart, Point, Project, WireModel } from "../editor/model";
import { PART_BY_KIND } from "../parts";

const PICO_X = 44;
const PICO_Y = 5;
const ROWS: Record<string, number> = { a: 4, b: 5, c: 6, d: 7, e: 8, f: 11, g: 12, h: 13, i: 14, j: 15, tn: 1, tp: 2, bn: 18, bp: 19 };
const RED = "#e53935", BLACK = "#212121", BLUE = "#1e88e5", ORANGE = "#fb8c00", GREEN = "#43a047", YELLOW = "#fdd835", PURPLE = "#8e24aa";
const COLORS = [ORANGE, BLUE, GREEN, YELLOW, PURPLE];

type Props = Record<string, string | number>;

class Bench {
  parts: PlacedPart[] = [
    { id: "bb1", kind: "breadboard-full", x: 0, y: 0, props: {} },
    { id: "pico", kind: "pico-2-w", x: PICO_X, y: PICO_Y, props: {} },
  ];
  wires: WireModel[] = [];
  #lanes = { top: 0, bottom: 0 };
  #color = 0;
  #rails = new Set<string>();

  add(id: string, kind: string, x: number, y: number, props: Props = {}) {
    this.parts.push({ id, kind, x, y, props: { ...PART_BY_KIND[kind].props, ...props } });
  }
  /** A part whose pins, `down` steps below its origin, go into `row` from column `col` on. */
  plug(id: string, kind: string, row: string, col: number, props: Props = {}) {
    const first = PART_BY_KIND[kind].pins[0];
    this.add(id, kind, col + 1 - first.x, ROWS[row] - first.y, props);
  }
  #at(r: PinRef): Point {
    const p = this.parts.find((q) => q.id === r.part)!;
    const pin = PART_BY_KIND[p.kind].pins.find((q) => q.id === r.pin)!;
    return { x: p.x + pin.x, y: p.y + pin.y };
  }
  /** `j45` is a hole of the breadboard, `oled.SDA` a pin. */
  #ref(s: string): PinRef {
    const dot = s.indexOf(".");
    return dot < 0 ? { part: "bb1", pin: s } : { part: s.slice(0, dot), pin: s.slice(dot + 1) };
  }
  wire(a: string, b: string, color: string, points: Point[] = []) {
    this.wires.push({ id: `w${this.wires.length + 1}`, a: this.#ref(a), b: this.#ref(b), color, ...(points.length ? { points } : {}) });
  }
  /** The free hole beside a Pico pin, in the outermost row or one inwards. */
  hole(signal: string, inner = false): string {
    const pin = PART_BY_KIND["pico-2-w"].pins.find((p) => p.id === signal)!;
    const col = PICO_X + pin.x - 1;
    return `${pin.y === 1 ? (inner ? "b" : "a") : inner ? "i" : "j"}${col}`;
  }
  /** A jumper from a hole or pin to a Pico pin, on a lane of its own above or below the board. */
  toPico(from: string, signal: string, color = COLORS[this.#color++ % COLORS.length], inner = false) {
    const to = this.hole(signal, inner);
    const a = this.#at(this.#ref(from));
    const b = this.#at(this.#ref(to));
    const top = b.y < 10;
    const lane = top ? -1 - 0.8 * this.#lanes.top++ : 16 + 0.5 * (this.#lanes.bottom++ % 4);
    this.wire(from, to, color, a.x === b.x ? [] : [{ x: a.x, y: lane }, { x: b.x, y: lane }]);
  }
  /** The nearest hole of a rail to column `col`. */
  rail(name: "tn" | "tp" | "bn" | "bp", col: number): string {
    const pin = { tn: "GND_3", tp: "", bn: "GND_38", bp: "3V3" }[name];
    if (pin && !this.#rails.has(name)) {
      this.#rails.add(name);
      const hole = this.hole(pin);
      this.wire(hole, `${name}${near(Number(hole.slice(1)))}`, name.endsWith("n") ? BLACK : RED);
    }
    return `${name}${near(col)}`;
  }
  gnd(from: string, top = false) {
    const x = this.#at(this.#ref(from)).x;
    this.wire(from, this.rail(top ? "tn" : "bn", x - 1), BLACK);
  }
  v3(from: string) {
    const x = this.#at(this.#ref(from)).x;
    this.wire(from, this.rail("bp", x - 1), RED);
  }

  // -------------------------------------------------- the book's building blocks

  led(gp: number, col: number, color = "red", ohms = "330") {
    this.plug(`led${gp}`, "led-5mm", "a", col + 1, { color });
    this.parts.push({ id: `r${gp}`, kind: "resistor", x: col + 2, y: ROWS.b, props: { ...PART_BY_KIND.resistor.props, ohms } });
    this.toPico(`a${col + 5}`, `GP${gp}`);
    this.gnd(`e${col}`);
  }
  button(gp: number, col: number) {
    this.add(`sw${gp}`, "tact-switch", col + 1, ROWS.e);
    // The other side of the switch is above the channel: round its left edge.
    this.wire(`d${col}`, this.rail("bn", col - 2), BLACK, [{ x: col, y: ROWS.d }, { x: col, y: 17 }, { x: near(col - 2) + 1, y: 17 }]);
    this.toPico(`j${col + 3}`, `GP${gp}`);
  }
  pot(gp: number, col: number, also?: number) {
    this.plug(`pot${gp}`, "potentiometer", "g", col);
    this.gnd(`j${col}`);
    this.toPico(`j${col + 1}`, `GP${gp}`);
    if (also !== undefined) this.toPico(`i${col + 1}`, `GP${also}`);
    this.v3(`j${col + 2}`);
  }
  buzzer(gp: number, col: number) {
    this.plug(`buzzer${gp}`, "buzzer-passive", "g", col);
    this.toPico(`j${col}`, `GP${gp}`);
    this.gnd(`j${col + 2}`);
  }
  /** Hanging below the board, right under the Pico's I2C0 pins. */
  oled(x = 43) {
    this.add("oled", "oled-ssd1306", x, 23);
    this.toPicoBelow("oled.SDA", "GP20", BLUE);
    this.toPicoBelow("oled.SCL", "GP21", ORANGE);
    this.wire("oled.GND", this.rail("bn", 46), BLACK);
    this.wire("oled.VCC", this.rail("bp", 47), RED);
  }
  toPicoBelow(from: string, signal: string, color: string) {
    const a = this.#at(this.#ref(from));
    const b = this.#at(this.#ref(this.hole(signal)));
    const y = signal === "GP20" ? 21 : 22;
    this.wire(from, this.hole(signal), color, a.x === b.x ? [] : [{ x: a.x, y }, { x: b.x, y }]);
  }
}

/** The rails have a gap after every fifth hole. */
const near = (col: number) => {
  const c = Math.min(59, Math.max(1, Math.round(col)));
  return c % 6 === 0 ? c - 1 : c;
};

const ledAndButton = (b: Bench) => {
  b.led(15, 30);
  b.button(17, 10);
};

export const CIRCUITS: Record<string, (b: Bench) => void> = {
  bare: () => {},
  led: (b) => b.led(15, 30),
  threshold: (b) => b.pot(26, 30, 16),
  leds: (b) => {
    b.led(12, 14);
    b.led(13, 21);
    b.led(14, 28);
    b.led(15, 35);
  },
  button: ledAndButton,
  traffic: (b) => {
    b.led(11, 8, "red");
    b.led(12, 15, "yellow");
    b.led(13, 22, "green");
    b.led(14, 29, "red");
    b.led(15, 36, "green");
    b.button(17, 4);
  },
  pwm: (b) => {
    b.led(14, 22, "green");
    b.led(15, 30);
    b.button(17, 8);
    b.buzzer(18, 16);
  },
  adc: (b) => {
    b.led(15, 32);
    b.pot(26, 26);
    // Light sensor to 3V3, 10 kΩ to GND.
    b.plug("ldr", "ldr", "g", 15);
    b.parts.push({ id: "r10k", kind: "resistor", x: 12, y: ROWS.h, props: { ...PART_BY_KIND.resistor.props, ohms: "10k" } });
    b.v3("j16");
    b.gnd("j11");
    b.toPico("i15", "GP27");
  },
  uart: (b) => {
    b.wire("a63", "a57", ORANGE, [{ x: 64, y: 2.8 }, { x: 58, y: 2.8 }]);
    b.wire("b58", "b62", BLUE, [{ x: 59, y: 3.2 }, { x: 63, y: 3.2 }]);
  },
  rtc: (b) => {
    b.led(15, 30);
    b.buzzer(18, 16);
    b.add("rtc", "rtc-ds3231", 48, 23);
    b.wire("rtc.SDA", b.hole("GP20"), BLUE, [{ x: 50, y: 30 }, { x: 46.5, y: 30 }, { x: 46.5, y: 21.5 }, { x: 50, y: 21.5 }]);
    b.wire("rtc.SCL", b.hole("GP21"), ORANGE, [{ x: 49, y: 29.4 }, { x: 47.2, y: 29.4 }, { x: 47.2, y: 22.2 }, { x: 51, y: 22.2 }]);
    b.wire("rtc.VCC", b.rail("bp", 55), RED, [{ x: 51, y: 30 }, { x: 56, y: 30 }]);
    b.wire("rtc.GND", b.rail("bn", 56), BLACK, [{ x: 52, y: 29.4 }, { x: 57, y: 29.4 }]);
  },
  sd: (b) => {
    b.led(15, 28);
    b.add("sd", "sd-card", 45, -9);
    b.toPico("sd.CS", "GP9", YELLOW);
    b.toPico("sd.SCK", "GP10", ORANGE);
    b.toPico("sd.MOSI", "GP11", BLUE);
    b.toPico("sd.MISO", "GP12", GREEN);
    b.wire("sd.GND", b.rail("tn", 45), BLACK);
    b.wire("sd.VCC", "tp43", RED, [{ x: 47, y: -2.4 }, { x: 44, y: -2.4 }]);
    b.wire("j63", "tp59", RED, [{ x: 66, y: 15 }, { x: 66, y: 2 }]);
  },
  loopback: (b) => b.wire(b.hole("GP11"), b.hole("GP12"), ORANGE, [{ x: 50, y: 3 }, { x: 49, y: 3 }]),
  oled: (b) => {
    b.oled();
    b.pot(26, 36);
    b.button(16, 26);
    b.button(17, 16);
    b.button(19, 6);
  },
  sonic: (b) => {
    b.oled();
    b.buzzer(18, 30);
    b.add("sonar", "hc-sr04", 32, -7);
    b.toPico("sonar.TRIG", "GP3", GREEN);
    b.wire("sonar.VCC", "j63", RED, [{ x: 35, y: -1 }, { x: 30.5, y: -1 }, { x: 30.5, y: -9 }, { x: 66, y: -9 }, { x: 66, y: 15 }]);
    b.wire("sonar.GND", b.rail("tn", 38), BLACK);
    // The 5 V echo comes down to 3.3 V over 10 kΩ and 20 kΩ.
    b.parts.push({ id: "r1", kind: "resistor", x: 37, y: ROWS.b, props: { ...PART_BY_KIND.resistor.props, ohms: "10k" } });
    b.parts.push({ id: "r2", kind: "resistor", x: 33, y: ROWS.c, props: { ...PART_BY_KIND.resistor.props, ohms: "20k" } });
    b.wire("sonar.ECHO", "a40", BLUE, [{ x: 37, y: 0 }, { x: 41, y: 0 }]);
    b.toPico("a36", "GP2", ORANGE);
    b.wire("e32", b.rail("bn", 34), BLACK);
  },
  sensors: (b) => {
    b.oled();
    b.led(15, 34);
    b.button(17, 6);
    b.plug("aht20", "aht20", "g", 36);
    b.v3("j36");
    b.gnd("j37");
    b.toPico("i38", "GP21", ORANGE, true);
    b.toPico("i39", "GP20", BLUE, true);
    b.plug("ds18b20", "ds18b20", "g", 26);
    b.parts.push({ id: "r4k7", kind: "resistor", x: 28, y: ROWS.i, props: { ...PART_BY_KIND.resistor.props, ohms: "4.7k" } });
    b.gnd("j26");
    b.v3("j28");
    b.wire("j31", b.rail("bp", 31), RED);
    b.wire("h27", b.hole("GP8"), PURPLE, [{ x: 25.5, y: 13 }, { x: 25.5, y: -4 }, { x: 54, y: -4 }]);
    b.plug("dht", "dht", "g", 17);
    b.v3("j17");
    b.gnd("j19");
    b.parts.push({ id: "r4k7b", kind: "resistor", x: 15, y: ROWS.i, props: { ...PART_BY_KIND.resistor.props, ohms: "4.7k" } });
    b.wire("j14", b.rail("bp", 14), RED);
    b.wire("h18", b.hole("GP0"), GREEN, [{ x: 21.5, y: 13 }, { x: 21.5, y: -5 }, { x: 64, y: -5 }]);
    b.add("ring", "neopixel-strip", 60, 24, { count: "8" });
    b.wire("ring.DIN", b.hole("GP22"), GREEN, [{ x: 58, y: 26 }, { x: 58, y: 20.6 }, { x: 53, y: 20.6 }]);
    b.wire("ring.GND", b.rail("bn", 58), BLACK);
    b.wire("ring.VCC", "j63", RED, [{ x: 57, y: 27 }, { x: 57, y: 22 }, { x: 64, y: 22 }]);
  },
  servo: (b) => {
    b.led(15, 32);
    b.button(17, 8);
    b.pot(26, 22);
    b.add("servo1", "servo", 50, -10);
    b.add("servo2", "servo", 56, -10);
    b.add("dc5v", "battery", 1, -7, { voltage: 5 });
    b.wire("dc5v.+", "tp2", RED, [{ x: 2, y: -1.5 }, { x: 3, y: -1.5 }]);
    b.wire("dc5v.-", b.rail("tn", 4), BLACK);
    for (const [servo, gp] of [["servo1", "GP4"], ["servo2", "GP5"]]) {
      const x = servo === "servo1" ? 51 : 57;
      b.wire(`${servo}.GND`, b.rail("tn", x - 1), BLACK);
      b.wire(`${servo}.V+`, b.rail("tp", x), RED);
      b.toPico(`${servo}.SIG`, gp, ORANGE);
    }
  },
  stepper: (b) => {
    b.add("stepper", "stepper-28byj48", 40, -13);
    b.add("dc5v", "battery", 1, -7, { voltage: 5 });
    b.wire("dc5v.+", "tp2", RED, [{ x: 2, y: -1.5 }, { x: 3, y: -1.5 }]);
    b.wire("dc5v.-", b.rail("tn", 4), BLACK);
    ["GP15", "GP14", "GP13", "GP12"].forEach((gp, i) => b.toPico(`stepper.IN${i + 1}`, gp));
    b.wire("stepper.VCC", b.rail("tp", 52), RED, [{ x: 50, y: -3.6 }, { x: 54, y: -3.6 }]);
    b.wire("stepper.GND", b.rail("tn", 53), BLACK, [{ x: 51, y: -3.2 }, { x: 54, y: -3.2 }]);
  },
  pio: (b) => {
    b.led(14, 22, "green");
    b.led(15, 30);
    b.pot(26, 12);
    b.wire(b.hole("GP2"), b.hole("GP5"), ORANGE, [{ x: 61, y: 2.8 }, { x: 58, y: 2.8 }]);
    b.wire(b.hole("GP4"), b.hole("GP3"), BLUE, [{ x: 59, y: 3.3 }, { x: 60, y: 3.3 }]);
  },
  tasks: (b) => {
    b.led(14, 22, "green");
    b.led(15, 30);
    b.pot(26, 18);
    b.button(17, 6);
  },
};

/** A new project with the wiring called `name`. */
export function circuit(name: string): Pick<Project, "parts" | "wires"> {
  const b = new Bench();
  (CIRCUITS[name] ?? CIRCUITS.bare)(b);
  return { parts: b.parts, wires: b.wires };
}
