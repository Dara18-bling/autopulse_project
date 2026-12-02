import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { BadRequestException } from '@nestjs/common';

export const BUILT_IN_SERVICE_IMAGE_IDS = [
  'inspection',
  'maintenance',
  'diagnostics',
  'oil',
  'brakes',
  'battery',
  'tires',
  'alignment',
  'air-conditioning',
  'transmission',
] as const;

export type BuiltInServiceImageId = (typeof BUILT_IN_SERVICE_IMAGE_IDS)[number];

const configuredImageLimit = Number(process.env.SERVICE_IMAGE_MAX_BYTES || 5 * 1024 * 1024);
export const SERVICE_IMAGE_MAX_BYTES = Number.isFinite(configuredImageLimit)
  ? Math.max(1, configuredImageLimit)
  : 5 * 1024 * 1024;

export function uploadsDirectory() {
  return resolve(process.env.UPLOAD_DIR || join(process.cwd(), 'uploads'));
}

function validPng(buffer: Buffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buffer.length < 45 || !buffer.subarray(0, 8).equals(signature)) return false;
  let offset = 8;
  let hasHeader = false;
  let hasImageData = false;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const crcOffset = dataStart + length;
    if (crcOffset + 4 > buffer.length) return false;
    const type = buffer.toString('ascii', typeStart, typeStart + 4);
    if (crc32(buffer.subarray(typeStart, crcOffset)) !== buffer.readUInt32BE(crcOffset)) return false;
    if (offset === 8 && (type !== 'IHDR' || length !== 13)) return false;
    if (type === 'IHDR') hasHeader = true;
    if (type === 'IDAT' && length > 0) hasImageData = true;
    offset = crcOffset + 4;
    if (type === 'IEND') return length === 0 && offset === buffer.length && hasHeader && hasImageData;
  }
  return false;
}

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function validJpeg(buffer: Buffer) {
  if (buffer.length < 16 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer.at(-2) !== 0xff || buffer.at(-1) !== 0xd9) return false;
  let offset = 2;
  let hasFrame = false;
  while (offset + 4 < buffer.length - 2) {
    if (buffer[offset] !== 0xff) return false;
    while (buffer[offset] === 0xff) offset += 1;
    const marker = buffer[offset++];
    if (marker === 0xd9) return false;
    if (marker === 0xda) {
      if (!hasFrame || offset + 2 > buffer.length - 2) return false;
      const scanLength = buffer.readUInt16BE(offset);
      return scanLength >= 2 && offset + scanLength < buffer.length - 2;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buffer.length) return false;
    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length) return false;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) hasFrame = true;
    offset += segmentLength;
  }
  return false;
}

function validWebp(buffer: Buffer) {
  if (buffer.length < 25 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP' || buffer.readUInt32LE(4) + 8 !== buffer.length) return false;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const type = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (data + size > buffer.length) return false;
    if (type === 'VP8 ' && size >= 10 && buffer[data + 3] === 0x9d && buffer[data + 4] === 0x01 && buffer[data + 5] === 0x2a) return true;
    if (type === 'VP8L' && size >= 5 && buffer[data] === 0x2f) return true;
    if (type === 'VP8X' && size < 10) return false;
    offset = data + size + (size % 2);
  }
  return false;
}

function detectImageExtension(buffer: Buffer) {
  if (validJpeg(buffer)) return '.jpg';
  if (validPng(buffer)) return '.png';
  if (validWebp(buffer)) return '.webp';
  return null;
}

export async function storeServiceImage(file: { buffer: Buffer; size: number; mimetype: string }) {
  if (!file.buffer?.length || Math.max(file.size, file.buffer.length) > SERVICE_IMAGE_MAX_BYTES) {
    throw new BadRequestException(`Service image exceeds the ${Number((SERVICE_IMAGE_MAX_BYTES / 1024 / 1024).toFixed(2))} MB size limit.`);
  }
  const extension = detectImageExtension(file.buffer);
  const supportedMimeTypes: Record<string, string[]> = {
    '.jpg': ['image/jpeg', 'image/jpg'],
    '.png': ['image/png'],
    '.webp': ['image/webp'],
  };
  if (!extension || !supportedMimeTypes[extension]?.includes(file.mimetype.toLowerCase())) {
    throw new BadRequestException('Uploaded file content must be a valid JPG, PNG, or WebP image.');
  }

  const directory = join(uploadsDirectory(), 'service-images');
  const filename = `${randomUUID()}${extension}`;
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
  return `service-images/${filename}`;
}

export async function removeStoredServiceImage(relativePath: string | null | undefined) {
  if (!relativePath?.startsWith('service-images/')) return;
  const filename = relativePath.slice('service-images/'.length);
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(filename)) return;
  const candidate = resolve(uploadsDirectory(), 'service-images', filename);
  if (!candidate.startsWith(resolve(uploadsDirectory(), 'service-images') + '\\') && !candidate.startsWith(resolve(uploadsDirectory(), 'service-images') + '/')) return;
  try {
    await unlink(candidate);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}
