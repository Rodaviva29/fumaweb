'use client';

import { KeyRound, Loader2, LockKeyhole, ShieldX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DiscordIcon } from '@/components/site/icons';
import { signInWithDiscord, signInWithToken, signOut } from '@/lib/auth/client';
import type { PolicySummary } from '@/lib/auth/policy';
import type { Strings } from '@/lib/strings';
import { useStrings } from '../strings';

/** Who may edit, in the editor's language. */
function policyText(policy: PolicySummary, t: Strings['auth']['policy']): string {
  if (policy.discord === 'none') {
    if (policy.token) return t.tokenOnly;
    return policy.unprotected ? t.unprotected : t.disabled;
  }

  const discord =
    policy.discord === 'account'
      ? t.anyAccount
      : policy.discord === 'guild'
        ? t.guildMembers
        : t.guildRoles(policy.roleCount);

  return policy.token ? `${discord} ${t.tokenToo}` : discord;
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
  policy: PolicySummary;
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
      <p className="mt-1 text-sm text-fd-muted-foreground">{policyText(policy, t.policy)}</p>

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
            <DiscordIcon className="size-4.5" />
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
  policy: PolicySummary;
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
      <p className="mt-2 text-sm text-fd-muted-foreground">{policyText(policy, t.policy)}</p>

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
