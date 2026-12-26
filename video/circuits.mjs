// Circuits that several scripts build again: the actions only, the script says why.

/** GP15 – 330 Ω – LED – GND, where chapters 4 and 6 have it. */
export const led = {
  parts: async (v) => {
    await v.add("LED 5mm", "led");
    await v.plug("led", "A", "a31");
    await v.add("저항", "r");
    await v.plug("r", "1", "b31");
    await v.set("ohms", "330");
  },
  ground: async (v) => {
    await v.wire("j61", "bn59");
    await v.wire("e30", "bn29");
  },
  signal: async (v) => {
    await v.color("#fb8c00");
    await v.wire("a35", "a44", [[0, -5], [9, -5]]);
  },
};

/** GP17 – button – GND. */
export const button = {
  parts: async (v) => {
    await v.add("택트 스위치", "sw");
    await v.plug("sw", "1a", "e10");
  },
  // Straight: a corner on a hole would end the wire there.
  ground: (v) => v.wire("d10", "bn7"),
  signal: async (v) => {
    await v.color("#1e88e5");
    await v.wire("j13", "j45", [[0, 1], [32, 1]]);
  },
};
