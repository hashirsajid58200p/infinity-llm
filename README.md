# Infinity LLM — Offline On-Device AI & Local RAG Mobile App

> A privacy-first, mobile-native AI workspace inspired by **AnythingLLM**, built with a pure-black **Infinity (`#050507`) & Brushed Silver** aesthetic using **Expo SDK 58 (`"use dom"` + `llama.rn`)**, **SQLite**, **Tailwind CSS v4**, **React Bits**, and **Animate UI**.

[![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61dafb?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev/)
[![llama.rn](https://img.shields.io/badge/Inference-llama.cpp%20GGUF-111827?style=flat-square)](https://github.com/mybigday/llama.rn)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](./LICENSE)

---

## Mobile Showcase (Captured Live on Android)

| Home Canvas (`#050507`) | Live Offline Inference (`SmolVLM 500M Vision`) | Model Picker & Auto-Router | LiquidChrome Orb Focus Mode |
| :---: | :---: | :---: | :---: |
| ![Home Canvas](docs/screenshots/home-canvas.png) | ![Offline GGUF Chat](docs/screenshots/chat-thread.png) | ![Model Picker Popover](docs/screenshots/model-picker.png) | ![Orb Focus View](docs/screenshots/orb-focus.png) |

| Unified Settings & Thinking Depth | Offline GGUF & Vision Model Hub | 13 Cloud & Local LAN Providers | Workspace & RAG Tuning |
| :---: | :---: | :---: | :---: |
| ![Settings Main](docs/screenshots/settings-main.png) | ![Offline Models Hub](docs/screenshots/offline-models.png) | ![Providers & API Keys](docs/screenshots/providers-keys.png) | ![Workspace & Tuning](docs/screenshots/workspace-settings.png) |

---

## Architecture

```mermaid
flowchart TB
    subgraph Native["Native Layer (React Native + C++ JSI — Offline & Hybrid)"]
        LLAMA["llama.rn (llama.cpp C++ JSI)<br/>GGUF Chat + SmolVLM Vision mmproj + MiniLM Embeddings"]
        SQL["expo-sqlite<br/>Workspaces (Chat/Query), Threads, Docs, Chunks, Memories, Presets"]
        SEC["expo-secure-store + expo-local-authentication<br/>Hardware Keystore API Keys + Biometric App Lock"]
        FS["expo-file-system<br/>Resumable Hugging Face GGUF Downloads + SHA-256"]
        REMOTE["remoteProvider.ts + modelRouter.ts<br/>Smart Auto-Router + 13 Cloud/LAN Providers (OpenAI, Anthropic, Gemini, Groq, Ollama LAN...)"]
    end

    subgraph Bridge["Typed JSON Bridge (40ms throttled stream)"]
        CTX["AppContext + Device RAM Guardrails + Context Compressor"]
    end

    subgraph DOM["Single Expo 'use dom' WebView Shell"]
        UI["HomeCanvas, ChatThreadView, OrbFocusView, ModelHubView, HistorySheet"]
        RB["React Bits & Animate UI<br/>GradientASCII, LiquidChrome, BlurText, ShinyText, PromptBar, ThoughtLine, MarkdownBody"]
    end

    Native <--> Bridge
    Bridge <--> DOM
```

### Repository Structure

```
infinity-llm/
├── src/
│   ├── app/                        # Expo Router entry (_layout.tsx, index.tsx)
│   ├── constants/                  # Curated GGUF MODEL_CATALOG & system prompts
│   ├── context/                    # AppContext bridging native llama.rn / SQLite <-> DOM shell
│   ├── db/                         # expo-sqlite schema, workspaces, threads, RAG chunks & memories
│   ├── dom/
│   │   ├── bridge/                 # Typed NativeToDomState & DomActions contracts
│   │   ├── components/             # PromptBar, ModelPickerPopover, MarkdownBody, ThoughtLine, LiquidChrome, GradientASCII, BlurText
│   │   ├── overlays/               # HistorySheet & ConfirmDialog
│   │   └── screens/                # HomeCanvas, ChatThreadView, OrbFocusView, OnboardingView, ModelHubView
│   │       └── settings/           # ProvidersAndModelsPages, KnowledgeSettingsPage, WorkspaceSettingsPage, MemorySettingsPage
│   ├── services/
│   │   ├── rag/                    # Offline parser (PDF/DOCX/XLSX/PPTX/CSV/MD), splitter, MiniLM embeddings & vector search
│   │   ├── biometricLock.ts        # Face/Fingerprint/Passcode app lock (expo-local-authentication)
│   │   ├── contextCompressor.ts    # Token budget estimation & Cannonball history compression
│   │   ├── hfSearch.ts             # Hugging Face GGUF repository & quantization search
│   │   ├── llmService.ts           # llama.rn GGUF & Vision mmproj inference engine
│   │   ├── modelRouter.ts          # Smart Auto-Router (vision/coding/reasoning intent classification)
│   │   ├── remoteProvider.ts       # 13 Cloud & LAN endpoints (OpenAI, Anthropic, Gemini, Groq, Ollama, Custom...)
│   │   ├── secureSecrets.ts        # Hardware Keystore/Keychain BYOK secret storage
│   │   ├── slashCommands.ts        # Built-in slash commands & custom slash presets
│   │   └── speechService.ts        # Voice dictation (STT) & assistant read-aloud (TTS)
│   └── __tests__/                  # 13 Jest test suites (49 tests)
├── plugins/                        # Expo config plugins (LAN network security, Android Share Target, ProGuard hardening)
├── docs/                           # Screenshots, Play Store listing & Privacy Policy
├── LICENSE                         # MIT License
└── SECURITY.md                     # Local-first security & vulnerability reporting
```

---

## Core Features

1. **Obsidian & Brushed-Silver Mobile Workspace (`src/dom/`)**
   - **Home Canvas:** `GradientASCII` ambient canvas, `BlurText` hero, workspace indicator, quick prompt presets, and floating `PromptBar` with inline model/RAG/voice/orb controls.
   - **Chat Thread:** User edit & resend, message delete/bookmark/fork, assistant TTS read-aloud, collapsible `<think>` reasoning via `ThoughtLine`, copyable `<pre><code>` blocks, latency + `tok/s` metrics, and collapsible **Sources (N)** citations.
   - **Orb Focus Mode:** Circular-masked `LiquidChrome` ambient view for distraction-free voice and prompt sessions.
   - **Modular Settings Hub (`src/dom/screens/settings/`):** Dedicated sub-pages for `Providers & API Keys`, `Offline Models`, `Knowledge Library`, `Workspace & Prompt Tuning`, `Memory & Slash Commands`, and `Privacy & Data`.
2. **On-Device GGUF Engine, Vision & Hardware Guardrails (`llama.rn`)**
   - Curated models in `MODEL_CATALOG` (`SmolLM2 360M`, `Llama 3.2 1B`, `SmolLM2 1.7B`, `Qwen 2.5 1.5B`, `SmolVLM 500M Vision` + `mmproj`, and `All-MiniLM-L6-v2` 25 MB embedder) with RAM fit badges, pause/resume downloads, and SHA-256 verification.
   - Built-in **Hugging Face GGUF repo search** (`hfSearch.ts`) with quantization file picker and direct `.gguf` URL import.
3. **Smart Auto-Router & 14 Inference Options (`modelRouter.ts` + `remoteProvider.ts`)**
   - Switch seamlessly between **On-Device (Offline GGUF)** and **13 Cloud / LAN providers**: OpenAI, Anthropic, Google Gemini, Groq, OpenRouter, DeepSeek, Mistral AI, xAI (Grok), Together AI, Fireworks AI, Perplexity, Ollama LAN, and Custom OpenAI-compatible endpoints.
   - Optional **Smart Auto-Router** classifies query intent (`vision`, `coding`, `reasoning`, `general`) to pick the best available local or configured remote model.
4. **AnythingLLM-Style Workspaces & Offline Local RAG (`src/services/rag/`)**
   - **Chat vs Strict Doc Query Mode:** Toggle between conversational RAG and strict document-grounded answers with minimum similarity thresholds.
   - **Multi-Source Offline Ingestion:** Local `.pdf` (incl. FlateDecode), `.docx`, `.xlsx`, `.pptx`, `.txt`, `.md`, `.csv`, `.json`, **Web URL scraping**, **Quick Notes**, and **Android Share Target** (`plugins/withAndroidShareTarget.js`).
   - **Image Vision Chat:** Attach photos or camera shots for offline `SmolVLM 500M` or cloud/LAN Vision models.
   - **Tuning & Context Budget:** Per-workspace System Instructions, Creativity (`Temperature`), `Knowledge Chunks` (top-K), `Memory Window`, `Min Relevance`, and `contextCompressor.ts` prompt-budget management.
5. **Security, Memory, Slash Commands & Dual Export**
   - Hardware-backed **API key storage** (`expo-secure-store`), optional **Biometric App Lock** (`expo-local-authentication`), and one-tap **Delete all local data**.
   - Built-in slash commands (`/new`, `/clear`, `/reset`, `/remember`, `/summarize`, `/rag`, `/export`, `/stats`, `/models`, `/orb`) plus custom slash presets (`/eli5`, `/bullets`, `/fix-code`).
   - Native share export as **Markdown (`.md`)** or **JSON (`.json`)**.

---

## Quick Start & Verification

### Prerequisites
- **Node.js** `>= 20` & **npm**
- **Android Studio / SDK** (for local native `llama.rn` builds)

### Commands
```bash
npm install
npm run typecheck         # TypeScript strict check (tsc --noEmit)
npm run lint              # Expo ESLint check
npm test                  # Jest unit suites (13 suites, 49 tests)
npm run prebuild:android  # Generate native android/ project with config plugins
npm run android:debug     # Build debug APK via Gradle
```

For privacy details, see [`docs/PRIVACY_POLICY.md`](docs/PRIVACY_POLICY.md) and [`SECURITY.md`](SECURITY.md).

---

## License

Released under the [MIT License](./LICENSE) © 2026 Hashir Sajid.
