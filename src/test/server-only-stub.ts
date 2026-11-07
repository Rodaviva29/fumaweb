/**
 * Stands in for the real `server-only` package under Vitest.
 *
 * `server-only` throws on import outside a React Server Component, which would
 * make every server module untestable. The production build still resolves the
 * real package, so the guard it provides is unchanged.
 */
export {};
