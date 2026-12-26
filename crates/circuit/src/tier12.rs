//! Parts of the book's scope, speed gun and conveyor chapters (45, 47, 48):
//! a capacitor, a doppler radar with two light gates, and a small conveyor.

use std::collections::VecDeque;
use std::f64::consts::TAU;

use crate::devices::Seconds;
use crate::tier11::bell;

// ------------------------------------------------------------- capacitor

/// A capacitor. For the circuit it is a voltage behind [`CAP_ESR`]; the
/// current, `a + b · v`, moves that voltage.
#[derive(Debug, Clone)]
pub struct Capacitor {
    pub farads: f64,
    time: Seconds,
    pub volts: f64,
    a: f64,
    b: f64,
}

pub const CAP_ESR: f64 = 0.5;

impl Capacitor {
    pub fn new(now: Seconds, farads: f64) -> Self {
        Self {
            farads,
            time: now,
            volts: 0.0,
            a: 0.0,
            b: 0.0,
        }
    }

    pub fn rebase(&mut self) {
        self.time = 0.0;
    }

    /// What the circuit makes of it from `now` on.
    pub fn set_network(&mut self, now: Seconds, a: f64, b: f64) {
        self.advance(now);
        (self.a, self.b) = (a, b);
    }

    /// Up to `now`, while what drives it has changed to `a`, `b`.
    pub fn follow(&mut self, now: Seconds, a: f64, b: f64) {
        if b == self.b {
            self.a = (self.a + a) / 2.0;
        }
        self.set_network(now, a, b);
    }

    /// Where it is heading and how fast (V, s), if it is charged over
    /// something at all.
    fn goal(&self) -> Option<(f64, Seconds)> {
        (self.b < -1e-9).then_some((-self.a / self.b, -self.farads / self.b))
    }

    pub fn advance(&mut self, now: Seconds) {
        let dt = now - self.time;
        if dt <= 0.0 {
            return;
        }
        self.time = now;
        if let Some((goal, tau)) = self.goal() {
            self.volts = goal + (self.volts - goal) * (-dt / tau).exp();
        }
    }

    /// When a logic input beside it changes: `threshold` (V) is crossed.
    pub fn next_change(&self, threshold: f64) -> Option<Seconds> {
        let (goal, tau) = self.goal()?;
        let k = (self.volts - goal) / (threshold - goal);
        (k > 1.0 && k.is_finite()).then(|| self.time + (tau * k.ln()).max(1e-9))
    }
}

/// "100n", "0.1u", "4.7 µF", "22pF" → farads.
pub fn parse_farads(s: &str) -> Option<f64> {
    let s: String = s.chars().filter(|c| !c.is_whitespace()).collect();
    let s = s.strip_suffix(['F', 'f']).unwrap_or(&s);
    let (number, scale) = match s.chars().last()? {
        'p' => (&s[..s.len() - 1], 1e-12),
        'n' => (&s[..s.len() - 1], 1e-9),
        'u' => (&s[..s.len() - 1], 1e-6),
        'µ' | 'μ' => (&s[..s.len() - 2], 1e-6),
        'm' => (&s[..s.len() - 1], 1e-3),
        _ => return None,
    };
    let v = number.parse::<f64>().ok()? * scale;
    (v > 0.0 && v.is_finite()).then_some(v)
}

// ------------------------------------------------- doppler radar and gates

/// Wavelength of the 24.125 GHz radar (m).
const LAMBDA: f64 = 299_792_458.0 / 24.125e9;
/// The book's range: the radar stands 1.5 m behind the tee at 4 cm, the
/// gates 0.3 m and 0.6 m after it, each with 8 beams from 2 cm up, 2.5 cm
/// apart.
const RADAR_BACK: f64 = 1.5;
const TEE_HEIGHT: f64 = 0.04;
const GATES: [f64; 2] = [0.30, 0.60];
const BEAM_FIRST: f64 = 0.02;
const BEAM_PITCH: f64 = 0.025;
const BALL_RADIUS: f64 = 0.02135;
/// The ball flies into the net here (m from the tee).
const NET: f64 = 12.0;
/// What the module's two channels differ by: gain and phase of Q (an
/// estimate; the program measures it).
const Q_GAIN: f64 = 1.08;
const Q_PHASE: f64 = 0.12;

