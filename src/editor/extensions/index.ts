import { Image } from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extension-placeholder';
import StarterKit from '@tiptap/starter-kit';
import { editorStrings } from '../strings';
import { AccordionNode, AccordionsNode } from './accordions';
import { BlockKeys } from './block-keys';
import { CalloutNode } from './callout';
import { CardNode, CardsNode } from './cards';
import { CodeBlockNode } from './code-block';
import { FileNode, FilesNode, FolderNode } from './files';
import { ImageDrop } from './image-drop';
import { PageLink } from './page-link';
import { MdxBlockNode, MdxInlineNode } from './raw-mdx';
import { SlashMenu } from './slash-menu';
import { SoftBreakNode } from './soft-break';
import { StepNode, StepsNode } from './steps';
import { TableCellNode, TableHeaderNode, TableNode, TableRowNode } from './table';
import { TabItemNode, TabsNode } from './tabs';
import { Highlight, TextColor, TextStyleAttributes } from './text-style';
import { TypeTableNode } from './type-table';

/**
 * The editor schema. Every node here has a counterpart in the MDX bridge
 * (`src/editor/mdx`), and `mdxBlock` / `mdxInline` catch everything else.
 */
export function createExtensions() {
  return [
    StarterKit.configure({
      // replaced below with a version that understands the fence meta
      codeBlock: false,
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: null, target: null },
      },
    }),

    // colour and alignment: `<Color>`, `<Underline color>`, `<mark>` /
    // `<Highlight color>` and `<Align>` in MDX
    TextColor,
    Highlight,
    TextStyleAttributes,

    CodeBlockNode,
    // a paragraph wrapped over lines in the source, which Markdown reads as
    // one line: kept as the newline it is, never as a hard break
    SoftBreakNode,
    TaskList,
    TaskItem.configure({ nested: true }),

    Image.configure({ inline: true, allowBase64: false }),

    TableNode.configure({ resizable: false }),
    TableRowNode,
    TableHeaderNode,
    TableCellNode,

    // Fumadocs components
    CalloutNode,
    CardsNode,
    CardNode,
    TabsNode,
    TabItemNode,
    StepsNode,
    StepNode,
    AccordionsNode,
    AccordionNode,
    FilesNode,
    FolderNode,
    FileNode,
    TypeTableNode,

    // escape hatches
    MdxBlockNode,
    MdxInlineNode,

    SlashMenu,
    // `[[` for a link to another page
    PageLink,
    // pasted and dropped pictures
    ImageDrop,
    // Alt+arrows, Escape and Mod+Enter on whole blocks
    BlockKeys,
    Placeholder.configure({
      // read per render, so the words follow the editor's language
      placeholder: ({ node }) =>
        node.type.name === 'heading'
          ? editorStrings().editor.headingPlaceholder
          : editorStrings().editor.writePlaceholder,
      includeChildren: false,
    }),
  ];
}
