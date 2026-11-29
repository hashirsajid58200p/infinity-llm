import { Platform } from 'react-native';
import type { LlamaContext } from 'llama.rn';

class LocalEmbeddingService {
  private context: LlamaContext | null = null;
  private loadedUri: string | null = null;

  async embedText(text: string, modelUri: string | null): Promise<number[] | null> {
    if (Platform.OS === 'web' || !modelUri) {
      return null;
    }

    if (!this.context || this.loadedUri !== modelUri) {
      await this.release();
      const { initLlama } = await import('llama.rn');
      this.context = await initLlama({
        model: modelUri,
        embedding: true,
        n_ctx: 512,
        n_threads: 2,
        use_mmap: true,
        use_mlock: false,
      });
      this.loadedUri = modelUri;
    }

    const res = await this.context.embedding(text);
    return res.embedding;
  }

  async release(): Promise<void> {
    if (this.context) {
      try {
        await this.context.release();
      } finally {
        this.context = null;
        this.loadedUri = null;
      }
    }
  }
}

export const embeddingService = new LocalEmbeddingService();
