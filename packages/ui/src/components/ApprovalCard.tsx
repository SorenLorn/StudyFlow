'use client';

import { Button } from './Button';

export interface ApprovalRequestData {
  id: string;
  tool: string;
  scope: string;
  summary?: string;
}

export interface ApprovalCardProps {
  approval: ApprovalRequestData;
  onResolve: (decision: 'approve' | 'deny') => void;
  busy?: boolean;
}

/**
 * Human-in-the-loop approval card for sensitive tool calls. The host supplies
 * the pending approval details and handles the approve/deny API call.
 */
export function ApprovalCard({ approval, onResolve, busy = false }: ApprovalCardProps) {
  return (
    <section
      role="alert"
      data-sf-approval-card=""
      style={{
        borderTop: '1px solid var(--sf-color-rule)',
        padding: '14px 20px',
        background: 'rgba(255, 214, 102, 0.16)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '16px',
        flexWrap: 'wrap',
      }}
    >
      <div>
        <p
          style={{
            margin: '0 0 6px',
            fontFamily: 'var(--sf-font-mono)',
            fontSize: '11.5px',
            fontWeight: 600,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: 'var(--sf-color-cobalt)',
          }}
        >
          Approval required
        </p>
        <p style={{ margin: '0 0 4px', fontWeight: 600, color: 'var(--sf-color-ink)' }}>
          {approval.summary || approval.tool}
        </p>
        <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--sf-color-ink-soft)' }}>
          Tool <span style={{ fontFamily: 'var(--sf-font-mono)' }}>{approval.tool}</span> · scope{' '}
          <span style={{ fontFamily: 'var(--sf-font-mono)' }}>{approval.scope}</span>
        </p>
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Button size="sm" onClick={() => onResolve('approve')} loading={busy} disabled={busy}>
          Approve
        </Button>
        <Button size="sm" variant="secondary" onClick={() => onResolve('deny')} disabled={busy}>
          Deny
        </Button>
      </div>
    </section>
  );
}
