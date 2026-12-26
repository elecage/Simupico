//! Parts the book uses beyond the usual kit: I2C thermometers (SHT31,
//! MLX90614), a GPS receiver, a geared motor with an encoder and its
//! TB6612FNG driver, and the biosignal front ends (AD8232, MyoWare).

use std::f64::consts::TAU;

use crate::devices::{I2cDevice, Seconds};

/// CRC-8, most significant bit first.
pub fn crc8(data: &[u8], poly: u8, init: u8) -> u8 {
    data.iter().fold(init, |crc, &b| {
        (0..8).fold(
            crc ^ b,
            |c, _| {
                if c & 0x80 != 0 {
                    c << 1 ^ poly
                } else {
                    c << 1
                }
            },
        )
    })
}

/// A repeatable random value from 0 to 1 for sample `n` of a sequence.
pub fn hash01(n: i64, seed: u64) -> f64 {
    let mut z = (n as u64)
        .wrapping_mul(0x9E37_79B9_7F4A_7C15)
        .wrapping_add(seed.wrapping_mul(0xD1B5_4A32_D192_ED03));
    z = (z ^ z >> 30).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ z >> 27).wrapping_mul(0x94D0_49BB_1331_11EB);
    (z ^ z >> 31) as f64 / u64::MAX as f64
}

/// Roughly normal noise (standard deviation 1), the same for the same `n`.
pub fn bell(n: i64, seed: u64) -> f64 {
    let sum: f64 = (0..4).map(|k| hash01(n, seed * 7 + k)).sum();
    (sum - 2.0) * 3f64.sqrt()
}

/// A seed from a part's name, so that two parts do not move alike.
pub fn seed_of(id: &str) -> u64 {
    id.bytes().fold(5, |h, b| h * 31 % 1_000_003 + b as u64)
}

// ---------------------------------------------------------------- SHT31

/// Sensirion SHT31 humidity and temperature sensor (I2C 0x44, 0x45 with
/// ADDR high). A 16-bit command starts a measurement; until it is ready
/// the chip does not acknowledge a read (or, with the clock stretching
/// commands, holds the bus, which here simply answers).
#[derive(Debug, Clone)]
pub struct Sht31 {
    pub address: u8,
    pub temp: f64,
    pub humidity: f64,
    cmd: Vec<u8>,
    ready_at: Option<Seconds>,
    out: Vec<u8>,
    pos: usize,
}

impl Sht31 {
    pub fn new(address: u8, temp: f64, humidity: f64) -> Self {
        Self {
            address,
            temp,
            humidity,
            cmd: Vec::new(),
            ready_at: None,
            out: Vec::new(),
            pos: 0,
        }
    }

    /// A read now would not be acknowledged: nothing measured yet.
    pub fn busy(&self, now: Seconds) -> bool {
        match self.ready_at {
            Some(t) => now < t,
            None => self.out.is_empty(),
        }
    }

    fn word(v: u16) -> [u8; 3] {
        let [h, l] = v.to_be_bytes();
        [h, l, crc8(&[h, l], 0x31, 0xFF)]
    }

    fn command(&mut self, now: Seconds) {
        let c = u16::from_be_bytes([self.cmd[0], self.cmd[1]]);
        // Longest measuring time by repeatability (datasheet, table 4).
        let time = match c {
            0x2400 => 0.015,
            0x240B => 0.006,
            0x2416 => 0.004,
            0x2C06 | 0x2C0D | 0x2C10 => 0.0,
            0xF32D => {
                self.ready_at = None;
                self.out = Self::word(0).to_vec();
                return;
            }
            0x30A2 => {
                self.ready_at = None;
                self.out.clear();
                return;
            }
            _ => return,
        };
        let raw = |x: f64| (x * 65535.0).round().clamp(0.0, 65535.0) as u16;
        self.out = Self::word(raw((self.temp + 45.0) / 175.0)).to_vec();
        self.out.extend(Self::word(raw(self.humidity / 100.0)));
        self.ready_at = Some(now + time);
    }
}

