# Security Policy

## Local-First Privacy & Credential Storage

Infinity LLM is built as a **privacy-first, offline-capable mobile AI workspace**:

- **Hardware-Backed API Key Vault (`src/services/secureSecrets.ts`):** Cloud and custom provider API keys are stored using `expo-secure-store` (Android Keystore / iOS Keychain) under per-provider keys (`infinity_api_key_<provider>`) and stripped from SQLite/state snapshots (`stripApiKeyFromConfig()`).
- **Biometric App Lock (`src/services/biometricLock.ts`):** Optional OS-enforced Face/Fingerprint/Passcode lock via `expo-local-authentication` protects local workspaces and keys; biometric templates never leave the device enclave.
- **Offline GGUF Execution (`src/services/llmService.ts` + `llama.rn`):** Local GGUF chat, `SmolVLM 500M` multimodal Vision (`mmproj`), and `All-MiniLM-L6-v2` RAG embeddings execute directly on-device via `llama.cpp` C++ JSI with zero network calls.
- **Zero Telemetry:** No third-party analytics SDKs, ad trackers, or remote crash-reporting servers are bundled.
- **One-Tap Data Wipe:** Users can delete all local SQLite chats, workspaces, indexed document chunks, memories, and Keystore API keys at once from **Settings → Privacy & Data**.
- **Android Build Hardening (`plugins/`):** `withReleaseHardening.js` preserves JNI/WebView reflection targets under R8/ProGuard release minification, while `withLanNetworkSecurity.js` permits local LAN HTTP endpoints (e.g., Ollama `:11434`, LM Studio `:1234`) while keeping public cloud traffic over HTTPS.

## Reporting a Vulnerability

If you find a security or privacy issue in Infinity LLM:

1. **Do not** publish exploit details or credentials in a public GitHub issue.
2. Report privately via GitHub Security Advisories (`Security` → `Advisories` → `New draft security advisory` on `hashirsajid58200p/infinity-llm`).
3. Include affected files/screens, Android/iOS build details, and reproduction steps so the issue can be investigated and patched quickly.
