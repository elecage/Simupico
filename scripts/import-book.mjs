// Copies the textbook's board programs from a checkout of its repository into book/.
// Usage: node scripts/import-book.mjs <checkout>
// Only what runs on the board and the data it reads is taken. The manuscript, the READMEs,
// drawings, and PC or Colab programs stay behind.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source) {
    console.error("usage: node scripts/import-book.mjs <checkout of the book's repository>");
    process.exit(2);
}
const git = (...args) => execFileSync("git", ["-C", source, ...args], { encoding: "utf8", maxBuffer: 1 << 26 }).trim();
const target = fileURLToPath(new URL("../book/", import.meta.url));

const NOT_ON_BOARD = /\/(pc|twin|web|colab|hardware|tests|cmodule|natmod)\//;
const WANTED = /\.(py|json|csv|html|hgf|bin)$|\/fonts\/OFL-[^/]+\.txt$/;
// A real settings file is never tracked there, but never publish one by accident either.
const PRIVATE = /(^|\/)(secrets\.(json|py)|config_local\.py)$/;

const files = git("ls-files", "examples", "lib")
    .split("\n")
    .filter((f) => WANTED.test(f) && !NOT_ON_BOARD.test(f) && !PRIVATE.test(f));

for (const dir of ["examples", "lib"]) {
    fs.rmSync(path.join(target, dir), { recursive: true, force: true });
}
for (const f of [...files, "LICENSE"]) {
    fs.mkdirSync(path.dirname(path.join(target, f)), { recursive: true });
    fs.copyFileSync(path.join(source, f), path.join(target, f));
}
fs.writeFileSync(path.join(target, "SOURCE"), `pico2w-micropython-book ${git("rev-parse", "HEAD")}\n`);
console.log(`${files.length} files`);
