import { Light } from "./light";
import { t } from "../i18n";
import { PITCH, type PartDef, type PinDef } from "./types";

/*
 * Raspberry Pi Pico 2 W, drawn as it lies in the textbook's wiring figures:
 * USB to the right, pins 1–20 on top from right to left, 21–40 below from
 * left to right. The pin rows are 0.7" apart, so it straddles a breadboard's
 * channel from row c to row h.
 */

const SIGNALS = [
  "GP0", "GP1", "GND", "GP2", "GP3", "GP4", "GP5", "GND", "GP6", "GP7",
  "GP8", "GP9", "GND", "GP10", "GP11", "GP12", "GP13", "GND", "GP14", "GP15",
  "GP16", "GP17", "GND", "GP18", "GP19", "GP20", "GP21", "GND", "GP22", "RUN",
  "GP26", "GP27", "GND", "GP28", "ADC_VREF", "3V3", "3V3_EN", "GND", "VSYS", "VBUS",
];
const NAMES: Record<string, string> = {
  GP26: "GP26 · ADC0", GP27: "GP27 · ADC1", GP28: "GP28 · ADC2", "3V3": "3V3(OUT)", VBUS: "VBUS · 5V", VSYS: "VSYS",
};

const W = 21;
const H = 9;
const TOP = 1;
const BOTTOM = 8;

/** Pin id of physical pin `n`: its signal, with the pin number for the many GNDs. */
const idOf = (n: number) => (SIGNALS[n - 1] === "GND" ? `GND_${n}` : SIGNALS[n - 1]);

const pins: PinDef[] = SIGNALS.map((signal, i) => {
  const n = i + 1;
  return {
    id: idOf(n),
    x: n <= 20 ? 21 - n : n - 20,
    y: n <= 20 ? TOP : BOTTOM,
    signal,
    label: `${NAMES[signal] ?? signal} (${n})`,
  };
});

const grounds = pins.filter((p) => p.signal === "GND").map((p) => p.id);

/** Board pin id → signal, for the simulator. */
export const picoSignals: Record<string, string> = Object.fromEntries(pins.map((p) => [p.id, p.signal!]));

const px = (g: number) => g * PITCH;

function labelClass(signal: string): string {
  if (signal === "GND") return "pico-lbl gnd";
  if (signal === "VBUS" || signal === "VSYS" || signal === "3V3") return "pico-lbl pwr";
  if (!/^GP/.test(signal)) return "pico-lbl ctl";
  return "pico-lbl";
}

const SHORT: Record<string, string> = { ADC_VREF: "VREF", "3V3_EN": "EN" };

export const pico2w: PartDef = {
  kind: "pico-2-w",
  name: "Pico 2 W",
  category: "board",
  w: W,
  h: H,
  pins,
  buses: [grounds],
  props: { temp: 27, clock: "2021" },
  propOptions: { clock: ["2021", "Thonny"] },
  ranges: { temp: { min: -20, max: 70, step: 0.5, label: t("칩 온도"), unit: "°C" } },
  render: (_props, visual) => (
    <g>
      <rect x={px(0.45)} y={px(0.37)} width={px(20.1)} height={px(8.27)} rx={4} className="pico-pcb" />
      {[[1.2, 2.55], [1.2, 6.45], [19.75, 2.55], [19.75, 6.45]].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={px(x)} cy={px(y)} r={px(0.42)} className="pico-hole" />
      ))}
      {/* Wireless module, chip, USB socket */}
      <rect x={px(2.3)} y={px(2.75)} width={px(4.6)} height={px(3.5)} rx={2} className="pico-shield" />
      <rect x={px(9)} y={px(3.1)} width={px(2.8)} height={px(2.8)} rx={1} className="chip" />
      <text x={px(10.4)} y={px(4.65)} className="silk chip-label">RP2350</text>
      <text x={px(12.4)} y={px(4.75)} className="pico-name">Pico 2 W</text>
      <rect x={px(18.6)} y={px(3)} width={px(2.5)} height={px(3)} rx={1.5} className="usb" />
      <g data-action="bootsel" className="board-button">
        <rect x={px(16.1)} y={px(3.6)} width={px(1.8)} height={px(1.8)} rx={2} className="pico-bootsel" />
        <circle cx={px(17)} cy={px(4.5)} r={px(visual.action === "bootsel" ? 0.5 : 0.6)} className="pico-bootsel-cap" />
      </g>
      <text x={px(17)} y={px(6.05)} className="pico-tiny" textAnchor="middle">BOOTSEL</text>
      <rect x={px(18.05)} y={px(2.75)} width={px(0.45)} height={px(0.9)} className="smd-led" />
      <rect
        x={px(18.05)} y={px(2.75)} width={px(0.45)} height={px(0.9)}
        className="smd-led-glow" data-led="LED" style={{ opacity: visual.brightness ?? 0 }}
      />
      {(visual.brightness ?? 0) > 0 && <Light x={px(18.28)} y={px(3.2)} r={px(0.5)} color="#3cff3c" level={visual.brightness ?? 0} rays />}
      {pins.map((p) => (
        <g key={p.id}>
          <rect x={px(p.x) - 3} y={px(p.y) - 3} width={6} height={6} rx={1.5} className="pico-pad" />
          <circle cx={px(p.x)} cy={px(p.y)} r={1.7} className="pico-pad-hole" />
          <text
            transform={`translate(${px(p.x)} ${px(p.y) + (p.y === TOP ? 5 : -5)}) rotate(-90)`}
            textAnchor={p.y === TOP ? "end" : "start"}
            dominantBaseline="central"
            className={labelClass(p.signal!)}
          >
            {(SHORT[p.signal!] ?? p.signal!).replace(/^GP/, "")}
          </text>
        </g>
      ))}
    </g>
  ),
};
