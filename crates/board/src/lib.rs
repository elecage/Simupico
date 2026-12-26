//! The board model behind `port/simhost.h`: it turns what the pins do into
//! drives of the circuit, and the circuit's answer into pin levels, ADC
//! readings and bus replies.
//!
//! Times are nanoseconds since reset. They cross to JavaScript as `f64`,
//! where `Infinity` means "no event".

use std::collections::{HashMap, VecDeque};

use simupico_circuit::netlist::{BusCatalog, Circuit};
use simupico_circuit::sim::{CircuitSim, Drive, UartLink, BOARD_KIND, VDD};
use wasm_bindgen::prelude::*;

pub mod uart;

/// GPIOs of the RP2350A.
/// What the chip measures of itself unless the drawing says otherwise (°C).
const ROOM_C: f64 = 27.0;
const GPIOS: usize = 30;

// Pin functions (GPIO_FUNC_*).
const FN_UART: u8 = 2;
const FN_I2C: u8 = 3;
const FN_PWM: u8 = 4;
const FN_SIO: u8 = 5;
const FN_PIO0: u8 = 6;
const FN_PIO2: u8 = 8;
const FN_UART_AUX: u8 = 11;

const I2C_READ: u32 = 1;
const I2C_NOSTOP: u32 = 2;
const I2C_CONTINUE: u32 = 4;
const I2C_NACK: i32 = -1;
const I2C_TIMEOUT: i32 = -2;

/// PWM above this rate runs the circuit at this rate with the same duty: the
/// parts only follow its average.
const PWM_MAX_HZ: f64 = 50_000.0;

/// Flag on a UART byte that its pin shows bit by bit (`SIM_UART_DRAWN`).
const UART_DRAWN: u32 = 0x1000;

/// BOOTSEL's place in the input word.
const BOOTSEL: u32 = 1 << 31;

fn split(pin: usize) -> (u8, u8) {
    ((pin / 16) as u8, (pin % 16) as u8)
}

fn joined((port, pin): (u8, u8)) -> usize {
    port as usize * 16 + pin as usize
}

fn at(time: f64) -> u64 {
    time as u64
}

#[derive(Debug, Clone, Copy)]
struct Pwm {
    period: f64,
    high: f64,
    /// Start of the current period.
    start: f64,
    level: bool,
}

impl Pwm {
    /// When the output changes next.
    fn next(&self) -> f64 {
        if self.high <= 0.0 || self.high >= self.period {
            f64::INFINITY
        } else if self.level {
            self.start + self.high
        } else {
            self.start + self.period
        }
    }

    fn step(&mut self) {
        if self.level {
            self.level = false;
        } else {
            self.start += self.period;
            self.level = true;
        }
    }
}

/// What the program has set the pins to (`sim_pins_t`).
#[derive(Debug, Clone, Default)]
struct Pins {
    out: u32,
    oe: u32,
    pull_up: u32,
    pull_down: u32,
    func: [u8; 32],
}

#[wasm_bindgen]
pub struct Board {
    circuit: CircuitSim,
    /// The circuit's pins, in the order it wants their drives.
    wired: Vec<usize>,
    pins: Pins,
    pwm: [Option<Pwm>; GPIOS],
    /// Levels the circuit gives its pins; `None`: nothing drives them.
    levels: Vec<Option<bool>>,
    bootsel: bool,
    now: f64,
    /// Bytes on their way to a UART: arrival time, UART, data bits.
    to_uart: VecDeque<(f64, u8, u16)>,
    uart_links: Vec<UartLink>,
    /// Baud rate and RX pin of each UART as last told.
    uart_rx: [(i32, u32); 2],
    /// Bus catalog and signal names as they were last given.
    catalog: (String, String),
    /// Chip temperature (°C).
    temperature: f64,
    noise: u32,
}

impl Default for Board {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl Board {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Board {
        let mut circuit = CircuitSim::new(
            &Circuit::default(),
            &BusCatalog::default(),
            &HashMap::new(),
            0,
        );
        circuit.set_clock(0, 0.0, 1e9);
        let mut board = Board {
            circuit,
            wired: Vec::new(),
            pins: Pins::default(),
            pwm: [None; GPIOS],
            levels: Vec::new(),
            bootsel: false,
            now: 0.0,
            to_uart: VecDeque::new(),
            uart_links: Vec::new(),
            uart_rx: [(-1, 0); 2],
            catalog: Default::default(),
            temperature: ROOM_C,
            noise: 0x9e37_79b9,
        };
        board.rewire();
        board
    }

