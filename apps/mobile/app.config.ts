const fallbackConfig = {
  name: "Ekiple",
  slug: "calisan-yonetimi",
  scheme: "calisan-yonetimi",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/ekiple.png",
  userInterfaceStyle: "light",
  ios: { supportsTablet: true },
  android: {
    package: "com.ekiple.app",
    icon: "./assets/ekiple.png",
    predictiveBackGestureEnabled: false,
  },
  web: { favicon: "./assets/ekiple.png" },
  plugins: [
    [
      "expo-camera",
      {
        cameraPermission:
          "Ekiple, kurulum bağlantısı ve iş yeri QR kodlarını taramak için kameraya erişir.",
      },
    ],
    "expo-font",
    "expo-notifications",
  ],
};

export default function configureExpo() {
  const releaseVersion = process.env.RELEASE_VERSION;
  const owner = process.env.EXPO_OWNER;
  const projectId = process.env.EXPO_PROJECT_ID;

  if (releaseVersion && !/^\d+\.\d+\.\d+$/.test(releaseVersion)) {
    throw new Error("RELEASE_VERSION must be a plain SemVer version (X.Y.Z).");
  }
  if (Boolean(owner) !== Boolean(projectId)) {
    throw new Error("EXPO_OWNER and EXPO_PROJECT_ID must be set together.");
  }
  if (
    projectId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      projectId,
    )
  ) {
    throw new Error("EXPO_PROJECT_ID must be a UUID.");
  }
  if (releaseVersion && (!owner || !projectId)) {
    throw new Error("Release builds require EXPO_OWNER and EXPO_PROJECT_ID.");
  }

  return {
    expo: {
      ...fallbackConfig,
      version: releaseVersion ?? fallbackConfig.version,
      ...(owner ? { owner } : {}),
      extra: projectId ? { eas: { projectId } } : {},
    },
  };
}
