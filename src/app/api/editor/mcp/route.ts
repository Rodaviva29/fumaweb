import { ContentError } from '@/lib/editor/content';
import { handler, readBody, requireString } from '@/lib/editor/respond';
import { TOOL_NAMES } from '@/lib/mcp/server';
import { generateMcpToken, mcpToken, revokeMcpToken } from '@/lib/mcp/token';

export const dynamic = 'force-dynamic';

/**
 * The MCP token, for the editor's Settings. Only someone who may edit gets
 * here -- the same guard as every editor route -- and that is who the token
 * stands in for. One set in the environment is reported, never shown.
 */
export const GET = handler(async () => {
  const { token, source } = mcpToken();
  return { enabled: token !== null, source, token: source === 'file' ? token : null, tools: TOOL_NAMES };
});

export const POST = handler(async (request) => {
  const action = requireString(await readBody(request), 'action');

  if (mcpToken().source === 'env') {
    throw new ContentError('The token is set by FUMAWEB_MCP_TOKEN on the server; change it there.', 400);
  }

  if (action === 'generate') return { enabled: true, source: 'file', token: generateMcpToken(), tools: TOOL_NAMES };
  if (action === 'revoke') {
    revokeMcpToken();
    return { enabled: false, source: null, token: null, tools: TOOL_NAMES };
  }

  throw new ContentError('"action" must be "generate" or "revoke".', 400);
});
