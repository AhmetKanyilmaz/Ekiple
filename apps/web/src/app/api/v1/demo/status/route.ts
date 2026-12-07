import { getDemoPolicy } from "@/lib/demo/policy";

export const dynamic = "force-dynamic";

export async function GET() {
  const policy = getDemoPolicy();
  return Response.json(
    {
      ...policy,
      resetsAt: null,
    },
    { headers: { "cache-control": "no-store", pragma: "no-cache" } },
  );
}
