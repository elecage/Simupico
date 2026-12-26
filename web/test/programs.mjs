// Runs the programs of the chapters that have a circuit, each on its circuit,
// and lists how those end that stop within the time given.
// usage: node test/programs.mjs [ch14 …]   (after `node scripts/book.mjs`)
import fs from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load } from "./load.ts";

const OUT = new URL("../public/book/", import.meta.url);
const SECONDS = 6;
/** Trained in Colab from the reader's own recordings. */
const MODEL = "a model the reader trains";
/** How these end is known: they fail on purpose, or need a part or a file that is not there yet. */
const KNOWN = {
    "ch14_font_compare.py": "the reader's own nanum16.hgf",
    "ch14_pbm.py": "a picture the reader makes",
    "ch14_writer.py": "the reader installs writer.py",
    "ch19_homing.py": "it sets off while still on the switch, which it takes for a fault",
    "ch23_config_naive.py": "on purpose",
    "ch23_crash.py": "on purpose",
    "ch23_log_demo.py": "logs an exception",
    "ch32_benchmark.py": MODEL,
    "ch32_gesture.py": MODEL,
    "ch32_gesture_basic.py": MODEL,
    "ch32_gesture_oled.py": MODEL,
    "ch32_verify.py": MODEL,
    "ch33_emg_classify.py": MODEL,
    "ch33_gesture_nn.py": MODEL,
    "ch33_mlp_check.py": MODEL,
    "ch34_check.py": MODEL,
    "ch34_monitor.py": MODEL,
    "ch35_evaluate.py": MODEL,
    "ch35_finetune.py": MODEL,
    "ch35_knn_live.py": "gestures the reader records",
    "ch44_gesture.py": MODEL,
};
/** Programs that read a file an earlier one leaves on the board. */
const AFTER = {
    "ch49_hall_run.py": "ch49_hall_map.py",
    "ch49_position.py": "ch49_hall_map.py",
    "ch49_speed_pid.py": "ch49_hall_map.py",
};
/**
 * What the programs of the sensor and motor chapters print when the part
 * really works, not only that they do not fail. (`press`: [ms, part, down].)
 */
const PRINTS = {
    "ch11_gps.py": { seconds: 9, out: /위도 37\.566\d\d {2}경도 126\.97/ },
    "ch13_tc_basic.py": { out: /써모커플 +25\.00 °C +냉접점 +25\.00/ },
    "ch15_two_sensors.py": { out: /A +49\.\d cm +B +49\.\d cm/ },
    "ch19_homing.py": { seconds: 8, press: [[1500, "limit", true], [1900, "limit", false], [3500, "limit", true], [3501, "limit", false]], out: /원점 복귀 완료/ },
    "ch24_ntp.py": { out: /2026-06-01/ },
    "ch26_publish.py": { seconds: 9, broker: /"payload":"\d+\.\d+"/ },
    "ch30_stream_wifi.py": { udp: 5005 },
    "ch33_emg_stream.py": { udp: 5006 },
    "ch40_basic.py": { broker: /envmon\/humidity/ },
    "ch42_basic.py": { out: /보냄: \d+\.\d°C \d+%/, broker: /homeassistant\/sensor/ },
    "ch30_imu_read.py": { out: /가속도 .* 1\.0\d g/ },
    "ch33_emg_sampling.py": { out: /RMS +\d+\.\d/ },
    "ch41_bpm_basic.py": { out: /심박 7[0-4] bpm/ },
    "ch44_basic.py": { out: /→ reach/ },
    "ch49_open_loop.py": { out: /홀 상태 5[^]*홀 상태 1[^]*홀 상태 3[^]*홀 상태 2[^]*홀 상태 6[^]*홀 상태 4/ },
    "ch15_pio.py": { out: /2900 µs +49\.8 cm/ },
    "ch18_position.py": { out: /목표 +360° → 현재 +3(59|6[0-2])\.\d° +도착/ },
    "ch18_irq_vs_pio.py": { out: /차이 -?[01], 놓친 에지 0/ },
    "ch20_uart_loopback.py": { out: /20번 중 20번 일치/ },
    "ch21_race.py": { out: /잃어버린 수 [1-9]\d+[^]*잃어버린 수 0/ },
    "ch45_adc_dma.py": { out: /넘침 False, 주파수 1000\.00Hz/ },
    "ch45_logic.py": { out: /FIFO 멈춤 1/ },
    "ch47_gates.py": { press: [[1500, "gun:ball", true]], out: /속도 (49|50)\.\d+m\/s/ },
    "ch48_belt.py": { out: /속도 +80\.\dmm\/s/ },
    "ch48_sensors.py": { seconds: 9, press: [[1500, "motor:good", true]], out: /길이 (29\.9|30\.[01])mm[^]*S2: S1에서 150\.\dmm[^]*S3: S1에서 330\.\dmm/ },
    "ch48_track.py": { seconds: 11, press: [[2000, "motor:good", true], [4000, "motor:short", true]], out: /'ev': 's2', 'late': -?0\.0[^]*'ev': 'rejected', 'id': 2/ },
    "ch50_dshot_rpm.py": { out: /스로틀 15\.0%: .* 응답 오류 0/ },
    "ch50_rpm_hold.py": { seconds: 5, out: /측정 +(29[89]\d|30[01]\d) rpm/ },
    "ch39_selftest.py": { out: /AHT20/ },
    "ch46_llm.py": { seconds: 40, out: /조명을 켰다\.[^]*지금 온도는/ },
    "ch46_resources.py": { seconds: 15, out: /simupico_bot/ },
    "ch50_esc_pwm.py": { out: /스로틀 15\.0%/ },
};
const read = (f) => fs.readFileSync(new URL(f, OUT));

