// Where setup.sh put the voice, the ears and their Python; the environment comes first.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(`.tools/${p}`, import.meta.url));
const model = (name) => {
  const dir = existsSync(at(name)) && readdirSync(at(name)).find((f) => f.startsWith("sherpa-onnx"));
  return dir ? path.join(at(name), dir) : undefined;
};
export const PYTHON = process.env.PYTHON ?? (existsSync(at("python/bin/python")) ? at("python/bin/python") : "python3");
export const ENV = { ...process.env, VOICE: process.env.VOICE ?? model("voice") ?? "", EARS: process.env.EARS ?? model("ears") ?? "" };
/** The browser: a cloud session of Claude Code has one here; elsewhere Playwright finds its own. */
const CLOUD = "/opt/pw-browsers/chromium";
export const CHROMIUM = process.env.CHROMIUM ?? (existsSync(CLOUD) ? CLOUD : undefined);
export const OUT = path.resolve(process.env.OUT ?? fileURLToPath(new URL("out", import.meta.url)));
