import { Platform } from 'react-native';
import {
  Directory,
  DownloadTask,
  File,
  Paths,
  type DownloadPauseState,
} from 'expo-file-system';

import { LocalModelSpec, MODEL_CATALOG } from '@/constants/models';

export interface DownloadedModelInfo {
  modelId: string;
  uri: string;
  sizeBytes: number;
  mmprojUri?: string;
}

const activeDownloads = new Map<string, DownloadTask>();
const pausedStates = new Map<string, DownloadPauseState>();

function ensureModelsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'models');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

const MIN_VALID_GGUF_BYTES = 1_000_000;

export function isDownloadedModelValid(actualBytes: number | undefined | null, expectedBytes: number): boolean {
  if (actualBytes == null || actualBytes < MIN_VALID_GGUF_BYTES) return false;
  if (expectedBytes > MIN_VALID_GGUF_BYTES) {
    return actualBytes >= Math.floor(expectedBytes * 0.9);
  }
  return true;
}

export function getModelFile(model: LocalModelSpec): File {
  const dir = ensureModelsDirectory();
  return new File(dir, model.filename);
}

export function getMmprojFile(model: LocalModelSpec): File | null {
  if (!model.mmprojFilename) return null;
  const dir = ensureModelsDirectory();
  return new File(dir, model.mmprojFilename);
}

export function getDownloadedMmprojUri(model: LocalModelSpec): string | null {
  if (Platform.OS === 'web') return null;
  const file = getMmprojFile(model);
  if (!file || !file.exists) return null;
  const info = file.info();
  if (!isDownloadedModelValid(info.size, model.mmprojSizeBytes ?? 0)) return null;
  return file.uri;
}

function getPartialModelFile(model: LocalModelSpec): File {
  const dir = ensureModelsDirectory();
  return new File(dir, `${model.filename}.part`);
}

export function getAvailableDiskSpaceBytes(): number {
  if (Platform.OS === 'web') return 0;
  try {
    return Paths.availableDiskSpace;
  } catch {
    return 0;
  }
}

export function listDownloadedModels(
  catalog: LocalModelSpec[] = MODEL_CATALOG
): Map<string, DownloadedModelInfo> {
  const result = new Map<string, DownloadedModelInfo>();
  if (Platform.OS === 'web') return result;

  const dir = ensureModelsDirectory();
  for (const spec of catalog) {
    const file = new File(dir, spec.filename);
    if (file.exists) {
      const info = file.info();
      if (isDownloadedModelValid(info.size, spec.sizeBytes)) {
        const mmprojUri = getDownloadedMmprojUri(spec) ?? undefined;
        result.set(spec.id, {
          modelId: spec.id,
          uri: file.uri,
          sizeBytes: info.size ?? spec.sizeBytes,
          mmprojUri,
        });
      }
    }
  }
  return result;
}

