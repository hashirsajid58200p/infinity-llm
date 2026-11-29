import {
  parseMessageSegments,
  parseThinkBlocks,
  splitThinkingSteps,
} from '@/services/streamParser';

describe('streamParser', () => {
  it('extracts closed <think> blocks and separates visible content', () => {
    const input = '<think>Step 1: analyze\nStep 2: verify</think>\n\nHere is the answer.';
    const parsed = parseThinkBlocks(input);
    expect(parsed.isThinkingInFlight).toBe(false);
    expect(parsed.thinking).toContain('Step 1: analyze');
    expect(parsed.content).toBe('Here is the answer.');
  });

  it('handles unclosed <think> tags while streaming', () => {
    const input = '<think>Analyzing local context...';
    const parsed = parseThinkBlocks(input);
    expect(parsed.isThinkingInFlight).toBe(true);
    expect(parsed.thinking).toBe('Analyzing local context...');
    expect(parsed.content).toBe('');
  });

  it('splits prose and fenced code blocks cleanly (including streaming unclosed fences)', () => {
    const md = 'Intro text:\n```ts\nconst x = 1;\n```\nOutro text.';
    const segments = parseMessageSegments(md);
    expect(segments).toEqual([
      { type: 'text', content: 'Intro text:' },
      { type: 'code', lang: 'ts', code: 'const x = 1;' },
      { type: 'text', content: 'Outro text.' },
    ]);

    const streaming = 'Starting:\n```python\nprint("hi")';
    expect(parseMessageSegments(streaming)).toEqual([
      { type: 'text', content: 'Starting:' },
      { type: 'code', lang: 'python', code: 'print("hi")' },
    ]);
  });

  it('extracts compact thinking steps for ThoughtLine', () => {
    const steps = splitThinkingSteps('Line 1\n\nLine 2\nLine 3');
    expect(steps).toEqual(['Line 1', 'Line 2', 'Line 3']);
  });
});
