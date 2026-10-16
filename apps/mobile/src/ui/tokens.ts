export const colors = {
  ink: "#142544",
  brand: "#175cdb",
  accent: "#145dcc",
  cyan: "#08b9d5",
  brandSoft: "#eaf2ff",
  canvas: "#f4f7fc",
  surface: "#ffffff",
  line: "#dce5f2",
  muted: "#64748b",
  warning: "#c47420",
  danger: "#b54747",
  successSoft: "#e8f4f0",
  success: "#176647",
  // Backward-compatible aliases for screens migrating to the Ekiple palette.
  spruce: "#175cdb",
  signal: "#145dcc",
  warningSoft: "#fff4e5",
  dangerSoft: "#fef2f2",
} as const;

export const fonts = {
  regular: "IBMPlexSans_400Regular",
  medium: "IBMPlexSans_500Medium",
  semibold: "IBMPlexSans_600SemiBold",
  bold: "IBMPlexSans_700Bold",
} as const;

export const radius = { control: 10, surface: 14, hero: 20 } as const;
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;