    /// Wire up a circuit. `catalog` holds the internal buses of each part
    /// kind, `signals` maps the board's pin ids to signals (`"GP15"`).
    #[wasm_bindgen(js_name = setCircuit)]
    pub fn set_circuit(
        &mut self,
        circuit: &str,
        catalog: &str,
        signals: &str,
    ) -> Result<(), JsError> {
        let circuit: Circuit = serde_json::from_str(circuit)?;
        // Reading the catalog takes longer than the rest: once is enough.
        if self.catalog.0 != catalog || self.catalog.1 != signals {
            let known: BusCatalog = serde_json::from_str(catalog)?;
            let names: HashMap<String, String> = serde_json::from_str(signals)?;
            self.circuit.set_catalog(&known, &names);
            self.catalog = (catalog.into(), signals.into());
        }
        self.temperature = (circuit.parts.iter())
            .find(|p| p.kind == BOARD_KIND)
            .and_then(|p| p.props.get("temp")?.as_f64())
            .unwrap_or(ROOM_C);
        self.circuit.set_circuit(&circuit, at(self.now));
        self.rewire();
        Ok(())
    }

    /// The chip was reset: the circuit stays as it is, time starts again.
    pub fn reset(&mut self) {
        self.now = 0.0;
        self.pins = Pins::default();
        self.pwm = [None; GPIOS];
        self.to_uart.clear();
        self.circuit.reset_time(0);
        self.circuit.set_clock(0, 0.0, 1e9);
        self.rewire();
    }

    /// Unix time the clock chips start at.
    #[wasm_bindgen(js_name = setWallClock)]
    pub fn set_wall_clock(&mut self, unix: f64) {
        self.circuit.set_wall_clock(unix);
    }

    /// The program changed its pins: `words` are out, oe, pull_up,
    /// pull_down. Returns the time of the next event.
    pub fn pins(&mut self, now: f64, words: &[u32], func: &[u8]) -> f64 {
        self.catch_up(now);
        self.pins.out = words[0];
        self.pins.oe = words[1];
        self.pins.pull_up = words[2];
        self.pins.pull_down = words[3];
        self.pins.func.copy_from_slice(&func[..32]);
        self.solve();
        self.next()
    }

    /// Let time pass up to `now`. Returns the time of the next event.
    pub fn advance(&mut self, now: f64) -> f64 {
        self.catch_up(now);
        self.solve();
        self.next()
    }

    /// Level of every GPIO (bit 31: BOOTSEL is held down).
    pub fn inputs(&self) -> u32 {
        let p = &self.pins;
        let mut word = if self.bootsel { BOOTSEL } else { 0 };
        for pin in 0..GPIOS {
            let level = match self.drive(pin) {
                Drive::High | Drive::PullUp => true,
                Drive::Low | Drive::PullDown => false,
                Drive::Float => p.pull_up >> pin & 1 != 0,
            };
            word |= u32::from(level) << pin;
        }
        for (&pin, level) in self.wired.iter().zip(&self.levels) {
            if let Some(level) = level {
                word = word & !(1 << pin) | u32::from(*level) << pin;
            }
        }
        word
    }

    /// PWM on `pin`: `hz` 0 stops it.
    pub fn pwm(&mut self, now: f64, pin: usize, hz: f64, duty: f64) {
        self.catch_up(now);
        self.pwm[pin] = (hz > 0.0).then(|| {
            let period = 1e9 / hz.min(PWM_MAX_HZ);
            let high = period * duty.clamp(0.0, 1.0);
            // A new level takes effect without disturbing the period.
            let start = match self.pwm[pin] {
                // (At 0 or 100 % no edge has moved its start along.)
                Some(old) if old.period == period => {
                    old.start + ((now - old.start) / period).floor() * period
                }
                _ => now,
            };
            Pwm {
                period,
                high,
                start,
                level: now - start < high,
            }
        });
        self.solve();
    }

    /// A conversion of ADC `channel`: 0–2 on GP26–GP28, 3 VSYS/3 on GP29,
    /// 4 the temperature sensor. 12 bits.
    pub fn adc(&mut self, now: f64, channel: usize) -> u32 {
        self.catch_up(now);
        self.circuit.refresh(at(now));
        let volts = match channel {
            4 => 0.706 - (self.temperature - 27.0) * 0.001_721,
            3 => 4.7 / 3.0,
            _ => {
                let pin = 26 + channel;
                let (port, n) = split(pin);
                match self.circuit.mcu_voltage(port, n) {
                    Some(v) => v,
                    // An open input drifts around half the supply.
                    None => match self.drive(pin) {
                        Drive::PullUp => VDD,
                        Drive::PullDown => 0.0,
                        _ => VDD * (0.35 + 0.1 * self.random()),
                    },
                }
            }
        };
        // About two steps of noise, as three uniform values make a bell.
        let noise = (self.random() + self.random() + self.random() - 1.5) * 4.0;
        (volts / VDD * 4096.0 + noise).clamp(0.0, 4095.0) as u32
    }