impl I2cDevice for Sht31 {
    fn address(&self) -> u8 {
        self.address
    }
    fn start(&mut self, _read: bool, _now: Seconds) {
        self.cmd.clear();
        self.pos = 0;
    }
    fn write(&mut self, b: u8, now: Seconds) -> bool {
        self.cmd.push(b);
        if self.cmd.len() == 2 {
            self.command(now);
        }
        true
    }
    fn read(&mut self, _now: Seconds) -> u8 {
        self.pos += 1;
        self.out.get(self.pos - 1).copied().unwrap_or(0xFF)
    }
    fn stop(&mut self, _now: Seconds) {
        // The result is read once.
        if self.pos > 0 {
            self.out.clear();
            self.ready_at = None;
        }
    }
}

// ------------------------------------------------------------- MLX90614

/// Melexis MLX90614 infrared thermometer (SMBus, 0x5A): a command byte,
/// then the word (low byte first) and its PEC over the whole transfer.
/// What it sees of an object that is not a perfect radiator is part
/// reflected room.
#[derive(Debug, Clone)]
pub struct Mlx90614 {
    pub address: u8,
    pub object: f64,
    pub ambient: f64,
    /// Emissivity of the object looked at (the chip assumes 1).
    pub emissivity: f64,
    cmd: u8,
    got_cmd: bool,
    out: [u8; 3],
    pos: usize,
}

impl Mlx90614 {
    /// SMBus runs at up to 100 kHz.
    pub const MAX_HZ: f64 = 110_000.0;

    pub fn new(address: u8) -> Self {
        Self {
            address,
            object: 25.0,
            ambient: 25.0,
            emissivity: 1.0,
            cmd: 0,
            got_cmd: false,
            out: [0; 3],
            pos: 0,
        }
    }

    /// The object's temperature as the sensor takes it (°C).
    pub fn seen(&self) -> f64 {
        let k = |c: f64| (c + 273.15).powi(4);
        let e = self.emissivity.clamp(0.01, 1.0);
        (e * k(self.object) + (1.0 - e) * k(self.ambient)).powf(0.25) - 273.15
    }

    fn register(&self) -> u16 {
        let raw = |c: f64| ((c + 273.15) / 0.02).round().clamp(0.0, 32767.0) as u16;
        match self.cmd {
            0x06 => raw(self.ambient),
            0x07 | 0x08 => raw(self.seen()),
            // EEPROM: emissivity 1.0, the SMBus address.
            0x24 => 0xFFFF,
            0x2E => 0xBE00 | self.address as u16,
            _ => 0,
        }
    }
}

impl I2cDevice for Mlx90614 {
    fn address(&self) -> u8 {
        self.address
    }
    fn start(&mut self, read: bool, _now: Seconds) {
        self.got_cmd = false;
        self.pos = 0;
        if read {
            let [lo, hi] = self.register().to_le_bytes();
            let a = self.address << 1;
            self.out = [lo, hi, crc8(&[a, self.cmd, a | 1, lo, hi], 0x07, 0)];
        }
    }
    fn write(&mut self, b: u8, _now: Seconds) -> bool {
        // (Writing the EEPROM is not modelled: the bytes are taken.)
        if !self.got_cmd {
            self.cmd = b;
            self.got_cmd = true;
        }
        true
    }
    fn read(&mut self, _now: Seconds) -> u8 {
        self.pos += 1;
        self.out.get(self.pos - 1).copied().unwrap_or(0xFF)
    }
    fn stop(&mut self, _now: Seconds) {}
}

// ------------------------------------------------------------------ GPS

/// A NEO-6M GPS receiver: once a second it sends NMEA sentences at 9600
/// baud. The time is known soon after power-up under an open sky, the
/// position a little later; indoors neither.
#[derive(Debug, Clone)]
pub struct Gps {
    pub powered: bool,
    pub lat: f64,
    pub lon: f64,
    pub alt: f64,
    /// Satellites can be received.
    pub sky: bool,
    /// Unix time at 0 s.
    epoch: f64,
    /// When the present sky began.
    since: Seconds,
    /// The next burst.
    next: Seconds,
    seed: u64,
}

