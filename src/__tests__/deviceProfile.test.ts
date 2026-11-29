import {
  computeInferenceProfile,
  evaluateModelFit,
  parseCustomGgufUrl,
} from '@/services/deviceProfile';

const GB = 1024 ** 3;

describe('deviceProfile & custom GGUF URL parser', () => {
  it('scales n_ctx and n_threads safely by physical RAM tier', () => {
    expect(computeInferenceProfile(4 * GB).nCtx).toBe(1024);
    expect(computeInferenceProfile(3 * GB).nThreads).toBe(2);
    expect(computeInferenceProfile(8 * GB).nCtx).toBe(2048);
    expect(computeInferenceProfile(12 * GB).nCtx).toBe(4096);
    expect(computeInferenceProfile(null).nCtx).toBe(2048);
  });

  it('flags oversized models as risky or tight relative to device RAM', () => {
    expect(evaluateModelFit(1.5, 8 * GB).status).toBe('optimal');
    expect(evaluateModelFit(4.0, 8 * GB).status).toBe('tight');
    expect(evaluateModelFit(3.0, 4 * GB).status).toBe('risky');
  });

  it('parses valid Hugging Face GGUF URLs and rejects invalid ones', () => {
    const spec = parseCustomGgufUrl(
      'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'
    );
    expect(spec.filename).toBe('qwen2.5-0.5b-instruct-q4_k_m.gguf');
    expect(spec.quantization).toBe('Q4_K_M');
    expect(spec.isCustom).toBe(true);

    expect(() => parseCustomGgufUrl('http://example.com/model.gguf')).toThrow();
    expect(() => parseCustomGgufUrl('https://huggingface.co/org/repo')).toThrow();
  });
});
