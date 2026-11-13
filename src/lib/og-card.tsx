import 'server-only';

import fs from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

/**
 * The link preview card: what Discord, Slack and the rest draw under a pasted
 * address.
 *
 * In the manner of GitBook and Mintlify -- a dark sheet with a glow of the
 * accent in one corner, a small label saying where the page sits, and the
 * title large beneath it -- rather than the library's stock card, which every
 * Fumadocs site shares.
 */

export interface CardOptions {
  /** The small line above the title: a page's folder, or the site's host. */
  eyebrow?: string;
  title: string;
  /** Under the title, in the muted colour. Left out when empty. */
  description?: string;
  /** The site's accent, as configured. Anything but a hex colour uses the default. */
  accent?: string;
}

const DEFAULT_ACCENT = '#3b82f6';
const FAMILY = 'Plus Jakarta Sans';

/**
 * The site's own typeface, as files: the page loads it through `next/font`,
 * which serves woff2, and the renderer reads only ttf, otf and woff.
 *
 * Under `public/` because that is the one directory the image copies whole --
 * the standalone output only carries what the tracer can prove is read.
 */
const FONT_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'og-fonts');

type Font = { name: string; data: Buffer; weight: 500 | 700; style: 'normal' };

let fonts: Promise<Font[]> | null = null;

function loadFonts(): Promise<Font[]> {
  fonts ??= Promise.all(
    (
      [
        ['PlusJakartaSans-Medium.ttf', 500],
        ['PlusJakartaSans-Bold.ttf', 700],
      ] as const
    ).map(async ([file, weight]) => ({
      name: FAMILY,
      data: await fs.readFile(path.join(FONT_DIR, file)),
      weight,
      style: 'normal' as const,
    })),
  ).catch((error) => {
    // A card in the renderer's built-in face is still a card; a 500 is a
    // link with no preview at all.
    console.error('[og] could not read the card fonts', error);
    fonts = null;
    return [];
  });

  return fonts;
}

function rgbOf(color: string | undefined): [number, number, number] | null {
  const hex = (color ?? '').trim().replace(/^#/, '');
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;

  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number];
}

/** Long titles step down rather than run off the sheet. */
function titleSize(title: string): number {
  if (title.length <= 28) return 88;
  if (title.length <= 56) return 76;
  return 60;
}

export function cardElement({ eyebrow, title, description, accent }: CardOptions) {
  const [r, g, b] = rgbOf(accent) ?? rgbOf(DEFAULT_ACCENT)!;
  // The label is text on near-black: taken halfway to white, a deep accent
  // stays readable and a light one is left close to itself.
  const label = `rgb(${[r, g, b].map((c) => Math.round(c + (255 - c) * 0.4)).join(',')})`;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        width: '100%',
        height: '100%',
        padding: '72px',
        color: '#ffffff',
        fontFamily: FAMILY,
        backgroundColor: '#0b0d12',
        backgroundImage: [
          `radial-gradient(circle at 100% 100%, rgba(${r},${g},${b},0.34) 0%, rgba(${r},${g},${b},0) 62%)`,
          'linear-gradient(135deg, #0b0d12 0%, #131722 55%, #181d2b 100%)',
        ].join(', '),
      }}
    >
      {eyebrow ? (
        <div style={{ display: 'flex', fontSize: 32, fontWeight: 500, color: label }}>{eyebrow}</div>
      ) : null}
      <div
        style={{
          display: 'block',
          marginTop: 14,
          fontSize: titleSize(title),
          fontWeight: 700,
          lineHeight: 1.12,
          letterSpacing: '-0.025em',
          lineClamp: 3,
        }}
      >
        {title}
      </div>
      {description ? (
        <div
          style={{
            display: 'block',
            marginTop: 22,
            fontSize: 34,
            fontWeight: 500,
            lineHeight: 1.35,
            color: 'rgba(226,232,240,0.72)',
            lineClamp: 2,
          }}
        >
          {description}
        </div>
      ) : null}
    </div>
  );
}

export async function cardResponse(options: CardOptions, headers?: Record<string, string>) {
  return new ImageResponse(cardElement(options), {
    width: 1200,
    height: 630,
    fonts: await loadFonts(),
    headers,
  });
}
