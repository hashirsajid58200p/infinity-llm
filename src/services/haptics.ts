import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type HapticKind = 'tick' | 'pulse' | 'stamp' | 'selection';

let hapticsEnabled = true;

export const HapticsService = {
  setEnabled(enabled: boolean): void {
    hapticsEnabled = enabled;
  },

  async trigger(type: HapticKind): Promise<void> {
    if (!hapticsEnabled || Platform.OS === 'web') return;
    try {
      switch (type) {
        case 'selection':
          await Haptics.selectionAsync();
          break;
        case 'tick':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          break;
        case 'pulse':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          break;
        case 'stamp':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          break;
      }
    } catch {
      // Ignore haptic errors on unsupported hardware
    }
  },

  selection(): void {
    void this.trigger('selection');
  },

  tick(): void {
    void this.trigger('tick');
  },

  pulse(): void {
    void this.trigger('pulse');
  },

  stamp(): void {
    void this.trigger('stamp');
  },
};
