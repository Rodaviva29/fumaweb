import { describe, expect, it } from 'vitest';
import { stringify as stringifyYaml, parse as parseYaml } from 'yaml';
import {
  EVERYTHING,
  PUBLIC_VIEWER,
  UNREADABLE_ROLE,
  isRoleId,
  mayView,
  requiredRoles,
  viewerKey,
  type Viewer,
} from './access-rules';

const MEMBERS = '1100000000000000001';
const STAFF = '1100000000000000002';

const holding = (...roles: string[]): Viewer => ({ all: false, roles });

describe('the roles a page asks for', () => {
  it('restricts nothing when there are none', () => {
    expect(requiredRoles(undefined)).toBeNull();
    expect(requiredRoles(null)).toBeNull();
    expect(requiredRoles([])).toBeNull();
  });

  it('reads a list of ids, and a lone id as a list of one', () => {
    expect(requiredRoles([MEMBERS, STAFF])).toEqual([MEMBERS, STAFF]);
    expect(requiredRoles(MEMBERS)).toEqual([MEMBERS]);
    expect(requiredRoles([MEMBERS, MEMBERS])).toEqual([MEMBERS]);
  });

  it('restricts to nobody, rather than to everybody, when it cannot be read', () => {
    expect(requiredRoles(true)).toEqual([UNREADABLE_ROLE]);
    expect(requiredRoles([{}])).toEqual([UNREADABLE_ROLE]);
    expect(requiredRoles([''])).toEqual([UNREADABLE_ROLE]);
    expect(mayView([requiredRoles({ role: MEMBERS })], holding(MEMBERS))).toBe(false);
  });

  it('keeps a page closed when YAML read its id as a number', () => {
    const roles = requiredRoles(parseYaml(`roles: [${MEMBERS}]`).roles);
    expect(roles).not.toBeNull();
    expect(mayView([roles], PUBLIC_VIEWER)).toBe(false);
  });

  it('survives the frontmatter the editor writes: an id stays a string', () => {
    const yaml = stringifyYaml(
      { title: 'Page', roles: [MEMBERS] },
      { lineWidth: 0, defaultStringType: 'PLAIN', defaultKeyType: 'PLAIN' },
    );
    expect(requiredRoles(parseYaml(yaml).roles)).toEqual([MEMBERS]);
  });
});

describe('who may read', () => {
  it('lets everyone read what is not restricted', () => {
    expect(mayView([], PUBLIC_VIEWER)).toBe(true);
    expect(mayView([null, null], PUBLIC_VIEWER)).toBe(true);
  });

  it('asks for any one of the roles named', () => {
    expect(mayView([[MEMBERS, STAFF]], holding(STAFF))).toBe(true);
    expect(mayView([[MEMBERS, STAFF]], holding('other'))).toBe(false);
    expect(mayView([[MEMBERS]], PUBLIC_VIEWER)).toBe(false);
  });

  it('asks for every restricted level: a page is never easier to reach than its folder', () => {
    const levels = [null, [STAFF], [MEMBERS]];
    expect(mayView(levels, holding(MEMBERS))).toBe(false);
    expect(mayView(levels, holding(STAFF))).toBe(false);
    expect(mayView(levels, holding(MEMBERS, STAFF))).toBe(true);
  });

  it('does not match an id by prefix', () => {
    expect(mayView([[MEMBERS]], holding(`${MEMBERS}0`))).toBe(false);
  });

  it('shows an editor everything', () => {
    expect(mayView([[UNREADABLE_ROLE], [STAFF]], EVERYTHING)).toBe(true);
  });
});

describe('audiences', () => {
  const referenced = new Set([MEMBERS, STAFF]);

  it('is the public one for anybody whose roles open nothing', () => {
    expect(viewerKey(PUBLIC_VIEWER, referenced)).toBe('');
    expect(viewerKey(holding('unrelated', 'another'), referenced)).toBe('');
  });

  it('is shared by readers holding the same roles that matter, in any order', () => {
    expect(viewerKey(holding(STAFF, 'x', MEMBERS), referenced)).toBe(
      viewerKey(holding(MEMBERS, STAFF, STAFF), referenced),
    );
    expect(viewerKey(holding(STAFF), referenced)).not.toBe(viewerKey(holding(MEMBERS), referenced));
  });

  it('never shares an editor audience with a reader', () => {
    expect(viewerKey(EVERYTHING, referenced)).toBe('*');
  });
});

describe('role ids', () => {
  it('are runs of digits', () => {
    expect(isRoleId(MEMBERS)).toBe(true);
    expect(isRoleId('members')).toBe(false);
    expect(isRoleId('12')).toBe(false);
    expect(isRoleId(Number(MEMBERS))).toBe(false);
  });
});
