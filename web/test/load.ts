// Loads the page's modules (TSX, JSON) into Node for the tests.
import { build } from "vite";

/** The exports of `entry` (a source text importing from ../src/…). */
export async function load(entry: string): Promise<any> {
  const id = "virtual:entry";
  const out = await build({
    configFile: false,
    logLevel: "error",
    root: new URL("..", import.meta.url).pathname,
    publicDir: false,
    plugins: [{ name: "entry", resolveId: (s) => (s === id ? id : undefined), load: (s) => (s === id ? entry : undefined) }],
    esbuild: { jsx: "automatic" },
    build: { write: false, ssr: true, rollupOptions: { input: id, output: { format: "es", inlineDynamicImports: true } } },
    ssr: { noExternal: true },
  });
  const [chunk] = (out as { output: { code: string }[] }).output;
  return import(`data:text/javascript;base64,${Buffer.from(chunk.code).toString("base64")}`);
}
