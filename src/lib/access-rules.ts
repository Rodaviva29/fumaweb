/**
 * Who may read a page: the rule behind restricted pages and folders, kept
 * pure and free of `server-only` imports so it can be tested directly.
 *
 * A page names the Discord roles that may read it in its frontmatter
 * (`roles: ["123..."]`), a folder in its `meta.json`. Holding any one of the
 * roles named at a level passes that level, and every restricted level on the
 * way down to a page has to be passed: a page inside a restricted folder is
 * never easier to reach than the folder is.
 */

/** Whoever is asking. `all` is somebody who may edit, and so reads everything. */
export type Viewer = { all: true } | { all: false; roles: readonly string[] };

/** A visitor nobody has identified: sees only what is not restricted. */
export const PUBLIC_VIEWER: Viewer = { all: false, roles: [] };

export const EVERYTHING: Viewer = { all: true };

/**
 * A role that nobody holds. It stands in for a `roles` value that cannot be
 * read -- `roles: true`, say -- so that a mistake in a file hides the page
 * rather than publishing it.
 */
export const UNREADABLE_ROLE = '!unreadable';

/** A Discord id, as Discord writes one: a long run of digits. */
export function isRoleId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{5,25}$/.test(value);
}

/**
 * The roles a `roles` value asks for, or `null` when it restricts nothing.
 *
 * Fails closed. Missing, `null` and an empty list are "not restricted";
 * anything else that is not a list of ids restricts to a role nobody holds.
 * A number is taken as written: YAML reads an unquoted id as one, and
 * although the digits past the sixteenth are already lost by then, the page
 * stays restricted instead of opening.
 */
export function requiredRoles(value: unknown): string[] | null {
  if (value === undefined || value === null) return null;

  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0) return null;

  const roles = list.map((entry) => {
    if (typeof entry === 'string' && entry.trim()) return entry.trim();
    if (typeof entry === 'number' || typeof entry === 'bigint') return String(entry);
    return UNREADABLE_ROLE;
  });

  return [...new Set(roles)];
}

/**
 * Whether `viewer` may read something behind these levels -- the folders it
 * is in, outermost first, then the page itself; `null` is a level that
 * restricts nothing.
 */
export function mayView(levels: readonly (readonly string[] | null)[], viewer: Viewer): boolean {
  if (viewer.all) return true;

  return levels.every(
    (level) => level === null || level.some((role) => viewer.roles.includes(role)),
  );
}

/**
 * The name a set of roles goes by, so two visitors who can read the same
 * pages share one copy of the page tree. Only roles the content actually
 * names count: the rest of a visitor's Discord roles change nothing.
 */
export function viewerKey(viewer: Viewer, referenced: ReadonlySet<string>): string {
  if (viewer.all) return '*';

  return [...new Set(viewer.roles)]
    .filter((role) => referenced.has(role))
    .sort()
    .join(',');
}
