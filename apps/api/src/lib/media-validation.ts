export const RASTER_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
] as const;

export const ALL_MEDIA_MIME_TYPES = [
  ...RASTER_IMAGE_MIME_TYPES,
  "model/gltf-binary",
  "model/gltf+json",
] as const;

export function verifyMediaSignature(mimeType: string, bytes: Uint8Array): boolean {
  if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
  if (mimeType === "image/gif") return String.fromCharCode(...bytes.slice(0, 6)).startsWith("GIF8");
  if (mimeType === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (mimeType === "image/avif") return String.fromCharCode(...bytes.slice(4, 12)).includes("ftypavif");
  if (mimeType === "model/gltf-binary") return bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46;
  if (mimeType === "model/gltf+json") return String.fromCharCode(...bytes.slice(0, 32)).trimStart().startsWith("{");
  return false;
}

export function fileExtensionForMime(mimeType: string): string {
  return ({
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "image/avif": "avif",
    "model/gltf-binary": "glb",
    "model/gltf+json": "gltf",
  } satisfies Record<string, string>)[mimeType] ?? "";
}

export function isRasterImageMime(mimeType: string): boolean {
  return (RASTER_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
}
