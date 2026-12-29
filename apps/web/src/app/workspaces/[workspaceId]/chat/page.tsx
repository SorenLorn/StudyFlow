'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import { Alert, Button, Card } from '@studyflow/ui';
import type {
  AgentType,
  Citation,
  RunPolicy,
  RunStreamEvent,
  ToolApproval,
  Workspace,
} from '@studyflow/sdk';
import { Wordmark } from '@/components/Wordmark';
import { api, getErrorMessage, isUnauthenticated } from '@/lib/api';

const AGENTS: { value: AgentType; label: string }[] = [
  { value: 'tutor', label: 'Socratic tutor' },
  { value: 'explainer', label: 'Explainer' },
  { value: 'quiz', label: 'Quiz generator' },
  { value: 'reviewer', label: 'Review assistant' },
  { value: 'researcher', label: 'Research assistant' },
];

const POLICIES: { value: RunPolicy; label: string }[] = [
  { value: 'ask', label: 'Ask — retrieval only' },
  { value: 'plan', label: 'Plan — propose steps' },
  { value: 'craft', label: 'Craft — tools with approval' },
];

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations: Citation[];
  failed?: boolean;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export default function WorkspaceChatPage() {
  const router = useRouter();
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [agent, setAgent] = useState<AgentType>('tutor');
  const [policy, setPolicy] = useState<RunPolicy>('ask');
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [runStatus, setRunStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState<ToolApproval | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [activity, setActivity] = useState<string | null>(null);

  const assistantIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.workspaces
      .get(workspaceId)
      .then((loaded) => {
        if (!active) return;
        setWorkspace(loaded);
        setPageError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (isUnauthenticated(err)) {
          router.replace('/login');
          return;
        }
        setPageError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, router]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const updateAssistant = useCallback(
    (assistantId: string, updater: (message: ChatMessage) => ChatMessage) => {
      setMessages((previous) =>
        previous.map((message) => (message.id === assistantId ? updater(message) : message))
      );
    },
    []
  );

  const handleStreamEvent = useCallback(
    (assistantId: string, event: RunStreamEvent) => {
      switch (event.event) {
        case 'run.started':
          setRunStatus('RUNNING');
          setActivity(null);
          break;
        case 'message.delta':
          updateAssistant(assistantId, (message) => ({
            ...message,
            text: message.text + event.data.textDelta,
          }));
          break;
        case 'tool.call':
          setActivity(`Calling ${event.data.tool}…`);
          break;
        case 'tool.result':
          setActivity(`${event.data.tool}: ${event.data.status}`);
          break;
        case 'tool.approval.required':
          setPendingApproval(event.data);
          setRunStatus('WAITING_APPROVAL');
          setActivity(`Waiting for approval: ${event.data.tool}`);
          break;
        case 'tool.approval.resolved':
          setPendingApproval(null);
          setRunStatus(
            event.data.status === 'APPROVED' || event.data.status === 'DENIED'
              ? 'RUNNING'
              : (runStatus ?? 'RUNNING')
          );
          setActivity(`Approval ${event.data.status.toLowerCase()}: ${event.data.tool}`);
          break;
        case 'citation':
          updateAssistant(assistantId, (message) => {
            const exists = message.citations.some(
              (citation) =>
                citation.chunkId === event.data.chunkId &&
                citation.documentId === event.data.documentId
            );
            return exists ? message : { ...message, citations: [...message.citations, event.data] };
          });
          break;
        case 'run.completed':
          setRunStatus('SUCCEEDED');
          setPendingApproval(null);
          setActivity(null);
          setBusy(false);
          break;
        case 'run.failed':
          setRunStatus('FAILED');
          setPendingApproval(null);
          setActivity(null);
          setError(event.data.error.message);
          updateAssistant(assistantId, (message) => ({
            ...message,
            failed: true,
            text: message.text || `Run failed: ${event.data.error.message}`,
          }));
          setBusy(false);
          break;
        case 'run.cancelled':
          setRunStatus('CANCELLED');
          setPendingApproval(null);
          setActivity(null);
          setBusy(false);
          break;
        default:
          break;
      }
    },
    [runStatus, updateAssistant]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    const assistantId = newId();
    assistantIdRef.current = assistantId;
    const controller = new AbortController();
    abortRef.current = controller;

    setMessages((previous) => [
      ...previous,
      { id: newId(), role: 'user', text, citations: [] },
      { id: assistantId, role: 'assistant', text: '', citations: [] },
    ]);
    setInput('');
    setError(null);
    setActivity(null);
    setPendingApproval(null);
    setSelectedCitation(null);
    setBusy(true);
    setRunStatus('RUNNING');

    try {
      const run = await api.runs.create({ workspaceId, agent, input: text, policy });
      setRunId(run.id);
      setRunStatus(run.status);
      await api.runs.subscribe(run.id, {
        signal: controller.signal,
        reconnect: true,
        onEvent: (streamEvent) => handleStreamEvent(assistantId, streamEvent),
        onError: (streamError) => setError(streamError.message),
        onReconnect: () => setActivity('Reconnecting to run stream…'),
      });
    } catch (err: unknown) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      if (!controller.signal.aborted) {
        const message = getErrorMessage(err);
        setError(message);
        updateAssistant(assistantId, (assistant) => ({
          ...assistant,
          failed: true,
          text: assistant.text || `Run failed: ${message}`,
        }));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
      setActivity(null);
    }
  }

  async function handleCancel() {
    if (!runId) return;
    try {
      await api.runs.cancel(runId);
      setRunStatus('CANCELLED');
      setPendingApproval(null);
      setBusy(false);
      setActivity(null);
      abortRef.current?.abort();
    } catch (err: unknown) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      setError(getErrorMessage(err));
    }
  }

  async function handleApproval(decision: 'approve' | 'deny') {
    if (!runId || !pendingApproval) return;
    setApprovalBusy(true);
    setError(null);
    try {
      const resolved = await api.runs.resolveApproval(runId, {
        approvalId: pendingApproval.id,
        decision,
        scope: pendingApproval.scope,
      });
      setPendingApproval(null);
      setRunStatus(
        resolved.status === 'APPROVED' || resolved.status === 'DENIED'
          ? 'RUNNING'
          : (runStatus ?? 'RUNNING')
      );
    } catch (err: unknown) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      setError(getErrorMessage(err));
    } finally {
      setApprovalBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="sf-page">
        <header className="sf-topbar">
          <Wordmark />
        </header>
        <main className="sf-main">
          <p className="sf-muted">Opening workspace…</p>
        </main>
      </div>
    );
  }

  if (pageError || !workspace) {
    return (
      <div className="sf-page">
        <header className="sf-topbar">
          <Wordmark />
        </header>
        <main className="sf-main">
          <Alert kind="error">{pageError ?? 'Workspace not found.'}</Alert>
          <p style={{ marginTop: '16px' }}>
            <Link href="/workspaces" className="sf-back">
              ← Back to workspaces
            </Link>
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="sf-page">
      <header className="sf-topbar">
        <Wordmark />
        <Link
          href={`/workspaces/${encodeURIComponent(workspaceId)}`}
          className="sf-back sf-topbar-back"
        >
          ← Back to notes
        </Link>
      </header>

      <main className="sf-main sf-chat-main">
        <div className="sf-chat-head">
          <div>
            <p className="sf-eyebrow">AI study session</p>
            <h1 className="sf-workspace-title">{workspace.name}</h1>
          </div>
          <div className="sf-chat-status">
            {runStatus ? <span className="sf-mono sf-meta">Run: {runStatus}</span> : null}
            {activity ? <span className="sf-muted sf-small">{activity}</span> : null}
          </div>
        </div>

        {error ? <Alert kind="error">{error}</Alert> : null}

        <Card padded={false} className="sf-chat-card">
          <div className="sf-chat-messages" aria-live="polite">
            {messages.length === 0 ? (
              <div className="sf-chat-empty">
                <p className="sf-empty-title">Start a study session</p>
                <p className="sf-muted">
                  Ask a question about this workspace. Streaming answers, citations, and tool
                  approvals will appear here once the AI service is connected.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <article
                  key={message.id}
                  className={`sf-chat-message ${
                    message.role === 'user' ? 'sf-chat-user' : 'sf-chat-assistant'
                  } ${message.failed ? 'is-failed' : ''}`}
                >
                  <p className="sf-eyebrow sf-chat-role">
                    {message.role === 'user' ? 'You' : agent}
                  </p>
                  {message.role === 'assistant' ? (
                    <div className="sf-chat-markdown">
                      {message.text ? (
                        <ReactMarkdown>{message.text}</ReactMarkdown>
                      ) : (
                        <p className="sf-muted sf-small">Waiting for the first token…</p>
                      )}
                    </div>
                  ) : (
                    <p className="sf-chat-text">{message.text}</p>
                  )}
                  {message.citations.length > 0 ? (
                    <div className="sf-chat-citations" aria-label="Citations">
                      {message.citations.map((citation) => (
                        <button
                          key={`${citation.documentId}:${citation.chunkId}`}
                          type="button"
                          className="sf-citation-chip"
                          onClick={() => setSelectedCitation(citation)}
                        >
                          {citation.title}
                          {citation.page !== null && citation.page !== undefined
                            ? ` · p.${citation.page}`
                            : ` · §${citation.ordinal + 1}`}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </div>

          {selectedCitation ? (
            <div className="sf-chat-citation-detail">
              <p className="sf-small">
                Citation: <strong>{selectedCitation.title}</strong> · chunk{' '}
                <span className="sf-mono">{selectedCitation.chunkId}</span> · ordinal{' '}
                {selectedCitation.ordinal}
                {selectedCitation.page !== null && selectedCitation.page !== undefined
                  ? ` · page ${selectedCitation.page}`
                  : ''}
              </p>
              <p className="sf-muted sf-small">
                Document jump will be enabled when the document content endpoint is added (see
                API_CONTRACT.md §12).
              </p>
              <button
                type="button"
                className="sf-text-button"
                onClick={() => setSelectedCitation(null)}
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {pendingApproval ? (
            <div className="sf-chat-approval" role="alert">
              <div>
                <p className="sf-eyebrow">Approval required</p>
                <p className="sf-chat-approval-title">
                  {pendingApproval.summary || pendingApproval.tool}
                </p>
                <p className="sf-muted sf-small">
                  Tool <span className="sf-mono">{pendingApproval.tool}</span> · scope{' '}
                  <span className="sf-mono">{pendingApproval.scope}</span>
                </p>
              </div>
              <div className="sf-chat-approval-actions">
                <Button
                  size="sm"
                  onClick={() => void handleApproval('approve')}
                  loading={approvalBusy}
                  disabled={approvalBusy}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleApproval('deny')}
                  disabled={approvalBusy}
                >
                  Deny
                </Button>
              </div>
            </div>
          ) : null}

          <form className="sf-chat-form" onSubmit={handleSubmit}>
            <textarea
              className="sf-chat-input"
              aria-label="Message"
              placeholder="Ask a question about your notes and documents…"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              rows={3}
              maxLength={20000}
              disabled={busy}
            />
            <div className="sf-chat-controls">
              <label className="sf-select-label">
                <span>Agent</span>
                <select
                  className="sf-select"
                  value={agent}
                  onChange={(event) => setAgent(event.target.value as AgentType)}
                  disabled={busy}
                >
                  {AGENTS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sf-select-label">
                <span>Policy</span>
                <select
                  className="sf-select"
                  value={policy}
                  onChange={(event) => setPolicy(event.target.value as RunPolicy)}
                  disabled={busy}
                >
                  {POLICIES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sf-chat-buttons">
                {busy ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCancel()}
                  >
                    Cancel run
                  </Button>
                ) : null}
                <Button type="submit" loading={busy} disabled={busy || input.trim().length === 0}>
                  Send
                </Button>
              </div>
            </div>
          </form>
        </Card>
      </main>
    </div>
  );
}
