export type ResumeKind = 'pdf' | 'docx' | 'doc' | 'image';

export const RESUME_ACCEPT =
  '.pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp';

export const RESUME_ACCEPT_LABEL = 'PDF, DOC, DOCX, PNG, JPG, or WEBP up to 10 MB';

const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;
const IMAGE_MIME = /^image\/(png|jpeg|jpg|webp)$/i;

export function detectResumeKind(fileName: string, mimeType?: string | null, bytes?: Uint8Array | null): ResumeKind | null {
  const lower = fileName.toLowerCase();
  const mime = (mimeType ?? '').toLowerCase();

  if (lower.endsWith('.pdf') || mime === 'application/pdf' || (bytes && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) {
    return 'pdf';
  }
  if (
    lower.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (lower.endsWith('.doc') || mime === 'application/msword') {
    // Misnamed DOCX often still starts with PK zip magic
    if (bytes && bytes[0] === 0x50 && bytes[1] === 0x4b) return 'docx';
    return 'doc';
  }
  if (IMAGE_EXT.test(lower) || IMAGE_MIME.test(mime)) return 'image';
  if (bytes && isImageMagic(bytes)) return 'image';
  return null;
}

function isImageMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // WEBP (RIFF....WEBP)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }
  return false;
}

export function extensionForKind(kind: ResumeKind, fileName: string): string {
  const lower = fileName.toLowerCase();
  if (kind === 'pdf') return 'pdf';
  if (kind === 'docx') return 'docx';
  if (kind === 'doc') return 'doc';
  const match = lower.match(/\.(png|jpe?g|webp)$/);
  if (match) return match[1] === 'jpeg' ? 'jpg' : match[1]!;
  return 'png';
}

export function mimeForKind(kind: ResumeKind, fileName: string): string {
  if (kind === 'pdf') return 'application/pdf';
  if (kind === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (kind === 'doc') return 'application/msword';
  const ext = extensionForKind('image', fileName);
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  return 'image/png';
}

export function isAllowedResumeFile(file: { name: string; type: string }): boolean {
  return detectResumeKind(file.name, file.type) != null;
}
