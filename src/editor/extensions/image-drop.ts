import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { api } from '../api';
import { showMessage } from '../components/dialogs';
import { editorStrings } from '../strings';

/**
 * A picture pasted or dropped onto the page is uploaded and placed where it
 * landed -- a screenshot straight from the clipboard, a file dragged in from
 * a folder -- instead of only through the toolbar's file picker.
 */

const TYPES = /^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/;

function imagesIn(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) => TYPES.test(file.type));
}

/**
 * Whether a paste that carries a picture is really about the picture.
 *
 * Word and spreadsheets put a rendering of the selection on the clipboard
 * beside its HTML; taking the file there would paste a photograph of a table
 * in place of the table. Only markup that is nothing but the one image --
 * what "copy image" in a browser writes -- is treated as the picture itself.
 */
function isPictureOnly(data: DataTransfer): boolean {
  const html = data.getData('text/html');
  return html === '' || /^\s*(?:<meta[^>]*>\s*)*<img[^>]*>\s*$/i.test(html);
}

async function place(editor: Editor, files: File[], at: number | null) {
  let position = at;

  for (const file of files) {
    try {
      const { src } = await api.upload(file);
      const chain = editor.chain().focus();
      // the document may have changed while the upload ran
      if (position !== null) chain.setTextSelection(Math.min(position, editor.state.doc.content.size));
      chain.setImage({ src, alt: file.name.replace(/\.[^.]+$/, '') }).run();
      // the next one goes after this one, wherever that now is
      position = null;
    } catch (error) {
      const t = editorStrings().toolbar;
      void showMessage({
        title: t.uploadFailed,
        message: error instanceof Error ? error.message : t.uploadFailedBody,
      });
      return;
    }
  }
}

export const ImageDrop = Extension.create({
  name: 'imageDrop',

  addProseMirrorPlugins() {
    const { editor } = this;

    return [
      new Plugin({
        key: new PluginKey('imageDrop'),
        props: {
          handlePaste(_view, event) {
            const data = event.clipboardData;
            const files = imagesIn(data);
            if (!data || files.length === 0 || !isPictureOnly(data)) return false;

            event.preventDefault();
            void place(editor, files, null);
            return true;
          },

          handleDrop(view, event, _slice, moved) {
            // a block dragged within the page is the editor's own business
            if (moved) return false;

            const files = imagesIn(event.dataTransfer);
            if (files.length === 0) return false;

            event.preventDefault();
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
            void place(editor, files, at?.pos ?? null);
            return true;
          },
        },
      }),
    ];
  },
});
