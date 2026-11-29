import { Platform } from 'react-native';
import type { LlamaContext, RNLlamaOAICompatibleMessage, TokenData } from 'llama.rn';

import { LocalModelSpec } from '@/constants/models';
import { computeInferenceProfile } from '@/services/deviceProfile';

export interface GenerationResult {
  text: string;
  tokensPredicted: number;
  tokensPerSecond: number;
}

class LocalLLMService {
  private context: LlamaContext | null = null;
  private loadedModelId: string | null = null;
  private activeNPredict = 512;

  getLoadedModelId(): string | null {
    return this.loadedModelId;
  }

  async loadModel(
    model: LocalModelSpec,
    modelUri: string,
    totalRamBytes: number | null,
    onProgress?: (progress: number) => void
  ): Promise<void> {
    if (Platform.OS === 'web') {
      throw new Error('On-device LLM inference requires an Android or iOS Dev Client build.');
    }

    if (this.loadedModelId === model.id && this.context) {
      return;
    }

    await this.unloadModel();

    const profile = computeInferenceProfile(totalRamBytes);
    this.activeNPredict = profile.nPredict;

    const { initLlama } = await import('llama.rn');
    const context = await initLlama(
      {
        model: modelUri,
        use_mlock: false,
        use_mmap: true,
        n_ctx: profile.nCtx,
        n_threads: profile.nThreads,
        n_gpu_layers: Platform.OS === 'ios' ? 99 : 0,
      },
      onProgress
    );

    this.context = context;
    this.loadedModelId = model.id;
  }

  async unloadModel(): Promise<void> {
    if (this.context) {
      try {
        await this.context.release();
      } finally {
        this.context = null;
        this.loadedModelId = null;
      }
    }
  }

  async generateReply(
    messages: RNLlamaOAICompatibleMessage[],
    onToken: (accumulatedText: string) => void,
    temperature = 0.7
  ): Promise<GenerationResult> {
    if (!this.context) {
      throw new Error('No local model is loaded. Download and load a model first.');
    }

    let streamed = '';
    const result = await this.context.completion(
      {
        messages,
        n_predict: this.activeNPredict,
        temperature,
        top_p: 0.9,
        stop: ['</s>', '<|im_end|>', '<|eot_id|>'],
      },
      (data: TokenData) => {
        if (typeof data.accumulated_text === 'string') {
          streamed = data.accumulated_text;
        } else if (data.token) {
          streamed += data.token;
        }
        onToken(streamed);
      }
    );

    const finalText = (result.content || result.text || streamed).trim();
    const tps = result.timings?.predicted_per_second ?? 0;

    return {
      text: finalText,
      tokensPredicted: result.tokens_predicted ?? 0,
      tokensPerSecond: Number(tps.toFixed(1)),
    };
  }

  async stopGeneration(): Promise<void> {
    if (this.context) {
      await this.context.stopCompletion();
    }
  }
}

export const llmService = new LocalLLMService();
