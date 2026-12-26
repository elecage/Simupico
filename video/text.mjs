// node video/text.mjs <script> [...]: the sentences of a script, numbered, for the author to read.
import { shown } from "./words.mjs";

for (const f of process.argv.slice(2)) {
  const s = (await import(`./scripts/${f}.mjs`)).default;
  let n = 0;
  console.log(`# ${[s.title.small, s.title.title].join(" ")}`);
  for (const x of s.steps) {
    if (x.step) console.log(`\n## ${x.step}\n`);
    if (x.say) console.log(`${++n}. ${shown(x.say)}`);
    if (x.card) console.log(`   > ${[x.card.code, ...(x.card.lines ?? [])].join(" / ")}`);
  }
  console.log("");
}
