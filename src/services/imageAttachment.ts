import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export interface ChatImageAttachment {
  id: string;
  filename: string;
  mimeType: string;
  fileUri: string;
  thumbDataUrl: string;
  dataUrl: string;
  sizeBytes: number;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FULL_WIDTH = 1280;
const MAX_THUMB_WIDTH = 320;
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

function ensureAttachmentsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'attachments');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

async function processNativePickedAsset(
  sourceUri: string,
  filename: string,
  mimeType?: string | null
): Promise<ChatImageAttachment> {
  const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // Resize full inference image to <= 1280px JPEG so camera photos fit provider & llama.rn limits
  const fullContext = ImageManipulator.manipulate(sourceUri);
  fullContext.resize({ width: MAX_FULL_WIDTH });
  const fullRendered = await fullContext.renderAsync();
  const fullSaved = await fullRendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.82,
    base64: true,
  });

  // Produce a tiny <=320px thumbnail for WebView DOM previews (keeps bridge serialization fast)
  const thumbContext = ImageManipulator.manipulate(sourceUri);
  thumbContext.resize({ width: MAX_THUMB_WIDTH });
  const thumbRendered = await thumbContext.renderAsync();
  const thumbSaved = await thumbRendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.6,
    base64: true,
  });

  let persistedUri = fullSaved.uri;
  let sizeBytes = 0;

  if (Platform.OS !== 'web') {
    const dir = ensureAttachmentsDirectory();
    const destFile = new File(dir, `${id}.jpg`);
    const tmpFile = new File(fullSaved.uri);
    if (tmpFile.exists) {
      if (destFile.exists) destFile.delete();
      tmpFile.copy(destFile);
      persistedUri = destFile.uri;
      sizeBytes = destFile.info().size ?? 0;
    }
  }

  const fullBase64 = fullSaved.base64 ?? '';
  const thumbBase64 = thumbSaved.base64 || fullBase64;
  if (!sizeBytes && fullBase64) {
    sizeBytes = Math.floor((fullBase64.length * 3) / 4);
  }

  return {
    id,
    filename: filename || `${id}.jpg`,
    mimeType: mimeType && mimeType.startsWith('image/') ? 'image/jpeg' : inferImageMime(filename, mimeType),
    fileUri: persistedUri,
    thumbDataUrl: thumbBase64 ? `data:image/jpeg;base64,${thumbBase64}` : fullSaved.uri,
    dataUrl: fullBase64 ? `data:image/jpeg;base64,${fullBase64}` : fullSaved.uri,
    sizeBytes,
  };
}

export async function pickImageAttachment(
  source: 'library' | 'camera' = 'library'
): Promise<ChatImageAttachment | null> {
  if (Platform.OS === 'web') {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['image/jpeg', 'image/png', 'image/webp', 'image/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets?.[0]) return null;
    const asset = picked.assets[0];
    const file = new File(asset.uri);
    const bytes = await file.bytes();
    if (bytes.length === 0) throw new Error('Selected image file appears to be empty.');
    if (bytes.length > MAX_IMAGE_BYTES) {
      throw new Error('Image exceeds 5 MB limit. Pick a smaller image.');
    }
    const mimeType = inferImageMime(asset.name, asset.mimeType);
    const dataUrl = `data:${mimeType};base64,${bytesToBase64(bytes)}`;
    return {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      filename: asset.name,
      mimeType,
      fileUri: asset.uri,
      thumbDataUrl: dataUrl,
      dataUrl,
      sizeBytes: bytes.length,
    };
  }

  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Camera permission is required to take a photo.');
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]) return null;
    const asset = result.assets[0];
    return processNativePickedAsset(
      asset.uri,
      asset.fileName ?? `photo_${Date.now()}.jpg`,
      asset.mimeType
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.9,
    allowsEditing: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  return processNativePickedAsset(
    asset.uri,
    asset.fileName ?? `image_${Date.now()}.jpg`,
    asset.mimeType
  );
}

/**
 * Reads full-resolution image bytes from disk only when dispatching an inference request,
 * keeping heavy multi-MB base64 strings off the hot WebView prop bridge.
 */
export async function readAttachmentAsDataUrl(
  imageUri?: string | null,
  fallbackDataUrl?: string | null
): Promise<string | null> {
  if (imageUri && Platform.OS !== 'web') {
    try {
      const file = new File(imageUri);
      if (file.exists) {
        const bytes = await file.bytes();
        if (bytes.length > 0) {
          return `data:image/jpeg;base64,${bytesToBase64(bytes)}`;
        }
      }
    } catch {
      // Fall back to stored thumbnail/data URL if file was moved or deleted
    }
  }
  return fallbackDataUrl ?? null;
}
