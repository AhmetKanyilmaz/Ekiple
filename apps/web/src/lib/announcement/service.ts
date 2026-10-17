import type {
  Announcement,
  CreateAnnouncementInput,
  Database,
  MembershipRole,
} from "@workforce/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiProblem } from "../api/problem";

type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  target_type: "ORGANIZATION" | "BRANCHES";
  published_at: string;
  expires_at: string | null;
  withdrawn_at: string | null;
  withdrawal_reason: string | null;
  announcement_branches: { branch_id: string }[];
  announcement_recipients: { read_at: string | null }[];
};

type ManagedAnnouncementRow = Omit<
  AnnouncementRow,
  "announcement_branches" | "announcement_recipients"
> & {
  branch_ids: string[];
  recipient_count: number;
  read_count: number;
};

const announcementSelection = `
  id,
  title,
  body,
  target_type,
  published_at,
  expires_at,
  withdrawn_at,
  withdrawal_reason,
  announcement_branches(branch_id),
  announcement_recipients(read_at)
`;

export function assertAnnouncementPublisher(
  role: MembershipRole,
  input: CreateAnnouncementInput,
) {
  if (
    role === "EMPLOYEE" ||
    (role === "MANAGER" && input.targetType !== "BRANCHES")
  ) {
    throw new ApiProblem("FORBIDDEN", 403);
  }
}

export function mapAnnouncementRow(
  row: AnnouncementRow,
  now = new Date(),
): Announcement {
  const status = row.withdrawn_at
    ? "WITHDRAWN"
    : row.expires_at && new Date(row.expires_at).getTime() <= now.getTime()
      ? "EXPIRED"
      : "CURRENT";
  const recipients = row.announcement_recipients ?? [];

  return {
    id: row.id,
    title: row.title,
    body: row.body,
    targetType: row.target_type,
    branchIds: (row.announcement_branches ?? []).map(
      (target) => target.branch_id,
    ),
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
    withdrawnAt: row.withdrawn_at,
    withdrawalReason: row.withdrawal_reason,
    status,
    readAt: recipients[0]?.read_at ?? null,
  };
}

export function mapManagedAnnouncementRow(
  row: ManagedAnnouncementRow,
  now = new Date(),
): Announcement {
  const status = row.withdrawn_at
    ? "WITHDRAWN"
    : row.expires_at && new Date(row.expires_at).getTime() <= now.getTime()
      ? "EXPIRED"
      : "CURRENT";

  return {
    id: row.id,
    title: row.title,
    body: row.body,
    targetType: row.target_type,
    branchIds: row.branch_ids ?? [],
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
    withdrawnAt: row.withdrawn_at,
    withdrawalReason: row.withdrawal_reason,
    status,
    recipientCount: Number(row.recipient_count),
    readCount: Number(row.read_count),
  };
}

export function projectEmployeeAnnouncementFeed(
  rows: AnnouncementRow[],
  history: boolean,
  now = new Date(),
) {
  return rows
    .map((row) => mapAnnouncementRow(row, now))
    .filter((announcement) => history || announcement.status === "CURRENT")
    .sort((left, right) => {
      const unreadDifference =
        Number(left.readAt !== null) - Number(right.readAt !== null);
      if (unreadDifference !== 0) return unreadDifference;
      return Date.parse(right.publishedAt) - Date.parse(left.publishedAt);
    });
}

export function mapAnnouncementError(error: {
  code?: string;
  message?: string;
}) {
  if (error.code === "42501") return new ApiProblem("FORBIDDEN", 403);
  if (error.code === "P0002") return new ApiProblem("NOT_FOUND", 404);
  if (error.code === "P0003") return new ApiProblem("RATE_LIMITED", 429);
  if (error.code === "22023") return new ApiProblem("INVALID_REQUEST", 400);
  if (error.code === "23514" || error.code === "23505") {
    return new ApiProblem("CONFLICT", 409);
  }
  return new ApiProblem("INTERNAL_ERROR", 500);
}

export async function publishAnnouncement(
  supabase: SupabaseClient<Database>,
  input: CreateAnnouncementInput,
) {
  const { data, error } = await supabase.rpc("publish_announcement", {
    p_title: input.title,
    p_body: input.body,
    p_target_type: input.targetType,
    p_branch_ids: input.branchIds,
    p_expires_at: input.expiresAt ?? null,
  });
  if (error) throw mapAnnouncementError(error);
  return data;
}

export async function withdrawAnnouncement(
  supabase: SupabaseClient<Database>,
  announcementId: string,
  reason: string,
) {
  const { error } = await supabase.rpc("withdraw_announcement", {
    p_announcement_id: announcementId,
    p_reason: reason,
  });
  if (error) throw mapAnnouncementError(error);
}

export async function markAnnouncementRead(
  supabase: SupabaseClient<Database>,
  announcementId: string,
) {
  const { data, error } = await supabase.rpc("mark_announcement_read", {
    p_announcement_id: announcementId,
  });
  if (error) throw mapAnnouncementError(error);
  return data;
}

export async function listAnnouncements(
  supabase: SupabaseClient<Database>,
  role: MembershipRole,
  options: { history?: boolean } = {},
) {
  if (role === "OWNER" || role === "MANAGER") {
    const { data, error } = await supabase.rpc("list_managed_announcements", {
      p_announcement_id: null,
    });
    if (error) throw mapAnnouncementError(error);
    return (data as ManagedAnnouncementRow[]).map((row) =>
      mapManagedAnnouncementRow(row),
    );
  }

  const { data, error } = await supabase
    .from("announcements")
    .select(announcementSelection)
    .order("published_at", { ascending: false });
  if (error) throw mapAnnouncementError(error);

  const rows = data as unknown as AnnouncementRow[];
  return projectEmployeeAnnouncementFeed(rows, options.history ?? false);
}

export async function getAnnouncement(
  supabase: SupabaseClient<Database>,
  announcementId: string,
  role: MembershipRole,
) {
  if (role === "OWNER" || role === "MANAGER") {
    const { data, error } = await supabase.rpc("list_managed_announcements", {
      p_announcement_id: announcementId,
    });
    if (error) throw mapAnnouncementError(error);
    const row = (data as ManagedAnnouncementRow[])[0];
    if (!row) throw new ApiProblem("NOT_FOUND", 404);
    return mapManagedAnnouncementRow(row);
  }

  const { data, error } = await supabase
    .from("announcements")
    .select(announcementSelection)
    .eq("id", announcementId)
    .maybeSingle();
  if (error) throw mapAnnouncementError(error);
  if (!data) throw new ApiProblem("NOT_FOUND", 404);

  return mapAnnouncementRow(data as unknown as AnnouncementRow);
}