impl Gps {
    pub const BAUD: u32 = 9600;
    /// Until the clock is known, and until there is a position.
    pub const TIME_AFTER: Seconds = 2.0;
    pub const FIX_AFTER: Seconds = 6.0;

    pub fn new(epoch: f64) -> Self {
        Self {
            powered: false,
            lat: 0.0,
            lon: 0.0,
            alt: 0.0,
            sky: true,
            epoch,
            since: 0.0,
            next: f64::INFINITY,
            seed: 11,
        }
    }

    /// The same receiver at the same place, switched off.
    pub fn fresh(&self, epoch: f64) -> Self {
        Self {
            lat: self.lat,
            lon: self.lon,
            alt: self.alt,
            sky: self.sky,
            ..Self::new(epoch)
        }
    }

    pub fn power(&mut self, now: Seconds, on: bool) {
        if on != self.powered {
            self.powered = on;
            self.since = now;
            self.next = if on { now + 0.5 } else { f64::INFINITY };
        }
    }

    pub fn set_sky(&mut self, now: Seconds, sky: bool) {
        if sky != self.sky {
            self.sky = sky;
            self.since = now;
        }
    }

    pub fn fixed(&self, now: Seconds) -> bool {
        self.powered && self.sky && now - self.since >= Self::FIX_AFTER
    }

    /// Satellites used.
    pub fn satellites(&self, now: Seconds) -> u32 {
        if !self.powered || !self.sky {
            0
        } else if self.fixed(now) {
            8
        } else {
            ((now - self.since) / 2.0) as u32
        }
    }

    pub fn next_change(&self) -> Option<Seconds> {
        self.powered.then_some(self.next)
    }

    /// The burst that is due by `now`, and when it starts.
    pub fn take(&mut self, now: Seconds) -> Option<(Seconds, String)> {
        if !self.powered || now + 1e-9 < self.next {
            return None;
        }
        let at = self.next;
        self.next += 1.0;
        if self.next <= now {
            self.next = now + 1.0;
        }
        Some((at, self.sentences(at)))
    }

    fn sentences(&self, now: Seconds) -> String {
        let fix = self.fixed(now);
        let unix = (self.epoch + now).max(0.0) as i64;
        let (mut time, mut date) = (String::new(), String::new());
        if self.sky && now - self.since >= Self::TIME_AFTER {
            let s = unix.rem_euclid(86_400);
            let (y, m, d) = civil(unix.div_euclid(86_400));
            time = format!("{:02}{:02}{:02}.00", s / 3600, s / 60 % 60, s % 60);
            date = format!("{d:02}{m:02}{:02}", y % 100);
        }
        let n = self.satellites(now);
        // The position wanders by a metre or two.
        let k = now as i64;
        let wander = |s: u64| bell(k, self.seed + s) * 0.000_008;
        let pos = |v: f64, width: usize, pos: char, neg: char| {
            let a = v.abs();
            let m = (a.fract() * 60.0 * 1e5).round() / 1e5;
            let (deg, m) = if m >= 60.0 {
                (a.trunc() + 1.0, 0.0)
            } else {
                (a.trunc(), m)
            };
            let hemi = if v < 0.0 { neg } else { pos };
            format!("{:0width$}{m:08.5},{hemi}", deg as u32)
        };
        let ll = if fix {
            format!(
                "{},{}",
                pos(self.lat + wander(1), 2, 'N', 'S'),
                pos(self.lon + wander(2), 3, 'E', 'W')
            )
        } else {
            ",,,".into()
        };
        let sentence = |body: String| {
            let sum = body.bytes().fold(0u8, |a, b| a ^ b);
            format!("${body}*{sum:02X}\r\n")
        };
        let rmc = if fix {
            format!("GPRMC,{time},A,{ll},0.02,,{date},,,A")
        } else {
            format!("GPRMC,{time},V,{ll},,,{date},,,N")
        };
        let gga = if fix {
            format!("GPGGA,{time},{ll},1,{n:02},1.02,{:.1},M,18.5,M,,", self.alt)
        } else {
            format!("GPGGA,{time},{ll},0,{n:02},99.99,,,,,,")
        };
        sentence(rmc) + &sentence(gga)
    }
}

