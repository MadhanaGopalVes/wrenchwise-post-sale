import type { JourneySnapshot, JourneyStageIndex } from "./journey-playground";

export type JourneyNarration = {
  heading: string;
  caption: string;
  speech: string;
};

const guidedNarration: Record<JourneyStageIndex, JourneyNarration> = {
  0: { heading: "Sales handover", caption: "Sales records the agreed course, payment plan, and learner contact details before Operations begins work.", speech: "Welcome to the guided WrenchWise journey. Sales records the agreed course, payment plan, and learner contact details here. This gives Operations one accountable handover to review." },
  1: { heading: "Onboarding queue", caption: "The learner waits safely in the Operations queue until the first onboarding call is recorded.", speech: "The learner is now waiting in the onboarding queue. An Operations teammate makes the first call and records what happened. Nothing moves forward only because someone opened the record." },
  2: { heading: "Operations call", caption: "The guide checks the handover, records the outcome, and schedules a follow-up when necessary.", speech: "This is the Operations call. Confirm the learner handover, record the call outcome, and set a follow-up when another attempt is needed. A completed call with all required checks creates the permanent learner ticket." },
  3: { heading: "Learner ticket", caption: "The complete handover becomes one permanent operational record for the learner.", speech: "The handover is complete. The permanent learner ticket is now active and becomes the single place for Operations activity. It keeps onboarding, learning access, collections, and communication connected." },
  4: { heading: "Training access", caption: "Operations confirms the learner's batch and learning access without changing the commercial agreement.", speech: "Next comes training access. Operations confirms the batch and makes sure the learner can access their learning experience. The commercial agreement remains separate from this delivery step." },
  5: { heading: "EMI collections", caption: "The agreed payment schedule remains fixed while only verified receipts are recorded in the payment ledger.", speech: "This is EMI collections. The agreed monthly schedule stays fixed while verified receipts are recorded in the learner ledger. If a payment is short or extra, the portal shows the difference without silently changing the agreement." },
  6: { heading: "Journey complete", caption: "No immediate operational action is due; the permanent learner record remains available for future support.", speech: "The learner has no current operational action due. The ticket remains available for future support, delivery, communication, or collection activity. That completes this guided example." },
};

export function narrationForJourney(snapshot: JourneySnapshot, guided: boolean): JourneyNarration {
  const base = guidedNarration[snapshot.stage];
  if (guided) return base;
  if (!snapshot.attention) return { ...base, speech: `${base.speech} ${snapshot.nextAction}` };
  return {
    heading: snapshot.attention,
    caption: `${snapshot.attention}. ${snapshot.nextAction}`,
    speech: `Attention needed: ${snapshot.attention}. ${snapshot.nextAction}`,
  };
}
