// Parts of the textbook's motor, sensor and AI chapters. Their models are in
// crates/circuit/src/tier11.rs.
import { OLED_I2C_PINS, OledBody } from "./bus";
import { fingerTouch, holdValues } from "./controls";
import { Fingertip } from "./feedback";
import { TftBody, type Layout } from "./tft";
import { BarView, barControl, clamp, NoPower, num, PinNames, row, sliderModule, type Bar } from "./tier10";
import { PITCH, type PartDef, type PinDef } from "./types";
import { t } from "../i18n";

const P = PITCH;
const I2C = ["VCC", "GND", "SCL", "SDA"];

// ------------------------------------------------------------ displays

export const oledSh1106: PartDef = {
  kind: "oled-sh1106",
  name: t("OLED 1.3인치 (SH1106, I2C)"),
  category: "display",
  description: t("SH1106 컨트롤러를 쓰는 1.3인치 128×64 OLED. 주소는 0x3C. SSD1306과 비슷하지만 메모리가 132열이라 화면이 2열 안쪽에서 시작하고, 가로 주소 모드가 없어 한 페이지씩 보내야 합니다. SSD1306 드라이버를 그대로 쓰면 화면이 두 칸 밀리고 깨집니다. VCC는 3V3."),
  w: 12,
  h: 9,
  pins: OLED_I2C_PINS.map((p) => ({ id: p.name, x: p.x, y: 0, label: p.name })),
  props: { address: "0x3C" },
  propOptions: { address: ["0x3C", "0x3D"] },
  render: (props, visual) => <OledBody visual={visual} pins={OLED_I2C_PINS} label={`SH1106 ${props.address}`} />,
};

const ST7789_PINS = ["GND", "VCC", "SCL", "SDA", "RES", "DC", "BLK"];
const ST7789_LAYOUT: Layout = {
  w: 11,
  h: 15,
  pins: ST7789_PINS,
  screen: { x: 0.8, y: 3.4, w: 9.4, h: 9.4, px: 240, py: 240 },
  pcb: "#1e293b",
  label: '1.3" ST7789 240×240',
};
const ST7789_LABEL: Record<string, string> = {
  SCL: t("SCL (SPI 클럭)"),
  SDA: t("SDA = MOSI (직렬 데이터 입력)"),
  RES: t("RES (하드웨어 리셋, Low = 리셋)"),
  DC: t("DC (Low = 명령, High = 데이터)"),
  BLK: t("BLK (백라이트, High = 켜짐)"),
};

export const tftSt7789: PartDef = {
  kind: "tft-st7789",
  name: t("컬러 TFT 1.3인치 (ST7789)"),
  category: "display",
  description: t("1.3인치 240×240 IPS 컬러 화면. CS 핀이 없는 7핀 모듈이라 SPI 모드 3(polarity=1, phase=1)으로 씁니다. IPS 패널이어서 INVON(0x21)을 보내야 색이 바로 나옵니다. 리셋 뒤 SLPOUT, COLMOD 0x55, DISPON을 보내고 CASET·RASET·RAMWR로 픽셀을 채웁니다. BLK는 백라이트입니다. VCC는 3V3."),
  w: ST7789_LAYOUT.w,
  h: ST7789_LAYOUT.h,
  pins: ST7789_PINS.map((id, i) => ({ id, x: 2 + i, y: 0, label: ST7789_LABEL[id] ?? id })),
  render: (_props, visual) => <TftBody visual={visual} l={ST7789_LAYOUT} />,
};

// ------------------------------------------------------------- sensors

