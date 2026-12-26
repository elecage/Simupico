//! What a receiver makes of a byte sent at another baud rate.

/// Framing error, as in the RP2350's UARTDR register.
pub const FRAMING: u16 = 1 << 8;

/// Sample a frame (start, eight data bits, stop) sent at `tx` baud with a
/// receiver at `rx` baud. `None`: no start bit was seen.
pub fn resample(byte: u8, tx: u32, rx: u32) -> Option<u16> {
    if tx == 0 || rx == 0 {
        return None;
    }
    let line = |bit_times: f64| match bit_times as usize {
        0 => false,
        n @ 1..=8 => byte >> (n - 1) & 1 != 0,
        _ => true,
    };
    let ratio = f64::from(tx) / f64::from(rx);
    // The middle of the start bit has to be low still.
    if line(0.5 * ratio) {
        return None;
    }
    let data = (0..8).fold(0u16, |acc, i| {
        acc | u16::from(line((1.5 + f64::from(i)) * ratio)) << i
    });
    let stop = line(9.5 * ratio);
    Some(if stop { data } else { data | FRAMING })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_same_rate_passes_every_byte() {
        for b in 0..=255 {
            assert_eq!(resample(b, 9600, 9600), Some(b.into()));
            assert_eq!(resample(b, 9600, 9700), Some(b.into()), "1 % off is fine");
        }
    }

    #[test]
    fn twice_the_rate_garbles() {
        assert_ne!(resample(b'A', 9600, 19200), Some(b'A'.into()));
        assert_ne!(resample(b'A', 19200, 9600), Some(b'A'.into()));
    }
}
