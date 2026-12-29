'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Input } from '@studyflow/ui';
import type { User, Workspace } from '@studyflow/sdk';
import { Wordmark } from '@/components/Wordmark';
import { api, getErrorMessage, isUnauthenticated } from '@/lib/api';
import { formatDate } from '@/lib/format';

export default function WorkspacesPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [me, list] = await Promise.all([api.auth.me(), api.workspaces.list()]);
      setUser(me);
      setWorkspaces(list.items);
      setError(null);
    } catch (err) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setCreating(true);
    try {
      const trimmedDescription = description.trim();
      const workspace = await api.workspaces.create({
        name,
        description: trimmedDescription ? trimmedDescription : undefined,
      });
      setWorkspaces((previous) => [workspace, ...previous]);
      setName('');
      setDescription('');
      setShowForm(false);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  async function handleLogout() {
    try {
      await api.auth.logout();
    } finally {
      router.replace('/login');
    }
  }

  return (
    <div className="sf-page">
      <header className="sf-topbar">
        <Wordmark />
        <div className="sf-topbar-right">
          {user ? <span className="sf-user">{user.displayName}</span> : null}
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            Sign out
          </Button>
        </div>
      </header>

      <main className="sf-main">
        <div className="sf-title-row">
          <div>
            <p className="sf-eyebrow">Your desk</p>
            <h1 className="sf-h1">Workspaces</h1>
            <p className="sf-lede">
              Each workspace holds one subject — its notes and the collections that organize them.
            </p>
          </div>
          <Button onClick={() => setShowForm((value) => !value)}>
            {showForm ? 'Close' : 'New workspace'}
          </Button>
        </div>

        {error ? <Alert kind="error">{error}</Alert> : null}

        {showForm ? (
          <Card className="sf-create-card">
            <form onSubmit={handleCreate} noValidate className="sf-form">
              <div className="sf-form-grid">
                <Input
                  label="Workspace name"
                  placeholder="e.g. Cell Biology"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                  required
                />
                <Input
                  label="Description (optional)"
                  placeholder="What are you studying here?"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                />
              </div>
              {formError ? <Alert kind="error">{formError}</Alert> : null}
              <div className="sf-form-actions">
                <Button type="submit" loading={creating}>
                  Create workspace
                </Button>
              </div>
            </form>
          </Card>
        ) : null}

        {loading ? (
          <p className="sf-muted">Loading workspaces…</p>
        ) : workspaces.length === 0 ? (
          <Card className="sf-empty">
            <p className="sf-empty-title">No workspaces yet</p>
            <p className="sf-muted">
              Create a workspace to start writing notes. You can add collections inside it to keep
              related notes together.
            </p>
            {!showForm ? (
              <Button variant="secondary" onClick={() => setShowForm(true)}>
                Create a workspace
              </Button>
            ) : null}
          </Card>
        ) : (
          <ul className="sf-grid">
            {workspaces.map((workspace) => (
              <li key={workspace.id}>
                <Link href={`/workspaces/${workspace.id}`} className="sf-workspace-card">
                  <span className="sf-role-tab">{workspace.role}</span>
                  <h2 className="sf-workspace-name">{workspace.name}</h2>
                  <p className="sf-workspace-desc">
                    {workspace.description || 'No description yet.'}
                  </p>
                  <p className="sf-meta sf-mono">Updated {formatDate(workspace.updatedAt)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