    /// One I2C message. For a read `buf` receives the bytes. Returns the
    /// bytes acknowledged, or a negative error.
    #[allow(clippy::too_many_arguments)]
    pub fn i2c(
        &mut self,
        now: f64,
        scl: i32,
        sda: i32,
        hz: f64,
        addr: u8,
        flags: u32,
        buf: &mut [u8],
    ) -> i32 {
        self.catch_up(now);
        self.solve();
        if scl < 0 || sda < 0 {
            return I2C_TIMEOUT;
        }
        self.circuit.i2c_clock(hz);
        let (scl, sda) = (split(scl as usize), split(sda as usize));
        let byte_ns = 9e9 / hz.max(1.0);
        let mut t = now;
        if flags & I2C_CONTINUE == 0 {
            // A line held low never lets the controller start.
            for line in [scl, sda] {
                let v = self.circuit.mcu_voltage(line.0, line.1);
                if v.is_some_and(|v| v < 0.7 * VDD) {
                    self.circuit.i2c_start(at(t), scl, sda, addr, false);
                    return I2C_TIMEOUT;
                }
            }
            if !self
                .circuit
                .i2c_start(at(t), scl, sda, addr, flags & I2C_READ != 0)
            {
                return I2C_NACK;
            }
            t += byte_ns;
        }
        let mut done = 0;
        for b in buf.iter_mut() {
            if flags & I2C_READ != 0 {
                *b = self.circuit.i2c_read(at(t), scl);
            } else if !self.circuit.i2c_write(at(t), scl, *b) {
                self.circuit.i2c_stop(at(t), scl);
                return I2C_NACK;
            }
            t += byte_ns;
            done += 1;
        }
        if flags & I2C_NOSTOP == 0 {
            self.circuit.i2c_stop(at(t), scl);
        }
        done
    }

    /// One SPI transfer; returns what came in on MISO.
    #[allow(clippy::too_many_arguments)]
    pub fn spi(
        &mut self,
        now: f64,
        sck: i32,
        mosi: i32,
        miso: i32,
        hz: f64,
        mode: u32,
        src: &[u8],
    ) -> Vec<u8> {
        self.catch_up(now);
        self.solve();
        let pin = |p: i32| (p >= 0).then(|| split(p as usize));
        let Some(sck) = pin(sck) else {
            return vec![0xff; src.len()];
        };
        self.circuit
            .spi_clock(sck, hz, mode & 2 != 0, mode & 1 != 0);
        let byte_ns = 8e9 / hz.max(1.0);
        let (mosi, miso) = (pin(mosi), pin(miso));
        src.iter()
            .enumerate()
            .map(|(i, &b)| {
                let t = at(now + byte_ns * i as f64);
                match mosi {
                    Some(mosi) => self.circuit.spi(t, sck, mosi, miso, b),
                    None => self.circuit.spi_rx(t, sck, miso),
                }
            })
            .collect()
    }

    /// WS2812 bits on `pin`: the circuit sees every edge.
    pub fn bitstream(&mut self, now: f64, pin: usize, timing: &[u32], data: &[u8]) {
        self.catch_up(now);
        let bit = 1u32 << pin;
        let mut t = now;
        for i in 0..data.len() * 8 {
            let one = data[i / 8] >> (7 - i % 8) & 1;
            let (high, low) = (timing[one as usize * 2], timing[one as usize * 2 + 1]);
            self.pins.out |= bit;
            self.update(t);
            t += f64::from(high);
            self.pins.out &= !bit;
            self.update(t);
            t += f64::from(low);
        }
        self.now = self.now.max(t);
    }

    /// Tell which pin UART `id` listens on (−1: none) and its baud rate.
    #[wasm_bindgen(js_name = uartRx)]
    pub fn uart_rx(&mut self, id: usize, pin: i32, baud: u32) {
        self.uart_rx[id] = (pin, baud);
    }

