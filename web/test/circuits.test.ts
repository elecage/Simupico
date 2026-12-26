// The chapters' circuits are wired as in the textbook: which parts hang on
// which pin, nothing shorted, nothing plugged into a taken hole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.ts";

const { CIRCUITS, circuit, projectNets, pinPosition, PART_BY_KIND, picoSignals } = await load(`
export { CIRCUITS, circuit } from "/src/book/circuits.ts";
export { projectNets } from "/src/editor/nets.ts";
export { pinPosition } from "/src/editor/model.ts";
export { PART_BY_KIND } from "/src/parts/index.ts";
export { picoSignals } from "/src/parts/pico.tsx";
`);

const isBoard = (kind: string) => kind.startsWith("breadboard");

/** Signal → the component pins on its net, sorted. */
function table(name: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const net of projectNets(circuit(name)) as { part: string; pin: string }[][]) {
    const signals = [...new Set(net.filter((p) => p.part === "pico").map((p) => picoSignals[p.pin]))];
    const parts = net.filter((p) => p.part !== "pico" && p.part !== "bb1").map((p) => `${p.part}.${p.pin}`).sort();
    // (GP0 and GP5 may be joined on purpose: a jumper.)
    if (signals.length > 1) out[signals.sort().join("+")] = parts;
    else if (parts.length > 1 || (signals.length && parts.length)) out[signals[0] ?? `(${parts.join()})`] = parts;
  }
  return out;
}

for (const name of Object.keys(CIRCUITS)) {
  test(`circuit ${name}: holes, wires and rails`, () => {
    const { parts, wires } = circuit(name);
    const holes = new Map<string, string>();
    for (const p of parts) {
      if (isBoard(p.kind)) continue;
      for (const pin of PART_BY_KIND[p.kind].pins) {
        const at = pinPosition(p, pin.id);
        const key = `${at.x},${at.y}`;
        assert.ok(!holes.has(key), `${p.id}.${pin.id} is on ${holes.get(key)}`);
        holes.set(key, `${p.id}.${pin.id}`);
      }
    }
    const ends = new Map<string, string>();
    for (const w of wires) {
      for (const end of [w.a, w.b]) {
        const part = parts.find((p: { id: string }) => p.id === end.part);
        const at = part && pinPosition(part, end.pin);
        assert.ok(at, `${w.id}: no ${end.part}.${end.pin}`);
        const key = `${at.x},${at.y}`;
        assert.ok(!ends.has(key), `${w.id} and ${ends.get(key)} share the hole ${end.pin}`);
        if (end.part === "bb1") assert.ok(!holes.has(key), `${w.id} goes where ${holes.get(key)} is (${end.pin})`);
        ends.set(key, w.id);
      }
    }
    for (const joined of Object.keys(table(name)).filter((s) => !s.startsWith("(") && s.includes("+"))) {
      assert.ok(["GP0+GP5", "GP1+GP4", "GP11+GP12", "GP2+GP5", "GP3+GP4", "GP16+GP26"].includes(joined), `${joined} are connected`);
    }
  });
}

const has = (name: string, want: Record<string, string[]>) =>
  test(`circuit ${name}: as in the textbook`, () => {
    const t = table(name);
    for (const [signal, pins] of Object.entries(want)) assert.deepEqual(t[signal], pins, `${signal} (${JSON.stringify(t)})`);
  });

has("led", { GP15: ["r15.2"], "(led15.A,r15.1)": ["led15.A", "r15.1"], GND: ["led15.K"] });
has("button", { GP17: ["sw17.2a", "sw17.2b"], GND: ["led15.K", "sw17.1a", "sw17.1b"] });
has("threshold", { "GP16+GP26": ["pot26.W"], GND: ["pot26.1"], "3V3": ["pot26.2"] });
has("traffic", { GP11: ["r11.2"], GP12: ["r12.2"], GP13: ["r13.2"], GP14: ["r14.2"], GP15: ["r15.2"] });
has("pwm", { GP18: ["buzzer18.+"] });
has("adc", { GP26: ["pot26.W"], GP27: ["ldr.1", "r10k.2"], "3V3": ["ldr.2", "pot26.2"], GND: ["led15.K", "pot26.1", "r10k.1"] });
has("uart", { "GP0+GP5": [], "GP1+GP4": [] });
has("rtc", { GP20: ["rtc.SDA"], GP21: ["rtc.SCL"], "3V3": ["rtc.VCC"] });
has("sd", { GP9: ["sd.CS"], GP10: ["sd.SCK"], GP11: ["sd.MOSI"], GP12: ["sd.MISO"], VBUS: ["sd.VCC"] });
has("oled", { GP20: ["oled.SDA"], GP21: ["oled.SCL"], GP26: ["pot26.W"], GP16: ["sw16.2a", "sw16.2b"], GP19: ["sw19.2a", "sw19.2b"] });
has("sonic", { GP3: ["sonar.TRIG"], GP2: ["r1.1", "r2.2"], VBUS: ["sonar.VCC"], "(r1.2,sonar.ECHO)": ["r1.2", "sonar.ECHO"], GP18: ["buzzer18.+"] });
has("sensors", {
  GP8: ["ds18b20.DQ", "r4k7.1"], GP0: ["dht.DATA", "r4k7b.2"], GP22: ["ring.DIN"], VBUS: ["ring.VCC"],
  GP20: ["aht20.SDA", "oled.SDA"], GP21: ["aht20.SCL", "oled.SCL"],
  "3V3": ["aht20.VCC", "dht.VCC", "ds18b20.VDD", "oled.VCC", "r4k7.2", "r4k7b.1"],
});
has("servo", { GP4: ["servo1.SIG"], GP5: ["servo2.SIG"], "(dc5v.+,servo1.V+,servo2.V+)": ["dc5v.+", "servo1.V+", "servo2.V+"] });
has("stepper", { GP15: ["stepper.IN1"], GP14: ["stepper.IN2"], GP13: ["stepper.IN3"], GP12: ["stepper.IN4"] });
has("pio", { "GP2+GP5": [], "GP3+GP4": [] });