export const sht31: PartDef = {
  kind: "sht31",
  name: t("온습도 센서 (SHT31)"),
  category: "sensor",
  description: t("정밀한 I2C 온습도 센서. 주소 0x44 (ADDR을 High로 하면 0x45). 0x24 0x00을 보내면 약 15 ms 동안 측정하고, 6바이트(온도 2 + CRC, 습도 2 + CRC)를 돌려줍니다. 측정하는 동안 읽으면 응답하지 않습니다(NACK). 센서를 누르고 있으면 손가락과 입김으로 값이 오릅니다."),
  w: 3,
  h: 4,
  pins: I2C.map((id, x) => ({ id, x, y: 4, label: id })),
  props: { temp: 25, humidity: 50, address: "0x44" },
  propOptions: { address: ["0x44", "0x45"] },
  ranges: {
    temp: { min: -40, max: 125, step: 0.5, label: t("온도"), unit: "°C" },
    humidity: { min: 0, max: 100, step: 1, label: t("습도"), unit: "%" },
  },
  controls: { touch: fingerTouch("temp", "humidity") },
  render: (props, visual) => (
    <g data-drag="touch" data-temp={num(props.temp)} data-humidity={num(props.humidity)}>
      <rect x={-0.5 * P} y={0} width={4 * P} height={4.3 * P} rx={2} className="module-pcb" />
      <rect x={0.9 * P} y={0.8 * P} width={1.2 * P} height={1.2 * P} className="chip" />
      <circle cx={1.5 * P} cy={1.4 * P} r={0.32 * P} fill="#e5e7eb" />
      <PinNames pins={I2C.map((id, x) => ({ id, x, y: 4 }))} y={3.4 * P} />
      {visual.control === "touch" && <Fingertip x={1.5 * P} y={1.4 * P} />}
      <text x={1.5 * P} y={-0.5 * P} textAnchor="middle" className="silk small value">
        {num(props.temp)} °C · {num(props.humidity)} %
      </text>
      {visual.unpowered && <NoPower x={1.5 * P} y={5.3 * P} />}
    </g>
  ),
};

export const mlx90614 = sliderModule({
  kind: "mlx90614",
  name: t("적외선 온도 센서 (MLX90614)"),
  category: "sensor",
  description: t("닿지 않고 온도를 측정하는 센서. 물체가 내는 적외선을 봅니다. 주소 0x5A, SMBus라 I2C 클럭은 100 kHz까지입니다(더 빠르면 응답하지 않습니다). RAM 0x06이 주변 온도, 0x07이 물체 온도이고, 값 × 0.02 − 273.15가 °C입니다. 마지막 바이트는 PEC(CRC-8)입니다. 손잡이로 물체의 실제 온도를 바꿉니다. 방사율(emissivity)이 1보다 작으면 주변의 적외선이 섞여 실제와 다르게 읽히고, 반짝이는 금속일수록 차이가 큽니다. 그림의 '읽힘'이 센서가 보는 온도입니다."),
  pins: I2C,
  props: { temp: 36.5, ambient: 25, emissivity: 1 },
  bar: { prop: "temp", min: -20, max: 150, step: 0.5, label: t("물체 온도"), unit: "°C" },
  ranges: {
    ambient: { min: -20, max: 60, step: 0.5, label: t("주변 온도"), unit: "°C" },
    emissivity: { min: 0.05, max: 1, step: 0.01, label: t("방사율"), unit: "" },
  },
  icon: (v, visual) => (
    <>
      <path d="M -16 0 L 14 -13 V 13 Z" fill="#f87171" opacity={0.12 + clamp(v / 150, 0, 1) * 0.4} />
      <circle cx={-20} r={9} className="mq-can" />
      <circle cx={-20} r={3.5} fill="#111827" />
      <circle cx={22} r={11} fill={`hsl(${clamp(220 - (v + 20) * 1.6, 0, 220)} 75% 58%)`} />
      <text y={20} textAnchor="middle" className="silk module-label big">
        {t("읽힘 {c} °C", { c: (visual.value ?? v).toFixed(1) })}
      </text>
    </>
  ),
});

const GPS_PINS = ["VCC", "RX", "TX", "GND"];