/// A K-MC1 class radar with I and Q outputs, and two light gates.
#[derive(Debug, Clone)]
pub struct SpeedGun {
    pub powered: bool,
    /// A hand in front of it (m/s, + towards the radar).
    pub hand: f64,
    /// The next ball: speed (m/s) and launch angle (rad).
    pub ball: f64,
    pub angle: f64,
    time: Seconds,
    /// Phase of the hand's echo (turns).
    phase: f64,
    /// The ball in the air: when it left, speed and angle.
    flight: Option<(Seconds, f64, f64)>,
    beams: VecDeque<(Seconds, usize, bool)>,
    blocked: u16,
    pub balls: u32,
    seed: u64,
}

impl SpeedGun {
    pub fn new(now: Seconds, seed: u64) -> Self {
        Self {
            powered: false,
            hand: 0.0,
            ball: 50.0,
            angle: 0.0,
            time: now,
            phase: 0.0,
            flight: None,
            beams: VecDeque::new(),
            blocked: 0,
            balls: 0,
            seed,
        }
    }

    pub fn rebase(&mut self) {
        self.time = 0.0;
        self.flight = None;
        self.beams.clear();
        self.blocked = 0;
    }

    /// Hit the ball. It flies straight on.
    pub fn launch(&mut self, now: Seconds) {
        self.advance(now);
        if self.flight.is_some() {
            return;
        }
        // A little after the click, as the ball lies on the tee.
        let start = now + 0.02;
        self.flight = Some((start, self.ball, self.angle));
        self.balls += 1;
        let (sin, cos) = self.angle.sin_cos();
        let mut beams = Vec::new();
        for (g, x) in GATES.into_iter().enumerate() {
            for k in 0..8 {
                // Along the path: where the beam is nearest, and how near.
                let h = BEAM_FIRST + BEAM_PITCH * k as f64 - TEE_HEIGHT;
                let along = x * cos + h * sin;
                let off = h * cos - x * sin;
                if off.abs() < BALL_RADIUS {
                    let half = (BALL_RADIUS * BALL_RADIUS - off * off).sqrt();
                    beams.push((start + (along - half) / self.ball, g * 8 + k, true));
                    beams.push((start + (along + half) / self.ball, g * 8 + k, false));
                }
            }
        }
        beams.sort_by(|a, b| a.0.total_cmp(&b.0));
        self.beams = beams.into();
    }

    pub fn advance(&mut self, now: Seconds) {
        let dt = now - self.time;
        if dt <= 0.0 {
            return;
        }
        self.time = now;
        self.phase = (self.phase + 2.0 * self.hand / LAMBDA * dt).rem_euclid(1e6);
        while let Some(&(t, beam, on)) = self.beams.front() {
            if t > now {
                break;
            }
            self.beams.pop_front();
            self.blocked = self.blocked & !(1 << beam) | u16::from(on) << beam;
        }
        if self
            .flight
            .is_some_and(|(t, v, _)| (now - t) * v > NET && now - t > 0.3)
        {
            self.flight = None;
        }
    }

    pub fn flying(&self) -> bool {
        self.flight.is_some()
    }

    /// Receiver of a beam (0–7 the first gate, 8–15 the second): open
    /// collector, Low while the beam is interrupted.
    pub fn output(&self, index: usize) -> Option<bool> {
        (self.powered && self.blocked >> index & 1 != 0).then_some(false)
    }

    pub fn next_change(&self) -> Option<Seconds> {
        self.beams.front().map(|b| b.0)
    }

