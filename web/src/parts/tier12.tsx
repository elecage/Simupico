// Parts of the textbook's scope, speed gun and conveyor chapters. Their
// models are in crates/circuit/src/tier12.rs.
import { BarView, barControl, NoPower, num, PinNames, row, type Bar } from "./tier10";
import { PITCH, type PartDef, type PinDef } from "./types";
import { t } from "../i18n";

const P = PITCH;

export const capacitor: PartDef = {
  kind: "capacitor",
  name: t("콘덴서"),
  category: "basic",
  description: t("전기를 모았다가 내놓는 부품. 저항 R과 함께 쓰면 전압이 천천히 바뀌고, 시상수 R × C 동안 목표 전압까지의 63%를 갑니다. 1 kΩ과 100 nF이면 0.1 ms입니다. 용량은 100n, 4.7u, 22p처럼 적습니다. 극성은 따지지 않습니다."),
  w: 2,
  h: 0,
  pins: [
    { id: "1", x: 0, y: 0 },
    { id: "2", x: 2, y: 0 },
  ],
  props: { farads: "100n" },
  propOptions: { farads: ["22p", "100p", "1n", "10n", "100n", "1u", "4.7u", "10u"] },
  render: (props) => (
    <g>
      <line x1={0} y1={0} x2={2 * P} y2={0} className="lead" />
      <ellipse cx={1 * P} cy={-0.1 * P} rx={0.85 * P} ry={0.65 * P} fill="#d97706" stroke="#92400e" />
      <text x={1 * P} y={-1 * P} textAnchor="middle" className="silk small">
        {String(props.farads)}
      </text>
    </g>
  ),
};

// ------------------------------------------------- radar and light gates

const beams = (g: string) => Array.from({ length: 8 }, (_, k) => `${g}${k}`);
const RADAR_PINS = ["EN", "VCC", "GND", "I", "Q"];
const GUN_PINS: PinDef[] = [
  ...row(RADAR_PINS, 1, 13, {
    EN: t("EN (Low = 켜짐)"),
    VCC: "VCC (3V3)",
    I: t("I (아날로그 출력)"),
    Q: t("Q (아날로그 출력, I보다 90° 늦음)"),
  }),
  ...row(beams("A"), 8, 13, Object.fromEntries(beams("A").map((id, k) => [id, t("앞 게이트 {n}번 빔 (가려지면 Low)", { n: k + 1 })]))),
  ...row(beams("B"), 18, 13, Object.fromEntries(beams("B").map((id, k) => [id, t("뒤 게이트 {n}번 빔 (가려지면 Low)", { n: k + 1 })]))),
];
const GUN_BARS: Record<"hand" | "ball" | "angle", Bar> = {
  hand: { prop: "hand", min: -5, max: 5, step: 0.1, x0: 1, x1: 6, y: 1.8 },
  ball: { prop: "ball", min: 10, max: 80, step: 1, x0: 9, x1: 15, y: 1.8 },
  angle: { prop: "angle", min: 0, max: 14, step: 1, x0: 18, x1: 24, y: 1.8 },
};
const UNIT = { hand: "m/s", ball: "m/s", angle: "°" };