export const gpsNeo6m: PartDef = {
  kind: "gps-neo6m",
  name: t("GPS 수신기 (NEO-6M)"),
  category: "sensor",
  description: t("9600 baud로 1초에 한 번 NMEA 문장(GPRMC, GPGGA)을 내보냅니다. 전원을 켜면 시각이 먼저 나오고, 위성 4개 이상을 잡으면 위치가 나옵니다. 실제로는 수십 초에서 몇 분 걸리지만 여기서는 약 6초로 줄였습니다. 위치를 잡으면 LED가 1초에 한 번 깜빡입니다. 그림의 하늘을 누르면 실내로 옮겨져 위성을 놓칩니다. 모듈의 TX를 피코의 RX 핀에 연결합니다."),
  w: 8,
  h: 9,
  pins: row(GPS_PINS, 2, 9, { RX: t("RX (모듈이 받는 선)"), TX: t("TX (모듈이 보내는 선 → 피코 RX)") }),
  props: { lat: 37.5665, lon: 126.978, alt: 38, indoor: 0 },
  ranges: {
    lat: { min: -90, max: 90, step: 0.0001, label: t("위도"), unit: "°" },
    lon: { min: -180, max: 180, step: 0.0001, label: t("경도"), unit: "°" },
    alt: { min: 0, max: 3000, step: 1, label: t("고도"), unit: "m" },
    indoor: { min: 0, max: 1, step: 1, label: t("장소 (0 하늘 아래 · 1 실내)"), unit: "" },
  },
  controls: {
    sky: {
      hint: t("누르면 하늘 아래와 실내를 오갑니다."),
      start: (_p, props) => ({ set: { indoor: num(props.indoor) ? 0 : 1 } }),
    },
  },
  render: (props, visual) => {
    const sats = visual.value ?? 0;
    const indoor = num(props.indoor) !== 0;
    return (
      <g data-satellites={sats}>
        <rect x={0} y={0} width={8 * P} height={8.4 * P} rx={2} className="module-pcb" />
        <g data-drag="sky" className="door" aria-label={indoor ? t("하늘 아래로 옮기기") : t("실내로 옮기기")}>
          <rect x={0.6 * P} y={0.5 * P} width={6.8 * P} height={3.1 * P} rx={3} fill={indoor ? "#6b7280" : "#0f2a52"} />
          {indoor ? (
            <path d={`M ${2 * P} ${2.2 * P} L ${4 * P} ${0.9 * P} L ${6 * P} ${2.2 * P} V ${3.3 * P} H ${2 * P} Z`} fill="#d6d3d1" />
          ) : (
            [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <circle key={i} cx={(1.3 + i * 0.77) * P} cy={(1.9 + 0.7 * Math.sin(i * 2.3)) * P} r={2} fill={i < sats ? "#facc15" : "#475569"} />
            ))
          )}
        </g>
        <rect x={1.6 * P} y={4 * P} width={2.8 * P} height={2.6 * P} fill="#cbd5e1" stroke="#64748b" />
        <text x={3 * P} y={5.5 * P} textAnchor="middle" className="chip-dark">
          NEO-6M
        </text>
        <circle cx={6.4 * P} cy={6.2 * P} r={2.6} fill={visual.on ? "#4ade80" : "#14321f"} />
        <text x={5.9 * P} y={5 * P} textAnchor="middle" className="silk module-label">
          {t("위성 {n}", { n: sats })}
        </text>
        <PinNames pins={row(GPS_PINS, 2, 9)} y={8 * P} />
        {visual.unpowered && <NoPower x={4 * P} y={10.1 * P} />}
      </g>
    );
  },
};

// ------------------------------------------------------- body signals

const ECG_PINS = ["GND", "3.3V", "OUTPUT", "LO-", "LO+", "SDN"];
const ECG_SHORT: Record<string, string> = { OUTPUT: "OUT" };
const ECG_BAR: Bar = { prop: "bpm", min: 40, max: 180, step: 1, x0: 1, x1: 7, y: 1.6 };

