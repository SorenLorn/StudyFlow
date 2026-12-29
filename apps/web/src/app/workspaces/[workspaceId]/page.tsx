'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import { Alert, Button, Card, Input } from '@studyflow/ui';
import type { Collection, Note, NoteSummary, Workspace } from '@studyflow/sdk';
import { isStudyFlowApiError } from '@studyflow/sdk';
import { Wordmark } from '@/components/Wordmark';
import { api, getErrorMessage, isUnauthenticated } from '@/lib/api';
import { formatDate } from '@/lib/format';

type EditorMode = 'write' | 'preview';

export default function WorkspacePage() {
  const router = useRouter();
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [notesRefreshKey, setNotesRefreshKey] = useState(0);

  const [filterCollectionId, setFilterCollectionId] = useState<string | null>(null);
  const [showCollectionForm, setShowCollectionForm] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [collectionError, setCollectionError] = useState<string | null>(null);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [draftCollectionId, setDraftCollectionId] = useState('');
  const [version, setVersion] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState<EditorMode>('write');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.workspaces.get(workspaceId), api.collections.list(workspaceId)])
      .then(([loadedWorkspace, loadedCollections]) => {
        if (!active) return;
        setWorkspace(loadedWorkspace);
        setCollections(loadedCollections);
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
    let active = true;
    api.notes
      .list(workspaceId, filterCollectionId ? { collectionId: filterCollectionId } : undefined)
      .then((list) => {
        if (!active) return;
        setNotes(list);
        setListError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (isUnauthenticated(err)) {
          router.replace('/login');
          return;
        }
        setListError(getErrorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [workspaceId, filterCollectionId, notesRefreshKey, router]);

  const refreshNotes = useCallback(() => {
    setNotesRefreshKey((key) => key + 1);
  }, []);

  const openNote = useCallback(
    async (noteId: string) => {
      setNoteError(null);
      setConflict(false);
      try {
        const loaded = await api.notes.get(workspaceId, noteId);
        setSelectedNoteId(loaded.id);
        setNote(loaded);
        setTitle(loaded.title);
        setContent(loaded.content);
        setDraftCollectionId(loaded.collectionId ?? '');
        setVersion(loaded.version);
        setDirty(false);
        setMode('write');
      } catch (err) {
        if (isUnauthenticated(err)) {
          router.replace('/login');
          return;
        }
        setNoteError(getErrorMessage(err));
      }
    },
    [workspaceId, router]
  );

  const handleCreateNote = useCallback(async () => {
    setNoteError(null);
    try {
      const created = await api.notes.create(workspaceId, {
        title: 'Untitled note',
        content: '',
        collectionId: filterCollectionId ?? null,
      });
      refreshNotes();
      setSelectedNoteId(created.id);
      setNote(created);
      setTitle(created.title);
      setContent(created.content);
      setDraftCollectionId(created.collectionId ?? '');
      setVersion(created.version);
      setDirty(false);
      setMode('write');
      setConflict(false);
    } catch (err) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      setNoteError(getErrorMessage(err));
    }
  }, [workspaceId, filterCollectionId, refreshNotes, router]);

  async function handleSave() {
    if (!note) return;
    setSaving(true);
    setNoteError(null);
    try {
      const updated = await api.notes.update(workspaceId, note.id, {
        title,
        content,
        collectionId: draftCollectionId === '' ? null : draftCollectionId,
        version,
      });
      setNote(updated);
      setTitle(updated.title);
      setContent(updated.content);
      setDraftCollectionId(updated.collectionId ?? '');
      setVersion(updated.version);
      setDirty(false);
      setConflict(false);
      refreshNotes();
    } catch (err) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      if (isStudyFlowApiError(err) && err.code === 'CONFLICT') {
        setConflict(true);
      }
      setNoteError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteNote() {
    if (!note) return;
    const confirmed = window.confirm(`Delete “${note.title}”? This cannot be undone.`);
    if (!confirmed) return;
    setDeleting(true);
    setNoteError(null);
    try {
      await api.notes.remove(workspaceId, note.id);
      setSelectedNoteId(null);
      setNote(null);
      setDirty(false);
      setConflict(false);
      refreshNotes();
    } catch (err) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      setNoteError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  async function handleCreateCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newCollectionName.trim();
    if (!name) return;
    setCreatingCollection(true);
    setCollectionError(null);
    try {
      const created = await api.collections.create(workspaceId, { name });
      setCollections((previous) => [...previous, created]);
      setNewCollectionName('');
      setShowCollectionForm(false);
    } catch (err) {
      if (isUnauthenticated(err)) {
        router.replace('/login');
        return;
      }
      setCollectionError(getErrorMessage(err));
    } finally {
      setCreatingCollection(false);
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
    <div className="sf-page sf-page-workspace">
      <header className="sf-topbar">
        <Wordmark />
        <Link href="/workspaces" className="sf-back sf-topbar-back">
          ← All workspaces
        </Link>
        <Link href={`/workspaces/${encodeURIComponent(workspaceId)}/chat`} className="sf-back">
          AI Tutor →
        </Link>
      </header>

      <div className="sf-workspace-layout">
        <aside className="sf-rail" aria-label="Workspace navigation">
          <div className="sf-rail-head">
            <p className="sf-eyebrow">Workspace</p>
            <h1 className="sf-workspace-title">{workspace.name}</h1>
            <p className="sf-meta sf-mono">{workspace.role}</p>
          </div>

          <section className="sf-rail-section" aria-label="Collections">
            <div className="sf-rail-section-head">
              <h2 className="sf-rail-heading">Collections</h2>
              <button
                type="button"
                className="sf-text-button"
                onClick={() => setShowCollectionForm((value) => !value)}
              >
                {showCollectionForm ? 'Cancel' : '+ Add'}
              </button>
            </div>
            {showCollectionForm ? (
              <form onSubmit={handleCreateCollection} className="sf-inline-form" noValidate>
                <Input
                  aria-label="Collection name"
                  placeholder="e.g. Chapter 4"
                  value={newCollectionName}
                  onChange={(event) => setNewCollectionName(event.target.value)}
                  maxLength={120}
                />
                <Button size="sm" type="submit" loading={creatingCollection}>
                  Add
                </Button>
              </form>
            ) : null}
            {collectionError ? <Alert kind="error">{collectionError}</Alert> : null}
            <ul className="sf-collection-list">
              <li>
                <button
                  type="button"
                  className={`sf-collection-item ${filterCollectionId === null ? 'is-active' : ''}`}
                  onClick={() => setFilterCollectionId(null)}
                >
                  All notes
                </button>
              </li>
              {collections.map((collection) => (
                <li key={collection.id}>
                  <button
                    type="button"
                    className={`sf-collection-item ${filterCollectionId === collection.id ? 'is-active' : ''}`}
                    onClick={() => setFilterCollectionId(collection.id)}
                  >
                    {collection.name}
                  </button>
                </li>
              ))}
            </ul>
            {collections.length === 0 ? (
              <p className="sf-muted sf-small">
                No collections yet. Add one to group related notes.
              </p>
            ) : null}
          </section>

          <section className="sf-rail-section sf-rail-notes" aria-label="Notes">
            <div className="sf-rail-section-head">
              <h2 className="sf-rail-heading">Notes</h2>
              <Button size="sm" variant="secondary" onClick={() => void handleCreateNote()}>
                New note
              </Button>
            </div>
            {listError ? <Alert kind="error">{listError}</Alert> : null}
            {notes.length === 0 ? (
              <p className="sf-muted sf-small">No notes here yet.</p>
            ) : (
              <ul className="sf-note-list">
                {notes.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`sf-note-item ${selectedNoteId === item.id ? 'is-active' : ''}`}
                      aria-current={selectedNoteId === item.id ? 'true' : undefined}
                      onClick={() => void openNote(item.id)}
                    >
                      <span className="sf-note-item-title">{item.title}</span>
                      <span className="sf-note-item-meta sf-mono">
                        v{item.version} · {formatDate(item.updatedAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <section className="sf-editor-pane" aria-label="Note editor">
          {note ? (
            <Card padded={false} className="sf-editor-sheet">
              <div className="sf-editor-head">
                <input
                  className="sf-title-input"
                  aria-label="Note title"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setDirty(true);
                  }}
                  maxLength={200}
                  placeholder="Untitled note"
                />
                <div className="sf-editor-meta">
                  <span className="sf-mono sf-meta">
                    v{version} · saved {formatDate(note.updatedAt)}
                  </span>
                  <label className="sf-select-label">
                    <span>Collection</span>
                    <select
                      className="sf-select"
                      value={draftCollectionId}
                      onChange={(event) => {
                        setDraftCollectionId(event.target.value);
                        setDirty(true);
                      }}
                    >
                      <option value="">No collection</option>
                      {collections.map((collection) => (
                        <option key={collection.id} value={collection.id}>
                          {collection.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="sf-editor-toolbar">
                  <div className="sf-segmented" role="tablist" aria-label="Editor mode">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'write'}
                      className={`sf-seg ${mode === 'write' ? 'is-active' : ''}`}
                      onClick={() => setMode('write')}
                    >
                      Write
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'preview'}
                      className={`sf-seg ${mode === 'preview' ? 'is-active' : ''}`}
                      onClick={() => setMode('preview')}
                    >
                      Preview
                    </button>
                  </div>
                  <div className="sf-toolbar-right">
                    {dirty ? <span className="sf-unsaved">Unsaved changes</span> : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleDeleteNote()}
                      loading={deleting}
                      disabled={saving}
                    >
                      Delete
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void handleSave()}
                      loading={saving}
                      disabled={deleting || !dirty}
                    >
                      Save note
                    </Button>
                  </div>
                </div>
              </div>

              {conflict ? (
                <div className="sf-editor-alert">
                  <Alert kind="error">
                    This note was changed elsewhere. Reload the latest version to keep going.{' '}
                    <button
                      type="button"
                      className="sf-text-button"
                      onClick={() => void openNote(note.id)}
                    >
                      Reload latest
                    </button>
                  </Alert>
                </div>
              ) : noteError ? (
                <div className="sf-editor-alert">
                  <Alert kind="error">{noteError}</Alert>
                </div>
              ) : null}

              {mode === 'write' ? (
                <textarea
                  className="sf-note-textarea"
                  aria-label="Note content"
                  value={content}
                  onChange={(event) => {
                    setContent(event.target.value);
                    setDirty(true);
                  }}
                  placeholder="Start writing in Markdown…"
                  spellCheck
                />
              ) : (
                <div className="sf-note-preview">
                  {content.trim() ? (
                    <ReactMarkdown>{content}</ReactMarkdown>
                  ) : (
                    <p className="sf-muted">Nothing to preview yet.</p>
                  )}
                </div>
              )}
            </Card>
          ) : (
            <div className="sf-editor-empty">
              <p className="sf-empty-title">No note open</p>
              <p className="sf-muted">
                Choose a note from the index on the left, or start a new one.
              </p>
              <Button variant="secondary" onClick={() => void handleCreateNote()}>
                New note
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
