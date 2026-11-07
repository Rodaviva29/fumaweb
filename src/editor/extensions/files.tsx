'use client';

import { Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { ChevronDown, File, FilePlus, Folder, FolderPlus, Trash } from 'lucide-react';
import { useState } from 'react';
import { BlockFrame, ChromeButton, InlineField, dataAttribute, jsonAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


/** Append a child entry at the end of a `Files` or `Folder` container. */
function useAppendEntry({ node, editor, getPos }: NodeViewProps) {
  return (type: 'file' | 'folder') => {
    const pos = getPos();
    if (pos === undefined) return;

    editor
      .chain()
      .focus()
      .insertContentAt(
        pos + node.nodeSize - 1,
        type === 'file'
          ? { type: 'file', attrs: { name: 'file.ts' } }
          : {
              type: 'folder',
              attrs: { name: 'folder' },
              content: [{ type: 'file', attrs: { name: 'file.ts' } }],
            },
      )
      .run();
  };
}

function FilesView(props: NodeViewProps) {
  const { deleteNode, selected } = props;
  const append = useAppendEntry(props);

  return (
    <BlockFrame
      label="Files"
      selected={selected}
      actions={
        <>
          <ChromeButton title={labels().addFile} onClick={() => append('file')}>
            <FilePlus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().addFolder} onClick={() => append('folder')}>
            <FolderPlus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().removeFiles} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </>
      }
    >
      <NodeViewContent className="rounded-xl border border-fd-border bg-fd-card p-2 text-sm" />
    </BlockFrame>
  );
}

function FolderView(props: NodeViewProps) {
  const { node, updateAttributes, deleteNode } = props;
  const append = useAppendEntry(props);
  const [open, setOpen] = useState(true);

  const name = typeof node.attrs.name === 'string' ? node.attrs.name : '';

  return (
    <NodeViewWrapper className="fd-ed-entry">
      <div className="flex items-center gap-1 rounded-md px-1 py-1 hover:bg-fd-accent/40" contentEditable={false}>
        <button
          type="button"
          title={open ? 'Collapse' : 'Expand'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen((value) => !value)}
          className="shrink-0 rounded-sm p-0.5 text-fd-muted-foreground hover:bg-fd-accent"
        >
          <ChevronDown className={open ? 'size-3.5' : 'size-3.5 -rotate-90'} />
        </button>

        <Folder className="size-4 shrink-0 text-fd-muted-foreground" />

        <InlineField
          value={name}
          onChange={(value) => updateAttributes({ name: value })}
          placeholder="folder"
          monospace
          className="font-medium"
        />

        <div className="fd-ed-entry-actions pointer-events-none flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity">
          <ChromeButton title={labels().addFileHere} onClick={() => append('file')}>
            <FilePlus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().addFolderHere} onClick={() => append('folder')}>
            <FolderPlus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().removeFolder} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </div>
      </div>

      <NodeViewContent className={open ? 'ms-4 border-s border-fd-border ps-2' : 'hidden'} />
    </NodeViewWrapper>
  );
}

function FileView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const name = typeof node.attrs.name === 'string' ? node.attrs.name : '';

  return (
    <NodeViewWrapper
      className="fd-ed-entry"
      data-selected={selected ? 'true' : undefined}
    >
      <div className="flex items-center gap-1 rounded-md px-1 py-1 hover:bg-fd-accent/40">
        {/* a File is a void element: the whole row is chrome, nothing to edit
            inside it */}
        <span className="w-4.5 shrink-0" />
        <File className="size-4 shrink-0 text-fd-muted-foreground" />

        <InlineField
          value={name}
          onChange={(value) => updateAttributes({ name: value })}
          placeholder="file.ts"
          monospace
        />

        <div className="fd-ed-entry-actions pointer-events-none shrink-0 opacity-0 transition-opacity">
          <ChromeButton title={labels().removeFile} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </div>
      </div>
    </NodeViewWrapper>
  );
}

export const FilesNode = Node.create({
  name: 'files',
  group: 'block',
  content: '(file | folder)+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-files]' }];
  },

  renderHTML() {
    return ['div', { 'data-files': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FilesView);
  },
});

export const FolderNode = Node.create({
  name: 'folder',
  content: '(file | folder)*',
  defining: true,

  addAttributes() {
    return {
      name: dataAttribute('name', ''),
      defaultOpen: dataAttribute('defaultOpen'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-folder]' }];
  },

  renderHTML() {
    return ['div', { 'data-folder': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FolderView);
  },
});

export const FileNode = Node.create({
  name: 'file',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      name: dataAttribute('name', ''),
      icon: jsonAttribute('icon'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-file]' }];
  },

  renderHTML() {
    return ['div', { 'data-file': '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileView);
  },
});