export const ad8232: PartDef = {
  kind: "ad8232",
  name: t("심전도 센서 (AD8232)"),
  category: "sensor",
  description: t("몸의 전극에서 온 약 1 mV 신호를 키워 OUTPUT에 내보냅니다. 1.65 V를 가운데로 P·QRS·T 파형이 나오고, 60 Hz 전원 잡음(hum)이 조금 섞입니다. 전극이 떨어지면 LO+와 LO−가 High가 되고 출력이 한쪽 끝으로 붙습니다. 사람 그림을 누르면 전극을 떼거나 붙입니다. 손잡이로 심박수를 바꿉니다. 실물은 의료 기기가 아니며, 몸에 붙일 때는 배터리로만 켭니다."),
  w: 8,
  h: 9,
  pins: row(ECG_PINS, 1, 9, {
    OUTPUT: t("OUTPUT (심전도, 0–3.3 V)"),
    "LO-": t("LO− (전극이 떨어지면 High)"),
    "LO+": t("LO+ (전극이 떨어지면 High)"),
    SDN: t("SDN (Low면 꺼짐, 비워 두면 켜짐)"),
  }),
  props: { bpm: 72, hum: 40, electrodes: 1 },
  ranges: {
    bpm: { min: 40, max: 180, step: 1, label: t("심박수"), unit: "bpm" },
    hum: { min: 0, max: 300, step: 10, label: t("60 Hz 잡음"), unit: "mV" },
    electrodes: { min: 0, max: 1, step: 1, label: t("전극 (0 떨어짐 · 1 붙음)"), unit: "" },
  },
  controls: {
    value: barControl(ECG_BAR),
    electrodes: {
      hint: t("누르면 전극을 떼거나 붙입니다."),
      start: (_p, props) => ({ set: { electrodes: num(props.electrodes, 1) ? 0 : 1 } }),
    },
  },
  render: (props, visual) => {
    const worn = num(props.electrodes, 1) !== 0;
    return (
      <g data-electrodes={worn ? "on" : "off"}>
        <rect x={0} y={0} width={8 * P} height={8.4 * P} rx={2} className="module-pcb danger" />
        <rect x={0.4 * P} y={0.2 * P} width={7.2 * P} height={2.1 * P} rx={2} className="bar-panel" />
        <BarView bar={ECG_BAR} value={num(props.bpm, 72)} unit="bpm" held={visual.control === "value"} />
        <g data-drag="electrodes" className="door" aria-label={worn ? t("전극 떼기") : t("전극 붙이기")}>
          <rect x={0.7 * P} y={2.7 * P} width={3.4 * P} height={4 * P} rx={2} className="bar-panel" />
          <path d={`M ${1 * P} ${6.6 * P} C ${1 * P} ${4.8 * P} ${1.6 * P} ${4.7 * P} ${2.4 * P} ${4.7 * P} C ${3.2 * P} ${4.7 * P} ${3.8 * P} ${4.8 * P} ${3.8 * P} ${6.6 * P} Z`} fill="#e7b48f" />
          <circle cx={2.4 * P} cy={3.7 * P} r={0.75 * P} fill="#e7b48f" />
          {[
            [1.6, 5.4, "#ef4444"],
            [3.2, 5.4, "#facc15"],
            [3.1, 6.3, "#22c55e"],
          ].map(([x, y, c]) => (
            <circle key={c} cx={(Number(x) + (worn ? 0 : 1.6)) * P} cy={(Number(y) - (worn ? 0 : 2)) * P} r={2.6} fill={String(c)} stroke="#374151" strokeWidth={0.5} />
          ))}
        </g>
        <path
          d="M 0 4 C -7 -2 -4 -8 0 -4 C 4 -8 7 -2 0 4 Z"
          transform={`translate(${5.9 * P} ${3.8 * P}) scale(${visual.on ? 1.35 : 1})`}
          fill={visual.on ? "#f87171" : "#fecaca"}
          data-beat={visual.on ? "1" : "0"}
        />
        <text x={5.9 * P} y={5.4 * P} textAnchor="middle" className="silk module-label big">
          AD8232
        </text>
        <text x={5.9 * P} y={6.3 * P} textAnchor="middle" className="silk module-label">
          {worn ? t("전극 붙음") : t("전극 떨어짐")}
        </text>
        {ECG_PINS.map((id, i) => (
          <text key={id} x={(1 + i) * P} y={8 * P} textAnchor="middle" className="silk module-label">
            {ECG_SHORT[id] ?? id}
          </text>
        ))}
        {visual.unpowered && <NoPower x={4 * P} y={10.1 * P} />}
      </g>
    );
  },
};

const EMG_PINS: PinDef[] = [
  { id: "VIN", x: 2, y: 0, label: "VIN (3.3–5 V)" },
  { id: "GND", x: 3, y: 0, label: "GND" },
  { id: "RAW", x: 4, y: 0, label: t("RAW (근전도, VIN의 절반이 가운데)") },
];
const EMG_BAR: Bar = { prop: "force", min: 0, max: 100, step: 1, x0: 1, x1: 6, y: 6.6 };

