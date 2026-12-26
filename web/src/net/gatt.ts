// What an app like nRF Connect knows of Bluetooth's assigned numbers, and how
// it shows bytes. UUIDs are texts as in host/net/ble.mjs.
import { PROP, parseAdv, uuidText } from "../../../host/net/ble.mjs";
import { t } from "../i18n";

export const UART = { service: "6e400001-b5a3-f393-e0a9-e50e24dcca9e", rx: "6e400002-b5a3-f393-e0a9-e50e24dcca9e", tx: "6e400003-b5a3-f393-e0a9-e50e24dcca9e" };

const NAMES: Record<string, string> = {
  "1800": "Generic Access",
  "1801": "Generic Attribute",
  "180a": "Device Information",
  "180d": "Heart Rate",
  "180f": "Battery Service",
  "1815": "Automation IO",
  "181a": "Environmental Sensing",
  "2a00": "Device Name",
  "2a01": "Appearance",
  "2a05": "Service Changed",
  "2a19": "Battery Level",
  "2a37": "Heart Rate Measurement",
  "2a56": "Digital",
  "2a58": "Analog",
  "2a6d": "Pressure",
  "2a6e": "Temperature",
  "2a6f": "Humidity",
  [UART.service]: "Nordic UART Service",
  [UART.rx]: "UART RX",
  [UART.tx]: "UART TX",
};
export const uuidName = (uuid: string) => NAMES[uuid] ?? t("이름 없는 UUID");
export const shortUuid = (uuid: string) => (uuid.length === 4 ? `0x${uuid.toUpperCase()}` : uuid);

export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0").toUpperCase()).join(" ");
const little = (b: Uint8Array) => b.reduce((n, x, i) => n + x * 2 ** (8 * i), 0);
const signed = (b: Uint8Array) => (b[b.length - 1] & 0x80 ? little(b) - 2 ** (8 * b.length) : little(b));

/** The standard's formats: how many bytes, and what they say. */
const FORMATS: Record<string, [number, (b: Uint8Array) => string]> = {
  "2a19": [1, (b) => `${b[0]} %`],
  "2a6d": [4, (b) => `${(little(b) / 1000).toFixed(2)} hPa`],
  "2a6e": [2, (b) => `${(signed(b) / 100).toFixed(2)} °C`],
  "2a6f": [2, (b) => `${(little(b) / 100).toFixed(2)} %`],
};

/** Bytes as UTF-8, or null if they are not a text to read. */
export function asText(b: Uint8Array): string | null {
  try {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(b);
    return s && !/[\x00-\x08\x0e-\x1f]/.test(s) ? s : null;
  } catch {
    return null;
  }
}

/** What a value means, or null when only its bytes can be shown. */
export function meaning(uuid: string, b: Uint8Array): string | null {
  const format = FORMATS[uuid];
  if (format) return b.length === format[0] ? format[1](b) : null;
  const text = asText(b);
  return text === null ? null : `"${text}"`;
}

/** "led on", or bytes like "01 0A" when `kind` is "hex"; null if that is not hex. */
export function toBytes(input: string, kind: "text" | "hex"): Uint8Array | null {
  if (kind === "text") return new TextEncoder().encode(input);
  const s = input.replace(/0x|[\s,:-]/gi, "");
  return /^([0-9a-f]{2})+$/i.test(s) ? Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16)) : null;
}

export function properties(props: number): string {
  return [[PROP.READ, "read"], [PROP.WRITE, "write"], [PROP.WRITE_NO_RESPONSE, "write no response"], [PROP.NOTIFY, "notify"], [PROP.INDICATE, "indicate"]]
    .filter(([bit]) => props & (bit as number))
    .map(([, name]) => name)
    .join(", ");
}

/** Lines of [what, content] for advertising data. */
export function advLines(bytes: Uint8Array): [string, string][] {
  return parseAdv(bytes).map(({ type, data }) => {
    const ids = (n: number) => Array.from({ length: Math.floor(data.length / n) }, (_, i) => shortUuid(uuidText(data.subarray(i * n, i * n + n)))).join(", ");
    switch (type) {
      case 0x01:
        return ["Flags", `0x${hex(data)}`];
      case 0x02:
      case 0x03:
        return ["Service UUIDs", ids(2)];
      case 0x06:
      case 0x07:
        return ["Service UUIDs", ids(16)];
      case 0x08:
      case 0x09:
        return ["Local Name", new TextDecoder().decode(data)];
      case 0x0a:
        return ["TX Power", `${signed(data)} dBm`];
      case 0x16:
        return ["Service Data", `UUID ${ids(2).split(",")[0]}, Data: 0x${hex(data.subarray(2))}`];
      case 0x19:
        return ["Appearance", String(little(data))];
      case 0xff:
        return ["Manufacturer Data", `0x${hex(data)}`];
      default:
        return [`Type 0x${type.toString(16).padStart(2, "0")}`, `0x${hex(data)}`];
    }
  });
}
