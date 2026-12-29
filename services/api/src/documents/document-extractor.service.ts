import { Injectable } from '@nestjs/common';
import type { DocumentFormat } from '@studyflow/contracts';

const MIME_TO_FORMAT: Record<string, DocumentFormat> = {
  'text/markdown': 'markdown',
  'text/plain': 'plain_text',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/epub+zip': 'epub',
};

export class DocumentExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentExtractionError';
  }
}

@Injectable()
export class DocumentExtractionService {
  formatForMimeType(mimeType: string): DocumentFormat | null {
    return MIME_TO_FORMAT[mimeType.trim().toLowerCase()] ?? null;
  }

  /**
   * Phase 2 initial implementation: Markdown and plain text are decoded as
   * UTF-8. PDF/DOCX/EPUB extraction is tracked as a follow-up and fails safely.
   */
  extract(format: DocumentFormat, bytes: Buffer): string {
    if (format === 'markdown' || format === 'plain_text') {
      return bytes.toString('utf8');
    }
    throw new DocumentExtractionError(`Text extraction for ${format} is not implemented yet.`);
  }
}