    /// I and Q with supply `vs`: around its half, the echo's phase falls as
    /// what it comes from moves away.
    pub fn volts(&self, vs: f64) -> [f64; 2] {
        if !self.powered {
            return [0.0; 2];
        }
        let n = (self.time * 1e6) as i64;
        let mut v = [0.004 * bell(n, self.seed), 0.004 * bell(n, self.seed + 99)];
        let mut echo = |volts: f64, turns: f64| {
            let p = TAU * turns.fract();
            v[0] += volts * p.cos();
            v[1] += volts * Q_GAIN * (p + Q_PHASE).sin();
        };
        if self.hand != 0.0 {
            echo(0.25, self.phase);
        }
        if let Some((start, speed, angle)) = self.flight {
            let s = (self.time - start) * speed;
            if (0.0..NET).contains(&s) {
                let (sin, cos) = angle.sin_cos();
                let r = (RADAR_BACK + s * cos).hypot(s * sin);
                // The echo gets weaker with the square of the distance.
                echo(0.25 * (RADAR_BACK / r).powi(2), -2.0 * r / LAMBDA);
            }
        }
        v.map(|v| (vs / 2.0 + v).clamp(0.02, (vs - 0.02).max(0.02)))
    }
}

// -------------------------------------------------------------- conveyor

/// Belt per turn of the drive roller (20 mm wide), the sensors and the
/// pusher (mm from where parts are laid on), the end of the belt.
const BELT_PER_TURN: f64 = 20.0 * std::f64::consts::PI;
pub const BELT_SENSORS: [f64; 3] = [50.0, 200.0, 380.0];
pub const BELT_PUSHER: f64 = 250.0;
pub const BELT_END: f64 = 430.0;
/// The pusher's servo: speed (°/s, SG90 at 5 V) and the angle from which its
/// arm has swept a part off.
const PUSHER_SPEED: f64 = 60.0 / 0.1;
const PUSHER_SWEEP: f64 = 60.0;

/// What a small conveyor adds to its geared motor: parts on the belt, three
/// light sensors, and an arm that pushes parts off.
#[derive(Debug, Clone, Default)]
pub struct Belt {
    time: Seconds,
    /// Motor angle at the last look (turns of the roller).
    turns: f64,
    /// Front end (mm) and length of each part.
    pub items: Vec<(f64, f64)>,
    pub sensors: bool,
    /// Parts that reached the end, and parts pushed off.
    pub passed: u32,
    pub pushed: u32,
    /// The servo: it has its supply, the pulse coming in, angles.
    pub servo_on: bool,
    signal: Option<(bool, Seconds)>,
    goal: Option<f64>,
    pub arm: f64,
}

impl Belt {
    pub fn rebase(&mut self) {
        self.time = 0.0;
        self.signal = None;
        self.goal = None;
        self.items.clear();
        self.passed = 0;
        self.pushed = 0;
    }

    /// Lay a part of `len` mm on the belt, unless one is still there.
    pub fn lay(&mut self, len: f64) {
        if self.items.iter().all(|(front, l)| front - l > 5.0) {
            self.items.push((0.0, len));
        }
    }

    /// The belt has followed the roller to `turns`.
    pub fn follow(&mut self, now: Seconds, turns: f64) {
        let by = (turns - self.turns) * BELT_PER_TURN;
        self.turns = turns;
        self.swing(now);
        let sweep = self.arm >= PUSHER_SWEEP;
        let (mut passed, mut pushed) = (0, 0);
        self.items.retain_mut(|(front, len)| {
            *front += by;
            if *front > BELT_END {
                passed += 1;
                return false;
            }
            if sweep && *front > BELT_PUSHER - 3.0 && *front - *len < BELT_PUSHER + 3.0 {
                pushed += 1;
                return false;
            }
            true
        });
        self.passed += passed;
        self.pushed += pushed;
    }

    /// The arm turns towards its goal until `now`.
    fn swing(&mut self, now: Seconds) {
        let step = PUSHER_SPEED * (now - self.time).max(0.0);
        self.time = now.max(self.time);
        if let Some(goal) = self.goal.filter(|_| self.servo_on) {
            self.arm += (goal - self.arm).clamp(-step, step);
        }
    }

    /// Light sensor `index`: open collector, Low while a part is before it.
    pub fn output(&self, index: usize) -> Option<bool> {
        let at = BELT_SENSORS[index.min(2)];
        let dark = self.items.iter().any(|(f, l)| *f >= at && f - l < at);
        (self.sensors && dark).then_some(false)
    }