export const myoware: PartDef = {
  kind: "myoware",
  name: t("근전도 센서 (MyoWare 2.0)"),
  category: "sensor",
  description: t("피부에 붙인 전극으로 근육이 움직일 때 생기는 전기 신호를 측정합니다. RAW는 VIN의 절반을 가운데로 위아래로 흔들리고, 힘을 줄수록 흔들림이 커집니다. 손잡이로 근육에 주는 힘을 정하거나 '힘 주기'를 누르고 있으세요. 실물은 배터리로만 켭니다."),
  w: 7,
  h: 8,
  pins: EMG_PINS,
  props: { force: 0 },
  ranges: { force: { min: 0, max: 100, step: 1, label: t("근육에 주는 힘"), unit: "%" } },
  controls: { value: barControl(EMG_BAR), squeeze: holdValues({ force: 80 }, t("누르고 있는 동안 힘을 줍니다.")) },
  render: (props, visual) => {
    const force = num(props.force);
    return (
      <g>
        <rect x={0} y={0.4 * P} width={7 * P} height={7.2 * P} rx={8} fill="#7f1d1d" stroke="#450a0a" />
        <PinNames pins={EMG_PINS} y={1.3 * P} />
        <g data-drag="squeeze" className="door" aria-label={t("힘 주기")}>
          <path
            d={`M ${0.7 * P} ${4.6 * P} C ${1.6 * P} ${(3.4 - force / 90) * P} ${3.6 * P} ${(3.2 - force / 70) * P} ${6.3 * P} ${3.7 * P} L ${6.3 * P} ${4.8 * P} C ${4 * P} ${5 * P} ${2 * P} ${5.1 * P} ${0.7 * P} ${4.6 * P} Z`}
            fill="#e7b48f"
            stroke="#b07a55"
            strokeWidth={0.6}
          />
          <text x={3.5 * P} y={4.6 * P} textAnchor="middle" className="chip-dark">
            {t("힘 주기")}
          </text>
        </g>
        <rect x={0.4 * P} y={5.3 * P} width={6.2 * P} height={1.9 * P} rx={2} className="bar-panel" />
        <BarView bar={EMG_BAR} value={force} unit="%" held={visual.control === "value"} />
        {visual.unpowered && <NoPower x={3.5 * P} y={8.7 * P} />}
      </g>
    );
  },
};

// ------------------------------------------------- motors and drivers

/** The TB6612FNG breakout: outputs and supplies below, inputs above. */
const TB_TOP = ["PWMA", "AIN2", "AIN1", "STBY", "BIN1", "BIN2", "PWMB", "GND3"];
const TB_BOTTOM = ["VM", "VCC", "GND", "AO1", "AO2", "BO2", "BO1", "GND2"];
const TB_LABEL: Record<string, string> = {
  VM: t("VM (모터 전원 2.5–13.5 V)"),
  VCC: t("VCC (로직 전원 3V3)"),
  PWMA: t("PWMA (A 속도, PWM)"),
  PWMB: t("PWMB (B 속도, PWM)"),
  STBY: t("STBY (High라야 동작)"),
  AO1: t("AO1 (모터 A)"),
  AO2: t("AO2 (모터 A)"),
  BO1: t("BO1 (모터 B)"),
  BO2: t("BO2 (모터 B)"),
  GND2: "GND",
  GND3: "GND",
};
const boardName = (id: string) => id.replace(/^GND\d$/, "GND");

export const tb6612fng: PartDef = {
  kind: "tb6612fng",
  name: t("모터 드라이버 (TB6612FNG)"),
  category: "module",
  description: t("DC 모터 두 개를 다루는 H-브리지. IN1 High, IN2 Low면 정방향, 반대면 역방향, 둘 다 Low면 관성으로 멈추고(코스트), 둘 다 High면 바로 멈춥니다(브레이크). PWM 핀에 준 듀티만큼 세게 돌립니다. PWM이 Low인 동안은 브레이크입니다. STBY가 Low면 출력이 모두 꺼집니다. 입력 핀은 안에서 200 kΩ로 풀다운되어 있습니다. VM에는 모터 전원, VCC에는 3V3을 연결합니다."),
  w: 7,
  h: 7,
  pins: [
    ...TB_TOP.map((id, x) => ({ id, x, y: 0, label: TB_LABEL[id] ?? id })),
    ...TB_BOTTOM.map((id, x) => ({ id, x, y: 7, label: TB_LABEL[id] ?? id })),
  ],
  render: (_props, visual) => (
    <g>
      <rect x={-0.5 * P} y={-0.5 * P} width={8 * P} height={8 * P} rx={2} className="module-pcb danger" />
      {[...TB_TOP.map((id, x) => [id, x, 1.1]), ...TB_BOTTOM.map((id, x) => [id, x, 6.3])].map(([id, x, y]) => (
        <text key={id} x={Number(x) * P} y={Number(y) * P} textAnchor="middle" className="silk module-label dense">
          {boardName(String(id))}
        </text>
      ))}
      <rect x={2 * P} y={2.4 * P} width={3 * P} height={2.2 * P} className="chip" />
      <text x={3.5 * P} y={3.7 * P} textAnchor="middle" className="silk chip-label">
        TB6612
      </text>
      {visual.unpowered && <NoPower x={3.5 * P} y={5.5 * P} />}
    </g>
  ),
};

