import { cardResponse } from '@/lib/og-card';
import {
  metadataBaseFor,
  readSiteConfig,
  socialDescriptionFor,
  socialTitleFor,
} from '@/lib/site-config';

/**
 * The link preview image for every page that is not a docs page.
 *
 * The home above all, which is the URL people actually paste into Discord or
 * Slack. Drawn from the same settings the page itself uses, so renaming the
 * site or changing the accent in the editor changes the preview with it --
 * and replaced outright by an uploaded picture when Settings names one, in
 * which case the page's metadata points there and this is never asked for.
 *
 * Per request, not once at build: the settings are a file on a volume, and
 * the build only ever sees the copy committed to the repository. Baked, a
 * deployed wiki went on showing that copy's name on its card whatever was
 * saved in the editor.
 */
export const dynamic = 'force-dynamic';

export function GET() {
  const config = readSiteConfig();

  return cardResponse({
    // The host rather than the name, which the title already carries: the
    // label is there to say where the link goes.
    eyebrow: metadataBaseFor(config)?.host ?? config.site.name,
    title: socialTitleFor(config),
    description: socialDescriptionFor(config),
    accent: config.theme.accentColor,
  });
}