export const speedGun: PartDef = {
  kind: "speed-gun",
  pressable: "panel",
  name: t("도플러 레이더와 빛 게이트"),
  category: "sensor",
  description: t("24 GHz 도플러 레이더 모듈(K-MC1 급)과 빔 8개짜리 빛 게이트 두 면. 레이더의 I와 Q에는 움직이는 물체의 속도에 비례하는 주파수(1 m/s마다 약 161 Hz)가 나오고, 다가오는지 멀어지는지에 따라 Q가 I보다 늦거나 빠릅니다. 두 출력의 크기와 위상은 조금 어긋나 있습니다. 게이트의 빔은 가려지면 Low이고 풀업이 필요합니다. '공 치기'를 누르면 공이 레이더에서 멀어지며 두 게이트를 지나갑니다. '손' 손잡이는 레이더 앞에서 움직이는 손의 속도입니다(+ 다가옴). 티는 레이더 1.5 m 앞, 게이트는 티에서 0.3 m와 0.6 m, 빔은 2 cm 높이부터 2.5 cm 간격입니다. VCC는 3V3."),
  w: 26,
  h: 13,
  pins: GUN_PINS,
  props: { hand: 0, ball: 50, angle: 5 },
  ranges: {
    hand: { min: -5, max: 5, step: 0.1, label: t("손의 속도"), unit: "m/s" },
    ball: { min: 10, max: 80, step: 1, label: t("공의 속도"), unit: "m/s" },
    angle: { min: 0, max: 14, step: 1, label: t("발사각"), unit: "°" },
  },
  controls: { hand: barControl(GUN_BARS.hand), ball: barControl(GUN_BARS.ball), angle: barControl(GUN_BARS.angle) },
  render: (props, visual) => {
    const names = { hand: t("손"), ball: t("공"), angle: t("발사각") };
    const angle = num(props.angle);
    return (
      <g data-balls={visual.value ?? 0}>
        <rect x={0} y={0} width={26 * P} height={12.4 * P} rx={3} fill="#1f3b2d" stroke="#0f2419" />
        {(["hand", "ball", "angle"] as const).map((k) => {
          const b = GUN_BARS[k];
          return (
            <g key={k}>
              <rect x={(b.x0 - 0.7) * P} y={0.2 * P} width={(b.x1 - b.x0 + 1.4) * P} height={2.3 * P} rx={2} className="bar-panel" />
              <BarView bar={b} name={k} value={num(props[k])} unit={`${UNIT[k]} ${names[k]}`} held={visual.control === k} />
            </g>
          );
        })}
        <rect x={0.6 * P} y={3.4 * P} width={5.8 * P} height={7.2 * P} rx={2} className="module-pcb dark" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} fill="#d6a849">
            <rect x={(1.3 + i * 1.2) * P} y={4 * P} width={0.8 * P} height={0.8 * P} />
            <rect x={(1.3 + i * 1.2) * P} y={5.2 * P} width={0.8 * P} height={0.8 * P} />
            <rect x={(1.3 + i * 1.2) * P} y={7.4 * P} width={0.8 * P} height={0.8 * P} />
            <rect x={(1.3 + i * 1.2) * P} y={8.6 * P} width={0.8 * P} height={0.8 * P} />
          </g>
        ))}
        <text x={3.5 * P} y={6.95 * P} textAnchor="middle" className="silk module-label">
          24 GHz
        </text>
        {[11.5, 21.5].map((x) => (
          <g key={x}>
            <rect x={(x - 0.5) * P} y={3.4 * P} width={1 * P} height={7.2 * P} rx={1} fill="#111827" stroke="#4b5563" />
            {Array.from({ length: 8 }, (_, k) => (
              <circle key={k} cx={x * P} cy={(10 - k * 0.86) * P} r={0.22 * P} fill="#ef4444" />
            ))}
          </g>
        ))}
        <line x1={8 * P} y1={9.4 * P} x2={24.5 * P} y2={(9.4 - 16.5 * Math.tan((angle * Math.PI) / 180)) * P} stroke="#e5e7eb" strokeWidth={1} strokeDasharray="3 4" opacity={visual.on ? 1 : 0.35} />
        <g data-action="key:ball" className="door" aria-label={t("공 치기")}>
          <rect x={6.8 * P} y={6.8 * P} width={3.8 * P} height={3.6 * P} fill="transparent" />
          <circle cx={8 * P} cy={9.4 * P} r={0.75 * P} fill="#f8fafc" stroke="#94a3b8" />
          <text x={8.6 * P} y={7.9 * P} textAnchor="middle" fontSize={0.95 * P} fontWeight={600} fill="#f8fafc">
            {t("공 치기")}
          </text>
        </g>
        <PinNames pins={GUN_PINS} y={12 * P} />
        {visual.unpowered && <NoPower x={3.5 * P} y={3.1 * P} />}
      </g>
    );
  },
};

// -------------------------------------------------------------- conveyor

const LINE_PINS: PinDef[] = [
  ...row(["M1", "VCC", "A", "B", "GND", "M2"], 2, 0, {
    M1: t("M1 (빨강, 모터)"),
    M2: t("M2 (흰색, 모터)"),
    VCC: t("VCC (엔코더와 센서 전원 3V3)"),
    A: t("A (노랑, 엔코더)"),
    B: t("B (초록, 엔코더)"),
  }),
  ...row(["S1", "S2", "S3", "GND2", "V+", "SIG"], 8, 0, {
    S1: t("S1 (입구 센서, 가려지면 Low)"),
    S2: t("S2 (배출 앞 센서, 가려지면 Low)"),
    S3: t("S3 (출구 센서, 가려지면 Low)"),
    GND2: "GND",
    "V+": t("V+ (빨강, 5V)"),
    SIG: t("SIG (주황, PWM)"),
  }),
];
/** Grid steps per mm of belt, and where its 0 mm is. */
const MM = 25 / 430;
const BELT_X = 1.5;

