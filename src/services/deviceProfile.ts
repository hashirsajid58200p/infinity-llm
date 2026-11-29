import type { LocalModelSpec } from '@/constants/models';

export interface InferenceProfile {
  nCtx: number;
  nThreads: number;
  nPredict: number;
  maxSafeModelRamGb: number;
  tierLabel: string;
}

export type ModelFitStatus = 'optimal' | 'tight' | 'risky';

export interface ModelFitAssessment {
  status: ModelFitStatus;
  reason: string;
}

const GB = 1024 ** 3;

/**
 * Computes safe llama.cpp context & thread parameters based on physical device RAM
 * so inference avoids mobile OS Out-Of-Memory (OOM) kills.
 */
export function computeInferenceProfile(totalRamBytes: number | null): InferenceProfile {
  if (!totalRamBytes || totalRamBytes <= 0) {
    return {
      nCtx: 2048,
      nThreads: 4,
      nPredict: 512,
      maxSafeModelRamGb: 2.5,
      tierLabel: 'Balanced (2048 ctx)',
    };
  }

  const ramGb = totalRamBytes / GB;

  if (ramGb <= 4.5) {
    return {
      nCtx: 1024,
      nThreads: ramGb <= 3 ? 2 : 4,
      nPredict: 384,
      maxSafeModelRamGb: 1.8,
      tierLabel: 'Low-RAM Safe (1024 ctx)',
    };
  }

  if (ramGb <= 8.5) {
    return {
      nCtx: 2048,
      nThreads: 4,
      nPredict: 512,
      maxSafeModelRamGb: 3.5,
      tierLabel: 'Standard (2048 ctx)',
    };
  }

  return {
    nCtx: 4096,
    nThreads: 6,
    nPredict: 768,
    maxSafeModelRamGb: 6.0,
    tierLabel: 'High-RAM (4096 ctx)',
  };
}

export function evaluateModelFit(
  modelRamRequiredGb: number,
  totalRamBytes: number | null
): ModelFitAssessment {
  if (!totalRamBytes || totalRamBytes <= 0) {
    return { status: 'optimal', reason: 'Device RAM unknown; using safe 2048 ctx.' };
  }

  const totalGb = totalRamBytes / GB;
  const ratio = modelRamRequiredGb / totalGb;

  if (ratio > 0.65) {
    return {
      status: 'risky',
      reason: `Needs ~${modelRamRequiredGb}GB RAM on a ${totalGb.toFixed(1)}GB device; may trigger OOM crash.`,
    };
  }

  if (ratio > 0.45) {
    return {
      status: 'tight',
      reason: `Close to memory ceiling (${totalGb.toFixed(1)}GB RAM); close other apps first.`,
    };
  }

  return {
    status: 'optimal',
    reason: `Fits comfortably within ${totalGb.toFixed(1)}GB RAM.`,
  };
}

/**
 * Validates and extracts metadata from a direct Hugging Face or HTTPS `.gguf` resolve URL.
 */
export function parseCustomGgufUrl(rawUrl: string, customName?: string): LocalModelSpec {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid HTTPS URL pointing to a .gguf model file.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS model download URLs are supported.');
  }

  const lastSegment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
  if (!lastSegment.toLowerCase().endsWith('.gguf')) {
    throw new Error('URL must point directly to a .gguf file (e.g. .../resolve/main/model.gguf).');
  }

  const cleanFilename = lastSegment.replace(/[^a-zA-Z0-9._-]/g, '_');
  const baseName = cleanFilename.replace(/\.gguf$/i, '');
  const quantMatch = baseName.match(/(Q[0-9]_[A-Z0-9_]+|F16|BF16)/i);
  const quantization = quantMatch ? quantMatch[1].toUpperCase() : 'GGUF';

  const displayName =
    customName?.trim() ||
    baseName
      .replace(/[-_](Q[0-9]_[A-Z0-9_]+|F16|BF16)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();

  return {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: displayName || cleanFilename,
    family: 'Custom GGUF',
    quantization,
    sizeBytes: 1024 * 1024 * 1024, // Fallback estimate until headers arrive
    ramRequiredGb: 2.5,
    license: 'Custom URL',
    description: `Imported from ${parsed.hostname}`,
    filename: cleanFilename,
    downloadUrl: parsed.toString(),
    isCustom: true,
  };
}
