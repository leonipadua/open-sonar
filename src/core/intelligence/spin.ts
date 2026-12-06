import type { HistoryEvent, Lead } from "../context/index.ts";

export const SPIN_ORDER = ["situation", "problem", "implication", "need-payoff"] as const;
export type SpinStageName = (typeof SPIN_ORDER)[number];

export type ResearchedEvent = Extract<HistoryEvent, { type: "researched" }>;

export type StageSuggestion = {
  stage: SpinStageName;
  reason: string;
  /** True when the same stage was sent 2+ times without a reply: try a different angle. */
  changeAngle: boolean;
  /** `researched` events after the last `sent` (all of them if nothing was sent), newest first. */
  lastFindings: ResearchedEvent[];
};

/**
 * Stage of a sent message: the `spin_stage` of the latest `drafted` event before it whose
 * message equals the sent message, else of the latest `drafted` before it.
 */
function stageOfSent(history: HistoryEvent[], sentIndex: number): SpinStageName | undefined {
  const sent = history[sentIndex];
  if (sent?.type !== "sent") return undefined;
  let fallback: SpinStageName | undefined;
  for (let i = sentIndex - 1; i >= 0; i--) {
    const event = history[i];
    if (event?.type !== "drafted") continue;
    if (event.message === sent.message) return event.spin_stage;
    fallback ??= event.spin_stage;
  }
  return fallback;
}

/**
 * Heuristic for the next SPIN stage, from the history (events in chronological order):
 * - no `sent` yet: the lead's own stage, or "situation";
 * - a `replied` after the last `sent`: advance one stage from the last sent message's stage
 *   (capped at "need-payoff");
 * - 2+ trailing `sent` at the same stage with no reply in between: stay on the stage and set
 *   `changeAngle`;
 * - otherwise: keep the stage of the last sent message.
 */
export function suggestStage(history: HistoryEvent[], lead: Lead): StageSuggestion {
  const sentIndexes: number[] = [];
  history.forEach((event, index) => {
    if (event.type === "sent") sentIndexes.push(index);
  });
  const lastSentIndex = sentIndexes[sentIndexes.length - 1];

  const lastFindings = history
    .slice(lastSentIndex === undefined ? 0 : lastSentIndex + 1)
    .filter((event): event is ResearchedEvent => event.type === "researched")
    .reverse();

  if (lastSentIndex === undefined) {
    const stage = lead.stage ?? "situation";
    return {
      stage,
      reason: "No message sent yet; starting at the lead's stage.",
      changeAngle: false,
      lastFindings,
    };
  }

  const lastStage = stageOfSent(history, lastSentIndex) ?? lead.stage ?? "situation";
  const repliedAfter = history.slice(lastSentIndex + 1).some((event) => event.type === "replied");
  if (repliedAfter) {
    const next = SPIN_ORDER[Math.min(SPIN_ORDER.indexOf(lastStage) + 1, SPIN_ORDER.length - 1)];
    return {
      stage: next ?? lastStage,
      reason: `The lead replied after the last message (stage ${lastStage}); advancing.`,
      changeAngle: false,
      lastFindings,
    };
  }

  let streak = 0;
  let previousIndex = history.length;
  for (let i = sentIndexes.length - 1; i >= 0; i--) {
    const index = sentIndexes[i] as number;
    const between = history.slice(index + 1, previousIndex);
    const repliedBetween = between.some((event) => event.type === "replied");
    if (repliedBetween || stageOfSent(history, index) !== lastStage) break;
    streak++;
    previousIndex = index;
  }
  if (streak >= 2) {
    return {
      stage: lastStage,
      reason: `${streak} messages sent at stage ${lastStage} with no reply; change the angle.`,
      changeAngle: true,
      lastFindings,
    };
  }
  return {
    stage: lastStage,
    reason: `Last message was at stage ${lastStage} and there is no reply yet; keeping it.`,
    changeAngle: false,
    lastFindings,
  };
}