    /// The servo's signal wire: 0.5–2.5 ms for 0–180°.
    pub fn servo_signal(&mut self, now: Seconds, high: bool) {
        match self.signal {
            Some((was, _)) if was == high => return,
            Some((true, rise)) => {
                let us = (now - rise) * 1e6;
                if (400.0..=2600.0).contains(&us) {
                    self.swing(now);
                    self.goal = Some(((us - 500.0) / 2000.0 * 180.0).clamp(0.0, 180.0));
                }
            }
            _ => {}
        }
        self.signal = Some((high, now));
    }

    /// The arm moves on: look again soon.
    pub fn moving(&self) -> bool {
        self.servo_on && self.goal.is_some_and(|g| (g - self.arm).abs() > 0.01)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_capacitor_charges_over_a_resistor() {
        // 3.3 V over 1 kΩ into 100 nF: τ = 0.1 ms.
        let mut c = Capacitor::new(0.0, parse_farads("100n").unwrap());
        c.set_network(0.0, 3.3e-3, -1e-3);
        let half = c.next_change(1.65).unwrap();
        assert!((half - 1e-4 * 2f64.ln()).abs() < 1e-9);
        c.advance(1e-4);
        assert!((c.volts - 3.3 * (1.0 - (-1f64).exp())).abs() < 1e-9);
        assert!(c.next_change(1.65).is_none());
        assert_eq!(parse_farads("4.7 µF"), Some(4.7 * 1e-6));
        assert_eq!(parse_farads("x"), None);
    }

    #[test]
    fn a_ball_crosses_the_gates_and_its_echo_turns_backwards() {
        let mut g = SpeedGun::new(0.0, 1);
        g.powered = true;
        g.ball = 40.0;
        g.angle = 10f64.to_radians();
        g.launch(0.0);
        let first = g.next_change().unwrap();
        // 0.3 m at 40 m/s after the 20 ms, less the ball's radius.
        assert!((first - 0.02 - 0.3 / 40.0).abs() < 0.8e-3, "{first}");
        g.advance(first);
        assert_eq!((0..16).filter(|&k| g.output(k).is_some()).count(), 1);
        // The phase of I + jQ falls 160.9 times per second and m/s.
        let phase = |g: &SpeedGun| {
            let [i, q] = g.volts(3.3);
            (q - 1.65).atan2(i - 1.65) / TAU
        };
        let mut turns = 0.0;
        let mut last = phase(&g);
        for k in 1..=2000 {
            g.advance(first + k as f64 * 10e-6);
            let p = phase(&g);
            let d = p - last;
            turns += d - d.round();
            last = p;
        }
        let hz = turns / 0.02;
        assert!((hz + 160.9 * 40.0).abs() < 100.0, "{hz}");
        g.advance(1.0);
        assert!(!g.flying());
        assert!(g.next_change().is_none());
    }

    #[test]
    fn the_belt_carries_parts_past_the_sensors_and_the_arm() {
        let mut b = Belt {
            sensors: true,
            servo_on: true,
            ..Default::default()
        };
        b.lay(30.0);
        b.lay(30.0);
        assert_eq!(b.items.len(), 1, "one on the other");
        let turn = |mm: f64| mm / BELT_PER_TURN;
        b.follow(1.0, turn(51.0));
        assert_eq!(b.output(0), Some(false));
        b.follow(2.0, turn(81.0));
        assert_eq!(b.output(0), None);
        b.lay(30.0);
        // 70° is a pulse of 1278 µs; the arm needs 117 ms.
        b.servo_signal(3.0, true);
        b.servo_signal(3.001278, false);
        b.follow(3.05, turn(255.0));
        assert_eq!(b.pushed, 0);
        b.follow(3.2, turn(256.0));
        assert_eq!((b.pushed, b.items.len()), (1, 1));
        b.servo_signal(3.3, true);
        b.servo_signal(3.3005, false);
        b.follow(3.5, turn(300.0));
        b.follow(9.0, turn(600.0));
        assert_eq!((b.pushed, b.passed), (1, 1));
    }
}
