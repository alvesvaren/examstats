import { PERIOD_CREDITS, UNSCHEDULED, type Lane, type PlannerRound } from "@/domain/planner";
import type { Messages } from "@/lib/i18n/en";

/** A lane's name: its study period, or the name of the courses without one. */
export const laneLabel = (lane: Lane, t: Messages) => (lane === UNSCHEDULED ? t.planner.notScheduled : t.periods([lane]));

/** What a lane of the year holds. */
export interface LaneFill {
  /** Rounds in the lane that every student takes. */
  fixed: readonly PlannerRound[];
  picked: readonly PlannerRound[];
  /** Credits of the study period's plan. Null for the courses without a study period, whose credits are not known yet. */
  credits: number | null;
}

/** How full a lane is, such as "7.5 of 15 credits", and by how much when it is overfull. */
export function laneFill({ fixed, picked, credits }: LaneFill, t: Messages) {
  if (credits === null) return { text: t.courses(fixed.length + picked.length), overfull: false };
  const overfull = credits > PERIOD_CREDITS;
  const pace = overfull ? ` (${t.format.percent(credits / PERIOD_CREDITS)})` : "";
  return { text: `${t.of(t.format.number(credits), t.credits(PERIOD_CREDITS))}${pace}`, overfull };
}
