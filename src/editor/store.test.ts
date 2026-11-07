import { beforeEach, describe, expect, it, vi } from 'vitest';

const read = vi.fn();
const write = vi.fn();
const tree = vi.fn();

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api')>();

  return {
    ...actual,
    api: { ...actual.api, read, write, tree },
  };
});

const { bindEditor, useEditorStore } = await import('./store');

const PAGE = `---
title: Intro
---

The body that must survive.
`;

/**
 * Enough of a Tiptap editor for the store: it holds a document, accepts one
 * pushed in, and hands it back on save. A fresh one is empty, which is the
 * whole point of these tests.
 */
function fakeEditor() {
  const editor = {
    doc: { type: 'doc', content: [] } as unknown,
    commands: {
      setContent: (doc: unknown) => {
        editor.doc = doc;
      },
    },
    getJSON: () => editor.doc,
  };

  return editor;
}

/** The body of the MDX the store last wrote. */
function writtenBody(): string {
  const mdx = write.mock.calls.at(-1)?.[1] as string;
  return mdx.replace(/^---[\s\S]*?---\n/, '').trim();
}

describe('the editor store', () => {
  beforeEach(() => {
    read.mockReset().mockResolvedValue({ mdx: PAGE });
    write.mockReset().mockResolvedValue(undefined);
    tree.mockReset().mockResolvedValue({ tree: [] });

    useEditorStore.setState({ activePath: null, dirty: false, saving: false, autosave: false });
    bindEditor(null);
  });

  it('writes what is on the canvas', async () => {
    bindEditor(fakeEditor() as never);
    await useEditorStore.getState().open('index.mdx');
    useEditorStore.getState().noteEdit();
    await useEditorStore.getState().save();

    expect(write).toHaveBeenCalledOnce();
    expect(writtenBody()).toContain('The body that must survive.');
  });

  // The canvas is replaced without the store noticing -- what a hot reload
  // does to the editor shell, since the store outlives it. The store still
  // reports the page open and its frontmatter loaded, so a save would
  // serialise the new, empty canvas straight over the file.
  it('refuses to write a canvas that never received the page', async () => {
    bindEditor(fakeEditor() as never);
    await useEditorStore.getState().open('index.mdx');

    const replacement = fakeEditor();
    bindEditor(replacement as never);

    expect(useEditorStore.getState().activePath).toBe('index.mdx');
    expect(replacement.getJSON()).toEqual({ type: 'doc', content: [] });

    useEditorStore.getState().noteEdit();
    await useEditorStore.getState().save();

    expect(write, 'an empty page was written over the real one').not.toHaveBeenCalled();
  });

  it('puts the page back on the canvas instead', async () => {
    bindEditor(fakeEditor() as never);
    await useEditorStore.getState().open('index.mdx');

    const replacement = fakeEditor();
    bindEditor(replacement as never);
    await useEditorStore.getState().save();

    // the save turned into a reload, so the canvas holds the page again
    expect(replacement.getJSON()).not.toEqual({ type: 'doc', content: [] });

    // and now saving writes the real body
    useEditorStore.getState().noteEdit();
    await useEditorStore.getState().save();
    expect(writtenBody()).toContain('The body that must survive.');
  });

  it('reopens a page the canvas lost, rather than treating it as already open', async () => {
    bindEditor(fakeEditor() as never);
    await useEditorStore.getState().open('index.mdx');

    const replacement = fakeEditor();
    bindEditor(replacement as never);

    // same path: the early return would have made this a no-op
    await useEditorStore.getState().open('index.mdx');
    expect(replacement.getJSON()).not.toEqual({ type: 'doc', content: [] });
  });
});
