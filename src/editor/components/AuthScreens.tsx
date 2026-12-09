'use client';

import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogOut,
  PowerOff,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { DiscordIcon } from '@/components/site/icons';
import { Logo } from '@/components/site/logo';
import { signInWithDiscord, signInWithToken, signOut } from '@/lib/auth/client';
import type { PolicySummary } from '@/lib/auth/policy';
import { cn } from '@/lib/cn';
import type { Strings } from '@/lib/strings';
import { useStrings } from '../strings';

/** The site's mark and name, as the navbar shows them. */
export interface Brand {
  name: string;
  src?: string;
  showName?: boolean;
}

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

/**
 * The page around every sign-in screen: the site's own mark, so it is clear
 * whose editor this is, a way back to the docs, and the card in the middle
 * of a faint wash of the accent colour.
 */
function Screen({ brand, children, below }: { brand: Brand; children: ReactNode; below?: ReactNode }) {
  const t = useStrings().auth;

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-fd-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_32rem_at_50%_-8rem,color-mix(in_oklab,var(--color-fd-primary)_16%,transparent),transparent_70%)]"
      />

      <header className="flex items-center justify-between gap-4 px-6 py-5">
        <Link href="/docs" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-fd-primary/50">
          <Logo {...brand} />
        </Link>
        <Link
          href="/docs"
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          <ArrowLeft className="size-4" />
          {t.backToDocs}
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 pb-20">
        <div className="w-full max-w-sm">
          <div className="rounded-2xl border border-fd-border bg-fd-card/90 p-7 shadow-xl shadow-black/5 backdrop-blur-sm">
            {children}
          </div>
          {below}
        </div>
      </main>
    </div>
  );
}

function Badge({ tone, children }: { tone: 'primary' | 'error' | 'muted'; children: ReactNode }) {
  return (
    <div
      className={cn(
        'mb-5 flex size-11 items-center justify-center rounded-xl ring-1 [&_svg]:size-5',
        tone === 'primary' && 'bg-fd-primary/10 text-fd-primary ring-fd-primary/20',
        tone === 'error' && 'bg-fd-error/10 text-fd-error ring-fd-error/20',
        tone === 'muted' && 'bg-fd-muted text-fd-muted-foreground ring-fd-border',
      )}
    >
      {children}
    </div>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="mt-4 flex items-start gap-2 rounded-xl border border-fd-error/30 bg-fd-error/10 px-3 py-2 text-sm text-fd-error"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** The fine print under the card, with the shield that says what it is about. */
function Note({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 flex items-start gap-2 px-1 text-xs leading-relaxed text-fd-muted-foreground">
      <ShieldCheck className="mt-px size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function SignInScreen({
  brand,
  policy,
  methods,
}: {
  brand: Brand;
  policy: PolicySummary;
  methods: { discord: boolean; token: boolean };
}) {
  const t = useStrings().auth;
  const [busy, setBusy] = useState<'discord' | 'token' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [visible, setVisible] = useState(false);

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
    <Screen brand={brand} below={<Note>{methods.discord ? t.scope : t.tokenScope}</Note>}>
      <Badge tone="primary">
        <LockKeyhole />
      </Badge>

      <h1 className="text-2xl font-semibold tracking-tight">{t.signInTitle}</h1>
      <p className="mt-1.5 text-sm text-fd-muted-foreground">{policyText(policy, t.policy)}</p>

      {methods.discord ? (
        <button
          type="button"
          onClick={start}
          disabled={busy !== null}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5865F2] px-4 py-2.5 font-medium text-white shadow-sm transition-[opacity,transform] hover:opacity-90 active:scale-[0.99] disabled:opacity-60"
        >
          {busy === 'discord' ? <Loader2 className="size-4 animate-spin" /> : <DiscordIcon className="size-4.5" />}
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
          <div className="relative mt-1.5">
            <input
              id="editor-token"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              spellCheck={false}
              // the only way in, so the field is ready to paste into
              autoFocus={!methods.discord}
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder={t.tokenPlaceholder}
              aria-invalid={error ? true : undefined}
              className="w-full rounded-xl border border-fd-border bg-fd-background py-2.5 ps-3 pe-10 font-mono text-sm outline-none transition-colors focus:border-fd-primary/60 focus:ring-2 focus:ring-fd-primary/20 aria-invalid:border-fd-error/60 aria-invalid:focus:ring-fd-error/20"
            />
            <button
              type="button"
              onClick={() => setVisible((shown) => !shown)}
              aria-label={visible ? t.hideToken : t.showToken}
              title={visible ? t.hideToken : t.showToken}
              className="absolute inset-y-0 end-0 flex items-center rounded-e-xl px-3 text-fd-muted-foreground hover:text-fd-foreground"
            >
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={busy !== null || !token.trim()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-fd-primary px-4 py-2.5 text-sm font-medium text-fd-primary-foreground shadow-sm transition-[opacity,transform] hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
          >
            {busy === 'token' ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
            {t.signInWithToken}
          </button>
        </form>
      ) : null}

      {error ? <Problem>{error}</Problem> : null}
    </Screen>
  );
}

export function AccessDeniedScreen({
  brand,
  name,
  image,
  reason,
  policy,
  roles,
}: {
  brand: Brand;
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
    <Screen brand={brand} below={<Note>{policyText(policy, t.policy)}</Note>}>
      <Badge tone="error">
        <ShieldX />
      </Badge>

      <h1 className="text-2xl font-semibold tracking-tight">{t.deniedTitle}</h1>

      <div className="mt-5 flex items-center gap-3 rounded-xl border border-fd-border bg-fd-background/60 p-3">
        {image ? (
          // a plain img: the avatar host is not in the Next image config
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="size-9 rounded-full" />
        ) : (
          <span className="size-9 rounded-full bg-fd-muted" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
      </div>

      <Problem>{reason}</Problem>

      {roles.length > 0 ? (
        <details className="mt-4 text-xs text-fd-muted-foreground">
          <summary className="cursor-pointer select-none hover:text-fd-foreground">{t.roles(roles.length)}</summary>
          <ul className="mt-2 space-y-0.5 font-mono break-all">
            {roles.map((role) => (
              <li key={role}>{role}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <button
        type="button"
        onClick={leave}
        disabled={busy}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-fd-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
        {t.signOut}
      </button>
    </Screen>
  );
}

export function EditorDisabledScreen({ brand, reason }: { brand: Brand; reason: string }) {
  const t = useStrings().auth;

  return (
    <Screen brand={brand}>
      <Badge tone="muted">
        <PowerOff />
      </Badge>

      <h1 className="text-2xl font-semibold tracking-tight">{t.disabledTitle}</h1>
      <p className="mt-2 text-sm text-fd-muted-foreground">{reason}</p>

      <p className="mt-5 rounded-xl border border-fd-border bg-fd-background/60 px-3 py-2.5 text-xs leading-relaxed text-fd-muted-foreground">
        {t.disabledHint('DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'FUMAWEB_EDITOR_TOKENS')}
      </p>
    </Screen>
  );
}
