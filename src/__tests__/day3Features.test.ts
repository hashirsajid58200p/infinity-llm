import { strToU8, zipSync } from 'fflate';
import {
  formatConversationAsJson,
  formatConversationAsMarkdown,
} from '@/services/exportService';
import {
  extractQuantLabel,
  parseHfRepoGgufFiles,
  parseHfSearchResults,
} from '@/services/hfSearch';
import { bytesToBase64 } from '@/services/imageAttachment';
import {
  extractOfficeXmlText,
  extractTextFromHtml,
  parseRawNoteDocument,
} from '@/services/rag/documentParser';
import {
  buildRagSystemContext,
  retrieveTopChunks,
  type StoredChunkRow,
} from '@/services/rag/vectorSearch';
import { parseSlashCommand } from '@/services/slashCommands';

describe('Day 2 & Day 3 Features', () => {
  it('strips HTML scripts/styles and extracts clean readable text for Web URL RAG', () => {
    const html = `
      <html>
        <head>
          <title>Infinity LLM Docs</title>
          <style>.hidden { display: none; }</style>
          <script>console.log("ignore me");</script>
        </head>
        <body>
          <h1>Private Local RAG</h1>
          <p>Run GGUF models &amp; SQLite vectors 100% offline.</p>
        </body>
      </html>
    `;
    const parsed = extractTextFromHtml(html);
    expect(parsed.title).toBe('Infinity LLM Docs');
    expect(parsed.text).toContain('Private Local RAG');
    expect(parsed.text).toContain('GGUF models & SQLite vectors 100% offline.');
    expect(parsed.text).not.toContain('console.log');
    expect(parsed.text).not.toContain('display: none');
  });

  it('validates and parses raw note documents', () => {
    expect(() => parseRawNoteDocument('Empty', '   ')).toThrow();
    const note = parseRawNoteDocument('Sprint Notes', 'Finish RAG query mode today.');
    expect(note.filename).toBe('Sprint Notes');
    expect(note.text).toBe('Finish RAG query mode today.');
    expect(note.mimeType).toBe('text/plain');
  });

  it('enforces similarity threshold and strict query-mode instructions', () => {
    const chunks: StoredChunkRow[] = [
      {
        id: 'c1',
        document_id: 'd1',
        filename: 'policy.txt',
        chunk_index: 0,
        content: '[Source: policy.txt | Chunk 1/1]\nRefunds are processed within 14 business days.',
        embedding_json: null,
      },
    ];

    const strictMiss = retrieveTopChunks('quantum astrophysics black hole', chunks, null, 4, 0.35);
    expect(strictMiss).toHaveLength(0);

    const hit = retrieveTopChunks('How many days for refunds?', chunks, null, 4, 0.1);
    expect(hit).toHaveLength(1);
    const ctx = buildRagSystemContext(chunks, hit, 'query');
    expect(ctx).toContain('STRICT QUERY MODE');
    expect(ctx).toContain('Refunds are processed within 14 business days.');
  });

  it('parses Hugging Face GGUF search results and repo .gguf files', () => {
    const hits = parseHfSearchResults([
      { id: 'unsloth/Qwen2.5-0.5B-Instruct-GGUF', downloads: 12000, likes: 85 },
      { id: '', downloads: 5 },
    ]);
    expect(hits).toHaveLength(1);
    expect(hits[0].id).toBe('unsloth/Qwen2.5-0.5B-Instruct-GGUF');

    const files = parseHfRepoGgufFiles('unsloth/Qwen2.5-0.5B-Instruct-GGUF', [
      { type: 'file', path: 'README.md', size: 2048 },
      { type: 'file', path: 'Qwen2.5-0.5B-Instruct-Q8_0.gguf', size: 530_000_000 },
      { type: 'file', path: 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf', size: 390_000_000 },
    ]);
    expect(files).toHaveLength(2);
    expect(files[0].quantLabel).toBe('Q4_K_M');
    expect(files[0].downloadUrl).toBe(
      'https://huggingface.co/unsloth/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf'
    );
    expect(extractQuantLabel('model-IQ4_XS.gguf')).toBe('IQ4_XS');
  });

  it('supports /export and /export json slash commands and JSON/Markdown formatting', () => {
    expect(parseSlashCommand('/export')).toEqual({ type: 'export' });
    expect(parseSlashCommand('/export json')).toEqual({ type: 'export', format: 'json' });

    const md = formatConversationAsMarkdown(
      null,
      [
        {
          id: 'm1',
          conversation_id: 'c1',
          role: 'user',
          content: 'Hi',
          model_id: null,
          tokens_per_sec: null,
          created_at: 1,
        },
      ],
      'Personal'
    );
    expect(md).toContain('# Infinity LLM Chat');

    const json = formatConversationAsJson(null, [], 'Work');
    const parsed = JSON.parse(json) as { workspace: string; messages: unknown[] };
    expect(parsed.workspace).toBe('Work');
    expect(parsed.messages).toEqual([]);
  });

  it('extracts text from DOCX, XLSX, and PPTX ZIP archives and encodes image bytes to base64', () => {
    const docxBytes = zipSync({
      'word/document.xml': strToU8(
        '<w:document><w:body><w:p><w:r><w:t>Infinity DOCX Spec</w:t></w:r></w:p><w:p><w:r><w:t>Offline RAG Ready</w:t></w:r></w:p></w:body></w:document>'
      ),
    });
    expect(extractOfficeXmlText(docxBytes, 'docx')).toBe('Infinity DOCX Spec\nOffline RAG Ready');

    const xlsxBytes = zipSync({
      'xl/sharedStrings.xml': strToU8('<sst><si><t>Metric</t></si><si><t>Score</t></si></sst>'),
      'xl/worksheets/sheet1.xml': strToU8(
        '<worksheet><sheetData><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row><row><c><v>98.5</v></c></row></sheetData></worksheet>'
      ),
    });
    const xlsxText = extractOfficeXmlText(xlsxBytes, 'xlsx');
    expect(xlsxText).toContain('Metric | Score');
    expect(xlsxText).toContain('98.5');

    const pptxBytes = zipSync({
      'ppt/slides/slide1.xml': strToU8('<p:sld><a:t>Slide One Title</a:t><a:t>Details</a:t></p:sld>'),
    });
    expect(extractOfficeXmlText(pptxBytes, 'pptx')).toContain('[Slide 1]\nSlide One Title Details');

    expect(bytesToBase64(new Uint8Array([72, 105, 33]))).toBe('SGkh');
  });
});