const N20_PINS = ["M1", "VCC", "A", "B", "GND", "M2"];
const N20_LEAD = ["#dc2626", "#2563eb", "#eab308", "#16a34a", "#111827", "#e5e7eb"];
const N20_BAR: Bar = { prop: "load", min: 0, max: 100, step: 1, x0: 1.8, x1: 7.2, y: 11.7 };
const N20_C = { x: 4.5 * P, y: 7.8 * P };

export const motorN20: PartDef = {
  kind: "motor-n20",
  pressable: "panel",
  name: t("N20 기어 모터 (엔코더)"),
  category: "actuator",
  description: t("5 V급 소형 DC 모터에 1:100 감속기와 자석 엔코더를 붙인 모터. M1·M2에 모터 드라이버의 출력을 연결합니다. 모터 축이 한 바퀴 돌 때 A와 B에서 90° 어긋난 펄스가 7개씩 나옵니다. 바퀴 한 바퀴는 700펄스이고, 1체배로 세면 700, 2체배 1400, 4체배 2800입니다. 전원이 약하면 마찰 때문에 돌지 않습니다(데드존). ⟲ ⟳를 누르면 꺼진 모터의 바퀴를 손으로 90°씩 돌립니다. 부하 손잡이는 바퀴를 손으로 잡는 세기입니다. 엔코더 VCC는 3V3."),
  w: 9,
  h: 13,
  pins: N20_PINS.map((id, i) => ({
    id,
    x: 2 + i,
    y: 0,
    label: { M1: t("M1 (빨강, 모터)"), M2: t("M2 (흰색, 모터)"), VCC: t("VCC (파랑, 엔코더 전원 3V3)"), A: t("A (노랑, 엔코더)"), B: t("B (초록, 엔코더)"), GND: "GND" }[id] ?? id,
  })),
  props: { load: 0 },
  ranges: { load: { min: 0, max: 100, step: 1, label: t("부하"), unit: "%" } },
  controls: { value: barControl(N20_BAR) },
  render: (props, visual) => {
    const rpm = visual.rpm ?? 0;
    const { x: cx, y: cy } = N20_C;
    return (
      <g data-rpm={rpm.toFixed(1)} data-angle={(visual.angle ?? 0).toFixed(1)}>
        {N20_PINS.map((id, i) => (
          <line key={id} x1={(2 + i) * P} y1={0} x2={(2 + i) * P} y2={1.7 * P} stroke={N20_LEAD[i]} strokeWidth={1.6} />
        ))}
        <rect x={1.6 * P} y={1.6 * P} width={5.8 * P} height={1.1 * P} rx={1} className="module-pcb dark" />
        <PinNames pins={row(N20_PINS, 2, 0)} y={2.35 * P} />
        <rect x={2.9 * P} y={2.7 * P} width={3.2 * P} height={2.2 * P} rx={2} fill="#d1d5db" stroke="#6b7280" />
        <rect x={2.9 * P} y={4.9 * P} width={3.2 * P} height={1.2 * P} fill="#d6a849" stroke="#92702a" />
        <circle cx={cx} cy={cy} r={2.5 * P} className="wheel-tyre" />
        <g transform={`rotate(${(visual.angle ?? 0).toFixed(1)} ${cx} ${cy})`}>
          <circle cx={cx} cy={cy} r={1.75 * P} fill="#fbbf24" />
          {[0, 60, 120].map((a) => (
            <line key={a} x1={cx - 1.7 * P} y1={cy} x2={cx + 1.7 * P} y2={cy} stroke="#92400e" strokeWidth={2} transform={`rotate(${a} ${cx} ${cy})`} />
          ))}
          <circle cx={cx} cy={cy - 1.25 * P} r={2} fill="#dc2626" />
        </g>
        {[
          ["ccw", "⟲", 1],
          ["cw", "⟳", 8],
        ].map(([action, sign, x]) => (
          <g key={action} data-action={action} className="enc-turn" aria-label={action === "cw" ? t("바퀴를 시계 방향으로 돌리기") : t("바퀴를 반시계 방향으로 돌리기")}>
            <circle cx={Number(x) * P} cy={cy} r={0.8 * P} />
            <text x={Number(x) * P} y={cy + 0.3 * P} textAnchor="middle">
              {sign}
            </text>
          </g>
        ))}
        <text x={7.9 * P} y={4 * P} textAnchor="middle" className="silk small value">
          {rpm.toFixed(0)} rpm
        </text>
        <rect x={1 * P} y={10.5 * P} width={7 * P} height={2.1 * P} rx={2} className="bar-panel" />
        <BarView bar={N20_BAR} value={num(props.load)} unit={t("% 부하")} held={visual.control === "value"} />
        {visual.unpowered && <NoPower x={cx} y={13.6 * P} />}
      </g>
    );
  },
};

