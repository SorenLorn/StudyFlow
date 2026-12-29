'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import { CitationChip, type CitationChipData } from './CitationChip';

export interface ChatMessageProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  role: 'user' | 'assistant';
  /** Label shown above the message, usually the user or agent name. */
  authorLabel?: string;
  text: string;
  citations?: CitationChipData[];
  failed?: boolean;
  /** Optional markdown renderer supplied by the host (keeps UI package dependency-free). */
  renderMarkdown?: (text: string) => ReactNode;
  onCitationClick?: (citation: CitationChipData) => void;
  /** Placeholder shown before the first token arrives. */
  pendingLabel?: string;
}

export function ChatMessage({
  role,
  authorLabel,
  text,
  citations = [],
  failed = false,
  renderMarkdown,
  onCitationClick,
  pendingLabel = 'Waiting for the first token…',
  style,
  ...rest
}: ChatMessageProps) {
  const isUser = role === 'user';
  const borderColor = failed
    ? 'var(--sf-color-danger)'
    : isUser
      ? 'var(--sf-color-cobalt)'
      : 'var(--sf-color-marker)';

  return (
    <article
      data-sf-chat-message={role}
      style={{
        borderLeft: `3px solid ${borderColor}`,
        padding: '4px 0 4px 14px',
        ...style,
      }}
      {...rest}
    >
      <p
        style={{
          margin: '0 0 4px',
          fontFamily: 'var(--sf-font-mono)',
          fontSize: '11.5px',
          fontWeight: 600,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'var(--sf-color-cobalt)',
        }}
      >
        {authorLabel ?? (isUser ? 'You' : 'Assistant')}
      </p>

      {isUser ? (
        <p
          style={{
            margin: 0,
            whiteSpace: 'pre-wrap',
            lineHeight: 1.6,
            fontFamily: 'var(--sf-font-ui)',
            color: 'var(--sf-color-ink)',
          }}
        >
          {text}
        </p>
      ) : (
        <div
          style={{
            fontFamily: 'var(--sf-font-ui)',
            lineHeight: 1.6,
            color: 'var(--sf-color-ink)',
          }}
        >
          {text ? (
            renderMarkdown ? (
              renderMarkdown(text)
            ) : (
              <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{text}</p>
            )
          ) : (
            <p style={{ margin: 0, color: 'var(--sf-color-ink-soft)', fontSize: '13px' }}>
              {pendingLabel}
            </p>
          )}
        </div>
      )}

      {citations.length > 0 ? (
        <div
          aria-label="Citations"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}
        >
          {citations.map((citation) => (
            <CitationChip
              key={`${citation.documentId}:${citation.chunkId}`}
              citation={citation}
              onClick={onCitationClick ? () => onCitationClick(citation) : undefined}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}
