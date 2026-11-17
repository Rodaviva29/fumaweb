'use client';

import { Loader2, Lock, LogIn, LogOut } from 'lucide-react';
import { useState } from 'react';
import { signInWithDiscord, signOut } from '@/lib/auth/client';
import { DiscordIcon } from './icons';

/** Back to the page being read, which is where the reader wanted to be. */
function here(): string {
  return `${window.location.pathname}${window.location.search}`;
}

/** The words of the gate, handed down from the server in the page's language. */
export interface AccessGateText {
  title: string;
  message: string;
  signIn: string;
  signInFailed: string;
  signedInAs: string | null;
  signOut: string;
}

/**
 * What a restricted page shows a reader who may not open it: a way to sign
 * in with Discord, or -- already signed in, without the role -- who they are
 * signed in as and a way out, to come back as somebody else.
 *
 * Drawn in the page's place, inside the docs layout. None of the page is
 * here: it is not rendered for this reader at all, not even its title.
 */
export function AccessGate({
  text,
  canSignIn,
  problem,
}: {
  text: AccessGateText;
  /** Offer the Discord button: there is a sign-in, and they have not used it. */
  canSignIn: boolean;
  /** Why their roles could not be read, when that is what went wrong. */
  problem: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithDiscord(here());
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : text.signInFailed);
    }
  };

  const leave = async () => {
    setBusy(true);
    await signOut();
    window.location.reload();
  };

  return (
    <div
      id="access-gate"
      className="mx-auto flex max-w-md flex-col items-center gap-5 px-6 py-24 text-center"
    >
      <span className="grid size-14 place-items-center rounded-2xl bg-fd-primary/10 text-fd-primary">
        <Lock className="size-6" />
      </span>

      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-balance">{text.title}</h1>
        <p className="text-fd-muted-foreground text-balance">{text.message}</p>
        {problem ? <p className="text-sm text-fd-muted-foreground">{problem}</p> : null}
      </div>

      {canSignIn ? (
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#5865F2] px-4 py-2.5 font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <DiscordIcon className="size-4.5" />}
          {text.signIn}
        </button>
      ) : null}

      {text.signedInAs ? (
        <p className="text-sm text-fd-muted-foreground">
          {text.signedInAs}{' '}
          <button
            type="button"
            onClick={leave}
            disabled={busy}
            className="underline underline-offset-2 hover:text-fd-foreground"
          >
            {text.signOut}
          </button>
        </p>
      ) : null}

      {error ? <p className="text-sm text-fd-error">{error}</p> : null}
    </div>
  );
}

/**
 * The navbar's way in and out, on a site that has restricted pages: without
 * it a reader whose roles open some would only find them by being sent a
 * link to one.
 */
export function ViewerButton({ signedIn, label }: { signedIn: boolean; label: string }) {
  const [busy, setBusy] = useState(false);

  const act = async () => {
    setBusy(true);
    try {
      if (signedIn) {
        await signOut();
        window.location.reload();
      } else {
        await signInWithDiscord(here());
      }
    } catch {
      setBusy(false);
    }
  };

  const Icon = busy ? Loader2 : signedIn ? LogOut : LogIn;

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={act}
      disabled={busy}
      className="inline-flex items-center gap-2 rounded-full p-2 text-sm text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground max-md:w-full max-md:rounded-lg max-md:px-2"
    >
      <Icon className={busy ? 'size-4.5 animate-spin' : 'size-4.5'} />
      <span className="md:hidden">{label}</span>
    </button>
  );
}