/// Year, month, day of a day number since 1970-01-01.
fn civil(days: i64) -> (i64, i64, i64) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    (y, m, doy - (153 * mp + 2) / 5 + 1)
}

// ------------------------------------------------- N20 motor and encoder

/// Terminal resistance of the motor (Ω).
pub const DC_R: f64 = 8.0;
/// Back-EMF and torque constant at the motor shaft (V·s, N·m/A).
const DC_K: f64 = 1.75e-3;
/// Rotor with the gears and a wheel, seen from the motor shaft (kg·m²).
const DC_J: f64 = 1.6e-8;
/// Current that just gets it moving, and that keeps it moving (A).
const DC_STICTION: f64 = 0.088;
const DC_FRICTION: f64 = 0.05;
/// Electrical time constant, and how fast an open motor's current dies (s).
const DC_TAU: Seconds = 0.2e-3;
const DC_OPEN_TAU: Seconds = 0.02e-3;
const DC_STEP: Seconds = 100e-6;
/// Gear ratio, and pulses per motor turn of each hall sensor.
pub const DC_RATIO: f64 = 100.0;
pub const DC_PPR: f64 = 7.0;
/// Turning the wheel by hand: speed at the motor shaft (rad/s).
const DC_HAND: f64 = DC_RATIO * TAU / 1.5;

/// An N20 geared motor whose shaft carries a magnet disc with two hall
/// sensors. The circuit gives the current as `a + b · emf`; PWM is
/// followed switch by switch and the winding evens it out.
#[derive(Debug, Clone)]
pub struct DcGear {
    time: Seconds,
    /// Motor shaft (rad, rad/s).
    theta: f64,
    pub omega: f64,
    pub current: f64,
    a: f64,
    b: f64,
    /// Somebody holds the wheel: 0 (free) to 1 (stalls at 5 V).
    pub load: f64,
    /// Where the hand is taking the wheel (rad at the motor shaft).
    hand: Option<f64>,
    /// The hall sensors have their supply.
    pub powered: bool,
    /// It drives a conveyor.
    pub belt: Option<Box<crate::tier12::Belt>>,
}

impl DcGear {
    pub fn new(now: Seconds) -> Self {
        Self {
            time: now,
            // Between two hall edges.
            theta: 0.5 * Self::QUARTER,
            omega: 0.0,
            current: 0.0,
            a: 0.0,
            b: 0.0,
            load: 0.0,
            hand: None,
            powered: false,
            belt: None,
        }
    }

    /// Motor shaft angle between two edges of A or B.
    const QUARTER: f64 = TAU / DC_PPR / 4.0;

    pub fn rebase(&mut self) {
        self.time = 0.0;
        self.omega = 0.0;
        self.current = 0.0;
        self.hand = None;
        if let Some(b) = &mut self.belt {
            b.rebase();
        }
    }

    /// What the circuit does with the winding from `now` on.
    pub fn set_network(&mut self, now: Seconds, a: f64, b: f64) {
        self.advance(now);
        (self.a, self.b) = (a, b);
    }

    pub fn emf(&self) -> f64 {
        DC_K * self.omega
    }

    /// Turn the wheel by hand, on from where it is going.
    pub fn turn(&mut self, now: Seconds, degrees: f64) {
        self.advance(now);
        let from = self.hand.unwrap_or(self.theta);
        let to = from + degrees.to_radians() * DC_RATIO;
        self.hand = Some(to);
        self.omega = DC_HAND * (to - self.theta).signum();
    }

    /// Turns of the wheel so far.
    pub fn turns(&self) -> f64 {
        self.theta / DC_RATIO / TAU
    }

    /// Speed (rpm) and angle (°) of the wheel.
    pub fn wheel(&self) -> (f64, f64) {
        (
            self.omega / DC_RATIO * 60.0 / TAU,
            (self.theta / DC_RATIO).to_degrees().rem_euclid(360.0),
        )
    }

