import type { HTMLAttributes } from 'react';

export type AlertKind = 'error' | 'success' | 'info';

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  kind?: AlertKind;
}

const KIND_STYLES: Record<AlertKind, { background: string; border: string; color: string }> = {
  error: {
    background: 'var(--sf-color-danger-soft)',
    border: 'var(--sf-color-danger)',
    color: 'var(--sf-color-danger-strong)',
  },
  success: {
    background: 'var(--sf-color-teal-soft)',
    border: 'var(--sf-color-teal)',
    color: 'var(--sf-color-teal)',
  },
  info: {
    background: 'var(--sf-color-cobalt-soft)',
    border: 'var(--sf-color-cobalt)',
    color: 'var(--sf-color-cobalt-strong)',
  },
};

export function Alert({ kind = 'info', style, children, ...rest }: AlertProps) {
  const palette = KIND_STYLES[kind];
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      style={{
        padding: '10px 14px',
        fontFamily: 'var(--sf-font-ui)',
        fontSize: '13.5px',
        lineHeight: 1.45,
        color: palette.color,
        background: palette.background,
        borderLeft: `3px solid ${palette.border}`,
        borderRadius: 'var(--sf-radius-sm)',
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
