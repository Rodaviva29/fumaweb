import zlib from 'node:zlib';

/**
 * Just enough of the zip format to write an export and read it back.
 *
 * Written here rather than pulled in as a package because the whole need is
 * two functions over a format Node already has the hard half of: `node:zlib`
 * does the compression and the checksum, and what is left is a few fixed
 * headers. What comes out opens in any archive tool, which is the point of
 * choosing zip -- an export is something a person may want to look inside.
 *
 * Deliberately not supported, and refused when read: zip64 (archives past
 * 4 GB or 65 535 files), encryption, and any compression other than
 * "stored" and "deflate".
 */

export interface ZipEntry {
  /** Forward slashes, no leading slash. */
  name: string;
  data: Buffer;
}

export class ZipError extends Error {}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;

/** Bit 11: names are UTF-8. */
const UTF8 = 0x0800;

/** Already compressed; deflating them again costs time and saves nothing. */
const STORED = /\.(?:png|jpe?g|gif|webp|avif|ico|zip)$/i;

function dosTime(date: Date): { time: number; day: number } {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day: ((Math.max(date.getFullYear(), 1980) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

export function zip(entries: readonly ZipEntry[], now = new Date()): Buffer {
  if (entries.length > 0xfffe) throw new ZipError('Too many files for one archive.');

  const { time, day } = dosTime(now);
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const stored = STORED.test(entry.name) || entry.data.length === 0;
    const body = stored ? entry.data : zlib.deflateRawSync(entry.data, { level: 6 });
    const crc = zlib.crc32(entry.data);

    if (entry.data.length >= 0xffffffff || offset + body.length >= 0xffffffff) {
      throw new ZipError('The archive would be larger than 4 GB.');
    }

    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8, 6);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(UTF8, 8);
    central.writeUInt16LE(stored ? 0 : 8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    // extra, comment, disk, internal attributes, external attributes: all zero
    central.writeUInt32LE(offset, 42);

    parts.push(local, name, body);
    directory.push(central, name);
    offset += local.length + name.length + body.length;
  }

  const directorySize = directory.reduce((total, part) => total + part.length, 0);

  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...parts, ...directory, end]);
}

export interface UnzipLimits {
  /** Most files accepted. */
  maxEntries: number;
  /** Most bytes accepted once everything is unpacked. */
  maxBytes: number;
}

/**
 * The files in an archive. Directories are left out; names come back with
 * forward slashes whatever wrote them.
 *
 * The limits are checked against what the archive *declares* before anything
 * is unpacked, and again by the decompressor itself, so a few kilobytes that
 * claim to be small and unpack to gigabytes are stopped either way.
 */
export function unzip(archive: Buffer, limits: UnzipLimits): ZipEntry[] {
  // the end record is last, followed at most by a comment
  let end = -1;
  for (let at = archive.length - 22; at >= Math.max(0, archive.length - 22 - 0xffff); at--) {
    if (archive.readUInt32LE(at) === END) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new ZipError('Not a zip archive.');

  const count = archive.readUInt16LE(end + 10);
  const directoryOffset = archive.readUInt32LE(end + 16);

  if (count === 0xffff || directoryOffset === 0xffffffff) {
    throw new ZipError('This archive is too large to import (zip64).');
  }
  if (count > limits.maxEntries) throw new ZipError('The archive has too many files.');

  const entries: ZipEntry[] = [];
  let at = directoryOffset;
  let total = 0;

  for (let index = 0; index < count; index++) {
    if (at + 46 > archive.length || archive.readUInt32LE(at) !== CENTRAL) {
      throw new ZipError('The archive is damaged.');
    }

    const flags = archive.readUInt16LE(at + 8);
    const method = archive.readUInt16LE(at + 10);
    const crc = archive.readUInt32LE(at + 16);
    const packed = archive.readUInt32LE(at + 20);
    const size = archive.readUInt32LE(at + 24);
    const nameLength = archive.readUInt16LE(at + 28);
    const extraLength = archive.readUInt16LE(at + 30);
    const commentLength = archive.readUInt16LE(at + 32);
    const localOffset = archive.readUInt32LE(at + 42);
    const name = archive
      .subarray(at + 46, at + 46 + nameLength)
      .toString('utf8')
      .replace(/\\/g, '/');

    at += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith('/')) continue;
    if (flags & 0x1) throw new ZipError('Encrypted archives cannot be imported.');
    if (method !== 0 && method !== 8) throw new ZipError(`Unsupported compression in "${name}".`);
    if (packed === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) {
      throw new ZipError('This archive is too large to import (zip64).');
    }

    total += size;
    if (total > limits.maxBytes) throw new ZipError('The archive is too large once unpacked.');

    if (localOffset + 30 > archive.length || archive.readUInt32LE(localOffset) !== LOCAL) {
      throw new ZipError('The archive is damaged.');
    }

    // the local header repeats the name and has an extra field of its own length
    const start =
      localOffset + 30 + archive.readUInt16LE(localOffset + 26) + archive.readUInt16LE(localOffset + 28);
    if (start + packed > archive.length) throw new ZipError('The archive is damaged.');

    const body = archive.subarray(start, start + packed);
    let data: Buffer;

    try {
      data =
        method === 0
          ? Buffer.from(body)
          : zlib.inflateRawSync(body, { maxOutputLength: Math.max(size, 1) });
    } catch {
      throw new ZipError(`"${name}" could not be unpacked.`);
    }

    if (data.length !== size || zlib.crc32(data) !== crc) {
      throw new ZipError(`"${name}" is damaged.`);
    }

    entries.push({ name, data });
  }

  return entries;
}
