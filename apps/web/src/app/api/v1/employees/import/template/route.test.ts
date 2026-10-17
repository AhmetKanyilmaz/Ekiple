import { describe, expect, it } from "vitest";

import { GET } from "./route";

describe("employee import template route", () => {
  it("returns an Excel-compatible UTF-8 BOM CSV download", async () => {
    const response = await GET();
    const bytes = new Uint8Array(await response.arrayBuffer());

    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe(
      "employee_number,full_name,email,job_title,branch_name,assignment_type,assignment_start_date\r\n",
    );
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toContain(
      'attachment; filename="ekiple-calisan-sablonu.csv"',
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
