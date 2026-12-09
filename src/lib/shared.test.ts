import { describe, expect, it } from 'vitest';
import { fileTitle } from './shared';

describe('fileTitle', () => {
  it('names an untitled page as Fumadocs does', () => {
    // fumadocs-core's `pathToName`: a capital first letter, dashes as spaces
    expect(fileTitle('getting-started')).toBe('Getting started');
    expect(fileTitle('faq')).toBe('Faq');
    // underscores and case inside the name are left as they are
    expect(fileTitle('api_v2-Reference')).toBe('Api_v2 Reference');
    expect(fileTitle('')).toBe('');
  });
});
