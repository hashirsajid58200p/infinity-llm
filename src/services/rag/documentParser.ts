import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { inflateSync, unzlibSync } from 'fflate';

export interface ParsedLocalDocument {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  text: string;
}

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'json',
  'log',
  'ts',
  'tsx',
  'js',
  'jsx',
  'py',
  'html',
  'xml',
  'yaml',
  'yml',
]);

function bytesToLatin1(bytes: Uint8Array): string {
  let out = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    out += String.fromCharCode(...slice);
  }
  return out;
}

function extractTextOperators(source: string): string[] {
  const chunks: string[] = [];
  const textObjectRegex = /BT([\s\S]*?)ET/g;
  let blockMatch: RegExpExecArray | null;

  while ((blockMatch = textObjectRegex.exec(source)) !== null) {
    const block = blockMatch[1];
    const parenRegex = /\(([^()]{2,})\)\s*(?:Tj|'|")|\(([^()]{2,})\)/g;
    let strMatch: RegExpExecArray | null;
    while ((strMatch = parenRegex.exec(block)) !== null) {
      const raw = (strMatch[1] ?? strMatch[2] ?? '').replace(/\\([()\\])/g, '$1').trim();
      if (raw && /[a-zA-Z0-9]/.test(raw)) {
        chunks.push(raw);
      }
    }
  }
  return chunks;
}

/**
 * Pure-JS PDF text extractor supporting both uncompressed ASCII PDFs
 * and FlateDecode (zlib/deflate) compressed content streams.
 */
export function extractReadablePdfText(bytes: Uint8Array): string {
  const latin1 = bytesToLatin1(bytes);
  const chunks: string[] = [...extractTextOperators(latin1)];

  // Scan binary `stream ... endstream` blocks for FlateDecode compressed text
  let cursor = 0;
  while (cursor < latin1.length) {
    const streamIdx = latin1.indexOf('stream', cursor);
    if (streamIdx === -1) break;

    let dataStart = streamIdx + 6;
    if (latin1[dataStart] === '\r' && latin1[dataStart + 1] === '\n') {
      dataStart += 2;
    } else if (latin1[dataStart] === '\n' || latin1[dataStart] === '\r') {
      dataStart += 1;
    } else {
      cursor = dataStart;
      continue;
    }

    const endIdx = latin1.indexOf('endstream', dataStart);
    if (endIdx === -1) break;

    let dataEnd = endIdx;
    if (latin1[dataEnd - 1] === '\n') dataEnd -= 1;
    if (latin1[dataEnd - 1] === '\r') dataEnd -= 1;

    if (dataEnd > dataStart) {
      const rawStream = bytes.subarray(dataStart, dataEnd);
      try {
        const inflated = unzlibSync(rawStream);
        chunks.push(...extractTextOperators(bytesToLatin1(inflated)));
      } catch {
        try {
          const inflatedRaw = inflateSync(rawStream);
          chunks.push(...extractTextOperators(bytesToLatin1(inflatedRaw)));
        } catch {
          // Non-deflate or encrypted stream; skip safely
        }
      }
    }
    cursor = endIdx + 9;
  }

  return chunks.join(' ').replace(/\s{2,}/g, ' ').trim();
}

export async function pickAndParseLocalDocument(): Promise<ParsedLocalDocument | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['text/*', 'application/pdf', 'application/json'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (picked.canceled || !picked.assets?.[0]) {
    return null;
  }

  const asset = picked.assets[0];
  const ext = asset.name.split('.').pop()?.toLowerCase() ?? '';
  const file = new File(asset.uri);

  let text = '';
  if (ext === 'pdf' || asset.mimeType === 'application/pdf') {
    const bytes = await file.bytes();
    text = extractReadablePdfText(bytes);
    if (text.length < 20) {
      throw new Error(
        'Could not extract text from this PDF (it may be scanned/image-only). Try a text-based PDF, .txt, or .md file.'
      );
    }
  } else if (TEXT_EXTENSIONS.has(ext) || asset.mimeType?.startsWith('text/')) {
    text = await file.text();
  } else {
    text = await file.text();
  }

  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(`"${asset.name}" appears to be empty.`);
  }

  return {
    filename: asset.name,
    mimeType: asset.mimeType ?? 'text/plain',
    sizeBytes: asset.size ?? trimmed.length,
    text: trimmed,
  };
}

/**
 * Strips HTML markup, scripts, and styles into clean plain text for web-page RAG ingestion.
 */
export function extractTextFromHtml(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';

  const stripped = html
    .replace(/<(script|style|noscript|svg|head)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, text: stripped };
}

export async function fetchAndParseWebUrl(rawUrl: string): Promise<ParsedLocalDocument> {
  const trimmed = rawUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalized);
  } catch {
    throw new Error('Enter a valid http:// or https:// web URL.');
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: { Accept: 'text/html, text/plain, application/json' },
    });
    if (!res.ok) {
      throw new Error(`Page returned HTTP ${res.status}.`);
    }
    const contentType = res.headers.get('content-type') ?? 'text/plain';
    const rawBody = await res.text();
    const isHtml = contentType.includes('html') || /<html[\s>]/i.test(rawBody);
    const { title, text } = isHtml
      ? extractTextFromHtml(rawBody)
      : { title: '', text: rawBody.trim() };

    if (text.length < 30) {
      throw new Error('Not enough readable text found on that URL (page may require JavaScript).');
    }

    const label = title ? `${title.slice(0, 48)} (${parsedUrl.hostname})` : parsedUrl.hostname + parsedUrl.pathname.slice(0, 28);
    return {
      filename: label,
      mimeType: contentType.split(';')[0] || 'text/html',
      sizeBytes: text.length,
      text: text.slice(0, 120_000),
    };
  } finally {
    clearTimeout(timer);
  }
}

export function parseRawNoteDocument(title: string, content: string): ParsedLocalDocument {
  const cleanText = content.trim();
  if (!cleanText) {
    throw new Error('Paste some text or notes before indexing.');
  }
  const cleanTitle = title.trim() || `Note (${new Date().toLocaleDateString()})`;
  return {
    filename: cleanTitle,
    mimeType: 'text/plain',
    sizeBytes: cleanText.length,
    text: cleanText,
  };
}
