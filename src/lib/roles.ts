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
