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
      assert.ok(["GP0+GP5", "GP1+GP4", "GP11+GP12", "GP2+GP5", "GP3+GP4", "GP16+GP26", "GP0+GP2", "GP15+GP3", "GP11+GP4", "GP10+GP5"].includes(joined), `${joined} are connected`);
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
has("gps", { GP0: ["gps.RX"], GP1: ["gps.TX"], "3V3": ["gps.VCC"] });
has("thermo", { GP4: ["tc.DO"], GP5: ["tc.CS"], GP6: ["tc.CLK"] });
has("tft", { GP10: ["tft.SCL"], GP11: ["tft.SDA"], GP13: ["tft.RES"], GP14: ["tft.DC"], "3V3": ["tft.BLK", "tft.VCC"] });
has("oled_spi", { GP9: ["oled.CS"], GP10: ["oled.D0"], GP11: ["oled.D1"], GP13: ["oled.RES"], GP14: ["oled.DC"] });
has("two_sensors", { GP3: ["sonar.TRIG"], GP2: ["r1.1", "r2.2"], GP7: ["sonar2.TRIG"], GP6: ["r3.1", "r4.2"] });
has("infrared", { GP20: ["ir.SDA", "oled.SDA"], GP21: ["ir.SCL", "oled.SCL"], GP17: ["sw17.2a", "sw17.2b"] });
has("continuous", { GP4: ["servo1.SIG"], GP5: ["servo2.SIG"], GP26: ["pot26.W"] });
has("gearmotor", {
  GP6: ["driver.PWMA"], GP7: ["driver.AIN2"], GP8: ["driver.AIN1"], GP9: ["driver.STBY"], GP18: ["motor.A"], GP19: ["motor.B"],
  GP20: ["knob.CLK"], GP21: ["knob.DT"], GP22: ["knob.SW"], "(driver.AO1,motor.M1)": ["driver.AO1", "motor.M1"], "(dc.+,driver.VM)": ["dc.+", "driver.VM"],
});
has("driver", { GP6: ["driver.DIR"], GP7: ["driver.STEP"], GP8: ["driver.MS3"], GP9: ["driver.MS2"], GP10: ["driver.MS1"], GP11: ["driver.EN"], "(driver.RST,driver.SLP)": ["driver.RST", "driver.SLP"] });
has("homing", { GP15: ["stepper.IN1"], GP12: ["stepper.IN4"], GP19: ["limit.NC"], GND: ["dc5v.-", "limit.COM", "stepper.GND"] });
has("imu", { GP20: ["imu.SDA"], GP21: ["imu.SCL"], GP15: ["r15.2"] });
has("learning", { GP17: ["sw17.2a", "sw17.2b"], GP20: ["imu.SDA", "oled.SDA"], GP21: ["imu.SCL", "oled.SCL"] });
has("muscles", { GP26: ["emg26.RAW"], GP27: ["emg27.RAW"], GP28: ["emg28.RAW"] });
has("ecg", { GP26: ["ecg.OUTPUT"], GP18: ["ecg.LO+"], GP19: ["ecg.LO-"] });
has("position", { GP16: ["sw16.2a", "sw16.2b"], GP6: ["driver.PWMA"], GP18: ["motor.A"], GP19: ["motor.B"] });
has("arm", { GP10: ["servo1.SIG"], GP11: ["servo2.SIG"], GP12: ["servo3.SIG"], GP13: ["servo4.SIG"] });
has("desk", { GP15: ["r15.2"], GP17: ["sw17.2a", "sw17.2b"], GP4: ["servo1.SIG"], "(dc.+,servo1.V+)": ["dc.+", "servo1.V+"] });
has("debug", { GP15: ["r15.2"], GP17: ["sw17.2a", "sw17.2b"], GP20: ["aht20.SDA"], GP21: ["aht20.SCL"] });
has("envmon", { GP15: ["r15.2"], GP17: ["sw17.2a", "sw17.2b"], GP20: ["aht20.SDA", "oled.SDA"], GP21: ["aht20.SCL", "oled.SCL"], GP27: ["ldr.1", "r10k.2"] });
has("node", { GP17: ["sw17.2a", "sw17.2b"], GP20: ["aht20.SDA"], GP21: ["aht20.SCL"], GP28: ["r1.2", "r2.1"], "(dc.+,r1.1)": ["dc.+", "r1.1"] });
has("hall", {
  GP10: ["driver.IN1"], GP11: ["driver.IN2"], GP12: ["driver.IN3"], GP13: ["driver.EN"], GP14: ["driver.nFT"],
  GP18: ["motor.HA", "rHA.1"], GP19: ["motor.HB", "rHB.1"], GP20: ["motor.HC", "rHC.1"], GP26: ["pot26.W"],
});
has("scope", { "GP0+GP2": [], "GP15+GP3": ["r1.2"], GP26: ["c1.2", "r1.1"], "GP11+GP4": [], "GP10+GP5": [], GND: ["c1.1"] });
has("radar", {
  GP26: ["cI.2", "rI.1"], GP27: ["cQ.2", "rQ.1"], "(gun.I,rI.2)": ["gun.I", "rI.2"], "(gun.Q,rQ.2)": ["gun.Q", "rQ.2"],
  GP2: ["gun.A0"], GP9: ["gun.A7"], GP10: ["gun.B0"], GP17: ["gun.B7"], "3V3": ["gun.VCC"], GND: ["cI.1", "cQ.1", "gun.EN", "gun.GND"],
});
has("line", {
  GP2: ["motor.S1"], GP3: ["motor.S2"], GP4: ["motor.S3"], GP15: ["motor.SIG"], GP16: ["sw16.2a", "sw16.2b"], GP18: ["motor.A"], GP19: ["motor.B"],
  "(dc.+,driver.VM,motor.V+)": ["dc.+", "driver.VM", "motor.V+"],
});
has("esc", { GP16: ["esc.SIG"], GP26: ["pot26.W"], "(dc.+,esc.BAT+)": ["dc.+", "esc.BAT+"] });
