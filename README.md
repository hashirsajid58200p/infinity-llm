# Infinity LLM — Offline On-Device Local LLM & RAG Mobile App

A zero-infrastructure (**$0 server / $0 API cost**) local-first AI mobile application inspired by **AnythingLLM**, built with a minimalist **Infinity Black & Brushed Silver** UI using **React Bits**, **Animate UI**, and **Expo SDK 58 (`"use dom"` + `llama.rn`)**.

---

## Architecture

```mermaid
flowchart TB
    subgraph Native["Native Layer (React Native + C++ JSI — $0 Offline)"]
        LLAMA["llama.rn (llama.cpp C++ JSI)<br/>GGUF Chat + MiniLM Embeddings"]
        SQL["expo-sqlite<br/>Workspaces, Threads, Docs, Chunks, Memories"]
        FS["expo-file-system<br/>Resumable Hugging Face GGUF Downloads + SHA-256"]
        LAN["remoteProvider.ts<br/>Optional LAN Ollama / LM Studio SSE"]
    end

    subgraph Bridge["Typed Async Bridge (40ms throttled stream)"]
        CTX["AppContext + Device RAM Guardrails"]
    end

    subgraph DOM["Single Expo 'use dom' WebView Shell"]
        RB["React Bits (WebGL2 + Micro)<br/>Grainient, LiquidChrome, Beams, BlurText,<br/>PromptBar, ThoughtLine, LatticeLoader, SpecularButton, SpotlightCard"]
        AUI["Animate UI (Motion + Radix)<br/>ShimmeringText, CodeBlock, CopyButton, AutoHeight, Sheet, Dialog"]
    end

    Native <--> Bridge
    Bridge <--> DOM
```

---

## Core Features

1. **Infinity LLM 3-Screen Experience**
   - **Home Canvas:** Monochrome `Grainient` WebGL aura, `BlurText` hero, `SpotlightCard` quick prompts, and floating `PromptBar`.
   - **Orb Focus Mode:** Circular-masked `LiquidChrome` silver sphere, `ShimmeringText` status, and dual-tone live transcript.
   - **Chat Thread:** Frosted silver user bubbles, matte-black assistant cards, collapsible `<think>` reasoning via `ThoughtLine`, syntax-highlighted `CodeBlock` + `CopyButton`, and live `tok/s` speed telemetry.
2. **Hardware-Aware GGUF Model Hub (`$0` Hugging Face)**
   - Curated models: `SmolLM2 360M`, `Llama 3.2 1B`, `SmolLM2 1.7B`, `Qwen 2.5 1.5B`, plus `All-MiniLM-L6-v2` (25 MB) for RAG embeddings.
   - Custom `.gguf` HTTPS URL import, resumable Pause/Resume downloads, SHA-256 verification, and RAM-based `n_ctx` / OOM guardrails.
3. **AnythingLLM-Style Workspaces & 100% Offline RAG**
   - Isolated Workspaces with per-workspace documents and threads.
   - Local document ingestion (`.txt`, `.md`, `.csv`, `.json`, uncompressed `.pdf`) using overlapping chunks + dense vector cosine search (or automatic lexical fallback).
   - Collapsible **Sources (N)** citations inside assistant replies.
4. **Persistent Memories, Slash Commands & Export**
   - Global + Workspace memories injected cleanly into system prompts.
   - Slash commands: `/new`, `/clear`, `/remember <fact>`, `/summarize`, `/rag on|off`, `/export`, `/stats`, `/models`, `/orb`.
   - One-tap Markdown export via native share sheet.
5. **Hybrid LAN Mode (Optional `$0`)**
   - Switch seamlessly between **Phone (Offline GGUF)** and **LAN (Home PC Ollama `:11434` / LM Studio `:1234`)** while keeping local SQLite history and offline phone RAG active.

---

## Verification & Local Commands

```bash
npm install
npm run tsc          # TypeScript strict check
npm test             # Jest unit suite (7 suites, 22 tests)
npm run prebuild:android
npm run android:debug
```
