import type { HTMLAttributes } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Card({ padded = true, style, children, ...rest }: CardProps) {
  return (
    <div
      style={{
        background: 'var(--sf-color-surface)',
        border: '1px solid var(--sf-color-rule)',
        borderRadius: 'var(--sf-radius-lg)',
        boxShadow: 'var(--sf-shadow-card)',
        padding: padded ? '20px' : undefined,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
