/**
 * What an MCP API key may do, shared by the server, which enforces it, and
 * the editor's Settings, which chooses it.
 *
 * Two axes. The permissions say which kinds of action the key may take; the
 * folders, when there are any, confine its page actions to those parts of
 * `content/docs`. A key with no folders reaches the whole site. Settings and
 * GitHub are site-wide by nature, so the folders do not narrow them: a key
 * confined to a folder that may also publish still publishes everything.
 *
 * Private pages -- drafts, and pages or folders restricted to Discord roles
 * -- are a permission of their own, `pages:private`. Without it a key does
 * not see them at all, cannot touch them, and cannot make a page private.
 */

export const MCP_PERMISSIONS = [
  'pages:read',
  'pages:private',
  'pages:create',
  'pages:edit',
  'pages:move',
  'pages:delete',
  'settings:read',
  'settings:edit',
  'github:read',
  'github:pull',
  'github:publish',
] as const;

export type McpPermission = (typeof MCP_PERMISSIONS)[number];

/** The permissions in the groups the editor shows them in. */
export const MCP_PERMISSION_GROUPS = {
  pages: ['pages:read', 'pages:private', 'pages:create', 'pages:edit', 'pages:move', 'pages:delete'],
  settings: ['settings:read', 'settings:edit'],
  github: ['github:read', 'github:pull', 'github:publish'],
} as const satisfies Record<string, readonly McpPermission[]>;

/** Starting points for a new key; anything else is "custom". Only full access sees private pages. */
export const MCP_PRESETS = {
  read: ['pages:read', 'settings:read', 'github:read'],
  edit: ['pages:read', 'pages:create', 'pages:edit', 'pages:move', 'settings:read', 'github:read'],
  full: [...MCP_PERMISSIONS],
} as const satisfies Record<string, readonly McpPermission[]>;

export type McpPreset = keyof typeof MCP_PRESETS;

/** What one key is allowed: the server checks every call against it. */
export interface McpGrant {
  permissions: readonly McpPermission[];
  /** Folders under `content/docs` its page actions are confined to; empty for all. */
  folders: readonly string[];
}

/** The token set in the environment, and the one a site had before keys were named. */
export const FULL_GRANT: McpGrant = { permissions: MCP_PERMISSIONS, folders: [] };

export function isPermission(value: unknown): value is McpPermission {
  return typeof value === 'string' && (MCP_PERMISSIONS as readonly string[]).includes(value);
}

/** The known permissions in `value`, once each, in the canonical order. */
export function normalisePermissions(value: unknown): McpPermission[] {
  const asked = new Set(Array.isArray(value) ? value.filter(isPermission) : []);
  return MCP_PERMISSIONS.filter((permission) => asked.has(permission));
}

/** The preset a set of permissions matches exactly, or `null` for a custom set. */
export function presetOf(permissions: readonly McpPermission[]): McpPreset | null {
  const key = normalisePermissions(permissions).join(',');
  for (const [name, preset] of Object.entries(MCP_PRESETS) as [McpPreset, readonly McpPermission[]][]) {
    if (preset.join(',') === key) return name;
  }
  return null;
}

/** `wiki\discord/` as `wiki/discord`; `null` for a path that climbs out or is empty. */
export function normaliseFolder(value: string): string | null {
  const parts = value.replace(/\\/g, '/').split('/').filter((part) => part !== '' && part !== '.');
  if (parts.length === 0 || parts.some((part) => part === '..' || part.includes('\0'))) return null;
  return parts.join('/');
}

/**
 * The folders in `value`, cleaned, once each, sorted -- and without one that
 * sits inside another already listed, which it would add nothing to.
 */
export function normaliseFolders(value: unknown): string[] {
  const cleaned = (Array.isArray(value) ? value : [])
    .filter((entry): entry is string => typeof entry === 'string')
    .map(normaliseFolder)
    .filter((entry): entry is string => entry !== null);

  return [...new Set(cleaned)]
    .sort()
    .filter((folder, _, all) => !all.some((other) => other !== folder && folder.startsWith(`${other}/`)));
}

/**
 * Whether a path relative to `content/docs` (POSIX, already resolved) is
 * inside the folders. A folder counts as inside itself, so a key confined to
 * `wiki` may create pages directly in `wiki` and edit its meta.json; the root
 * (`''`) is inside only when there are no folders at all.
 */
export function inFolders(relative: string, folders: readonly string[]): boolean {
  if (folders.length === 0) return true;
  return folders.some((folder) => relative === folder || relative.startsWith(`${folder}/`));
}
