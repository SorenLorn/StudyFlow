'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Input } from '@studyflow/ui';
import { Wordmark } from '@/components/Wordmark';
import { api, getErrorMessage } from '@/lib/api';

type Mode = 'signin' | 'register';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api.auth
      .me()
      .then(() => {
        if (active) router.replace('/workspaces');
      })
      .catch(() => {
        // Not signed in yet; stay on this page.
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await api.auth.register({ email, password, displayName });
      } else {
        await api.auth.login({ email, password });
      }
      router.replace('/workspaces');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode() {
    setMode((current) => (current === 'signin' ? 'register' : 'signin'));
    setError(null);
  }

  return (
    <main className="sf-auth">
      <section className="sf-auth-brand graph-paper" aria-label="About StudyFlow">
        <Wordmark />
        <div className="sf-auth-brand-copy">
          <p className="sf-eyebrow">Study workspace</p>
          <h1 className="sf-auth-headline">A quiet desk for the work of understanding.</h1>
          <p className="sf-auth-sub">
            Notes, collections, and workspaces arranged so your thinking has somewhere to live.
          </p>
          <ul className="sf-auth-points">
            <li>Write notes in Markdown</li>
            <li>Group them into collections</li>
            <li>Keep each subject in its own workspace</li>
          </ul>
        </div>
        <p className="sf-auth-footnote">Phase 1 · accounts, workspaces, and notes</p>
      </section>

      <section className="sf-auth-panel">
        <Card className="sf-auth-card">
          <h2 className="sf-card-title">{mode === 'signin' ? 'Sign in' : 'Create your account'}</h2>
          <p className="sf-card-sub">
            {mode === 'signin'
              ? 'Welcome back. Pick up where you left off.'
              : 'One account keeps your workspaces and notes together.'}
          </p>
          <form onSubmit={handleSubmit} noValidate className="sf-form">
            {mode === 'register' ? (
              <Input
                label="Name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="name"
                required
                maxLength={80}
              />
            ) : null}
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              maxLength={254}
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
              hint={mode === 'register' ? 'At least 8 characters.' : undefined}
            />
            {error ? <Alert kind="error">{error}</Alert> : null}
            <Button type="submit" loading={submitting} fullWidth>
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
          </form>
          <p className="sf-switch">
            {mode === 'signin' ? 'New to StudyFlow?' : 'Already have an account?'}{' '}
            <button type="button" className="sf-text-button" onClick={switchMode}>
              {mode === 'signin' ? 'Create an account' : 'Sign in'}
            </button>
          </p>
        </Card>
      </section>
    </main>
  );
}
