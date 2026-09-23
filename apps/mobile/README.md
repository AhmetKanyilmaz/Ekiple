# Employee Mobile Application

Expo React Native application for employee shift and attendance workflows.

Run commands from the repository root:

```bash
pnpm dev:mobile
pnpm --filter @workforce/mobile android
pnpm --filter @workforce/mobile typecheck
```

The application includes QR check-in/out, sequential breaks, server-restored
attendance state, upcoming shifts, attendance history, correction/absence
requests, in-app notifications, password changes, and sign-out. Failed or
offline requests are never shown as successful.

Android Emulator reaches the host with `10.0.2.2`; a physical device must use
the host computer's LAN IP. iOS native builds require macOS or EAS Build.
