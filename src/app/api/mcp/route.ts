import { NextResponse } from 'next/server';
import { ContentError } from '@/lib/editor/errors';
import { authenticate, mcpEnabled, type McpCaller } from '@/lib/mcp/keys';
import { handleMessage } from '@/lib/mcp/server';

export const dynamic = 'force-dynamic';

/**
 * The MCP endpoint: Streamable HTTP, without sessions or streaming -- every
 * POST carries a JSON-RPC message (or a batch) and gets its answer back as
 * JSON. That is all the protocol requires of a server whose tools answer at
 * once, and it is what Claude Code, Claude Desktop and the other clients
 * speak:
 *
 *     claude mcp add --transport http wiki https://wiki.example.com/api/mcp \
 *       --header "Authorization: Bearer <token>"
 *
 * The token names an API key from Settings, and the key decides which tools
 * the client is offered and which folders they reach.
 */

function denied(status: number, message: string) {
  return NextResponse.json(
    { jsonrpc: '2.0', id: null, error: { code: -32001, message } },
    { status, headers: status === 401 ? { 'WWW-Authenticate': 'Bearer' } : undefined },
  );
}

/**
 * A browser page on another site must not drive this from a visitor's
 * machine. An MCP client sends no `Origin`; a page always does, and only
 * this site's own is let through.
 */
function crossOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

export async function POST(request: Request) {
  if (crossOrigin(request)) return denied(403, 'Cross-origin requests are not accepted.');

  let caller: McpCaller | null;
  try {
    if (!mcpEnabled()) {
      return denied(403, 'The MCP server is off. Create an API key in the editor: Settings > AI (MCP).');
    }
    caller = authenticate(request.headers.get('authorization'));
  } catch (error) {
    // the keys file cannot be read: nobody gets in until it is fixed
    console.error('[mcp]', error);
    return denied(500, error instanceof ContentError ? error.message : 'Unexpected server error.');
  }
  if (!caller) {
    return denied(401, 'Send an API key from Settings > AI (MCP) as "Authorization: Bearer <token>".');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error.' } }, { status: 400 });
  }

  const messages = Array.isArray(body) ? body : [body];
  const replies = [];
  for (const message of messages) {
    const answer = await handleMessage((message ?? {}) as Parameters<typeof handleMessage>[0], caller);
    if (answer) replies.push(answer);
  }

  // only notifications: accepted, nothing to say
  if (replies.length === 0) return new Response(null, { status: 202 });

  return NextResponse.json(Array.isArray(body) ? replies : replies[0]);
}

/** No server-initiated stream: a client that opens one is told so, as the spec allows. */
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}