export const conveyor: PartDef = {
  kind: "conveyor",
  pressable: "panel",
  name: t("미니 컨베이어"),
  category: "actuator",
  description: t("N20 기어 모터(1:100, 엔코더)가 지름 20 mm 롤러로 벨트를 돌립니다. 롤러 한 바퀴에 벨트가 62.8 mm 가고 엔코더는 700펄스(2체배 1400)를 냅니다. 50, 200, 380 mm 자리에 적외선 센서 S1, S2, S3가 있고, 부품이 가리면 Low입니다(오픈 컬렉터, 풀업 필요). 250 mm 자리의 배출 서보는 팔이 60°를 넘으면 앞을 지나는 부품을 벨트에서 밀어냅니다. 아래 단추로 부품을 올립니다. 양품은 30 mm이고 짧은 불량은 18 mm, 긴 불량은 45 mm입니다. 모터는 드라이버로, 서보 V+는 5 V로, VCC는 3V3으로 켭니다."),
  w: 28,
  h: 11,
  pins: LINE_PINS,
  render: (_props, visual) => {
    const belt = visual.belt ?? { at: 0, arm: 0, items: [], passed: 0, pushed: 0 };
    const x = (mm: number) => (BELT_X + mm * MM) * P;
    const shift = (((belt.at * MM) % 1) + 1) % 1;
    const dark = (at: number) => belt.items.some(([front, len]) => front >= at && front - len < at);
    return (
      <g data-passed={belt.passed} data-pushed={belt.pushed} data-items={belt.items.length}>
        <rect x={0} y={0.4 * P} width={28 * P} height={10.4 * P} rx={3} fill="#e2e8f0" stroke="#94a3b8" />
        <rect x={1.5 * P} y={0} width={12 * P} height={1.6 * P} rx={1} className="module-pcb dark" />
        <PinNames pins={LINE_PINS.map((p) => (p.id === "GND2" ? { ...p, id: "GND" } : p))} y={1.2 * P} />
        <rect x={BELT_X * P} y={4.6 * P} width={25 * P} height={2.6 * P} rx={1.3 * P} fill="#334155" />
        {Array.from({ length: 24 }, (_, i) => (
          <line key={i} x1={(BELT_X + i + shift) * P} y1={4.7 * P} x2={(BELT_X + i + shift) * P} y2={7.1 * P} stroke="#475569" strokeWidth={1} />
        ))}
        {belt.items.map(([front, len], i) => (
          <rect key={i} x={x(Math.max(0, front - len))} y={5.2 * P} width={Math.max(0, front - Math.max(0, front - len)) * MM * P} height={1.4 * P} rx={1} fill={len > 25 && len < 35 ? "#38bdf8" : "#fb923c"} stroke="#0f172a" />
        ))}
        {[50, 200, 380].map((at, i) => (
          <g key={at} data-sensor={dark(at) ? 1 : 0}>
            <line x1={x(at)} y1={3.6 * P} x2={x(at)} y2={8 * P} stroke="#ef4444" strokeWidth={1} opacity={dark(at) ? 0.15 : 0.6} />
            <circle cx={x(at)} cy={3.4 * P} r={0.4 * P} fill={dark(at) ? "#22c55e" : "#1f2937"} />
            <text x={x(at)} y={2.7 * P} textAnchor="middle" className="silk small bare">
              S{i + 1}
            </text>
          </g>
        ))}
        <rect x={x(250) - 0.8 * P} y={2.4 * P} width={1.6 * P} height={1.8 * P} rx={2} className="servo-body" />
        <g transform={`rotate(${belt.arm.toFixed(1)} ${x(250)} ${4 * P})`}>
          <line x1={x(250)} y1={4 * P} x2={x(250) + 2.8 * P} y2={4 * P} stroke="#f8fafc" strokeWidth={4} strokeLinecap="round" />
        </g>
        {[
          ["good", t("양품"), "#38bdf8"],
          ["short", t("짧은 불량"), "#fb923c"],
          ["long", t("긴 불량"), "#fb923c"],
        ].map(([key, label, color], i) => (
          <g key={key} data-action={`key:${key}`} className="door" aria-label={label}>
            <rect x={(1.2 + i * 5.2) * P} y={8.4 * P} width={4.8 * P} height={1.8 * P} rx={3} fill={color} stroke="#0f172a" />
            <text x={(3.6 + i * 5.2) * P} y={9.6 * P} textAnchor="middle" fontSize={0.95 * P} fontWeight={600} fill="#0f172a">
              {label}
            </text>
          </g>
        ))}
        <text x={22 * P} y={9.6 * P} textAnchor="middle" className="silk small bare">
          {t("통과 {n}  배출 {m}", { n: belt.passed, m: belt.pushed })}
        </text>
        {visual.unpowered && <NoPower x={14 * P} y={11.6 * P} />}
      </g>
    );
  },
};

export const TIER12: PartDef[] = [capacitor, speedGun, conveyor];
