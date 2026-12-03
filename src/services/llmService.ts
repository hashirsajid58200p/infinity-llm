import { Platform } from 'react-native';
import type { LlamaContext, RNLlamaOAICompatibleMessage, TokenData } from 'llama.rn';

import { LocalModelSpec } from '@/constants/models';
import { computeInferenceProfile } from '@/services/deviceProfile';
import type { ReasoningEffort } from '@/services/remoteProvider';

export interface GenerationResult {
  text: string;
  thinking?: string;
  tokensPredicted: number;
  tokensPerSecond: number;
  isTruncated?: boolean;
}

class LocalLLMService {
  private context: LlamaContext | null = null;
  private loadedModelId: string | null = null;
  private activeNPredict = 512;
  private multimodalReady = false;

  getLoadedModelId(): string | null {
    return this.loadedModelId;
  }

  isVisionLoaded(): boolean {
    return this.multimodalReady;
  }

  async loadModel(
    model: LocalModelSpec,
    modelUri: string,
    totalRamBytes: number | null,
    onProgress?: (progress: number) => void,
    mmprojUri?: string | null
  ): Promise<void> {
    if (Platform.OS === 'web') {
      throw new Error('On-device LLM inference requires an Android or iOS Dev Client build.');
    }

    if (this.loadedModelId === model.id && this.context) {
      if (mmprojUri && !this.multimodalReady) {
        await this.attachMultimodal(mmprojUri);
      }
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
    this.multimodalReady = false;

    if (mmprojUri) {
      await this.attachMultimodal(mmprojUri);
    }
  }

  private async attachMultimodal(mmprojUri: string): Promise<void> {
    if (!this.context) return;
    try {
      const ok = await this.context.initMultimodal({
        path: mmprojUri,
        use_gpu: Platform.OS === 'ios',
        image_min_tokens: 256,
        image_max_tokens: 512,
      });
      this.multimodalReady = Boolean(ok);
    } catch {
      this.multimodalReady = false;
    }
  }

  async unloadModel(): Promise<void> {
    if (this.context) {
      try {
        if (this.multimodalReady) {
          await this.context.releaseMultimodal().catch(() => {});
        }
        await this.context.release();
      } finally {
        this.context = null;
        this.loadedModelId = null;
        this.multimodalReady = false;
      }
    }
  }

  async generateReply(
    messages: RNLlamaOAICompatibleMessage[],
    onToken: (accumulatedText: string, accumulatedThinking?: string) => void,
    temperature = 0.7,
    options?: {
      reasoningEffort?: ReasoningEffort;
      mediaPaths?: string[];
    }
  ): Promise<GenerationResult> {
    if (!this.context) {
      throw new Error('No local model is loaded. Download and load a model first.');
    }

    let streamed = '';
    let streamedThinking = '';
    const reasoningEffort = options?.reasoningEffort ?? 'medium';
    const enableThinking = reasoningEffort !== 'off';
    const mediaPaths =
      this.multimodalReady && options?.mediaPaths && options.mediaPaths.length > 0
        ? options.mediaPaths
        : undefined;

    const result = await this.context.completion(
      {
        messages,
        n_predict: this.activeNPredict,
        temperature,
        top_p: 0.9,
        enable_thinking: enableThinking,
        reasoning_format: enableThinking ? 'auto' : 'none',
        media_paths: mediaPaths,
        stop: ['</s>', '<|im_end|>', '<|eot_id|>'],
      },
      (data: TokenData) => {
        // llama.rn emits cumulative parsed `content` / `reasoning_content` / `accumulated_text`
        // per token; only `data.token` is an incremental delta.
        if (typeof data.reasoning_content === 'string') {
          streamedThinking = data.reasoning_content;
        }
        if (typeof data.content === 'string') {
          streamed = data.content;
        } else if (typeof data.accumulated_text === 'string') {
          streamed = data.accumulated_text;
        } else if (data.token) {
          streamed += data.token;
        }
        onToken(streamed, streamedThinking || undefined);
      }
    );

    const finalText = (result.content || result.text || streamed).trim();
    const finalThinking = (result.reasoning_content || streamedThinking).trim() || undefined;
    const tps = result.timings?.predicted_per_second ?? 0;
    const isTruncated = Boolean(
      result.truncated ||
        (typeof result.stopped_limit === 'number' && result.stopped_limit > 0) ||
        result.context_full
    );

    return {
      text: finalText,
      thinking: finalThinking,
      tokensPredicted: result.tokens_predicted ?? 0,
      tokensPerSecond: Number(tps.toFixed(1)),
      isTruncated,
    };
  }

  async stopGeneration(): Promise<void> {
    if (this.context) {
      await this.context.stopCompletion();
    }
  }
}

export const llmService = new LocalLLMService();