    fn hold(&self) -> f64 {
        // At 5 V the stalled motor draws 5 V / DC_R.
        self.load.clamp(0.0, 1.0) * 5.0 / DC_R
    }

    fn settled(&self) -> bool {
        self.omega == 0.0
            && self.hand.is_none()
            && (self.current - self.a).abs() < 1e-5
            && self.a.abs() <= DC_STICTION + self.hold()
    }

    pub fn advance(&mut self, now: Seconds) {
        let mut left = now - self.time;
        if left <= 0.0 {
            return;
        }
        self.time = now;
        while left > 0.0 && !self.settled() {
            let dt = left.min(DC_STEP);
            left -= dt;
            self.step(dt);
        }
        if let Some(b) = &mut self.belt {
            b.follow(now, self.theta / DC_RATIO / TAU);
        }
    }

    fn step(&mut self, dt: f64) {
        let tau = if self.b.abs() < 1e-4 {
            DC_OPEN_TAU
        } else {
            DC_TAU
        };
        let want = self.a + self.b * self.emf();
        self.current += (want - self.current) * (1.0 - (-dt / tau).exp());
        if let Some(to) = self.hand {
            self.omega = DC_HAND * (to - self.theta).signum();
            let step = self.omega * dt;
            if step.abs() >= (to - self.theta).abs() {
                self.theta = to;
                self.omega = 0.0;
                self.hand = None;
            } else {
                self.theta += step;
            }
            return;
        }
        let hold = self.hold();
        if self.omega == 0.0 && self.current.abs() <= DC_STICTION + hold {
            return;
        }
        let dir = if self.omega != 0.0 {
            self.omega.signum()
        } else {
            self.current.signum()
        };
        let accel = DC_K * (self.current - dir * (DC_FRICTION + hold)) / DC_J;
        let before = self.omega;
        self.omega += accel * dt;
        // Friction stops it, it does not turn it back.
        if before * self.omega < 0.0 {
            self.omega = 0.0;
        }
        self.theta += 0.5 * (before + self.omega) * dt;
    }

    /// Hall output 0 (A) or 1 (B): B follows A by a quarter period when
    /// the motor turns forward (current from M1 to M2).
    /// (2–4: a conveyor's light sensors.)
    pub fn output(&self, index: usize) -> Option<bool> {
        if index >= 2 {
            return self.belt.as_ref()?.output(index - 2);
        }
        let quarter = (self.theta / Self::QUARTER).floor().rem_euclid(4.0) as u8;
        self.powered.then_some(match index {
            0 => quarter < 2,
            _ => quarter == 1 || quarter == 2,
        })
    }

    /// When the next hall edge comes at the present speed.
    pub fn next_change(&self) -> Option<Seconds> {
        if self.settled() {
            let arm = self.belt.as_ref().is_some_and(|b| b.moving());
            return arm.then_some(self.time + 5e-3);
        }
        // While it speeds up from rest, look again soon.
        if !self.powered || self.omega.abs() < 1.0 {
            return Some(self.time + 1e-3);
        }
        let q = self.theta / Self::QUARTER;
        let edge = if self.omega > 0.0 {
            q.floor() + 1.0
        } else {
            q.floor()
        };
        let dt = (edge - q) * Self::QUARTER / self.omega;
        // (An edge just passed or a rounding error away: a microsecond.)
        Some(self.time + dt.max(1e-6))
    }
}

/// What a TB6612FNG channel makes of its inputs: the two outputs
/// (`Some(true)` to VM, `Some(false)` to ground, `None` off).
pub fn tb6612_outputs(in1: bool, in2: bool, pwm: bool, standby: bool) -> [Option<bool>; 2] {
    match (standby, in1, in2, pwm) {
        (true, ..) | (_, false, false, _) => [None, None],
        // Both inputs high, or PWM low: a short brake.
        (_, true, true, _) | (_, _, _, false) => [Some(false); 2],
        (_, true, false, true) => [Some(true), Some(false)],
        (_, false, true, true) => [Some(false), Some(true)],
    }
}

