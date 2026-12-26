// What of the network a project uses: the panel opens by itself, at the right tab.
import type { SourceFile } from "../editor/model";
import { RELEASE } from "../book/files";

export type NetTab = "router" | "phone" | "ble" | "mqtt" | "telegram" | "ai" | "pc";

export function netTab(files: SourceFile[]): NetTab | null {
  const code = files.filter((f) => f.path.endsWith(".py")).map((f) => f.text).join("\n");
  // The files of an application come along with each program of its chapter: the program itself decides.
  const own = files[0]?.text ?? "";
  if (/\bbot_token\b/.test(own)) return "telegram";
  if (/\banthropic_key\b/.test(own)) return "ai";
  if (/\bbot_token\b|api\.telegram\.org/.test(code)) return "telegram";
  if (/["']\/tools["']/.test(code)) return "ai";
  if (/\b(from|import) ([\w, ]+, )?(bluetooth|aioble)\b/.test(code)) return "ble";
  if (files.some((f) => f.path.startsWith(RELEASE))) return /\b(import|from) (ota|requests)\b/.test(code) ? "pc" : "phone";
  if (/\b(from|import) (umqtt|mqtt_link|ha_mqtt)\b/.test(code)) return "mqtt";
  if (/\b(from|import) (microweb|provision|webrepl)\b|start_server|\.listen\(|IF_AP\b|AP_IF\b/.test(code)) return "phone";
  if (/\.sendto\(|:8000\//.test(code)) return "pc";
  return /\b(from|import) ([\w, ]+, )?(wifi|network|socket|requests|ntptime|mip)\b/.test(code) ? "router" : null;
}
