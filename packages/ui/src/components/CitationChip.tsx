'use client';

import type { ButtonHTMLAttributes } from 'react';

export interface CitationChipData {
  documentId: string;
  chunkId: string;
  title: string;
  ordinal: number;
  page?: number | null;
}

export interface CitationChipProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  citation: CitationChipData;
}

/**
 * Compact citation chip shared by Web and Desktop webviews. The host app
 * decides what happens on click (document jump, side panel, etc.).
 */
export function CitationChip({ citation, style, ...rest }: CitationChipProps) {
  const label =
    citation.page !== null && citation.page !== undefined
      ? `${citation.title} · p.${citation.page}`
      : `${citation.title} · §${citation.ordinal + 1}`;

  return (
    <button
      type="button"
      data-sf-citation-chip=""
      style={{
        border: '1px solid var(--sf-color-rule)',
        background: 'var(--sf-color-paper)',
        color: 'var(--sf-color-cobalt)',
        borderRadius: '999px',
        padding: '4px 10px',
        fontFamily: 'var(--sf-font-ui)',
        fontSize: '12px',
        lineHeight: 1.3,
        cursor: 'pointer',
        ...style,
      }}
      {...rest}
    >
      {label}
    </button>
  );
}
