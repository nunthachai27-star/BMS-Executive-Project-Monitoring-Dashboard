import type { PhaseResult } from "@/lib/progress-format/phases";

const r1 = (n: number) => Math.round(n * 10) / 10;

export function MilestoneStepper({ phases }: { phases: PhaseResult[] }) {
  const currentIdx = phases.findIndex((p) => p.computed < 100);
  return (
    <ol className="stepper">
      {phases.map((p, i) => {
        const state = p.computed >= 100 ? "done" : i === currentIdx ? "current" : "later";
        return (
          <li key={p.name} data-state={state} className={`step step-${state}`}>
            <span className="step-dot" aria-hidden>{state === "done" ? "✓" : i + 1}</span>
            <span className="step-name">{p.name}</span>
            <strong className="step-pct">{r1(p.computed)}%</strong>
            {p.selfAssessed && <span className="pill pill-grey step-tag">ประเมินเอง</span>}
          </li>
        );
      })}
    </ol>
  );
}
