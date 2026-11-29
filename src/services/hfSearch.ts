export interface HfModelHit {
  id: string;
  downloads: number;
  likes: number;
}

export interface HfGgufFile {
  filename: string;
  sizeBytes: number;
  downloadUrl: string;
  quantLabel: string;
}

export function extractQuantLabel(filename: string): string {
  const match = filename.match(/(IQ\d_[A-Z0-9_]+|Q\d+_[A-Z0-9_]+|F16|BF16)/i);
  return match ? match[1].toUpperCase() : 'GGUF';
}

export function parseHfSearchResults(raw: unknown): HfModelHit[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : '',
      downloads: typeof item.downloads === 'number' ? item.downloads : 0,
      likes: typeof item.likes === 'number' ? item.likes : 0,
    }))
    .filter((hit) => hit.id.length > 0);
}

export function parseHfRepoGgufFiles(repoId: string, rawTree: unknown): HfGgufFile[] {
  if (!Array.isArray(rawTree)) return [];
  return rawTree
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry) => {
      const path = typeof entry.path === 'string' ? entry.path : '';
      const sizeBytes = typeof entry.size === 'number' ? entry.size : 0;
      const type = typeof entry.type === 'string' ? entry.type : 'file';
      return { path, sizeBytes, type };
    })
    .filter((entry) => entry.type === 'file' && entry.path.toLowerCase().endsWith('.gguf'))
    .map((entry) => ({
      filename: entry.path.split('/').pop() ?? entry.path,
      sizeBytes: entry.sizeBytes,
      downloadUrl: `https://huggingface.co/${repoId}/resolve/main/${entry.path}`,
      quantLabel: extractQuantLabel(entry.path),
    }))
    .sort((a, b) => a.sizeBytes - b.sizeBytes);
}

export async function searchHuggingFaceGguf(query: string): Promise<HfModelHit[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://huggingface.co/api/models?search=${encodeURIComponent(q)}&filter=gguf&sort=downloads&direction=-1&limit=8`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Hugging Face returned HTTP ${res.status}.`);
  }
  const json: unknown = await res.json();
  return parseHfSearchResults(json);
}

export async function listHfRepoGgufFiles(repoId: string): Promise<HfGgufFile[]> {
  const url = `https://huggingface.co/api/models/${repoId}/tree/main`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Could not list GGUF files (${res.status}).`);
  }
  const json: unknown = await res.json();
  return parseHfRepoGgufFiles(repoId, json);
}
