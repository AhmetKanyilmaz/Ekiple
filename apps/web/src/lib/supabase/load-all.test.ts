import { describe, expect, it, vi } from "vitest";

import { loadAllPages } from "./load-all";

describe("loadAllPages", () => {
  it("loads every page instead of silently truncating a work queue", async () => {
    const rows = Array.from({ length: 205 }, (_, id) => ({ id }));
    const fetchPage = vi.fn(async (from: number, to: number) => ({
      data: rows.slice(from, to + 1),
      error: null,
    }));

    await expect(loadAllPages(fetchPage, 100)).resolves.toEqual({
      data: rows,
      error: null,
    });
    expect(fetchPage.mock.calls).toEqual([
      [0, 99],
      [100, 199],
      [200, 299],
    ]);
  });

  it("returns the first database error without fetching another page", async () => {
    const error = { message: "boom" };
    const fetchPage = vi.fn(async () => ({ data: null, error }));

    await expect(loadAllPages(fetchPage, 100)).resolves.toEqual({
      data: [],
      error,
    });
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
