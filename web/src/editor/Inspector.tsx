// What is selected on the board: a part's settings, a wire's colour.
import type { Dispatch, SetStateAction } from "react";
import { t } from "../i18n";
import { PART_BY_KIND } from "../parts";
import { WIRE_COLORS } from "./edits";
import type { Project } from "./model";
import { PROP_LABEL, propApplies, PropField } from "./PropField";

interface Props<P extends Project> {
  project: P;
  setProject: Dispatch<SetStateAction<P>>;
  selected: string | null;
  onDelete: () => void;
}

export function Inspector<P extends Project>({ project, setProject, selected, onDelete }: Props<P>) {
  const part = project.parts.find((p) => p.id === selected);
  const wire = project.wires.find((w) => w.id === selected);
  const def = part && PART_BY_KIND[part.kind];
  if (part && def) {
    const set = (k: string, value: string | number) =>
      setProject((p) => ({ ...p, parts: p.parts.map((q) => (q.id === part.id ? { ...q, props: { ...q.props, [k]: value } } : q)) }));
    return (
      <>
        <p><b>{part.id}</b> · {def.name}</p>
        {Object.entries(part.props).map(([k, v]) => {
          if (!propApplies(k, part.props)) return null;
          const options = def.propOptions?.[k];
          const range = def.ranges?.[k];
          // A number with neither: where something on the drawing was dragged to.
          if (!range && !options && !PROP_LABEL[k] && typeof v === "number") return null;
          if (!range) return <PropField key={k} name={k} value={v} props={part.props} options={options} onChange={(x) => set(k, x)} />;
          const num = Number(v);
          const toSlider = (x: number) => (range.log ? Math.log10(Math.max(range.min, x)) : x);
          return (
            <label key={k} className="prop">
              {range.label}: {range.unit ? `${num} ${range.unit}` : `${Math.round(num * 100)}%`}
              <input
                type="range"
                aria-label={range.label}
                min={toSlider(range.min)}
                max={toSlider(range.max)}
                step={range.log ? 0.01 : range.step}
                value={toSlider(num)}
                onChange={(e) => set(k, range.log ? Math.round(10 ** Number(e.target.value)) : Number(e.target.value))}
              />
            </label>
          );
        })}
        <button onClick={onDelete}>{t("삭제")}</button>
        {def.description && <p className="hint">{def.description}</p>}
      </>
    );
  }
  if (wire) {
    const change = (v: Partial<typeof wire>) => setProject((p) => ({ ...p, wires: p.wires.map((w) => (w.id === wire.id ? { ...w, ...v } : w)) }));
    return (
      <>
        <p><b>{t("점퍼선")}</b> {wire.a.part}.{wire.a.pin} — {wire.b.part}.{wire.b.pin}</p>
        <div className="swatches">
          {WIRE_COLORS.map((c) => (
            <button key={c} className={c === wire.color ? "swatch on" : "swatch"} style={{ background: c }} aria-label={t("점퍼선 색 {color}", { color: c })} onClick={() => change({ color: c })} />
          ))}
        </div>
        {(wire.points?.length ?? 0) > 0 && <button onClick={() => change({ points: [] })}>{t("꺾는 점 모두 지우기")}</button>}
        <button onClick={onDelete}>{t("삭제")}</button>
      </>
    );
  }
  return null;
}
