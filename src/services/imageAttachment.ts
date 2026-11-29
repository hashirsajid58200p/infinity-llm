import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

export interface ChatImageAttachment {
  id: string;
  filename: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    out += BASE64_CHARS[b0 >> 2];
    out += BASE64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)];
    out += hasB1 ? BASE64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)] : '=';
    out += hasB2 ? BASE64_CHARS[b2 & 0x3f] : '=';
  }
  return out;
}

function inferImageMime(filename: string, providedMime?: string | null): string {
  if (providedMime && providedMime.startsWith('image/')) return providedMime;
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

export async function pickImageAttachment(): Promise<ChatImageAttachment | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['image/jpeg', 'image/png', 'image/webp', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (picked.canceled || !picked.assets?.[0]) {
    return null;
  }

  const asset = picked.assets[0];
  const file = new File(asset.uri);
  const bytes = await file.bytes();

  if (bytes.length === 0) {
    throw new Error('Selected image file appears to be empty.');
  }
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds 5 MB limit. Pick a smaller image.');
  }

  const mimeType = inferImageMime(asset.name, asset.mimeType);
  const base64 = bytesToBase64(bytes);

  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    filename: asset.name,
    mimeType,
    dataUrl: `data:${mimeType};base64,${base64}`,
    sizeBytes: bytes.length,
  };
}
