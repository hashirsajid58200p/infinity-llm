# Infinity LLM — Google Play Store Launch & Compliance Pack

## 1. Package & Versioning Check
- **App Name:** Infinity LLM
- **Application ID (`android.package`):** `com.portfolio.localllmapp` *(Confirm permanent reverse-domain package ID before first Play Console upload — Android package ID cannot be changed after the first AAB upload.)*
- **Version:** `1.0.0` (`versionCode: 1`)
- **SDK Targets:** `minSdkVersion 24`, `compileSdkVersion 37`, `targetSdkVersion 36`
- **Release Optimization:** `R8` (`enableMinifyInReleaseBuilds: true`) + `shrinkResources: true` + `withReleaseHardening` JNI keep rules

---

## 2. Play Store Listing Copy

- **Title (<= 30 chars):** `Infinity LLM` (12 chars)
- **Short Description (<= 80 chars):** `Private offline GGUF, hybrid RAG, Vision & multi-provider AI chat workspace.` (75 chars)
- **Category:** Productivity
- **Content Rating:** Everyone / Teen (Generative AI companion)

### Full Description (Draft)
```
Infinity LLM is a private, offline-capable AI workspace built for mobile. Run open-weight GGUF & Vision models directly on your phone with zero internet, point to Ollama/LM Studio on your local Wi-Fi, or bring your own API keys across 13+ leading cloud providers.

KEY CAPABILITIES
• Offline GGUF & Vision Engine: Run SmolLM2, Llama 3.2, Qwen 2.5, SmolVLM Vision (mmproj), or any Hugging Face GGUF locally via llama.cpp with automatic RAM-tier context sizing.
• Hybrid Document RAG: Index local PDF, DOCX, XLSX, PPTX, TXT, Markdown, notes, and web pages with hybrid BM25 + MiniLM vector retrieval, pinned sources, Query/Chat strict grounding mode, and inline citations.
• Smart Auto-Router & Cannonball Compression: Automatically summarizes older turns so small local context windows stay coherent, tracks live token budgets, and auto-routes image prompts when offline models lack vision projectors.
• 13+ Providers & Hardware Keystore Security: OpenAI, Anthropic, Gemini, Groq, OpenRouter, DeepSeek, Mistral, xAI, Together, Fireworks, Perplexity, Ollama LAN, and custom endpoints — keys stored in Android Keystore, optional Biometric App Lock.
• Power Workflows: System prompt variables ({date}, {workspace.name}, custom vars), custom /slash presets, thread forking, SSE reasoning trace accordion, truncation continuation, voice dictation, TTS read-aloud, Android Share & Select-Text integration, and Markdown/PDF/HTML/JSON export.
```

---

## 3. Google Play Data Safety & AI Policy Answers

- **Data Collection:** App developer collects **No data** on first-party servers (zero analytics, zero telemetry, zero ads).
- **User-Initiated Third-Party Transmission:** Prompts/images are sent **only** when the user enables a cloud API provider (BYOK) or Hugging Face model download, under user control.
- **Security Practices:**
  - Data in transit to public cloud APIs enforces HTTPS (`normalizeOpenAiBaseUrl`).
  - Hardware-backed API key encryption (`expo-secure-store` / Android Keystore).
  - User-initiated in-app deletion (**Delete all local data** in `Providers & models`).
- **Google Play Generative AI Policy Checklist:**
  - [x] In-app AI safety disclosure below composer (`"Infinity LLM can make mistakes. Flag outputs anytime..."`) and inside `Providers & models`.
  - [x] In-app offensive/inaccurate output reporting (**Flag / Report output** on every assistant reply saved locally for audit).
  - [x] Export/edit controls and prompt guardrails (strict Query RAG refusal fallback).

---

## 4. Permissions & Store Assets Checklist
- **Permissions declared in manifest:** `INTERNET`, `RECORD_AUDIO` (voice dictation), `CAMERA` (optional Vision photo capture via `expo-image-picker`), `USE_BIOMETRIC` / `USE_FINGERPRINT` (optional App Lock).
- **App Icon:** `assets/images/icon.png` (`1024 x 1024` RGB PNG) + adaptive foreground/background/monochrome icons.
- **Screenshots Needed for Play Console (Min 2 phone screenshots):** Capture Home, Workspaces Drawer, Chat Thread w/ RAG Citations, and Providers & Models on `1080x2460` device (captured in Stage 6 & Stage 9).
- **Feature Graphic:** Create `1024 x 500` PNG banner in Obsidian Silver matching the app UI before Console submission.