// ------------------------------------------------------------ biosignals

/// What a biosignal module picks up.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Bio {
    /// AD8232: an ECG at `bpm`, with mains hum (V at the output).
    Ecg { bpm: f64, hum: f64, attached: bool },
    /// MyoWare 2.0 RAW: muscle force 0–1.
    Emg { force: f64 },
}

/// A module that turns a biosignal into a voltage around half its supply.
#[derive(Debug, Clone)]
pub struct BioSignal {
    pub bio: Bio,
    pub powered: bool,
    time: Seconds,
    /// ECG: beats so far. EMG: the force as the muscle follows it.
    phase: f64,
    seed: u64,
}

/// P, Q, R, S, T: place in the beat (s after the R peak at 60 bpm),
/// width (s) and height (of the R peak).
const WAVES: [(f64, f64, f64); 5] = [
    (-0.17, 0.022, 0.12),
    (-0.032, 0.008, -0.12),
    (0.0, 0.010, 1.0),
    (0.032, 0.009, -0.22),
    (0.26, 0.045, 0.28),
];

impl BioSignal {
    pub fn new(now: Seconds, bio: Bio, seed: u64) -> Self {
        Self {
            bio,
            powered: false,
            time: now,
            phase: 0.0,
            seed,
        }
    }

    pub fn rebase(&mut self) {
        self.time = 0.0;
    }

    pub fn advance(&mut self, now: Seconds) {
        let dt = now - self.time;
        if dt <= 0.0 {
            return;
        }
        self.time = now;
        match self.bio {
            Bio::Ecg { bpm, .. } => {
                // The heart beats a little faster on breathing in.
                let breath = 1.0 + 0.03 * (TAU * 0.25 * now).sin();
                self.phase = (self.phase + dt * bpm / 60.0 * breath) % 1e6;
            }
            Bio::Emg { force } => {
                self.phase += (force - self.phase) * (1.0 - (-dt / 0.06).exp());
            }
        }
    }

    /// Whether the R wave is passing (to flash a light).
    pub fn beating(&self) -> bool {
        matches!(self.bio, Bio::Ecg { attached: true, .. }) && self.phase.fract() < 0.2
    }

