# Infinity LLM Privacy Policy

**Last Updated:** November 30, 2026

Infinity LLM is designed as a **privacy-first, local-first AI workspace**. This policy explains what data stays on your device, when data leaves your device, and how you control it.

## 1. Data Stored Locally on Your Device

All personal workspace data is stored locally inside the application sandbox on your phone:
- **SQLite Database:** Workspaces, chat threads, messages, memories, prompt history/variables, custom slash presets, indexed document text chunks, and vector embeddings.
- **Hardware-Backed Keystore (`expo-secure-store`):** Any API keys you enter for cloud or custom providers are encrypted in Android Keystore / iOS Keychain and are never written in plaintext to SQLite.
- **Attachments & Models:** Resized chat image attachments and downloaded open-weight GGUF model files remain in private app storage.

Infinity LLM runs **zero analytics SDKs, zero advertising trackers, and zero crash telemetry servers**.

## 2. On-Device vs. External Network Requests

- **On-Device GGUF Mode:** Runs completely offline using `llama.cpp` (`llama.rn`). Zero prompt, document, or chat data leaves your device.
- **Model Catalog & Hugging Face Search:** When you browse or download public `.gguf` models, the app downloads model metadata and weights from `huggingface.co`.
- **Cloud & LAN Providers (BYOK):** When you configure OpenAI, Anthropic, Google Gemini, Groq, OpenRouter, DeepSeek, Mistral, xAI, Together, Fireworks, Perplexity, Ollama LAN, or a custom endpoint, your prompts, retrieved context excerpts, and attached images are transmitted directly to **only the endpoint you chose**, governed by that provider's privacy terms.
- **Web Page RAG Ingestion:** When you paste a URL to index into a workspace, the app fetches that page directly over HTTPS/HTTP and stores extracted text locally.

## 3. Permissions Used

- **Microphone (`RECORD_AUDIO`):** Used strictly on-demand when you tap the dictate button to transcribe voice prompts via Android/iOS speech recognition.
- **Camera / Photos:** Used strictly when you attach an image or take a photo for Vision chat. Android Photo Picker (`ACTION_PICK_IMAGES`) limits access only to the photo you select.
- **Biometrics (`USE_BIOMETRIC`):** Optional App Lock protecting local chats and credentials. Biometric templates never leave your OS hardware enclave.

## 4. Deleting Your Data

You can delete individual threads, documents, memories, or downloaded models anytime, or use **Providers & models -> Privacy & AI disclosure -> Delete all local data** to permanently wipe all chats, workspaces, documents, memories, reports, and Keystore API keys at once. Uninstalling the app removes all sandbox files.

## 5. Contact

For support or privacy inquiries, contact the developer listed on the Google Play Store app page.
