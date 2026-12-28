/** The browser makes them this size. */
const SIDE = 256;

/** The start of frame markers, which hold the size of the picture. */
const isFrame = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

/**
 * Whether this is a JPEG of the size the site makes. A small file can claim to be enormous, which
 * would slow down everyone who sees it.
 */
export function isPhoto(data: Buffer) {
  if (data.length < 4 || data.readUInt16BE(0) !== 0xffd8) return false;
  let at = 2;
  // Each part is a marker, its length, and its contents.
  while (at + 9 <= data.length) {
    if (data[at] !== 0xff) return false;
    if (isFrame(data[at + 1] as number)) {
      return data.readUInt16BE(at + 5) === SIDE && data.readUInt16BE(at + 7) === SIDE;
    }
    at += 2 + data.readUInt16BE(at + 2);
  }
  return false;
}