async function runDownloadTask(
  model: LocalModelSpec,
  task: DownloadTask,
  partFile: File,
  destination: File,
  isResume: boolean
): Promise<DownloadedModelInfo | null> {
  activeDownloads.set(model.id, task);

  try {
    const file = isResume ? await task.resumeAsync() : await task.downloadAsync();
    if (!file) {
      // Null means the task was paused cleanly before completion.
      return null;
    }
    if (!file.exists) {
      throw new Error('Download completed without creating a model file.');
    }
    const info = file.info();
    if (!isDownloadedModelValid(info.size, model.sizeBytes)) {
      file.delete();
      throw new Error('Downloaded model file is incomplete; deleted partial file.');
    }
    if (model.sha256) {
      const digest = await file.digest('SHA-256');
      if (digest.toLowerCase() !== model.sha256.toLowerCase()) {
        file.delete();
        throw new Error('SHA-256 checksum mismatch; deleted corrupted download.');
      }
    }
    if (destination.exists) {
      destination.delete();
    }
    file.move(destination);
    pausedStates.delete(model.id);

    let mmprojUri = getDownloadedMmprojUri(model) ?? undefined;
    if (model.mmprojDownloadUrl && model.mmprojFilename && !mmprojUri) {
      const mmprojDest = getMmprojFile(model);
      if (mmprojDest) {
        if (mmprojDest.exists) mmprojDest.delete();
        const mmprojTask = File.createDownloadTask(model.mmprojDownloadUrl, mmprojDest);
        const downloadedMmproj = await mmprojTask.downloadAsync();
        if (downloadedMmproj?.exists) {
          mmprojUri = downloadedMmproj.uri;
        }
        mmprojTask.release();
      }
    }

    const finalInfo = destination.info();
    return {
      modelId: model.id,
      uri: destination.uri,
      sizeBytes: finalInfo.size ?? info.size ?? model.sizeBytes,
      mmprojUri,
    };
  } catch (err) {
    pausedStates.delete(model.id);
    if (partFile.exists) {
      try {
        partFile.delete();
      } catch {
        // Ignore cleanup failure for partial file
      }
    }
    throw err;
  } finally {
    activeDownloads.delete(model.id);
    if (task.state !== 'paused') {
      task.release();
    }
  }
}

export async function downloadModel(
  model: LocalModelSpec,
  onProgress: (progress: number, bytesWritten: number, totalBytes: number) => void
): Promise<DownloadedModelInfo | null> {
  if (Platform.OS === 'web') {
    throw new Error('Model downloads are only supported on Android and iOS builds.');
  }
  if (activeDownloads.has(model.id)) {
    throw new Error(`${model.name} is already downloading.`);
  }

  pausedStates.delete(model.id);
  const destination = getModelFile(model);
  const partFile = getPartialModelFile(model);
  if (destination.exists) {
    destination.delete();
  }
  if (partFile.exists) {
    partFile.delete();
  }

  const task = File.createDownloadTask(model.downloadUrl, partFile, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      const denom = totalBytes > 0 ? totalBytes : model.sizeBytes;
      const pct = Math.min(1, Math.max(0, bytesWritten / denom));
      onProgress(pct, bytesWritten, denom);
    },
  });

  return runDownloadTask(model, task, partFile, destination, false);
}

export async function pauseModelDownload(modelId: string): Promise<boolean> {
  const task = activeDownloads.get(modelId);
  if (!task) return false;
  await task.pauseAsync();
  pausedStates.set(modelId, task.savable());
  task.release();
  activeDownloads.delete(modelId);
  return true;
}

export async function resumeModelDownload(
  model: LocalModelSpec,
  onProgress: (progress: number, bytesWritten: number, totalBytes: number) => void
): Promise<DownloadedModelInfo | null> {
  const saved = pausedStates.get(model.id);
  if (!saved) {
    return downloadModel(model, onProgress);
  }

  const destination = getModelFile(model);
  const partFile = getPartialModelFile(model);
  const task = DownloadTask.fromSavable(saved, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      const denom = totalBytes > 0 ? totalBytes : model.sizeBytes;
      const pct = Math.min(1, Math.max(0, bytesWritten / denom));
      onProgress(pct, bytesWritten, denom);
    },
  });

  return runDownloadTask(model, task, partFile, destination, true);
}

export function cancelModelDownload(modelId: string): void {
  pausedStates.delete(modelId);
  const task = activeDownloads.get(modelId);
  if (task) {
    task.cancel();
  }
}

export function deleteDownloadedModel(model: LocalModelSpec): void {
  if (Platform.OS === 'web') return;
  pausedStates.delete(model.id);
  const file = getModelFile(model);
  if (file.exists) {
    file.delete();
  }
  const partFile = getPartialModelFile(model);
  if (partFile.exists) {
    partFile.delete();
  }
  const mmprojFile = getMmprojFile(model);
  if (mmprojFile?.exists) {
    mmprojFile.delete();
  }
}
