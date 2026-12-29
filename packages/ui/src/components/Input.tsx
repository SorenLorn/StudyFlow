'use client';

import { forwardRef, useId } from 'react';
import type { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string | null;
}

export function controlStyle(error?: string | null): React.CSSProperties {
  return {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    padding: '10px 12px',
    fontFamily: 'var(--sf-font-ui)',
    fontSize: '14px',
    lineHeight: 1.4,
    color: 'var(--sf-color-ink)',
    background: 'var(--sf-color-surface)',
    border: `1px solid ${error ? 'var(--sf-color-danger)' : 'var(--sf-color-rule-strong)'}`,
    borderRadius: 'var(--sf-radius-md)',
  };
}

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      style={{
        display: 'block',
        marginBottom: '5px',
        fontFamily: 'var(--sf-font-ui)',
        fontSize: '12.5px',
        fontWeight: 600,
        letterSpacing: '0.02em',
        color: 'var(--sf-color-ink-soft)',
      }}
    >
      {children}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, id, style, ...rest },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div style={{ width: '100%' }}>
      {label ? <FieldLabel htmlFor={inputId}>{label}</FieldLabel> : null}
      <input
        ref={ref}
        id={inputId}
        data-sf-control=""
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        style={{ ...controlStyle(error), ...style }}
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