    /// Output voltage at the present time with supply `vs`.
    pub fn volts(&self, vs: f64) -> f64 {
        if !self.powered {
            return 0.0;
        }
        let t = self.time;
        let mid = vs / 2.0;
        let v = match self.bio {
            // No electrodes: the inputs float and the output hits a rail.
            Bio::Ecg {
                attached: false, ..
            } => vs - 0.1 + 0.05 * (TAU * 60.0 * t).sin(),
            Bio::Ecg { bpm, hum, .. } => {
                let period = 60.0 / bpm;
                // Seconds from the nearest R peak; the T wave comes earlier
                // in a faster beat.
                let f = self.phase.fract();
                let squeeze = period.sqrt().min(1.2);
                let wave: f64 = WAVES
                    .iter()
                    .map(|&(at, width, height)| {
                        let k = if at.abs() > 0.1 { squeeze } else { 1.0 };
                        let mut d = f * period - at * k;
                        d -= (d / period).round() * period;
                        height * (-0.5 * (d / (width * k)).powi(2)).exp()
                    })
                    .sum();
                let drift = 0.10 * (TAU * 0.25 * t).sin() + 0.05 * (TAU * 0.07 * t).sin();
                let noise = 0.012 * bell((t * 2000.0) as i64, self.seed);
                mid + 0.9 * wave + drift + hum * (TAU * 60.0 * t).sin() + noise
            }
            Bio::Emg { .. } => {
                // Many motor units at once: a sum of waves of 20–450 Hz,
                // strongest around 100 Hz.
                const N: i64 = 20;
                let sum: f64 = (0..N)
                    .map(|k| {
                        let r = (k as f64 + hash01(k, self.seed)) / N as f64;
                        let hz = 25.0 + 400.0 * r * r;
                        let weight = (hz / 90.0) * (1.0 - hz / 90.0).exp() + 0.15;
                        // The units come and go.
                        let swell = 0.6
                            + 0.4
                                * (TAU * (1.0 + 3.0 * hash01(k, self.seed + 1)) * t + k as f64)
                                    .sin();
                        weight * swell * (TAU * hz * t + TAU * hash01(k, self.seed + 2)).sin()
                    })
                    .sum();
                mid + sum * (0.004 + 0.22 * self.phase.clamp(0.0, 1.0))
            }
        };
        v.clamp(0.02, (vs - 0.02).max(0.02))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sht31_answers_when_the_measurement_is_done() {
        let mut s = Sht31::new(0x44, 25.0, 40.0);
        assert!(s.busy(0.0));
        s.start(false, 0.0);
        s.write(0x24, 0.0);
        s.write(0x00, 0.0);
        s.stop(0.0);
        assert!(s.busy(0.010));
        assert!(!s.busy(0.016));
        s.start(true, 0.016);
        let b: Vec<u8> = (0..6).map(|_| s.read(0.016)).collect();
        assert_eq!(crc8(&b[..2], 0x31, 0xFF), b[2]);
        assert_eq!(crc8(&b[3..5], 0x31, 0xFF), b[5]);
        // The datasheet's example: CRC(0xBEEF) = 0x92.
        assert_eq!(crc8(&[0xBE, 0xEF], 0x31, 0xFF), 0x92);
        let t = -45.0 + 175.0 * f64::from(u16::from_be_bytes([b[0], b[1]])) / 65535.0;
        assert!((t - 25.0).abs() < 0.01, "{t}");
    }

    #[test]
    fn mlx90614_sends_kelvins_with_a_pec() {
        let mut m = Mlx90614::new(0x5A);
        (m.object, m.ambient) = (36.5, 24.0);
        m.start(false, 0.0);
        m.write(0x07, 0.0);
        m.start(true, 0.0);
        let d: Vec<u8> = (0..3).map(|_| m.read(0.0)).collect();
        let raw = f64::from(u16::from_le_bytes([d[0], d[1]]));
        assert!((raw * 0.02 - 273.15 - 36.5).abs() < 0.02);
        assert_eq!(crc8(&[0xB4, 0x07, 0xB5, d[0], d[1]], 0x07, 0), d[2]);
        m.emissivity = 0.1;
        assert!(m.seen() < 26.0, "shiny metal shows the room: {}", m.seen());
    }

    #[test]
    fn gps_sends_checked_sentences_and_finds_its_place() {
        // 2026-10-16 05:35:00 UTC.
        let mut g = Gps::new(1_792_128_900.0);
        (g.lat, g.lon, g.alt) = (37.46, 127.13, 45.3);
        g.power(0.0, true);
        let (t, first) = g.take(0.5).unwrap();
        assert_eq!(t, 0.5);
        assert!(first.starts_with("$GPRMC,,V,,,,,,,,,,N*"), "{first}");
        assert!(g.take(0.6).is_none());
        for k in 1..7 {
            g.take(0.5 + k as f64).unwrap();
        }
        let (_, s) = g.take(7.5).unwrap();
        for line in s.lines() {
            let (body, sum) = line[1..].split_once('*').unwrap();
            let x = body.bytes().fold(0u8, |a, b| a ^ b);
            assert_eq!(format!("{x:02X}"), sum);
        }
        let f: Vec<&str> = s.split(',').collect();
        assert_eq!((f[1], f[2], f[4], f[9]), ("053507.00", "A", "N", "161026"));
        assert!(f[3].starts_with("3727.6") || f[3].starts_with("3727.5"));
        assert!(f[5].starts_with("12707.") && f[5].len() == 11, "{}", f[5]);
    }

    /// Run it from a supply behind a resistance for a while.
    fn run(m: &mut DcGear, from: f64, seconds: f64, volts: f64, duty: f64) {
        let r = DC_R + 0.5;
        let period = 50e-6;
        for k in 0..(seconds / period) as usize {
            let t = from + k as f64 * period;
            m.set_network(t, volts / r, -1.0 / r);
            m.set_network(t + period * duty, 0.0, -1.0 / r);
        }
        m.advance(from + seconds);
    }

    #[test]
    fn the_motor_has_a_dead_zone_and_a_speed_in_line_with_the_duty() {
        let mut m = DcGear::new(0.0);
        run(&mut m, 0.0, 0.5, 5.0, 0.10);
        assert_eq!(m.omega, 0.0, "10 % does not move it");
        run(&mut m, 0.5, 0.5, 5.0, 0.20);
        let low = m.wheel().0;
        run(&mut m, 1.0, 0.5, 5.0, 1.0);
        let full = m.wheel().0;
        assert!((15.0..45.0).contains(&low), "{low}");
        assert!((230.0..270.0).contains(&full), "{full}");
        run(&mut m, 1.5, 0.5, 5.0, 0.0);
        assert_eq!(m.omega, 0.0, "the short brake stops it");
    }

    #[test]
    fn a_quarter_turn_by_hand_is_700_edges_with_a_first() {
        let mut m = DcGear::new(0.0);
        m.powered = true;
        m.turn(0.0, 90.0);
        let (mut edges, mut count, mut last) = (0, 0, (m.output(0), m.output(1)));
        let mut t = 0.0;
        while let Some(n) = m.next_change() {
            assert!(n > t);
            t = n;
            m.advance(t);
            let now = (m.output(0), m.output(1));
            if now != last {
                edges += 1;
                // A rises while B is low: forward.
                if last.0 == Some(false) && now.0 == Some(true) {
                    count += if now.1 == Some(false) { 1 } else { -1 };
                }
                last = now;
            }
        }
        assert_eq!((edges, count), (700, 175));
        assert!((m.wheel().1 - 90.0).abs() < 0.2);
    }

    #[test]
    fn tb6612_brakes_coasts_and_drives() {
        let off = [None, None];
        let brake = [Some(false), Some(false)];
        assert_eq!(tb6612_outputs(true, false, true, true), off);
        assert_eq!(tb6612_outputs(false, false, true, false), off);
        assert_eq!(tb6612_outputs(true, true, true, false), brake);
        assert_eq!(tb6612_outputs(true, false, false, false), brake);
        assert_eq!(
            tb6612_outputs(true, false, true, false),
            [Some(true), Some(false)]
        );
        assert_eq!(
            tb6612_outputs(false, true, true, false),
            [Some(false), Some(true)]
        );
    }

    #[test]
    fn the_ecg_peaks_once_a_beat() {
        let bio = Bio::Ecg {
            bpm: 75.0,
            hum: 0.02,
            attached: true,
        };
        let mut e = BioSignal::new(0.0, bio, 3);
        e.powered = true;
        let (mut peaks, mut above) = (0, false);
        for k in 0..10_000 {
            e.advance(k as f64 / 1000.0);
            let v = e.volts(3.3);
            assert!((0.0..3.3).contains(&v));
            if (v > 2.1) != above {
                above = !above;
                peaks += above as u32;
            }
        }
        assert!((12..=13).contains(&peaks), "{peaks}");
    }

    #[test]
    fn a_tense_muscle_gives_a_larger_signal() {
        let rms = |force: f64| {
            let mut e = BioSignal::new(0.0, Bio::Emg { force }, 3);
            e.powered = true;
            let v: Vec<f64> = (0..3000)
                .map(|k| {
                    e.advance(k as f64 / 1000.0);
                    e.volts(3.3) - 1.65
                })
                .skip(1000)
                .collect();
            (v.iter().map(|x| x * x).sum::<f64>() / v.len() as f64).sqrt()
        };
        let (rest, half, full) = (rms(0.0), rms(0.5), rms(1.0));
        assert!(rest < 0.03, "{rest}");
        assert!(half > 5.0 * rest && full > 1.5 * half, "{half} {full}");
        assert!((0.25..0.8).contains(&full), "{full}");
    }
}
