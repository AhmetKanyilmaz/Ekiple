import { getDemoPolicy } from "@/lib/demo/policy";

export const dynamic = "force-dynamic";

export async function GET() {
  const policy = getDemoPolicy();
  const hour = 60 * 60 * 1_000;
  return Response.json(
    {
      ...policy,
      resetsAt: policy.enabled
        ? new Date((Math.floor(Date.now() / hour) + 1) * hour).toISOString()
        : null,
    },
    { headers: { "cache-control": "no-store", pragma: "no-cache" } },
  );
}
