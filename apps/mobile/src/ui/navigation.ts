export type TabId =
  | "home"
  | "shifts"
  | "history"
  | "requests"
  | "notifications"
  | "announcements"
  | "profile";

export const mobileTabs = [
  { id: "home", label: "Devam", icon: "scan-line" },
  { id: "shifts", label: "Vardiya", icon: "calendar-days" },
  { id: "history", label: "Geçmiş", icon: "history" },
  { id: "requests", label: "Talep", icon: "clipboard-pen-line" },
  { id: "profile", label: "Profilim", icon: "user-round" },
] as const satisfies readonly {
  id: TabId;
  label: string;
  icon: string;
}[];

export function getTabAccessibilityState(active: TabId, candidate: TabId) {
  return { selected: active === candidate };
}

export function isPrimaryMobileTab(candidate: TabId) {
  return mobileTabs.some((tab) => tab.id === candidate);
}

export function getHeaderActionAccessibilityState(
  active: TabId,
  target: "notifications" | "profile",
) {
  return { selected: active === target };
}
