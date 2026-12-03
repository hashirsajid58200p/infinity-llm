export interface LocalModelSpec {
  id: string;
  name: string;
  family: string;
  quantization: string;
  sizeBytes: number;
  ramRequiredGb: number;
  license: string;
  description: string;
  filename: string;
  downloadUrl: string;
  role?: 'chat' | 'embedding' | 'vision';
  supportsVision?: boolean;
  mmprojFilename?: string;
  mmprojDownloadUrl?: string;
  mmprojSizeBytes?: number;
  sha256?: string;
  isCustom?: boolean;
}

/**
 * Curated open-weights GGUF models hosted on public Hugging Face repos ($0 bandwidth/hosting).
 */
export const MODEL_CATALOG: LocalModelSpec[] = [
  {
    id: 'smollm2-360m-q4',
    name: 'SmolLM2 360M Instruct',
    family: 'SmolLM2',
    quantization: 'Q4_K_M',
    sizeBytes: 271 * 1024 * 1024,
    ramRequiredGb: 1.5,
    license: 'Apache 2.0',
    description: 'Ultra-lightweight model for quick tests and budget devices.',
    filename: 'SmolLM2-360M-Instruct-Q4_K_M.gguf',
    downloadUrl:
      'https://huggingface.co/unsloth/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf',
  },
  {
    id: 'llama-3.2-1b-q4',
    name: 'Llama 3.2 1B Instruct',
    family: 'Llama 3.2',
    quantization: 'Q4_K_M',
    sizeBytes: 808 * 1024 * 1024,
    ramRequiredGb: 3,
    license: 'Llama 3.2',
    description: 'Fast general chat and summaries tuned for mobile CPUs.',
    filename: 'Llama-3.2-1B-Instruct-Q4_K_M.gguf',
    downloadUrl:
      'https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_K_M.gguf',
  },
  {
    id: 'smollm2-1.7b-q4',
    name: 'SmolLM2 1.7B Instruct',
    family: 'SmolLM2',
    quantization: 'Q4_K_M',
    sizeBytes: 1060 * 1024 * 1024,
    ramRequiredGb: 4,
    license: 'Apache 2.0',
    description: 'Balanced offline assistant with permissive Apache 2.0 license.',
    filename: 'SmolLM2-1.7B-Instruct-Q4_K_M.gguf',
    downloadUrl:
      'https://huggingface.co/unsloth/SmolLM2-1.7B-Instruct-GGUF/resolve/main/SmolLM2-1.7B-Instruct-Q4_K_M.gguf',
  },
  {
    id: 'qwen-2.5-1.5b-q4',
    name: 'Qwen 2.5 1.5B Instruct',
    family: 'Qwen 2.5',
    quantization: 'Q4_K_M',
    sizeBytes: 1120 * 1024 * 1024,
    ramRequiredGb: 4,
    license: 'Apache 2.0',
    description: 'Strong reasoning, structured formatting, and coding help.',
    filename: 'qwen2.5-1.5b-instruct-q4_k_m.gguf',
    downloadUrl:
      'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf',
    role: 'chat',
  },
  {
    id: 'smolvlm-500m-q8',
    name: 'SmolVLM 500M Vision',
    family: 'SmolVLM',
    quantization: 'Q8_0',
    sizeBytes: 436806912,
    ramRequiredGb: 2,
    license: 'Apache 2.0',
    description: 'Compact offline Vision-Language model with mmproj projector for image understanding.',
    filename: 'SmolVLM-500M-Instruct-Q8_0.gguf',
    downloadUrl:
      'https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/resolve/main/SmolVLM-500M-Instruct-Q8_0.gguf',
    role: 'vision',
    supportsVision: true,
    mmprojFilename: 'mmproj-SmolVLM-500M-Instruct-Q8_0.gguf',
    mmprojDownloadUrl:
      'https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/resolve/main/mmproj-SmolVLM-500M-Instruct-Q8_0.gguf',
    mmprojSizeBytes: 108783360,
  },
  {
    id: 'all-minilm-l6-v2-q8',
    name: 'All-MiniLM-L6-v2 Embedder',
    family: 'MiniLM RAG',
    quantization: 'Q8_0',
    sizeBytes: 25 * 1024 * 1024,
    ramRequiredGb: 0.3,
    license: 'Apache 2.0',
    description: 'Tiny 25MB offline vector embedding model for local PDF/TXT RAG.',
    filename: 'all-MiniLM-L6-v2-q8_0.gguf',
    downloadUrl:
      'https://huggingface.co/cstr/all-MiniLM-L6-v2-GGUF/resolve/main/all-MiniLM-L6-v2-q8_0.gguf',
    role: 'embedding',
  },
];

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`;
}
