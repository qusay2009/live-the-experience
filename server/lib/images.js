import { ApiError } from './http.js';

const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

// Decides the type from the file's own bytes. The name and Content-Type sent by the browser are ignored.
export function sniff(b) {
  if (b.length > 16 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (b.length > 16 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  throw new ApiError(415, 'UNSUPPORTED_IMAGE');
}

function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

// Removes EXIF/XMP, which can hold the exact GPS position where a photo was taken.
export function stripMetadata(b, type) {
  const keep = [];
  if (type === 'image/jpeg') {
    keep.push(b.subarray(0, 2));
    let i = 2;
    while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
      const size = 2 + ((b[i + 2] << 8) | b[i + 3]);
      const marker = b[i + 1];
      if (size < 4 || i + size > b.length) throw new ApiError(415, 'UNSUPPORTED_IMAGE');
      if (marker !== 0xe1 && marker !== 0xed && marker !== 0xfe) keep.push(b.subarray(i, i + size));
      i += size;
    }
    if (b[i] !== 0xff || b[i + 1] !== 0xda) throw new ApiError(415, 'UNSUPPORTED_IMAGE');
    keep.push(b.subarray(i));
    return join(keep);
  }
  const view = new DataView(b.buffer, b.byteOffset, b.length);
  let i = 12;
  while (i + 8 <= b.length) {
    const id = ascii(b, i, 4), size = 8 + view.getUint32(i + 4, true), padded = size + (size % 2);
    if (i + size > b.length) throw new ApiError(415, 'UNSUPPORTED_IMAGE');
    if (id !== 'EXIF' && id !== 'XMP ') {
      const chunk = b.slice(i, i + padded);
      if (id === 'VP8X') chunk[8] &= ~0b1100; // clear the "has EXIF / has XMP" flags
      keep.push(chunk);
    }
    i += padded;
  }
  if (!keep.length) throw new ApiError(415, 'UNSUPPORTED_IMAGE');
  const body = join(keep), head = b.slice(0, 12);
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return join([head, body]);
}
