import { PITCH, type PartDef, type PinDef } from "./types";
import { t } from "../i18n";

const TOP = ["a", "b", "c", "d", "e"];
const BOTTOM = ["f", "g", "h", "i", "j"];
const H = 20;

const ROW_Y: Record<string, number> = {};
TOP.forEach((r, i) => (ROW_Y[r] = 4 + i));
BOTTOM.forEach((r, i) => (ROW_Y[r] = 11 + i));

/** Rail rows in grid steps. The 830-hole board has them as the textbook draws it: − outside on top, inside below. */
interface Size {
  kind: string;
  name: string;
  cols: number;
  rails: Record<"tp" | "tn" | "bp" | "bn", number>;
}

function breadboard({ kind, name, cols: COLS, rails: RAIL_Y }: Size): PartDef {
  const W = COLS + 3;
  const pins: PinDef[] = [];
  const buses: string[][] = [];
  for (let c = 1; c <= COLS; c++) {
    const x = c + 1;
    for (const r of [...TOP, ...BOTTOM]) pins.push({ id: `${r}${c}`, x, y: ROW_Y[r], label: `${r}${c}` });
    buses.push(TOP.map((r) => `${r}${c}`), BOTTOM.map((r) => `${r}${c}`));
  }
  for (const [rail, y] of Object.entries(RAIL_Y)) {
    const ids: string[] = [];
    for (let c = 1; c <= COLS - (COLS > 30 ? 4 : 0); c++) {
      if (c % 6 === 0) continue; // gap between groups of five, like real rails
      const id = `${rail}${c}`;
      ids.push(id);
      pins.push({ id, x: c + 1, y, label: rail.endsWith("p") ? "+" : "−" });
    }
    buses.push(ids);
  }
  /** The coloured line beside a rail: on the side away from the other rail. */
  const lineY = (y: number, other: number) => (y + (y < other ? -0.6 : 0.6)) * PITCH;
  return {
    kind,
    name,
    category: "basic",
    w: W,
    h: H + 1,
    pins,
    buses,
    render: () => (
      <g>
        <rect width={W * PITCH} height={(H + 1) * PITCH} rx={4} className="breadboard" />
        <rect x={PITCH} y={9.2 * PITCH} width={(W - 2) * PITCH} height={0.6 * PITCH} className="bb-channel" />
        {([["tp", "tn"], ["tn", "tp"], ["bp", "bn"], ["bn", "bp"]] as const).map(([rail, other]) => (
          <line
            key={rail} x1={PITCH} x2={(W - 1) * PITCH}
            y1={lineY(RAIL_Y[rail], RAIL_Y[other])} y2={lineY(RAIL_Y[rail], RAIL_Y[other])}
            className={rail.endsWith("p") ? "rail-pos" : "rail-neg"}
          />
        ))}
        {pins.map((p) => (
          <rect key={p.id} x={p.x * PITCH - 2.5} y={p.y * PITCH - 2.5} width={5} height={5} className="hole" />
        ))}
        {/* Column numbers above row a and below row j */}
        {Array.from({ length: COLS }, (_, i) => i + 1).map((c) => (
          <g key={c} className="bb-label">
            <text x={(c + 1) * PITCH} y={3 * PITCH} textAnchor="middle" dominantBaseline="central">{c}</text>
            <text x={(c + 1) * PITCH} y={16.4 * PITCH} textAnchor="middle" dominantBaseline="central">{c}</text>
          </g>
        ))}
        {/* Row letters on both sides */}
        {Object.entries(ROW_Y).map(([r, y]) => (
          <g key={r} className="bb-label">
            <text x={0.8 * PITCH} y={y * PITCH} textAnchor="middle" dominantBaseline="central">{r}</text>
            <text x={(W - 0.8) * PITCH} y={y * PITCH} textAnchor="middle" dominantBaseline="central">{r}</text>
          </g>
        ))}
        {/* Rail polarity */}
        {Object.entries(RAIL_Y).map(([rail, y]) => {
          const pos = rail.endsWith("p");
          return (
            <g key={rail} className="bb-rail" fill={pos ? "#d33" : "#36c"}>
              <text x={0.8 * PITCH} y={y * PITCH} textAnchor="middle" dominantBaseline="central">{pos ? "+" : "−"}</text>
              <text x={(W - 0.8) * PITCH} y={y * PITCH} textAnchor="middle" dominantBaseline="central">{pos ? "+" : "−"}</text>
            </g>
          );
        })}
      </g>
    ),
  };
}

export const breadboardHalf = breadboard({
  kind: "breadboard-half",
  name: t("브레드보드 (하프)"),
  cols: 30,
  rails: { tp: 1, tn: 2, bp: H - 2, bn: H - 1 },
});

export const breadboardFull = breadboard({
  kind: "breadboard-full",
  name: t("브레드보드 (830홀)"),
  cols: 63,
  rails: { tn: 1, tp: 2, bn: H - 2, bp: H - 1 },
});
