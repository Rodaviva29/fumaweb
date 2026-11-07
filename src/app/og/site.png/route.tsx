import { generateOGImage } from 'fumadocs-ui/og';
import { browserTitleFor, metadataBaseFor, readSiteConfig } from '@/lib/site-config';

/**
 * The link preview image for every page that is not a docs page.
 *
 * The home above all, which is the URL people actually paste into Discord or
 * Slack: without this it had no `og:image` at all and the preview came out as
 * two lines of text, while every `/docs` page had a proper card.
 *
 * Drawn from the same settings the page itself uses, so renaming the site or
 * changing the accent in the editor changes the preview with it.
 */
export const revalidate = false;

export function GET() {
  const config = readSiteConfig();
  const { accentColor } = config.theme;

  return generateOGImage({
    title: browserTitleFor(config),
    description: config.site.description,
    // The host rather than the name, which the title already carries: the
    // label beside the mark is there to say where the link goes, and the
    // mark is drawn with or without it.
    site: metadataBaseFor(config)?.host ?? config.site.name,
    // Unset means the preset is in charge of the colour, so the image should
    // keep the library's own rather than invent one the site never uses.
    ...(accentColor ? { primaryColor: accentColor, primaryTextColor: accentColor } : {}),
  });
}
