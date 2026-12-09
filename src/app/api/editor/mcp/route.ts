import { ContentError } from '@/lib/editor/content';
import { handler, readBody, requireString } from '@/lib/editor/respond';
import { createKey, deleteKey, hasEnvToken, listKeys, regenerateKey, updateKey } from '@/lib/mcp/keys';
import { TOOL_PERMISSIONS } from '@/lib/mcp/server';

export const dynamic = 'force-dynamic';

/**
 * The MCP API keys, for the editor's Settings. Only someone who may edit gets
 * here -- the same guard as every editor route -- and that is who the keys
 * stand in for, so they are shown in full. One set in the environment is
 * reported, never shown.
 */

function status(created?: string) {
  const env = hasEnvToken();
  const keys = listKeys();
  return { enabled: env || keys.length > 0, env, keys, tools: TOOL_PERMISSIONS, created };
}

export const GET = handler(async () => status());

export const POST = handler(async (request) => {
  const body = await readBody(request);
  const action = requireString(body, 'action');
  const fields = { name: body.name, permissions: body.permissions, folders: body.folders };

  switch (action) {
    case 'create':
      return status(createKey(fields).id);
    case 'update':
      updateKey(requireString(body, 'id'), fields);
      return status();
    case 'regenerate':
      regenerateKey(requireString(body, 'id'));
      return status();
    case 'delete':
      deleteKey(requireString(body, 'id'));
      return status();
    default:
      throw new ContentError('"action" must be "create", "update", "regenerate" or "delete".', 400);
  }
});
