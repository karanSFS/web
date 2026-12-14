import { inflateRawSync } from 'node:zlib';
import { detectResumeKind, mimeForKind, type ResumeKind } from '@/lib/resume-formats';
import { linesFromItems, type PositionedText } from '@/lib/resume-parser';
import { ocrConfigured, ocrResumeBytes } from '@/lib/resume-ocr';
import { extractTextItems, getDocumentProxy } from 'unpdf';

export class ResumeReadError extends Error {
  constructor(
    message: string,
    public code: 'invalid' | 'corrupt' | 'password' | 'scanned' | 'empty' | 'unsupported',
  ) {
    super(message);
  }
}

export type ResumeDocument = {
  lines: string[];
  pages: number;
  kind: ResumeKind;
  ocr?: boolean;
};

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
}

function readZipEntry(bytes: Uint8Array, wanted: string): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 22 - 65536; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const entries = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let index = 0; index < entries; index += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) return null;
    const method = view.getUint16(offset + 10, true);
    const compressed = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (name !== wanted) continue;
    if (localOffset + 30 > bytes.length) return null;
    const localName = view.getUint16(localOffset + 26, true);
    const localExtra = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localName + localExtra;
    const data = bytes.subarray(start, start + compressed);
    if (method === 0) return decoder.decode(data);
    if (method === 8) return decoder.decode(inflateRawSync(data));
    return null;
  }
  return null;
}

export function linesFromDocx(bytes: Uint8Array): string[] {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new ResumeReadError('This file is not a valid DOCX document.', 'invalid');
  }
  let xml: string | null = null;
  try {
    xml = readZipEntry(bytes, 'word/document.xml');
  } catch {
    throw new ResumeReadError('This DOCX file could not be opened. Export it again and retry.', 'corrupt');
  }
  if (!xml) throw new ResumeReadError('This DOCX file has no readable document text.', 'empty');
  const text = decodeXml(
    xml
      .replace(/<w:tab\b[^/]*\/>/g, ' ')
      .replace(/<w:br\b[^/]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  );
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function pdfMessage(error: unknown): ResumeReadError {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (name === 'PasswordException' || /password/i.test(message)) {
    return new ResumeReadError('This PDF is password-protected. Upload an unlocked copy.', 'password');
  }
  if (/invalid|corrupt|missing pdf|format/i.test(message)) {
    return new ResumeReadError('This PDF looks corrupted. Export it again as a standard PDF.', 'corrupt');
  }
  return new ResumeReadError('This document could not be read. Try exporting it again.', 'corrupt');
}

async function readViaOcr(bytes: Uint8Array, mimeType: string, kind: ResumeKind): Promise<ResumeDocument> {
  if (!ocrConfigured()) {
    throw new ResumeReadError(
      kind === 'image'
        ? 'This image resume needs text recognition. Check server AI configuration, then retry.'
        : 'This scanned PDF needs text recognition. Check server AI configuration, or upload a clear PNG/JPG of the page.',
      'scanned',
    );
  }
  const lines = await ocrResumeBytes(bytes, mimeType);
  if (!lines?.length || lines.join('').trim().length < 20) {
    throw new ResumeReadError(
      'OCR could not read enough text from this file. Try a clearer image or a text PDF/DOCX.',
      'empty',
    );
  }
  return { lines, pages: 1, kind, ocr: true };
}

export async function readResumeDocument(
  bytes: Uint8Array,
  fileName: string,
  mimeType?: string | null,
): Promise<ResumeDocument> {
  const kind = detectResumeKind(fileName, mimeType, bytes);
  if (!kind) {
    throw new ResumeReadError('Upload a PDF, DOC, DOCX, PNG, JPG, or WEBP resume.', 'unsupported');
  }
  if (bytes.length < 8) throw new ResumeReadError('This document is empty.', 'empty');

  if (kind === 'doc') {
    throw new ResumeReadError(
      'Old .doc Word files are not supported. Save as DOCX or PDF, or upload a PNG/JPG of the resume.',
      'unsupported',
    );
  }

  if (kind === 'image') {
    const mime = mimeType && mimeType.startsWith('image/') ? mimeType : mimeForKind('image', fileName);
    return readViaOcr(bytes, mime, 'image');
  }

  if (kind === 'docx') {
    const lines = linesFromDocx(bytes);
    if (!lines.length) throw new ResumeReadError('This document is empty.', 'empty');
    if (lines.join('').trim().length < 20) {
      throw new ResumeReadError('This document does not contain enough readable text.', 'empty');
    }
    return { lines, pages: 1, kind: 'docx' };
  }

  // PDF
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    throw new ResumeReadError('This file is not a valid PDF.', 'invalid');
  }

  try {
    const pdf = await getDocumentProxy(bytes);
    const { totalPages, items } = await extractTextItems(pdf);
    if (!totalPages) throw new ResumeReadError('This document is empty.', 'empty');
    const lines = linesFromItems(items as PositionedText[][]);
    if (lines.join('').trim().length >= 20) {
      return { lines, pages: totalPages, kind: 'pdf' };
    }
    // Scanned / image-only PDF → OCR fallback
    return readViaOcr(bytes, 'application/pdf', 'pdf');
  } catch (error) {
    if (error instanceof ResumeReadError) throw error;
    throw pdfMessage(error);
  }
}
