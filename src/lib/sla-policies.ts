import { database } from "./database.ts";

export type SlaPolicyKey = "onboarding_start" | "learner_reply" | "lms_access";
export type SlaPolicy = { key: SlaPolicyKey; label: string; targetMinutes: number; escalationMinutes: number; active: boolean };

export const defaultSlaPolicies: SlaPolicy[] = [
  { key: "onboarding_start", label: "Start onboarding", targetMinutes: 240, escalationMinutes: 480, active: true },
  { key: "learner_reply", label: "Respond to learner", targetMinutes: 120, escalationMinutes: 240, active: true },
  { key: "lms_access", label: "Grant TrainerCentral access", targetMinutes: 240, escalationMinutes: 480, active: true },
];

/** Falls back safely to the approved defaults until the Neon migration has been run. */
export async function listSlaPolicies(): Promise<SlaPolicy[]> {
  const sql = database();
  if (!sql) return defaultSlaPolicies;
  try {
    const rows = await sql`SELECT policy_key, label, target_minutes, escalation_minutes, active FROM sla_policies ORDER BY policy_key`;
    if (!rows.length) return defaultSlaPolicies;
    return rows.map((row) => ({ key: String(row.policy_key) as SlaPolicyKey, label: String(row.label), targetMinutes: Number(row.target_minutes), escalationMinutes: Number(row.escalation_minutes), active: Boolean(row.active) }));
  } catch { return defaultSlaPolicies; }
}

export function isSlaDue(since: string, policy: SlaPolicy, now = Date.now()) {
  return policy.active && now - new Date(since).getTime() >= policy.targetMinutes * 60_000;
}

export function isSlaEscalated(since: string, policy: SlaPolicy, now = Date.now()) {
  return policy.active && now - new Date(since).getTime() >= policy.escalationMinutes * 60_000;
}

export async function updateSlaPolicy(input: SlaPolicy) {
  if (!defaultSlaPolicies.some((policy) => policy.key === input.key)) throw new Error("Unknown SLA policy.");
  if (!Number.isInteger(input.targetMinutes) || input.targetMinutes < 15 || input.targetMinutes > 10080) throw new Error("SLA target must be between 15 minutes and 7 days.");
  if (!Number.isInteger(input.escalationMinutes) || input.escalationMinutes < input.targetMinutes || input.escalationMinutes > 20160) throw new Error("Escalation must be after the target and within 14 days.");
  const sql = database();
  if (!sql) throw new Error("SLA policy changes require the Neon database.");
  await sql`INSERT INTO sla_policies (policy_key, label, target_minutes, escalation_minutes, active, updated_at) VALUES (${input.key}, ${input.label}, ${input.targetMinutes}, ${input.escalationMinutes}, ${input.active}, now()) ON CONFLICT (policy_key) DO UPDATE SET label = EXCLUDED.label, target_minutes = EXCLUDED.target_minutes, escalation_minutes = EXCLUDED.escalation_minutes, active = EXCLUDED.active, updated_at = now()`;
}
