import { describe, expect, it } from "vitest";

import type { OperationItem } from "@/lib/operations/items";

import {
  buildOperationBranchOptions,
  normalizeOperationFilters,
  selectVisibleOperationItems,
} from "./operations-view";

const items: OperationItem[] = [
  {
    id: "PENDING_LEAVE:2",
    category: "PENDING_LEAVE",
    severity: "info",
    employeeId: "employee-2",
    employeeName: "Zeynep Demir",
    branchId: "branch-2",
    branchName: "Ataşehir Şube",
    occurredAt: "2026-12-03T09:00:00.000Z",
    title: "İzin talebi",
    detail: "Yıllık izin inceleme bekliyor.",
    href: "/dashboard/leaves",
  },
  {
    id: "NO_SHOW:1",
    category: "NO_SHOW",
    severity: "critical",
    employeeId: "employee-1",
    employeeName: "Ayşe Yılmaz",
    branchId: "branch-1",
    branchName: "Merkez Şube",
    occurredAt: "2026-12-03T07:00:00.000Z",
    title: "Giriş bekleniyor",
    detail: "Planlanan vardiya başlangıcı geçti.",
    href: "/dashboard/schedule",
  },
];

describe("operations view model", () => {
  it("builds unique branch options sorted by their Turkish labels", () => {
    expect(buildOperationBranchOptions([...items, items[0]])).toEqual([
      { value: "branch-2", label: "Ataşehir Şube" },
      { value: "branch-1", label: "Merkez Şube" },
    ]);
  });

  it("normalizes unknown query state back to ALL without accepting unavailable branches", () => {
    expect(
      normalizeOperationFilters(
        {
          category: "PAYROLL",
          severity: "urgent",
          branchId: "branch-outside-scope",
        },
        items,
      ),
    ).toEqual({ category: "ALL", severity: "ALL", branchId: "ALL" });
  });

  it("keeps valid filters and returns a sorted filtered queue", () => {
    const filters = normalizeOperationFilters(
      { category: "PENDING_LEAVE", severity: "info", branchId: "branch-2" },
      items,
    );

    expect(filters).toEqual({
      category: "PENDING_LEAVE",
      severity: "info",
      branchId: "branch-2",
    });
    expect(
      selectVisibleOperationItems(items, filters).map((item) => item.id),
    ).toEqual(["PENDING_LEAVE:2"]);
    expect(
      selectVisibleOperationItems(items, {
        category: "MISSING_CHECKOUT",
        severity: "ALL",
        branchId: "ALL",
      }),
    ).toEqual([]);
  });
});
