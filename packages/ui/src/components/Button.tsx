'use client';

import { forwardRef } from 'react';
import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_STYLES: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    background: 'var(--sf-color-cobalt)',
    color: '#ffffff',
    border: '1px solid transparent',
  },
  secondary: {
    background: 'var(--sf-color-surface)',
    color: 'var(--sf-color-ink)',
    border: '1px solid var(--sf-color-rule-strong)',
  },
  ghost: {
    background: 'transparent',
    color: 'var(--sf-color-ink-soft)',
    border: '1px solid transparent',
  },
  danger: {
    background: 'var(--sf-color-danger)',
    color: '#ffffff',
    border: '1px solid transparent',
  },
};

const SIZE_STYLES: Record<ButtonSize, React.CSSProperties> = {
  sm: { padding: '6px 10px', fontSize: '12.5px', minHeight: '32px' },
  md: { padding: '9px 16px', fontSize: '14px', minHeight: '40px' },
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    disabled,
    children,
    type = 'button',
    style,
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      data-sf-button=""
      data-variant={variant}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        width: fullWidth ? '100%' : undefined,
        borderRadius: 'var(--sf-radius-md)',
        fontFamily: 'var(--sf-font-ui)',
        fontWeight: 600,
        letterSpacing: '0.01em',
        cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled || loading ? 0.6 : 1,
        ...VARIANT_STYLES[variant],
        ...SIZE_STYLES[size],
        ...style,
      }}
      {...rest}
    >
      {loading ? 'Working…' : children}
    </button>
  );
});
