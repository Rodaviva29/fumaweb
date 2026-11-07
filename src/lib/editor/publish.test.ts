import { describe, expect, it } from 'vitest';
import { withDraftFlag } from './publish';

/**
 * The bulk toggle edits one line of YAML and leaves the rest of the file
 * alone, so these check both halves of that: the flag ends up where the
 * editor would have written it, and the body comes out byte for byte.
 */
describe('withDraftFlag', () => {
  const page = `---
title: Intro
description: The first page
---

The body that must survive.
`;

  it('appends the flag when unpublishing a page that has none', () => {
    expect(withDraftFlag(page, true)).toBe(`---
title: Intro
description: The first page
draft: true
---

The body that must survive.
`);
  });

  it('removes the flag when publishing a draft', () => {
    const draft = `---
title: Intro
draft: true
---

Body.
`;

    expect(withDraftFlag(draft, false)).toBe(`---
title: Intro
---

Body.
`);
  });

  it('replaces draft: false rather than leaving two states in the file', () => {
    const page_ = `---
title: Intro
draft: false
---

Body.
`;

    expect(withDraftFlag(page_, true)).toBe(`---
title: Intro
draft: true
---

Body.
`);
  });

  it('leaves a page that already has the wanted state untouched', () => {
    expect(withDraftFlag(page, false)).toBeNull();

    const draft = `---
draft: true
title: Intro
---

Body.
`;
    expect(withDraftFlag(draft, true)).toBeNull();
  });

  it('adds a frontmatter block to a page that has none', () => {
    expect(withDraftFlag('Just a body.\n', true)).toBe(`---
draft: true
---

Just a body.
`);
  });

  it('drops the block when draft was its only key', () => {
    const only = `---
draft: true
---

Body.
`;

    expect(withDraftFlag(only, false)).toBe('Body.\n');
  });

  it('ignores a draft key nested under another, as the page tree does', () => {
    const nested = `---
title: Intro
meta:
  draft: true
---

Body.
`;

    expect(withDraftFlag(nested, true)).toBe(`---
title: Intro
meta:
  draft: true
draft: true
---

Body.
`);
  });

  it('keeps the body intact, frontmatter dividers and all', () => {
    const tricky = `---
title: Intro
---

Before.

---

After, past a horizontal rule.
`;

    const published = withDraftFlag(tricky, true);
    expect(published).not.toBeNull();
    expect(published?.slice(published.indexOf('\n\nBefore.'))).toBe(
      '\n\nBefore.\n\n---\n\nAfter, past a horizontal rule.\n',
    );
    expect(withDraftFlag(published as string, false)).toBe(tricky);
  });

  it('normalises CRLF, since that is what a write does anyway', () => {
    const crlf = '---\r\ntitle: Intro\r\ndraft: true\r\n---\r\n\r\nBody.\r\n';

    expect(withDraftFlag(crlf, false)).toBe('---\ntitle: Intro\n---\n\nBody.\n');
  });
});
