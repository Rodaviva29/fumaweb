import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ZipError, unzip, zip } from './zip';

const limits = { maxEntries: 100, maxBytes: 10 * 1024 * 1024 };

describe('zip', () => {
  it('reads back what it wrote, names and bytes', () => {
    const entries = [
      { name: 'content/docs/index.mdx', data: Buffer.from('# Olá\n\n'.repeat(500), 'utf8') },
      { name: 'content/docs/ação/página.mdx', data: Buffer.from('texto', 'utf8') },
      { name: 'docs-assets/foto-0a1b2c3d.png', data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]) },
      { name: 'empty.json', data: Buffer.alloc(0) },
    ];

    const archive = zip(entries);
    const back = unzip(archive, limits);

    expect(back.map((entry) => entry.name)).toEqual(entries.map((entry) => entry.name));
    for (const [index, entry] of back.entries()) {
      expect(entry.data.equals(entries[index].data)).toBe(true);
    }

    // text is compressed, so the archive is smaller than its first file alone
    expect(archive.length).toBeLessThan(entries[0].data.length);
  });

  it('refuses something that is not an archive', () => {
    expect(() => unzip(Buffer.from('not a zip at all, just some text'), limits)).toThrow(ZipError);
  });

  it('refuses an archive with more files than allowed', () => {
    const archive = zip([
      { name: 'a', data: Buffer.from('a') },
      { name: 'b', data: Buffer.from('b') },
    ]);

    expect(() => unzip(archive, { ...limits, maxEntries: 1 })).toThrow(/too many/);
  });

  it('refuses an archive that unpacks past the limit', () => {
    const archive = zip([{ name: 'big.txt', data: Buffer.alloc(100_000, 'a') }]);

    expect(() => unzip(archive, { ...limits, maxBytes: 50_000 })).toThrow(/too large/);
  });

  it('refuses a file that unpacks to more than it declares', () => {
    const archive = zip([{ name: 'big.txt', data: Buffer.alloc(100_000, 'a') }]);

    // lie about the size in the central directory: 100 000 bytes declared as 10
    const central = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    archive.writeUInt32LE(10, central + 24);

    expect(() => unzip(archive, limits)).toThrow(ZipError);
  });

  it('notices a corrupted file', () => {
    const data = Buffer.from('hello hello hello hello', 'utf8');
    const archive = zip([{ name: 'a.txt', data }]);
    const packed = zlib.deflateRawSync(data, { level: 6 });
    const at = archive.indexOf(packed);
    archive[at + packed.length - 1] ^= 0xff;

    expect(() => unzip(archive, limits)).toThrow(ZipError);
  });
});
