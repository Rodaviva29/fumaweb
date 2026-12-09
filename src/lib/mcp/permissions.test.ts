import { describe, expect, it } from 'vitest';
import { inFolders, MCP_PERMISSION_GROUPS, MCP_PERMISSIONS, MCP_PRESETS, normaliseFolders, presetOf } from './permissions';

describe('MCP permissions', () => {
  it('shows every permission in exactly one group', () => {
    expect(Object.values(MCP_PERMISSION_GROUPS).flat().sort()).toEqual([...MCP_PERMISSIONS].sort());
  });

  it('recognises a preset whatever order its permissions come in, and calls anything else custom', () => {
    expect(presetOf([...MCP_PRESETS.read].reverse())).toBe('read');
    expect(presetOf(MCP_PRESETS.edit)).toBe('edit');
    expect(presetOf(MCP_PERMISSIONS)).toBe('full');
    expect(presetOf(['pages:read', 'pages:delete'])).toBeNull();
  });

  it('cleans folders, refusing any that climb out', () => {
    expect(normaliseFolders(['/wiki/', 'wiki\\discord', './guides', '..', 'a/../b', '', 7, 'guides'])).toEqual(['guides', 'wiki']);
    expect(normaliseFolders('wiki')).toEqual([]);
  });

  it('places a path inside a folder, the folder itself included, and not a sibling that shares its prefix', () => {
    expect(inFolders('wiki/page.mdx', ['wiki'])).toBe(true);
    expect(inFolders('wiki', ['wiki'])).toBe(true);
    expect(inFolders('wiki-old/page.mdx', ['wiki'])).toBe(false);
    expect(inFolders('', ['wiki'])).toBe(false);
    expect(inFolders('', [])).toBe(true);
    expect(inFolders('anything/at/all.mdx', [])).toBe(true);
  });
});