if (isMainThread) {
    const only = process.argv.slice(2);
    const { programCircuit, wired, toCircuit, busCatalog, boardSignals } = await load(`
export { programCircuit, wired } from "/src/book/files.ts";
export { toCircuit } from "/src/editor/model.ts";
export { busCatalog, boardSignals } from "/src/parts/index.ts";`);
    const jobs = JSON.parse(read("index.json"))
        .filter((c) => wired(c.id) && (!only.length || only.includes(c.id)))
        .flatMap((c) => c.programs.filter((p) => !p.needs).map((p) => ({
            name: `${c.id} ${p.entry}`,
            files: [...p.text.map(([f, to]) => [`examples/${c.dir}/${f}`, to]), ...p.data.map(([f, to]) => [`examples/${f}`, to])],
            entry: p.entry,
            first: c.programs.find((q) => q.entry === AFTER[p.entry])?.text.map(([f, to]) => [`examples/${c.dir}/${f}`, to]),
            before: AFTER[p.entry],
            prints: PRINTS[p.entry],
            drawn: [JSON.stringify(toCircuit(programCircuit(c, p))), JSON.stringify(busCatalog()), JSON.stringify(boardSignals())],
        })));
    let next = 0;
    let bad = 0;
    await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, () => new Promise((resolve) => {
        const w = new Worker(new URL(import.meta.url), { workerData: {} });
        const give = () => (next < jobs.length ? w.postMessage(jobs[next++]) : (w.terminate(), resolve()));
        w.on("message", (m) => {
            if (m !== "ready") {
                const known = !m.silent && KNOWN[m.name.split(" ")[1]];
                if (m.problem && known) m.problem = `(${known}) ${m.problem}`;
                else if (m.problem) bad++;
                if (m.problem || m.warnings.length) console.log(`${m.name}: ${m.problem ?? "runs"} ${m.warnings.join("; ")}`);
            }
            give();
        });
        w.on("error", (e) => (console.log(e), resolve()));
    })));
    console.log(`${jobs.length - bad} of ${jobs.length} programs behave as expected on their circuits`);
    process.exitCode = bad ? 1 : 0;
} else {
    const { run } = await import("../../tests/headless.mjs");
    const lib = Object.fromEntries(Object.entries(JSON.parse(read("lib.json"))).map(([f, s]) => [`/${f}`, s]));
    parentPort.on("message", async ({ name, files, entry, drawn, first, before, prints }) => {
        const all = (list) => ({ ...lib, ...Object.fromEntries(list.filter(([, to]) => !to.startsWith("release/")).map(([f, to]) => [`/${to}`, read(f)])) });
        // (Until it ends: longer than the program that is looked at.)
        const flash = first && (await run(all(first), { seconds: 20, program: before, drawn })).flash();
        const r = await run(all(files), {
            seconds: prints?.seconds ?? SECONDS, program: entry, drawn, flash,
            script: (prints?.press ?? []).map(([at, id, down]) => ({ at, do: (h) => h.board.press(id, down) })),
        });
        const error = /^(\w*(Error|Exception)\b.*)$/m.exec(r.out.slice(Math.max(0, r.out.lastIndexOf("Traceback"))));
        const at = [...r.out.matchAll(/File "([^"]+)", line (\d+)/g)].at(-1);
        const { lab } = r.host;
        // What the board sent last is still on its way.
        lab.net.pass(200);
        const silent = !!prints && !(
            (!prints.out || prints.out.test(r.out)) &&
            (!prints.broker || prints.broker.test(JSON.stringify(lab.messages))) &&
            (!prints.udp || lab.streams.get(prints.udp)?.packets > 20)
        );
        parentPort.postMessage({
            name,
            warnings: JSON.parse(r.board.warnings()),
            silent,
            problem: r.failure ? `crash ${r.failure}`
                : silent ? `does not print or send ${prints.out ?? prints.broker ?? prints.udp}: ${JSON.stringify(r.out.slice(-200))}`
                : r.out.includes("Traceback") ? `${error?.[1].trim()} (${at?.[1]}:${at?.[2]})` : undefined,
        });
    });
    parentPort.postMessage("ready");
}
