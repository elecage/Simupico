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
    { id: "pico", kind: "pico-2-w", x: PICO_X, y: PICO_Y, props: { ...PART_BY_KIND["pico-2-w"].props } },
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
  oled(x = 43, kind = "oled-ssd1306") {
    this.add("oled", kind, x, 23);
    this.toPicoBelow("oled.SDA", "GP20", BLUE);
    this.toPicoBelow("oled.SCL", "GP21", ORANGE);
    this.wire("oled.GND", this.rail("bn", 46), BLACK);
    this.wire("oled.VCC", this.rail("bp", 47), RED);
  }
  /** From a pin below the board up to a Pico pin on its near side, across at `y`. */
  up(from: string, to: string, y: number, color: string) {
    const [a, b] = [this.#at(this.#ref(from)), this.#at(this.#ref(to))];
    this.wire(from, to, color, a.x === b.x ? [] : [{ x: a.x, y }, { x: b.x, y }]);
  }
  /** From a pin at the side of a module above the board: `dx` out, then along a lane. */
  side(from: string, signal: string, dx: number, color = COLORS[this.#color++ % COLORS.length]) {
    const [a, b] = [this.#at(this.#ref(from)), this.#at(this.#ref(this.hole(signal)))];
    const y = -1 - 0.7 * this.#lanes.top++;
    this.wire(from, this.hole(signal), color, [{ x: a.x + dx, y: a.y }, { x: a.x + dx, y }, { x: b.x, y }]);
  }
  /** The motion sensor on the left of the board, on I2C0 like the display.
   * `vcc`: where its 3.3 V comes from if not from the + rail. */
  imu(vcc?: string) {
    const col = 20;
    this.plug("imu", "mpu6050", "g", col);
    if (vcc) this.wire(`j${col}`, vcc, RED, [{ x: col + 1, y: 17 }, { x: Number(vcc.slice(1)) + 1, y: 17 }]);
    else this.v3(`j${col}`);
    this.gnd(`j${col + 1}`);
    this.toPico(`j${col + 2}`, "GP21", ORANGE, true);
    this.toPico(`j${col + 3}`, "GP20", BLUE, true);
  }
  /** The temperature and humidity sensor, on I2C0. */
  climate(col: number) {
    this.plug("aht20", "aht20", "g", col);
    this.v3(`j${col}`);
    this.gnd(`j${col + 1}`);
    this.toPico(`i${col + 2}`, "GP21", ORANGE, true);
    this.toPico(`i${col + 3}`, "GP20", BLUE, true);
  }
  /** A supply at the top left, on the upper rails. */
  supply(voltage: number) {
    this.add("dc", "battery", 1, -7, { voltage });
    this.wire("dc.+", "tp2", RED, [{ x: 2, y: -1.5 }, { x: 3, y: -1.5 }]);
    this.wire("dc.-", this.rail("tn", 4), BLACK);
  }
  /** The TB6612FNG in the middle of the board, the geared motor below it, and
   * a 5 V supply for the motor on the lower + rail (not the Pico's 3.3 V). */
  gearMotor(kind = "motor-n20") {
    this.add("dc", "battery", -8, 13, { voltage: 5 });
    this.wire("dc.+", "bp1", RED, [{ x: -7, y: 19 }]);
    this.wire("dc.-", this.rail("bn", 1), BLACK, [{ x: -4, y: 18 }]);
    this.plug("driver", "tb6612fng", "c", 30);
    this.wire("j30", "bp29", RED);
    this.wire("j31", this.hole("3V3"), RED, [{ x: 32, y: 16.4 }, { x: 60, y: 16.4 }]);
    this.wire("j37", "bn37", BLACK);
    ["GP6", "GP7", "GP8", "GP9"].forEach((gp, i) => this.toPico(`a${30 + i}`, gp));
    this.add("motor", kind, 30, 24);
    this.up("motor.M1", "j33", 20.6, RED);
    this.up("motor.VCC", "i31", 21.2, BLUE);
    this.up("motor.A", this.hole("GP18"), 22.6, YELLOW);
    this.up("motor.B", this.hole("GP19"), 22, GREEN);
    this.wire("motor.GND", "bn35", BLACK);
    this.up("motor.M2", "j34", 21.6, "#9ca3af");
  }
  /** 1 kΩ and a capacitor to GND from column `col` on, into `signal`. */
  rc(name: string, col: number, signal: string, ohms: string, farads: string) {
    this.parts.push({ id: `r${name}`, kind: "resistor", x: col - 3, y: ROWS.c, props: { ...PART_BY_KIND.resistor.props, ohms } });
    this.add(`c${name}`, "capacitor", col - 5, ROWS.d, { farads });
    this.gnd(`a${col - 6}`, true);
    this.toPico(`e${col - 4}`, signal);
  }
  /** The scope's own test signals: PWM over an RC filter, a UART and I2C-like lines. */
  scope(ohms: string, farads: string) {
    this.wire(this.hole("GP0"), this.hole("GP2"), ORANGE, [{ x: 64, y: 3.3 }, { x: 61, y: 3.3 }]);
    this.toPico(this.hole("GP15"), "GP3");
    this.toPico(this.hole("GP11"), "GP4");
    this.toPico(this.hole("GP10"), "GP5");
    this.wire("b44", "b41", BLUE);
    this.rc("1", 41, "GP26", ohms, farads);
  }
  knob(col: number) {
    this.plug("knob", "rotary-encoder", "g", col);
    this.toPico(`j${col}`, "GP20");
    this.toPico(`j${col + 1}`, "GP21");
    this.toPico(`j${col + 2}`, "GP22");
    this.wire(`j${col + 3}`, this.hole("3V3", true), RED, [{ x: col + 4, y: 17.2 }, { x: 60, y: 17.2 }]);
    this.gnd(`j${col + 4}`);
  }
  /** Wires from a module's pins below the board to Pico pins on its far side. */
  across(part: string, pins: Record<string, string>) {
    for (const [pin, signal] of Object.entries(pins)) this.toPico(`${part}.${pin}`, signal);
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
    b.climate(36);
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
  two_sensors: (b) => {
    CIRCUITS.sonic(b);
    b.add("sonar2", "hc-sr04", 15, -7);
    b.toPico("sonar2.TRIG", "GP7", GREEN);
    b.wire("sonar2.VCC", "i63", RED, [{ x: 18, y: -1 }, { x: 13.5, y: -1 }, { x: 13.5, y: -9.6 }, { x: 66.6, y: -9.6 }, { x: 66.6, y: 14 }]);
    b.wire("sonar2.GND", b.rail("tn", 21), BLACK);
    b.parts.push({ id: "r3", kind: "resistor", x: 20, y: ROWS.b, props: { ...PART_BY_KIND.resistor.props, ohms: "10k" } });
    b.parts.push({ id: "r4", kind: "resistor", x: 16, y: ROWS.c, props: { ...PART_BY_KIND.resistor.props, ohms: "20k" } });
    b.wire("sonar2.ECHO", "a23", BLUE, [{ x: 20, y: 0 }, { x: 24, y: 0 }]);
    b.toPico("a19", "GP6", ORANGE);
    b.wire("e15", b.rail("bn", 17), BLACK);
  },
  gps: (b) => {
    b.add("gps", "gps-neo6m", 50, -14);
    b.toPico("gps.TX", "GP1", ORANGE);
    b.toPico("gps.RX", "GP0", BLUE);
    b.wire("gps.GND", b.rail("tn", 54), BLACK);
    b.wire("gps.VCC", b.hole("3V3"), RED, [{ x: 52, y: -4.2 }, { x: 43, y: -4.2 }, { x: 43, y: 16.6 }, { x: 60, y: 16.6 }]);
  },
  thermo: (b) => {
    CIRCUITS.sd(b);
    b.add("tc", "max31855", 62, -14);
    b.side("tc.DO", "GP4", -1.8, GREEN);
    b.side("tc.CS", "GP5", -1.2, YELLOW);
    b.side("tc.CLK", "GP6", -0.6, ORANGE);
    b.wire("tc.GND", b.rail("tn", 58), BLACK, [{ x: 59.6, y: -11 }]);
    b.wire("tc.VIN", b.hole("3V3"), RED, [{ x: 58.8, y: -13 }, { x: 58.8, y: -15 }, { x: 78, y: -15 }, { x: 78, y: 17 }, { x: 60, y: 17 }]);
  },
  tft: (b) => {
    b.add("tft", "tft-st7789", 20, 23);
    b.across("tft", { SCL: "GP10", SDA: "GP11", RES: "GP13", DC: "GP14" });
    b.gnd("tft.GND");
    b.v3("tft.VCC");
    b.up("tft.BLK", b.rail("bp", 31), 21, RED);
  },
  oled_spi: (b) => {
    b.add("oled", "oled-ssd1306-spi", 20, 23);
    b.across("oled", { D0: "GP10", D1: "GP11", RES: "GP13", DC: "GP14", CS: "GP9" });
    b.gnd("oled.GND");
    b.v3("oled.VCC");
  },
  sh1106: (b) => b.oled(43, "oled-sh1106"),
  infrared: (b) => {
    b.oled();
    b.button(17, 10);
    b.plug("ir", "mlx90614", "g", 26);
    b.v3("j26");
    b.gnd("j27");
    b.toPico("j28", "GP21", ORANGE, true);
    b.toPico("j29", "GP20", BLUE, true);
  },
  continuous: (b) => {
    CIRCUITS.servo(b);
    b.parts.find((p) => p.id === "servo1")!.kind = "servo-360";
    b.parts.find((p) => p.id === "servo1")!.props = { ...PART_BY_KIND["servo-360"].props };
  },
  gearmotor: (b) => {
    b.gearMotor();
    b.knob(14);
  },
  driver: (b) => {
    b.supply(12);
    b.add("driver", "a4988", 42, -14);
    ["EN", "MS1", "MS2", "MS3", "STEP", "DIR"].forEach((pin, i) => b.side(`driver.${pin}`, `GP${11 - i}`, -3.6 + 0.6 * i));
    b.wire("driver.RST", "driver.SLP", PURPLE, [{ x: 41.5, y: -9 }, { x: 41.5, y: -8 }]);
    b.add("motor", "stepper-nema17", 55, -17);
    ([["1A", "A+", "#111827"], ["1B", "A-", GREEN], ["2A", "B+", RED], ["2B", "B-", BLUE]] as const).forEach(([out, pin, color], i) => {
      const y = { "2B": -11, "2A": -10, "1A": -9, "1B": -8 }[out];
      b.wire(`driver.${out}`, `motor.${pin}`, color, [{ x: 52 + 0.5 * i, y }, { x: 52 + 0.5 * i, y: -6 + 0.5 * i }, { x: 58 + i, y: -6 + 0.5 * i }]);
    });
    b.wire("driver.VMOT", "tp43", RED, [{ x: 49, y: -13 }, { x: 49, y: -15 }, { x: 35, y: -15 }, { x: 35, y: 0 }, { x: 44, y: 0 }]);
    b.wire("driver.GND", b.rail("tn", 50), BLACK, [{ x: 50, y: -12 }, { x: 50, y: 0.3 }]);
    b.wire("driver.GND2", b.rail("tn", 48), BLACK, [{ x: 48.6, y: -6 }, { x: 48.6, y: 0.3 }]);
    b.wire("driver.VDD", b.hole("3V3"), RED, [{ x: 51, y: -7 }, { x: 51, y: -1.5 }, { x: 66, y: -1.5 }, { x: 66, y: 16.6 }, { x: 60, y: 16.6 }]);
  },
  homing: (b) => {
    CIRCUITS.stepper(b);
    b.add("limit", "lever-switch", 46, 24);
    b.wire("limit.NC", b.hole("GP19"), YELLOW, [{ x: 51, y: 29.5 }, { x: 53, y: 29.5 }, { x: 53, y: 21.5 }, { x: 49, y: 21.5 }]);
    b.wire("limit.COM", b.rail("bn", 43), BLACK, [{ x: 47, y: 29.5 }, { x: 44, y: 29.5 }]);
  },
  imu: (b) => {
    b.led(15, 30);
    b.imu();
  },
  gesture: (b) => {
    CIRCUITS.imu(b);
    b.oled();
  },
  learning: (b) => {
    CIRCUITS.gesture(b);
    b.button(17, 10);
  },
  muscles: (b) => {
    CIRCUITS.gesture(b);
    [26, 27, 28].forEach((gp, i) => {
      b.add(`emg${gp}`, "myoware", 8 + 9 * i, 24);
      b.v3(`emg${gp}.VIN`);
      b.gnd(`emg${gp}.GND`);
      b.up(`emg${gp}.RAW`, b.hole(`GP${gp}`), 22.6 - 0.6 * i, COLORS[i]);
    });
  },
  vibration: (b) => {
    b.gearMotor();
    b.imu(b.hole("3V3", true));
  },
  ecg: (b) => {
    b.oled();
    b.led(15, 32);
    b.plug("ecg", "ad8232", "g", 16);
    b.gnd("j16");
    b.v3("j17");
    b.toPico("j18", "GP26");
    b.toPico("j19", "GP19");
    b.toPico("j20", "GP18");
  },
  position: (b) => {
    b.gearMotor();
    b.button(16, 14);
  },
  arm: (b) => {
    CIRCUITS.learning(b);
    b.supply(5);
    ["GP10", "GP11", "GP12", "GP13"].forEach((gp, i) => {
      const [id, x] = [`servo${i + 1}`, 38 + 6 * i];
      b.add(id, "servo", x, -11);
      b.wire(`${id}.GND`, b.rail("tn", x), BLACK);
      b.wire(`${id}.V+`, b.rail("tp", x + 1), RED);
      b.toPico(`${id}.SIG`, gp, ORANGE);
    });
  },
  desk: (b) => {
    ledAndButton(b);
    b.supply(5);
    b.add("servo1", "servo", 50, -10);
    b.wire("servo1.GND", b.rail("tn", 50), BLACK);
    b.wire("servo1.V+", b.rail("tp", 51), RED);
    b.toPico("servo1.SIG", "GP4", ORANGE);
  },
  // Chapter 39: something to look for faults in.
  debug: (b) => {
    ledAndButton(b);
    b.climate(33);
  },
  envmon: (b) => {
    b.oled();
    b.led(15, 25);
    b.button(17, 4);
    b.climate(33);
    b.plug("ldr", "ldr", "g", 19);
    b.parts.push({ id: "r10k", kind: "resistor", x: 16, y: ROWS.h, props: { ...PART_BY_KIND.resistor.props, ohms: "10k" } });
    b.v3("j20");
    b.gnd("j15");
    b.toPico("i19", "GP27");
  },
  node: (b) => {
    b.button(17, 6);
    b.climate(33);
    // The cell's voltage, halved by two 1 MΩ resistors.
    b.add("dc", "battery", 12, 24, { voltage: 3.9 });
    b.parts.push({ id: "r1", kind: "resistor", x: 16, y: ROWS.h, props: { ...PART_BY_KIND.resistor.props, ohms: "1M" } });
    b.parts.push({ id: "r2", kind: "resistor", x: 20, y: ROWS.i, props: { ...PART_BY_KIND.resistor.props, ohms: "1M" } });
    b.wire("dc.+", "j15", RED, [{ x: 13, y: 30.6 }, { x: 11, y: 30.6 }, { x: 11, y: 21.5 }, { x: 16, y: 21.5 }]);
    b.wire("dc.-", "bn19", BLACK, [{ x: 16, y: 30.6 }, { x: 20, y: 30.6 }]);
    b.gnd("j23");
    b.toPico("j19", "GP28", GREEN);
  },
  hall: (b) => {
    b.pot(26, 36);
    b.add("dc", "battery", 6, 27, { voltage: 12 });
    b.add("driver", "drv8313", 17, 24);
    b.across("driver", { IN1: "GP10", IN2: "GP11", IN3: "GP12", EN: "GP13", nFT: "GP14" });
    b.gnd("driver.GND");
    b.wire("dc.+", "driver.VM", RED, [{ x: 7, y: 33.2 }, { x: 18, y: 33.2 }]);
    b.wire("dc.-", "driver.GND2", BLACK, [{ x: 10, y: 34 }, { x: 19, y: 34 }]);
    b.add("motor", "bldc-hall", 30, 23);
    ([["OUT1", "U", YELLOW], ["OUT2", "V", GREEN], ["OUT3", "W", BLUE]] as const).forEach(([out, phase, color], i) =>
      b.wire(`driver.${out}`, `motor.${phase}`, color, [{ x: 20 + i, y: 37.4 - 0.6 * i }, { x: 31 + i, y: 37.4 - 0.6 * i }]),
    );
    // The hall outputs are open collector: 10 kΩ up to 3V3 each.
    ([["HA", "GP18", "f", 24], ["HB", "GP19", "h", 25], ["HC", "GP20", "f", 30]] as const).forEach(([pin, gp, row, col], i) => {
      b.parts.push({ id: `r${pin}`, kind: "resistor", x: col + 1, y: ROWS[row], props: { ...PART_BY_KIND.resistor.props, ohms: "10k" } });
      b.wire(`motor.${pin}`, `j${col}`, COLORS[i], [{ x: 34 + i, y: 34 + 0.5 * i }, { x: 28.4 - 0.5 * i, y: 34 + 0.5 * i }, { x: 28.4 - 0.5 * i, y: 21 }, { x: col + 1, y: 21 }]);
      b.toPico(`i${col}`, gp, COLORS[i], true);
      b.wire(`j${col + 4}`, b.rail("bp", [27, 29, 33][i]), RED);
    });
    b.wire("motor.VCC", "j63", RED, [{ x: 37, y: 34.2 }, { x: 64, y: 34.2 }]);
    b.wire("motor.GND", b.rail("bn", 43), BLACK, [{ x: 38, y: 33.7 }, { x: 44, y: 33.7 }]);
  },
  scope: (b) => b.scope("1k", "100n"),
  scope_slow: (b) => b.scope("10k", "1u"),
  radar: (b) => {
    b.add("gun", "speed-gun", 19, -28);
    b.gnd("gun.EN", true);
    b.gnd("gun.GND", true);
    b.v3("gun.VCC");
    b.wire("gun.I", "a17", BLUE, [{ x: 23, y: -14 }, { x: 18, y: -14 }]);
    b.wire("gun.Q", "a28", YELLOW, [{ x: 24, y: -14 }, { x: 29, y: -14 }]);
    b.rc("I", 17, "GP26", "1k", "10n");
    b.rc("Q", 28, "GP27", "1k", "10n");
    for (let k = 0; k < 16; k++) b.toPico(`gun.${"AB"[k >> 3]}${k % 8}`, `GP${2 + k}`);
  },
  line: (b) => {
    b.gearMotor("conveyor");
    b.button(16, 14);
    b.across("motor", { S1: "GP2", S2: "GP3", S3: "GP4", SIG: "GP15" });
    b.wire("motor.GND2", "bn41", BLACK);
    b.wire("motor.V+", "bp43", RED);
  },
  esc: (b) => {
    b.pot(26, 30);
    b.add("dc", "battery", 68, 28, { voltage: 12 });
    b.add("esc", "esc-bldc", 48, 23, { kv: 2300 });
    b.wire("esc.SIG", b.hole("GP16"), "#f8fafc", [{ x: 49, y: 33 }, { x: 45, y: 33 }]);
    b.wire("esc.GND", b.rail("bn", 46), BLACK, [{ x: 50, y: 33.8 }, { x: 46.5, y: 33.8 }, { x: 46.5, y: 20.6 }]);
    b.wire("dc.+", "esc.BAT+", RED, [{ x: 69, y: 33.8 }, { x: 57, y: 33.8 }]);
    b.wire("dc.-", "esc.BAT-", BLACK, [{ x: 72, y: 34.6 }, { x: 58, y: 34.6 }]);
  },
};

/** A new project with the wiring called `name`. */
export function circuit(name: string): Pick<Project, "parts" | "wires"> {
  const b = new Bench();
  (CIRCUITS[name] ?? CIRCUITS.bare)(b);
  return { parts: b.parts, wires: b.wires };
}
