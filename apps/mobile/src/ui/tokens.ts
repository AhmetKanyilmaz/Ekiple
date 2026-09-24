export const colors = {
  ink: "#172321",
  spruce: "#123f38",
  signal: "#087a70",
  canvas: "#f3f6f5",
  surface: "#ffffff",
  line: "#d7e0dd",
  muted: "#64748b",
  warning: "#c47420",
  danger: "#b42318",
  successSoft: "#e8f4f0",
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
