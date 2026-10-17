import { EMPLOYEE_IMPORT_HEADERS } from "@/lib/workforce/employee-import-csv";

export const dynamic = "force-dynamic";

export async function GET() {
  const csv = `\uFEFF${EMPLOYEE_IMPORT_HEADERS.join(",")}\r\n`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition":
        'attachment; filename="ekiple-calisan-sablonu.csv"',
      "cache-control": "private, no-store",
    },
  });
}
