import { useSyncExternalStore } from "react";

const query = "(max-width: 760px), (max-height: 480px) and (pointer: coarse)";
const media = typeof matchMedia === "undefined" ? null : matchMedia(query);

/** A phone's screen: one of circuit, code and console at a time. */
export const useNarrow = (): boolean =>
  useSyncExternalStore(
    (f) => {
      media?.addEventListener("change", f);
      return () => media?.removeEventListener("change", f);
    },
    () => media?.matches ?? false,
  );
