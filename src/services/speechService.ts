import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

/**
 * Cleans assistant markdown/reasoning output into natural spoken text before TTS.
 */
export function sanitizeForSpeech(rawText: string): string {
  if (!rawText) return '';

  // Remove complete and in-flight <think>...</think> reasoning blocks
  let cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
    .replace(/<think>[\s\S]*$/gi, ' ');

  // Replace fenced code blocks with a concise spoken cue
  cleaned = cleaned.replace(/```[\s\S]*?```/g, ' code snippet. ');

  // Replace inline code backticks with inner text
  cleaned = cleaned.replace(/`([^`]+)`/g, '$1');

  // Convert markdown links [label](url) -> label, and strip bare URLs
  cleaned = cleaned
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '');

  // Strip markdown headings, blockquotes, list markers, emphasis, and table pipes
  cleaned = cleaned
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/(\*\*|__|~~|\*|_)/g, '')
    .replace(/\|/g, ', ');

  return cleaned.replace(/\s+/g, ' ').trim();
}

export interface SpeakCallbacks {
  onDone?: () => void;
  onError?: () => void;
}

export async function speakMessageText(
  rawText: string,
  callbacks?: SpeakCallbacks
): Promise<boolean> {
  const clean = sanitizeForSpeech(rawText);
  if (!clean) {
    callbacks?.onDone?.();
    return false;
  }

  await stopMessageSpeech();

  const maxLen = Platform.OS === 'android' ? Math.min(Speech.maxSpeechInputLength || 3900, 3800) : 8000;
  const spoken = clean.length > maxLen ? clean.slice(0, maxLen) : clean;

  Speech.speak(spoken, {
    language: 'en-US',
    rate: 1.0,
    onDone: () => callbacks?.onDone?.(),
    onStopped: () => callbacks?.onDone?.(),
    onError: () => callbacks?.onError?.(),
  });
  return true;
}

export async function stopMessageSpeech(): Promise<void> {
  try {
    await Speech.stop();
  } catch {
    // Ignore stop errors if TTS engine was idle
  }
}
