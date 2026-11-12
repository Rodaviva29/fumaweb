import { MAX_IMPORT_BYTES, exportSite, importSite } from '@/lib/editor/backup';
import { ContentError } from '@/lib/editor/errors';
import { denyRequest, handler } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

// a large archive takes a while to unpack and write
export const maxDuration = 300;

/** Download the pages, uploads and settings as one zip. */
export async function GET(request: Request) {
  const denial = await denyRequest(request);
  if (denial) return denial;

  try {
    const archive = await exportSite();
    const day = new Date().toISOString().slice(0, 10);

    return new Response(new Uint8Array(archive), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(archive.length),
        'Content-Disposition': `attachment; filename="docs-export-${day}.zip"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[editor api]', error);
    return Response.json({ error: 'The export could not be built.' }, { status: 500 });
  }
}

/** Read an export back in. */
export const POST = handler(async (request) => {
  const form = await request.formData().catch(() => null);
  if (!form) throw new ContentError('Expected a multipart form upload.', 400);

  const file = form.get('file');
  if (!(file instanceof File)) throw new ContentError('No file was uploaded.', 400);
  if (file.size > MAX_IMPORT_BYTES) {
    throw new ContentError('That archive is larger than 250 MB.', 413);
  }

  return {
    result: await importSite(Buffer.from(await file.arrayBuffer()), {
      overwrite: form.get('overwrite') === 'true',
      settings: form.get('settings') === 'true',
    }),
  };
});