const DRV_IN = ["GND", "IN1", "IN2", "IN3", "EN", "nFT"];
const DRV_OUT = ["VM", "GND2", "OUT1", "OUT2", "OUT3", "GND3"];

export const drv8313: PartDef = {
  kind: "drv8313",
  name: t("3상 모터 드라이버 (DRV8313)"),
  category: "module",
  description: t("BLDC 모터용 하프 브리지 세 개. 상마다 IN 하나로 다룹니다: High면 OUT이 VM, Low면 GND. 위아래가 함께 켜지지 않게 칩이 데드 타임을 넣어 줍니다. EN이 Low면 세 출력이 모두 꺼집니다. nFT는 고장일 때 Low가 되는 출력입니다(오픈 드레인, 풀업 필요). VM은 8–60 V이고, 없으면 nFT가 Low입니다."),
  w: 7,
  h: 8,
  pins: [
    ...DRV_IN.map((id, i) => ({ id, x: 1 + i, y: 0, label: { EN: t("EN (High = 출력 켬)"), nFT: t("nFT (Low = 고장, 오픈 드레인)") }[id] ?? id })),
    ...DRV_OUT.map((id, i) => ({ id, x: 1 + i, y: 8, label: { VM: t("VM (모터 전원 8–60 V)"), OUT1: t("OUT1 (U상)"), OUT2: t("OUT2 (V상)"), OUT3: t("OUT3 (W상)") }[id] ?? boardName(id) })),
  ],
  render: (_props, visual) => {
    const duty = visual.motor?.duty ?? [0, 0, 0];
    return (
      <g>
        <rect x={0} y={-0.3 * P} width={7 * P} height={8.6 * P} rx={2} className="module-pcb dark" />
        {[...DRV_IN.map((id, i) => [id, 1 + i, 1.2]), ...DRV_OUT.map((id, i) => [id, 1 + i, 7.3])].map(([id, x, y]) => (
          <text key={id} x={Number(x) * P} y={Number(y) * P} textAnchor="middle" className="silk module-label dense">
            {boardName(String(id))}
          </text>
        ))}
        <rect x={2 * P} y={1.8 * P} width={3 * P} height={1.5 * P} className="chip" />
        <text x={3.5 * P} y={2.8 * P} textAnchor="middle" className="silk chip-label">
          DRV8313
        </text>
        {[0, 1, 2].map((i) => (
          <g key={i} data-duty={(duty[i] ?? 0).toFixed(2)}>
            <text x={1 * P} y={(4.4 + i * 0.8) * P} textAnchor="middle" className="silk module-label">
              {"UVW"[i]}
            </text>
            <rect x={1.5 * P} y={(4 + i * 0.8) * P} width={4.8 * P} height={0.4 * P} className="coil-track" />
            <rect x={1.5 * P} y={(4 + i * 0.8) * P} width={4.8 * P * clamp(duty[i] ?? 0, 0, 1)} height={0.4 * P} className="coil-bar pos" />
          </g>
        ))}
        {visual.unpowered && <NoPower x={3.5 * P} y={9.4 * P} />}
      </g>
    );
  },
};

