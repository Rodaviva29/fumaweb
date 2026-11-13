'use client';

import { KeyRound, Loader2, LockKeyhole, ShieldX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { signInWithDiscord, signInWithToken, signOut } from '@/lib/auth/client';
import { useStrings } from '../strings';

/** Discord's wordmark glyph, so the button is recognisable at a glance. */
function DiscordMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M20.317 4.369a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.6 12.6 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.2 14.2 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .079.009c.12.099.245.198.372.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.891.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.028ZM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
    </svg>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-fd-background p-6">
      <div className="w-full max-w-md rounded-2xl border border-fd-border bg-fd-card p-8 shadow-sm">
        {children}
      </div>
    </div>
  );
}

export function SignInScreen({
  policy,
  methods,
}: {
  policy: string;
  methods: { discord: boolean; token: boolean };
}) {
  const t = useStrings().auth;
  const [busy, setBusy] = useState<'discord' | 'token' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState('');

  const start = async () => {
    setBusy('discord');
    setError(null);
    try {
      await signInWithDiscord('/editor');
    } catch (cause) {
      setBusy(null);
      setError(cause instanceof Error ? cause.message : t.signInFailed);
    }
  };

  const useToken = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token.trim()) return;

    setBusy('token');
    setError(null);
    try {
      await signInWithToken(token);
      window.location.reload();
    } catch (cause) {
      setBusy(null);
      setError(cause instanceof Error ? cause.message : t.tokenInvalid);
    }
  };

  return (
    <Screen>
      <div className="mb-6 flex size-11 items-center justify-center rounded-xl bg-fd-primary/10 text-fd-primary">
        <LockKeyhole className="size-5" />
      </div>

      <h1 className="text-xl font-semibold tracking-tight">{t.signInTitle}</h1>
      <p className="mt-1 text-sm text-fd-muted-foreground">{policy}</p>

      {methods.discord ? (
        <button
          type="button"
          onClick={start}
          disabled={busy !== null}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5865F2] px-4 py-2.5 font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {busy === 'discord' ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <DiscordMark className="size-4.5" />
          )}
          {t.continueWithDiscord}
        </button>
      ) : null}

      {methods.discord && methods.token ? (
        <div className="my-5 flex items-center gap-3 text-xs text-fd-muted-foreground">
          <span className="h-px flex-1 bg-fd-border" />
          {t.or}
          <span className="h-px flex-1 bg-fd-border" />
        </div>
      ) : null}

      {methods.token ? (
        <form onSubmit={useToken} className={methods.discord ? '' : 'mt-6'}>
          <label className="block text-sm font-medium" htmlFor="editor-token">
            {t.tokenLabel}
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="editor-token"
              type="password"
              autoComplete="current-password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder={t.tokenPlaceholder}
              className="min-w-0 flex-1 rounded-xl border border-fd-border bg-fd-background px-3 py-2 font-mono text-sm outline-none focus:border-fd-primary/50"
            />
            <button
              type="submit"
              disabled={busy !== null || !token.trim()}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground disabled:opacity-50"
            >
              {busy === 'token' ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              {t.signInWithToken}
            </button>
          </div>
        </form>
      ) : null}

      {error ? <p className="mt-3 text-sm text-fd-error">{error}</p> : null}

      <p className="mt-6 text-xs leading-relaxed text-fd-muted-foreground">
        {methods.discord ? t.scope : t.tokenScope}
      </p>

      <Link
        href="/docs"
        className="mt-4 inline-block text-sm text-fd-muted-foreground underline hover:text-fd-foreground"
      >
        {t.backToDocs}
      </Link>
    </Screen>
  );
}

export function AccessDeniedScreen({
  name,
  image,
  reason,
  policy,
  roles,
}: {
  name: string;
  image: string | null;
  reason: string;
  policy: string;
  roles: string[];
}) {
  const t = useStrings().auth;
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    setBusy(true);
    await signOut();
    window.location.reload();
  };

  return (
    <Screen>
      <div className="mb-6 flex size-11 items-center justify-center rounded-xl bg-fd-error/10 text-fd-error">
        <ShieldX className="size-5" />
      </div>

      <h1 className="text-xl font-semibold tracking-tight">{t.deniedTitle}</h1>

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-fd-border p-3">
        {image ? (
          // a plain img: the avatar host is not in the Next image config
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="size-8 rounded-full" />
        ) : (
          <span className="size-8 rounded-full bg-fd-muted" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
      </div>

      <p className="mt-4 text-sm text-fd-muted-foreground">{reason}</p>
      <p className="mt-2 text-sm text-fd-muted-foreground">{policy}</p>

      {roles.length > 0 ? (
        <details className="mt-4 text-xs text-fd-muted-foreground">
          <summary className="cursor-pointer">{t.roles(roles.length)}</summary>
          <ul className="mt-2 space-y-0.5 font-mono break-all">
            {roles.map((role) => (
              <li key={role}>{role}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="mt-6 flex items-center gap-2">
        <button
          type="button"
          onClick={leave}
          disabled={busy}
          className="rounded-xl border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent disabled:opacity-60"
        >
          {t.signOut}
        </button>
        <Link
          href="/docs"
          className="rounded-xl px-3 py-1.5 text-sm text-fd-muted-foreground hover:bg-fd-accent"
        >
          {t.backToDocs}
        </Link>
      </div>
    </Screen>
  );
}

export function EditorDisabledScreen({ reason }: { reason: string }) {
  const t = useStrings().auth;

  return (
    <Screen>
      <div className="mb-6 flex size-11 items-center justify-center rounded-xl bg-fd-muted text-fd-muted-foreground">
        <LockKeyhole className="size-5" />
      </div>

      <h1 className="text-xl font-semibold tracking-tight">{t.disabledTitle}</h1>
      <p className="mt-2 text-sm text-fd-muted-foreground">{reason}</p>
      <p className="mt-4 text-xs leading-relaxed text-fd-muted-foreground">
        {t.disabledHint('DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'FUMAWEB_EDITOR_TOKENS')}
      </p>

      <Link
        href="/docs"
        className="mt-6 inline-block text-sm text-fd-muted-foreground underline hover:text-fd-foreground"
      >
        {t.backToDocs}
      </Link>
    </Screen>
  );
}
