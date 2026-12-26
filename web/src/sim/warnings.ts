// The circuit's warnings (English, from the simulator) in the page's language.
import { lang, t } from "../i18n";

const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^(\S+): (\d+) mA exceeds the LED's (\d+) mA/, (m) => t("{part}: LED에 {now} mA가 흐릅니다(최대 {max} mA). 저항을 직렬로 넣으세요.", { part: m[1], now: m[2], max: m[3] })],
  [/^(\S+): output (high|low) sources (\d+) mA/, (m) => t("{pin}: 출력 핀에 {now} mA가 흐릅니다(12 mA까지). 단락이거나 저항이 빠졌는지 보세요.", { pin: m[1], now: m[3] })],
  [/^(\S+): ([\d.]+) V applied — more than/, (m) => t("{pin}: {v} V가 걸렸습니다. 이 핀은 5.5 V까지 견딥니다.", { pin: m[1], v: m[2] })],
  [/^(\S+): ([\d.]+) V applied — this pin is not/, (m) => t("{pin}: {v} V가 걸렸습니다. ADC 핀은 3.3 V를 넘으면 안 됩니다.", { pin: m[1], v: m[2] })],
  [/^short circuit: (\S+) is connected/, (m) => t("단락: {pin|이/가} 더 낮은 전압(GND)에 바로 연결되어 있습니다.", { pin: m[1] })],
  [/^short circuit:/, () => t("단락: 전원의 +와 −가 바로 연결되어 있습니다.")],
  [/^(\S+): supply ([\d.]+) V is below the sensor's ([\d.]+) V/, (m) => t("{part}: 전원이 {v} V라 동작하지 않습니다({min} V 이상 필요).", { part: m[1], v: m[2], min: m[3] })],
  [/^(\S+): VM is ([\d.]+) V — the TB6612FNG/, (m) => t("{part}: VM이 {v} V입니다. 모터 전원(4.5–13.5 V)의 +를 VM에, −를 GND에 연결해야 모터가 돕니다.", { part: m[1], v: m[2] })],
  [/^(\S+): the MLX90614 is an SMBus chip and does not answer at (\d+) kHz/, (m) => t("{part}: MLX90614는 {khz} kHz에서 응답하지 않습니다. I2C 클럭을 100 kHz 이하로 낮추세요.", { part: m[1], khz: m[2] })],
  [/^(\S+): hall output (H[ABC]) floats/, (m) => t("{part}: 홀 출력 {pin}가 떠 있습니다. 오픈 컬렉터라서 핀의 풀업(Pin.PULL_UP)을 켜거나 3V3로 10 kΩ을 달아야 합니다.", { part: m[1], pin: m[2] })],
  [/^(\S+): the motor has current but does not turn/, (m) => t("{part}: 전류는 흐르는데 모터가 돌지 않습니다. 상을 바꾸는 순서와 배선을 확인하거나 부하를 줄이세요.", { part: m[1] })],
  [/^(\S+): read \d+ ms after .* a conversion takes (\d+) ms/, (m) => t("{part}: 온도를 측정하는 데 {ms} ms가 걸리는데 그 전에 다시 읽어 앞의 값이 또 나왔습니다. 더 천천히 읽으세요.", { part: m[1], ms: m[2] })],
  [/^(\S+): lost steps/, (m) => t("{part}: 스텝을 잃었습니다(탈조). 스텝 속도를 천천히 올리거나 부하를 줄이세요.", { part: m[1] })],
  [/^(\S+): VMOT is ([\d.]+) V — /, (m) => t("{part}: VMOT가 {v} V입니다. 8–35 V 모터 전원의 +를 VMOT에, −를 GND에 연결해야 합니다.", { part: m[1], v: m[2] })],
];

export function warningText(w: string): string {
  if (lang() === "en") return w;
  for (const [re, f] of RULES) {
    const m = re.exec(w);
    if (m) return f(m);
  }
  return w;
}
