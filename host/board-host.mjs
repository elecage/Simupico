// Joins the two WebAssembly modules: MicroPython (port/) calls these methods,
// which are the functions of port/simhost.h, and the board (crates/board)
// answers. The page and the tests both use it.

const RX_PIN = 1;
const RX_BAUD = 2;

/** Whether the drawn board's clock is set from the PC when it starts (`circuit` is JSON). */
export const setByPc = (circuit) => JSON.parse(circuit).parts.some((p) => p.props?.clock === "Thonny");

export class BoardHost {
    /**
     * @param {import("../crates/board/pkg/simupico_board.js").Board} board
     * @param {{path: string, data: Uint8Array}[]} files written before boot.py
     * @param {import("./net/network.mjs").Network} net what the radio reaches
     */
    constructor(board, files, net) {
        this.board = board;
        this.files = files;
        this.net = net;
        /** The MicroPython module; set once it is instantiated. */
        this.module = undefined;
        this.now = 0;
        this.led = false;
        this.toldUarts = 0;
    }

    // Views are taken anew each time: they die when the memory grows.
    #words() {
        const at = this.module._sim_pins >> 2;
        return this.module.HEAPU32.subarray(at, at + 6);
    }

    #settle(next) {
        for (let b; (b = this.board.takeUart()) >= 0; ) {
            this.module._sim_uart_rx(b >> 16, b & 0xffff, this.now);
        }
        this.#words()[4] = this.board.inputs();
        return next;
    }

    /**
     * The board has come to `now` without touching the circuit: take the
     * circuit there, so that what a person does next happens at that time.
     */
    reach(now) {
        if (this.module && now > this.now) {
            this.advance(now);
        }
    }

    /** Something outside the program changed: let the pins see it. */
    poke() {
        this.#settle(0);
    }

    advance(now) {
        this.now = now;
        if (now >= this.toldUarts + 5e6) {
            this.#tellUarts();
        }
        return this.#settle(this.board.advance(now));
    }

    pins(now) {
        this.now = now;
        const words = this.#words();
        const func = this.module._sim_pins + 24;
        const next = this.board.pins(now, words.slice(0, 4), this.module.HEAPU8.slice(func, func + 32));
        const led = (words[5] & 1) !== 0;
        if (led !== this.led) {
            this.led = led;
            this.onLed(now, led);
        }
        return this.#settle(next);
    }

    /** Where the UARTs listen and how fast: a module may send at any time. */
    #tellUarts() {
        this.toldUarts = this.now;
        for (const u of [0, 1]) {
            this.board.uartRx(u, this.module._sim_uart_info(u, RX_PIN), this.module._sim_uart_info(u, RX_BAUD));
        }
    }

    uartTx(done, id, pin, baud, byte) {
        this.#tellUarts();
        this.onUart(done, id, byte & 0x3ff);
        return this.board.uartTx(done, pin, baud, byte);
    }

    /** The registers that outlive a reset; `keep` are those of the board before it. */
    scratch(keep) {
        return [0, 1].map((which) => {
            const at = this.module._sim_scratch(which) >> 2;
            const words = this.module.HEAPU32.subarray(at, at + 8);
            if (keep) words.set(keep[which]);
            return words.slice();
        });
    }

    /** The GPIOs wired to `pin`, as a mask. */
    netOf(pin) {
        return this.board.netOf(pin);
    }

    pwm(now, pin, hz, duty) {
        this.board.pwm(now, pin, hz, duty);
    }

    adc(now, channel) {
        return this.board.adc(now, channel);
    }

    i2c(now, { scl, sda, hz }, addr, flags, buf) {
        if ((flags & 1) === 0) {
            return this.board.i2c(now, scl, sda, hz, addr, flags, buf.slice());
        }
        // Reads come back through a copy: `buf` is in the other module's memory.
        const copy = new Uint8Array(buf.length);
        const n = this.board.i2c(now, scl, sda, hz, addr, flags, copy);
        buf.set(copy);
        return n;
    }

    spi(now, { sck, mosi, miso, hz, mode }, src, dst) {
        const got = this.board.spi(now, sck, mosi, miso, hz, mode, src.slice());
        dst?.set(got);
    }

    bitstream(now, pin, timing, data) {
        this.board.bitstream(now, pin, timing.slice(), data.slice());
    }

    wifi(now, what, data) {
        return this.net.wifi(now, what, data);
    }

    wifiStations() {
        return this.net.stations();
    }

    ble(now, what, data) {
        return this.net.ble(now, what, data);
    }

    netTx(now, itf, frame) {
        return this.net.tx(now, itf, frame);
    }

    netNext(now) {
        return this.net.next(now);
    }

    netRx(now) {
        return this.net.rx(now);
    }

    // For the page or a test to override.
    onLed(_now, _on) {}
    onUart(_now, _id, _byte) {}
    stdout(_bytes) {}
    yield(now) {
        return now + 5e6;
    }
    reboot(_cause, _sleepMs) {}
}