    /// UART data (bit 8: break) leaves `pin` and ends at `done`. Returns the
    /// time of the next event.
    #[wasm_bindgen(js_name = uartTx)]
    pub fn uart_tx(&mut self, done: f64, pin: i32, baud: u32, byte: u32) -> f64 {
        // The other UARTs read a drawn byte from the line themselves.
        let drawn = byte & UART_DRAWN != 0;
        let byte = byte & !UART_DRAWN;
        if pin >= 0 && byte < 0x100 {
            let from = split(pin as usize);
            for id in 0..2 {
                let (rx, rx_baud) = self.uart_rx[id];
                let looped = rx >= 0
                    && rx_baud > 0
                    && !drawn
                    && (rx == pin || self.circuit.joined(from, split(rx as usize)));
                if looped {
                    if let Some(b) = uart::resample(byte as u8, baud, rx_baud) {
                        self.to_uart.push_back((done, id as u8, b));
                    }
                }
            }
            for link in self.uart_links.clone() {
                if link.rxd.contains(&from) {
                    if let Some(hc) = self.circuit.hc05(&link.id) {
                        let heard = uart::resample(byte as u8, baud, hc.uart_baud());
                        let garbled = heard != Some(u16::from(byte as u8));
                        hc.from_mcu(heard.unwrap_or(0) as u8, garbled);
                    }
                }
            }
        }
        self.next()
    }

    /// The GPIOs on the same net as `pin`, itself included, as a mask.
    #[wasm_bindgen(js_name = netOf)]
    pub fn net_of(&self, pin: usize) -> u32 {
        let others = self
            .wired
            .iter()
            .filter(|&&p| p < GPIOS && self.circuit.joined(split(pin), split(p)));
        others.fold(1 << pin, |mask, &p| mask | 1 << p)
    }

    /// The next byte that has arrived at a UART by now: `id << 16 | data`,
    /// or −1. Data bit 8 is a framing error.
    #[wasm_bindgen(js_name = takeUart)]
    pub fn take_uart(&mut self) -> i32 {
        match self.to_uart.front() {
            Some(&(t, id, b)) if t <= self.now => {
                self.to_uart.pop_front();
                i32::from(id) << 16 | i32::from(b)
            }
            _ => -1,
        }
    }

    /// Press or release a part (or `"BOOTSEL"`).
    pub fn press(&mut self, part: &str, pressed: bool) {
        if part == "BOOTSEL" {
            self.bootsel = pressed;
        } else if self.circuit.set_pressed(part, pressed, at(self.now)) {
            self.rewire();
        }
    }

    /// Turn a rotary encoder by `detents`.
    pub fn rotate(&mut self, part: &str, detents: i32) {
        if self.circuit.rotate(part, detents, at(self.now)) {
            self.rewire();
        }
    }

    #[wasm_bindgen(js_name = setTemperature)]
    pub fn set_temperature(&mut self, celsius: f64) {
        self.temperature = celsius;
    }

    /// What every part shows over the frame that ends at `now` and lasted
    /// `seconds`, as JSON.
    pub fn frame(&mut self, now: f64, seconds: f64) -> String {
        self.catch_up(now);
        self.solve();
        let visuals = self.circuit.end_frame(at(self.now), seconds);
        serde_json::to_string(&visuals).unwrap_or_default()
    }

    /// Pixels of a colour display.
    #[wasm_bindgen(js_name = tftPixels)]
    pub fn tft_pixels(&self, part: &str) -> Option<Vec<u8>> {
        self.circuit.tft_pixels(part)
    }

    /// Wiring mistakes found so far, as a JSON array.
    pub fn warnings(&self) -> String {
        serde_json::to_string(&self.circuit.warnings).unwrap_or_default()
    }

    /// Voltage of a pin's net, if it is on one.
    pub fn voltage(&self, pin: usize) -> Option<f64> {
        let (port, n) = split(pin);
        self.circuit.mcu_voltage(port, n)
    }
}

impl Board {
    fn rewire(&mut self) {
        self.wired = self.circuit.mcu_pins().into_iter().map(joined).collect();
        self.levels = vec![None; self.wired.len()];
        self.uart_links = self.circuit.uart_links();
        self.solve();
    }

