# AnyClaw architecture notes for Hermes integration

Source repository: https://github.com/OpenClawAndroid/openclaw-android-assistant
Hermes repository: https://github.com/NousResearch/hermes-agent
Reference report: /home/ubuntu/upload/anyclaw_technical_report.md

AnyClaw's Android path is the standalone `android/` module. The APK extracts a Termux bootstrap into a private prefix, installs Node.js/OpenClaw/Codex through `CodexServerManager`, starts the local Express/Vue server on port 18923, and loads the Vue UI in a WebView. The frontend currently centers on Codex JSON-RPC at `/codex-api/*`; OpenClaw is started as a companion gateway/control UI rather than being a separate frontend agent registry.

Key files to inspect before patching:
- `android/app/src/main/java/com/codex/mobile/MainActivity.kt`
- `android/app/src/main/java/com/codex/mobile/CodexServerManager.kt`
- `android/app/src/main/java/com/codex/mobile/BootstrapInstaller.kt`
- `android/app/src/main/java/com/codex/mobile/CodexForegroundService.kt`
- `openclaw-android/src/server/httpServer.ts`
- `openclaw-android/src/server/codexAppServerBridge.ts`
- `openclaw-android/src/App.vue`
- `openclaw-android/src/composables/useDesktopState.ts`
- `android/scripts/build-server-bundle.sh`
- `android/scripts/download-bootstrap.sh`

Existing communication is HTTP localhost plus JSON-RPC lines to a child process. Hermes should be added as an optional local Python process and route, without replacing the Codex bridge. The safest first implementation is an additive Hermes HTTP API namespace and an agent selector in the existing Vue shell, preserving all existing `/codex-api/*` behavior.
