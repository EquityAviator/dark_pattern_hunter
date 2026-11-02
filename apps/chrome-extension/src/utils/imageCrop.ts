/**
 * Crop an image from a base64 data URL using Canvas API (browser-compatible)
 * @param imageDataUrl - Base64 data URL of the image
 * @param bbox - Bounding box [x, y, width, height] in image pixels
 * @returns Cropped image as base64 PNG data URL
 */
export async function cropImageFromBbox(
  imageDataUrl: string,
  bbox: [number, number, number, number],
): Promise<string> {
  const blob = await (await fetch(imageDataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    // Clamp the box to the image so off-edge model boxes still crop.
    const x = Math.max(0, Math.min(Math.round(bbox[0]), bitmap.width - 1));
    const y = Math.max(0, Math.min(Math.round(bbox[1]), bitmap.height - 1));
    const width = Math.max(1, Math.min(Math.round(bbox[2]), bitmap.width - x));
    const height = Math.max(1, Math.min(Math.round(bbox[3]), bitmap.height - y));

    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D canvas context for cropping');
    ctx.drawImage(bitmap, x, y, width, height, 0, 0, width, height);

    const cropped = await canvas.convertToBlob({ type: 'image/png' });
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read cropped image'));
      reader.readAsDataURL(cropped);
    });
  } finally {
    bitmap.close();
  }
}