export const servo360: PartDef = {
  kind: "servo-360",
  name: t("연속 회전 서보 (FS90R)"),
  category: "actuator",
  description: t("각도 대신 속도를 다루는 서보. 1500 µs 근처의 펄스에서 멈추고, 길수록 반시계 방향, 짧을수록 시계 방향으로 빨리 돕니다(700–2300 µs, 최대 약 110 rpm). 멈추는 펄스는 서보마다 몇십 µs씩 달라서 이 서보는 stop(1520 µs)에서 멈춥니다. 펄스가 끊겨도 멈춥니다. 갈색 GND, 빨강 V+(5V), 주황 SIG(PWM)."),
  w: 4,
  h: 5,
  pins: [
    { id: "GND", x: 1, y: 5, label: t("GND (갈색)") },
    { id: "V+", x: 2, y: 5, label: t("V+ (빨강, 5V)") },
    { id: "SIG", x: 3, y: 5, label: t("SIG (주황, PWM)") },
  ],
  props: { stop: 1520 },
  ranges: { stop: { min: 1450, max: 1550, step: 5, label: t("멈추는 펄스"), unit: "µs" } },
  render: (_props, visual) => (
    <g data-rpm={(visual.rpm ?? 0).toFixed(1)}>
      {["#7c4a1e", "#d32f2f", "#f57c00"].map((c, i) => (
        <line key={c} x1={(1 + i) * P} y1={3.6 * P} x2={(1 + i) * P} y2={5 * P} stroke={c} strokeWidth={1.4} />
      ))}
      <rect x={0} y={0.8 * P} width={4 * P} height={2.8 * P} rx={3} className="servo-body" />
      <circle cx={2 * P} cy={1.6 * P} r={2 * P} className="wheel-tyre" />
      <g transform={`rotate(${(visual.angle ?? 0).toFixed(1)} ${2 * P} ${1.6 * P})`}>
        <circle cx={2 * P} cy={1.6 * P} r={1.4 * P} fill="#fbbf24" />
        {[0, 90].map((a) => (
          <line key={a} x1={0.6 * P} y1={1.6 * P} x2={3.4 * P} y2={1.6 * P} stroke="#92400e" strokeWidth={1.6} transform={`rotate(${a} ${2 * P} ${1.6 * P})`} />
        ))}
        <circle cx={2 * P} cy={0.6 * P} r={1.6} fill="#dc2626" />
      </g>
      <text x={2 * P} y={-0.8 * P} textAnchor="middle" className="silk small value">
        {(visual.rpm ?? 0).toFixed(0)} rpm
      </text>
      {visual.unpowered && <NoPower x={2 * P} y={6.2 * P} />}
    </g>
  ),
};

const LEVER_PINS: PinDef[] = [
  { id: "COM", x: 1, y: 4, label: t("COM (공통)") },
  { id: "NO", x: 3, y: 4, label: t("NO (눌리면 COM과 이어짐)") },
  { id: "NC", x: 5, y: 4, label: t("NC (평소에 COM과 이어짐)") },
];

export const leverSwitch: PartDef = {
  kind: "lever-switch",
  pressable: "button",
  name: t("레버 스위치 (리밋 스위치)"),
  category: "input",
  description: t("움직이는 물체가 끝까지 왔는지 알아내는 스위치. 평소에는 COM과 NC가 연결되어 있고, 레버가 눌리면 COM이 NO로 옮겨 갑니다. COM을 GND, NC를 풀업한 핀에 연결하면 평소 Low, 눌리면 High입니다. 선이 끊겨도 High라서 고장을 알아챕니다. 레버를 누르고 있으면 물체가 닿은 상태입니다."),
  w: 6,
  h: 4,
  pins: LEVER_PINS,
  render: (_props, visual) => {
    const down = visual.action === "press" || !!visual.pressed;
    return (
      <g data-pressed={down ? "1" : "0"}>
        {LEVER_PINS.map((p) => (
          <line key={p.id} x1={p.x * P} y1={2.8 * P} x2={p.x * P} y2={4 * P} stroke="#c0a060" strokeWidth={2.4} />
        ))}
        <rect x={0.2 * P} y={0.9 * P} width={5.6 * P} height={2.3 * P} rx={2} fill="#1f2937" stroke="#0b1220" />
        <PinNames pins={LEVER_PINS} y={2.8 * P} />
        <g data-action="press" className="door" aria-label={t("레버 누르기")}>
          <rect x={0.2 * P} y={-1 * P} width={6 * P} height={2 * P} fill="transparent" />
          <line x1={0.8 * P} y1={0.7 * P} x2={5.6 * P} y2={(down ? 0.4 : -0.6) * P} stroke="#d1d5db" strokeWidth={3} strokeLinecap="round" />
          <circle cx={5.6 * P} cy={(down ? 0.4 : -0.6) * P} r={0.5 * P} fill="#9ca3af" stroke="#4b5563" />
        </g>
      </g>
    );
  },
};

export const TIER11: PartDef[] = [
  oledSh1106, tftSt7789, sht31, mlx90614, gpsNeo6m, ad8232, myoware, tb6612fng, motorN20, drv8313, servo360, leverSwitch,
];
