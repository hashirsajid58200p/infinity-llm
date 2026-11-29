# Infinity LLM — Offline On-Device AI & Local RAG Mobile App

A privacy-first, mobile-native AI workspace inspired by **AnythingLLM**, built with a pure-black **Infinity (`#050507`) & Brushed Silver** aesthetic using **Expo SDK 58 (`"use dom"` + `llama.rn`)**, **SQLite**, **Tailwind CSS v4**, **React Bits**, and **Animate UI**.

---

## Architecture

```mermaid
flowchart TB
    subgraph Native["Native Layer (React Native + C++ JSI — Offline & Hybrid)"]
        LLAMA["llama.rn (llama.cpp C++ JSI)<br/>GGUF Chat + MiniLM Embeddings"]
        SQL["expo-sqlite<br/>Workspaces (Chat/Query), Threads, Docs, Chunks, Memories"]
        FS["expo-file-system<br/>Resumable Hugging Face GGUF Downloads + SHA-256"]
        REMOTE["remoteProvider.ts<br/>9 Providers: Ollama/LM Studio LAN, OpenAI, Anthropic, Gemini, Groq, OpenRouter, DeepSeek, Custom"]
    end

    subgraph Bridge["Typed JSON Bridge (40ms throttled stream)"]
        CTX["AppContext + Device RAM Guardrails"]
    end

    subgraph DOM["Single Expo 'use dom' WebView Shell"]
        RB["React Bits (WebGL2 + Motion)<br/>GradientASCII, Grainient, LiquidChrome, Beams,<br/>BlurText, PromptBar, ThoughtLine, LatticeLoader, SpotlightCard"]
        AUI["Animate UI + Lightweight Markdown<br/>ShimmeringText, CopyButton, AutoHeight, Sheet, Dialog, XSS-safe MarkdownBody"]
    end

    Native <--> Bridge
    Bridge <--> DOM
```

---

## Core Features

1. **Multi-Screen Obsidian & Platinum UI**
   - **Onboarding Flow:** 3-step setup supporting on-device GGUF, cloud APIs, or home LAN servers.
   - **Home Canvas:** Monochrome `GradientASCII` ambient canvas, `BlurText` hero, quick prompt presets, and floating `PromptBar` with inline model/doc/slash pickers.
   - **Chat Thread:** User edit & resend, message delete, assistant TTS read-aloud, collapsible `<think>` reasoning via `ThoughtLine`, `<pre><code>` copyable blocks, latency + `tok/s` metrics, and collapsible **Sources (N)** citations.
   - **Orb Focus Mode:** Circular-masked `LiquidChrome` / `Beams` ambient view for distraction-free voice/prompt sessions.
   - **Providers & Model Hub:** Unified switching between on-device GGUF models and 9 remote/LAN providers.
2. **Hugging Face GGUF Search & Hardware Guardrails**
   - Built-in **Hugging Face GGUF repo search** + file picker (`Q4_K_M`, `Q8_0`, etc.) and direct `.gguf` URL import.
   - Curated models (`SmolLM2 360M`, `Llama 3.2 1B`, `SmolLM2 1.7B`, `Qwen 2.5 1.5B`, `All-MiniLM-L6-v2` 25 MB embedder) with RAM fit badges, pause/resume downloads, and SHA-256 checks.
3. **AnythingLLM-Style Workspaces & On-Device RAG**
   - **Chat vs Query Mode:** Switch between open chat with RAG context (`Chat`) and strict document-grounded answers with threshold enforcement (`Query`).
   - **Multi-Source Ingestion:** Local files (`.pdf` incl. FlateDecode, `.docx`, `.xlsx`, `.pptx`, `.txt`, `.md`, `.csv`, `.json`), **Web URL scraping**, and **Quick Notes**.
   - **Image Vision Chat:** Attach images directly in `PromptBar` with thumbnail previews for Vision cloud/LAN providers (OpenAI, Gemini, Claude, OpenRouter, Ollama LLaVA).
   - **Doc Pinning & Chunk Preview:** Toggle individual documents on/off in RAG context and inspect indexed chunks directly in the drawer.
   - **Tuning Controls:** Per-workspace System Prompt, `Temperature`, `RAG top-K`, `Min similarity`, and `History turns` sliders.
4. **Persistent Memory, Thread Search, Slash Commands & Dual Export**
   - Global & workspace memories injected into prompts.
   - Live thread search in `HistorySheet`.
   - Slash commands: `/new`, `/clear`, `/remember <fact>`, `/summarize`, `/rag on|off`, `/export [json]`, `/stats`, `/models`, `/orb`.
   - Native share export as **Markdown (`.md`)** or **JSON (`.json`)**.

---

## Verification & Local Commands

```bash
npm install
npm run tsc          # TypeScript strict check
npm test             # Jest unit suite (8 suites, 29 tests)
npm run prebuild:android
npm run android:debug
```
