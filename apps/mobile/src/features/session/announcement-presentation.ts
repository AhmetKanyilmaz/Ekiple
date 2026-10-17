import type { Announcement } from "@workforce/contracts";

export function announcementStatusLabel(announcement: Announcement) {
  if (announcement.status === "WITHDRAWN") return "Geri çekildi";
  if (announcement.status === "EXPIRED") return "Süresi doldu";
  return "Yayında";
}

export function announcementAccessibilityLabel(announcement: Announcement) {
  return `${announcement.title}, ${announcement.readAt ? "okundu" : "okunmadı"}, ${announcementStatusLabel(announcement).toLocaleLowerCase("tr-TR")}`;
}

export function announcementBodyText(body: string) {
  return body;
}
