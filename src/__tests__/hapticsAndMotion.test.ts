import { HapticsService } from '@/services/haptics';
import {
  getReducedMotionSnapshot,
  resetReducedMotionForTest,
  subscribeReducedMotion,
} from '@/hooks/useReducedMotion';

describe('HapticsService & ReducedMotion', () => {
  afterEach(() => {
    resetReducedMotionForTest();
  });

  it('triggers haptics cleanly without throwing in test/headless environments', async () => {
    HapticsService.setEnabled(true);
    await expect(HapticsService.trigger('tick')).resolves.toBeUndefined();
    await expect(HapticsService.trigger('pulse')).resolves.toBeUndefined();
    await expect(HapticsService.trigger('stamp')).resolves.toBeUndefined();
    await expect(HapticsService.trigger('selection')).resolves.toBeUndefined();
  });

  it('tracks reduced motion subscriptions cleanly', () => {
    const listener = jest.fn();
    const unsub = subscribeReducedMotion(listener);
    expect(typeof getReducedMotionSnapshot()).toBe('boolean');
    unsub();
  });
});
