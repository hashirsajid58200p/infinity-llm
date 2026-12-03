import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

export interface BiometricStatus {
  available: boolean;
  enrolled: boolean;
  label: string;
}

export async function getBiometricStatus(): Promise<BiometricStatus> {
  if (Platform.OS === 'web') {
    return { available: false, enrolled: false, label: 'Device authentication (mobile only)' };
  }
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const hasFinger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    const label = hasFace && hasFinger
      ? 'Face ID / Fingerprint'
      : hasFace
        ? 'Face Unlock'
        : hasFinger
          ? 'Fingerprint / Biometrics'
          : 'Device Passcode';

    return {
      available: hasHardware || isEnrolled,
      enrolled: isEnrolled,
      label,
    };
  } catch {
    return { available: false, enrolled: false, label: 'Unavailable' };
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock Infinity LLM'
): Promise<{ success: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return { success: true };
  }
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      fallbackLabel: 'Use Passcode',
      disableDeviceFallback: false,
    });
    if (result.success) {
      return { success: true };
    }
    return {
      success: false,
      error: result.error === 'user_cancel' ? 'Authentication cancelled.' : 'Authentication failed.',
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Biometric authentication error.',
    };
  }
}
