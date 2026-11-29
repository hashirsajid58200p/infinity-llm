import { INFINITY_TOKENS, QUICK_PROMPT_PRESETS } from '@/theme/infinityTokens';
import { MODEL_CATALOG, formatBytes } from '@/constants/models';

describe('Infinity LLM Design Tokens & Model Catalog', () => {
  it('uses pure infinity black canvas and silver/platinum foregrounds', () => {
    expect(INFINITY_TOKENS.bgInfinity).toBe('#050507');
    expect(INFINITY_TOKENS.bgCarbon).toBe('#0D0D10');
    expect(INFINITY_TOKENS.textPlatinum).toBe('#F4F4F5');
    expect(INFINITY_TOKENS.textChrome).toBe('#A1A1AA');
  });

  it('defines quick prompt presets for the command home screen', () => {
    expect(QUICK_PROMPT_PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const preset of QUICK_PROMPT_PRESETS) {
      expect(preset.id.length).toBeGreaterThan(0);
      expect(preset.title.length).toBeGreaterThan(0);
      expect(preset.prompt.length).toBeGreaterThan(0);
    }
  });

  it('has valid Hugging Face GGUF entries and formats byte sizes cleanly', () => {
    expect(MODEL_CATALOG.length).toBeGreaterThanOrEqual(4);
    for (const model of MODEL_CATALOG) {
      expect(model.downloadUrl).toMatch(/^https:\/\/huggingface\.co\/.+\.gguf$/);
      expect(model.ramRequiredGb).toBeGreaterThan(0);
    }
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024 * 1024 * 512)).toBe('512.00 MB');
  });
});