    /// How the chip drives `pin` now.
    fn drive(&self, pin: usize) -> Drive {
        let p = &self.pins;
        let on = |word: u32| word >> pin & 1 != 0;
        let output = match p.func[pin] {
            FN_SIO | FN_PIO0..=FN_PIO2 => on(p.oe).then(|| on(p.out)),
            // Open drain: a line is only ever held low.
            FN_I2C => on(p.oe).then_some(false),
            FN_PWM => self.pwm[pin].map(|w| w.level).or(Some(false)),
            // An idle transmit line is high; the bytes go by themselves
            // unless the port draws them.
            FN_UART if pin & 3 == 0 => Some(on(p.out)),
            FN_UART_AUX if pin & 3 == 2 => Some(on(p.out)),
            _ => None,
        };
        match (output, on(p.pull_up), on(p.pull_down)) {
            (Some(true), ..) => Drive::High,
            (Some(false), ..) => Drive::Low,
            (None, true, false) => Drive::PullUp,
            (None, false, true) => Drive::PullDown,
            _ => Drive::Float,
        }
    }

    fn update(&mut self, time: f64) {
        let drives: Vec<Drive> = self
            .wired
            .iter()
            .map(|&pin| {
                if pin < GPIOS {
                    self.drive(pin)
                } else {
                    Drive::Float
                }
            })
            .collect();
        if let Some(levels) = self.circuit.update(at(time), &drives) {
            self.levels = levels;
        }
    }

    fn solve(&mut self) {
        self.update(self.now);
    }

    /// Go through the PWM edges and the circuit's own events up to `now`.
    fn catch_up(&mut self, now: f64) {
        loop {
            let edge = self.pwm_next();
            let own = self.circuit_next();
            let t = edge.min(own);
            if t >= now {
                break;
            }
            self.now = self.now.max(t);
            self.step_pwm(t);
            self.solve();
            self.module_bytes();
            // An event the circuit does not get rid of must not hold time.
            if own <= t && self.circuit_next() <= t {
                break;
            }
        }
        self.now = self.now.max(now);
        self.step_pwm(self.now);
        self.module_bytes();
    }

    /// Put what a UART module (a GPS) starts to send on its way to the
    /// UART its TX is wired to.
    fn module_bytes(&mut self) {
        if self.uart_links.is_empty() {
            return;
        }
        for (part, start, baud, bytes) in self.circuit.take_uart_bursts(at(self.now)) {
            let Some(link) = self.uart_links.iter().find(|l| l.id == part) else {
                continue;
            };
            let frame = 10e9 / f64::from(baud);
            for (id, &(rx, rx_baud)) in self.uart_rx.iter().enumerate() {
                if rx < 0 || !link.txd.contains(&split(rx as usize)) {
                    continue;
                }
                for (k, &b) in bytes.iter().enumerate() {
                    if let Some(data) = uart::resample(b, baud, rx_baud) {
                        let done = start * 1e9 + frame * (k + 1) as f64;
                        self.to_uart.push_back((done, id as u8, data));
                    }
                }
            }
            // Other bytes may be on their way already.
            self.to_uart
                .make_contiguous()
                .sort_by(|a, b| a.0.total_cmp(&b.0));
        }
    }

    fn step_pwm(&mut self, time: f64) {
        for w in self.pwm.iter_mut().flatten() {
            while w.next() <= time {
                w.step();
            }
        }
    }

    fn pwm_next(&self) -> f64 {
        // Only pins that lead somewhere matter.
        self.wired
            .iter()
            .filter(|&&p| p < GPIOS && self.pins.func[p] == FN_PWM)
            .filter_map(|&p| self.pwm[p])
            .map(|w| w.next())
            .fold(f64::INFINITY, f64::min)
    }

    fn circuit_next(&self) -> f64 {
        self.circuit
            .next_event()
            .map_or(f64::INFINITY, |t| t as f64)
    }

    fn next(&self) -> f64 {
        let uart = self.to_uart.front().map_or(f64::INFINITY, |e| e.0);
        // Never "now": the caller would not get on.
        self.pwm_next()
            .min(self.circuit_next())
            .min(uart)
            .max(self.now + 1.0)
    }

    /// 0–1, the same sequence on every run.
    fn random(&mut self) -> f64 {
        self.noise ^= self.noise << 13;
        self.noise ^= self.noise >> 17;
        self.noise ^= self.noise << 5;
        f64::from(self.noise) / f64::from(u32::MAX)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pwm_goes_from_nothing_straight_to_full() {
        let mut b = Board::new();
        b.pwm(0.0, 15, 1000.0, 0.0);
        b.advance(5.5e6);
        b.pwm(5.5e6, 15, 1000.0, 1.0);
        assert_eq!(b.pwm[15].map(|w| w.level), Some(true));
        b.advance(20.3e6);
        assert_eq!(b.pwm[15].map(|w| w.level), Some(true));
        b.pwm(20.3e6, 15, 1000.0, 0.0);
        assert_eq!(b.pwm[15].map(|w| w.level), Some(false));
    }
}
