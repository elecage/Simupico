// Which exercises this browser has seen solved.
const KEY = "simupico.lessons";

export function doneLessons(): Set<string> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string") : []);
  } catch {
    // Storage is blocked: nothing is remembered.
    return new Set();
  }
}

export function markDone(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...doneLessons().add(id)]));
  } catch {
    // As above.
  }
}
