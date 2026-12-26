// A new SD card has a FAT file system, whatever its size.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { run } from "./headless.mjs";

const driver = fs.readFileSync(new URL("../port/upstream/lib/micropython-lib/micropython/drivers/storage/sdcard/sdcard.py", import.meta.url), "utf8");
const wires = [["GP9", "CS"], ["GP10", "SCK"], ["GP11", "MOSI"], ["GP12", "MISO"], ["GND", "GND"], ["VBUS", "VCC"]].map(([a, b]) => [`mcu.${a}`, `sd.${b}`]);

for (const size of [1, 8, 32, 2048]) {
    test(`a ${size} MB SD card can be mounted and written`, async () => {
        const main = `
from machine import SPI, Pin
import os, vfs, sdcard
spi = SPI(1, sck=Pin(10), mosi=Pin(11), miso=Pin(12))
vfs.mount(sdcard.SDCard(spi, Pin(9, Pin.OUT, value=1)), "/sd")
with open("/sd/hello.txt", "w") as f:
    f.write("abc" * 1000)
with open("/sd/hello.txt") as f:
    print(len(f.read()), os.listdir("/sd"))
s = os.statvfs("/sd")
print(s[0] * s[2] / 1048576)`;
        const r = await run({ "/main.py": main, "/lib/sdcard.py": driver }, { seconds: 20, parts: { sd: ["sd-card", { size }] }, wires });
        const [first, mb] = r.out.split("\r\n");
        assert.equal(first, "3000 ['hello.txt']", r.out);
        assert.ok(Number(mb) > 0.95 * size && Number(mb) <= size, mb);
    });
}
