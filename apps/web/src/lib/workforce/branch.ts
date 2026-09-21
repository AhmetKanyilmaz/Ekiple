import type { Branch, Database } from "@workforce/contracts";

type BranchRow = Pick<
  Database["public"]["Tables"]["branches"]["Row"],
  | "id"
  | "name"
  | "address"
  | "description"
  | "working_hours"
  | "is_active"
  | "deactivated_at"
  | "created_at"
  | "updated_at"
>;

export const branchSelect =
  "id, name, address, description, working_hours, is_active, deactivated_at, created_at, updated_at";

export function toBranch(row: BranchRow): Branch {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    description: row.description,
    workingHours: row.working_hours as Record<string, unknown>,
    isActive: row.is_active,
    deactivatedAt: row.deactivated_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
