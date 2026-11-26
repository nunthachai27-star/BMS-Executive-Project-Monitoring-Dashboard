import { HEALTH_LABEL, type Health } from "@/lib/rules";

const CLS: Record<Health, string> = {
  DONE: "pill-green",
  ON_TRACK: "pill-green",
  AT_RISK: "pill-amber",
  BLOCKED: "pill-red",
  NOT_STARTED: "pill-grey",
  EXCLUDED: "pill-grey",
};

export function HealthPill({ health }: { health: Health }) {
  return <span className={`pill ${CLS[health]}`}>{HEALTH_LABEL[health]}</span>;
}
