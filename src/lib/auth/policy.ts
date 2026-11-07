/**
 * The authorisation decision, kept pure and free of `server-only` imports so
 * it can be tested directly. This is the rule that decides who may write to
 * the docs, so it is the one piece of auth with its own test suite.
 */

export interface Membership {
  member: boolean;
  roles: string[];
}

export type PolicyResult =
  | { allowed: true; matchedRoles: string[] }
  | { allowed: false; reason: string };

/**
 * Decide access from a guild membership.
 *
 * Fails closed: anything other than "is a member" and, when roles are
 * configured, "holds at least one of them" is a denial.
 */
export function evaluateMembership(
  membership: Membership,
  requiredRoleIds: readonly string[],
): PolicyResult {
  if (!membership.member) {
    return {
      allowed: false,
      reason: 'You are not a member of the Discord server that owns these docs.',
    };
  }

  // No roles configured: membership alone is the requirement.
  if (requiredRoleIds.length === 0) {
    return { allowed: true, matchedRoles: [] };
  }

  const matchedRoles = membership.roles.filter((role) => requiredRoleIds.includes(role));

  if (matchedRoles.length === 0) {
    return {
      allowed: false,
      reason: 'Your Discord roles do not include one that grants editor access.',
    };
  }

  return { allowed: true, matchedRoles };
}
