import { ApiError } from './api.ts';

/** The server only accepts this size. */
const SIDE = 256;

/**
 * The middle of a photo as a small square JPEG. Drawing it again also leaves out what cameras add,
 * such as where it was taken.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const photo = await createImageBitmap(file).catch(() => {
    throw new ApiError("We can't read that picture. Try a JPEG or PNG.");
  });
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const draw = canvas.getContext('2d');
  const size = Math.min(photo.width, photo.height);
  if (draw) {
    // Behind anything see-through, which a JPEG can't have.
    draw.fillStyle = '#fbf6e9';
    draw.fillRect(0, 0, SIDE, SIDE);
    draw.imageSmoothingQuality = 'high';
    const [x, y] = [(photo.width - size) / 2, (photo.height - size) / 2];
    draw.drawImage(photo, x, y, size, size, 0, 0, SIDE, SIDE);
  }
  photo.close();
  const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!small) throw new ApiError("We couldn't use that picture. Try another one.");
  return small;
}
