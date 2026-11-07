import { toNextJsHandler } from 'better-auth/next-js';
import { auth, ensureAuthSchema } from '@/lib/auth/server';

export const dynamic = 'force-dynamic';

const handlers = toNextJsHandler(auth);

// The tables are created on first use, so `pnpm dev` is the only setup step.
async function ready() {
  await ensureAuthSchema();
}

export async function GET(request: Request) {
  await ready();
  return handlers.GET(request);
}

export async function POST(request: Request) {
  await ready();
  return handlers.POST(request);
}
