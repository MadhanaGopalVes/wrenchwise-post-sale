export const roles = ["sales_manager", "sales_associate", "ops_manager", "ops_associate", "sales", "operations", "admin", "management"] as const;

export type Role = (typeof roles)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && roles.includes(value as Role);
}

export function labelForRole(role: Role): string {
  const labels: Record<Role, string> = {
    admin: "Administrator", sales_manager: "Sales Manager", sales_associate: "Sales Associate",
    ops_manager: "Operations Manager", ops_associate: "Operations Associate",
    sales: "Sales (legacy)", operations: "Operations (legacy)", management: "Management",
  };
  return labels[role];
}

export function canSubmitSales(role: Role) {
  return ["admin", "sales_manager", "sales_associate", "sales"].includes(role);
}

export function canAccessOperations(role: Role) {
  return ["admin", "ops_manager", "ops_associate", "operations"].includes(role);
}

export function canManageBatches(role: Role) {
  return ["admin", "ops_manager", "operations"].includes(role);
}

/** Analytics contains learner, collection and team performance data, so it is limited to leadership. */
export function canAccessAnalytics(role: Role) {
  return ["admin", "ops_manager", "management"].includes(role);
}

/** Operations Managers administer their own delivery team; only Admin administers the whole organisation. */
export function canManageOperationsTeam(role: Role) {
  return ["admin", "ops_manager"].includes(role);
}

export function canManageOperationsMember(actor: { role: Role; email: string }, member: { role: Role; managerEmail?: string; active: boolean }) {
  if (actor.role === "admin") return member.role !== "admin";
  return actor.role === "ops_manager" && member.active && member.role === "ops_associate" && member.managerEmail?.toLowerCase() === actor.email.toLowerCase();
}

export function canEditOperationsTicket(role: Role, email: string, owner?: string) {
  return canManageBatches(role) || (role === "ops_associate" && email.toLowerCase() === owner?.toLowerCase());
}

export function canAccessCollections(role: Role) {
  return ["admin", "ops_manager", "ops_associate", "operations", "sales_manager", "management"].includes(role);
}
