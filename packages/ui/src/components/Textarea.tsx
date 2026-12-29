'use client';

import { forwardRef, useId } from 'react';
import type { TextareaHTMLAttributes } from 'react';
import { FieldLabel, controlStyle } from './Input';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string | null;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, id, style, ...rest },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div style={{ width: '100%' }}>
      {label ? <FieldLabel htmlFor={inputId}>{label}</FieldLabel> : null}
      <textarea
        ref={ref}
        id={inputId}
        data-sf-control=""
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        style={{ ...controlStyle(error), resize: 'vertical', ...style }}
        {...rest}
      />
      {error ? (
        <p
          id={`${inputId}-error`}
          role="alert"
          style={{
            margin: '6px 0 0',
            fontFamily: 'var(--sf-font-ui)',
            fontSize: '12.5px',
            color: 'var(--sf-color-danger)',
          }}
        >
          {error}
        </p>
      ) : null}
      {!error && hint ? (
        <p
          id={`${inputId}-hint`}
          style={{
            margin: '6px 0 0',
            fontFamily: 'var(--sf-font-ui)',
            fontSize: '12.5px',
            color: 'var(--sf-color-ink-faint)',
          }}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
});
