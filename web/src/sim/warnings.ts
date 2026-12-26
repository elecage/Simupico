// The circuit's warnings (English, from the simulator) in the page's language.
import { lang, t } from "../i18n";

const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^(\S+): (\d+) mA exceeds the LED's (\d+) mA/, (m) => t("{part}: LED에 {now} mA가 흐릅니다(최대 {max} mA). 저항을 직렬로 넣으세요.", { part: m[1], now: m[2], max: m[3] })],
  [/^(\S+): output (high|low) sources (\d+) mA/, (m) => t("{pin}: 출력 핀에 {now} mA가 흐릅니다(12 mA까지). 단락이거나 저항이 빠졌는지 보세요.", { pin: m[1], now: m[3] })],
  [/^(\S+): ([\d.]+) V applied — more than/, (m) => t("{pin}: {v} V가 걸렸습니다. 이 핀은 5.5 V까지 견딥니다.", { pin: m[1], v: m[2] })],
  [/^(\S+): ([\d.]+) V applied — this pin is not/, (m) => t("{pin}: {v} V가 걸렸습니다. ADC 핀은 3.3 V를 넘으면 안 됩니다.", { pin: m[1], v: m[2] })],
  [/^short circuit: (\S+) is connected/, (m) => t("단락: {pin|이/가} 더 낮은 전압(GND)에 바로 이어져 있습니다.", { pin: m[1] })],
  [/^short circuit:/, () => t("단락: 전원의 +와 −가 바로 이어져 있습니다.")],
  [/^(\S+): supply ([\d.]+) V is below the sensor's ([\d.]+) V/, (m) => t("{part}: 전원이 {v} V라 동작하지 않습니다({min} V 이상 필요).", { part: m[1], v: m[2], min: m[3] })],
];

export function warningText(w: string): string {
  if (lang() === "en") return w;
  for (const [re, f] of RULES) {
    const m = re.exec(w);
    if (m) return f(m);
  }
  return w;
}
