import { deflateSync } from 'zlib';
import { removeStoredServiceImage, storeServiceImage } from './service-image-storage';

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function onePixelPng() {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    signature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.from([0, 255, 0, 0, 255]))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('service image storage', () => {
  const stored: string[] = [];

  afterEach(async () => {
    await Promise.all(stored.splice(0).map((path) => removeStoredServiceImage(path)));
  });

  it('stores a valid PNG with a generated relative filename', async () => {
    const buffer = onePixelPng();
    const path = await storeServiceImage({ buffer, size: buffer.length, mimetype: 'image/png' });
    stored.push(path);
    expect(path).toMatch(/^service-images\/[0-9a-f-]{36}\.png$/i);
  });

  it('rejects text content disguised as an image', async () => {
    const buffer = Buffer.from('<html>not an image</html>');
    await expect(storeServiceImage({ buffer, size: buffer.length, mimetype: 'image/png' })).rejects.toThrow('valid JPG, PNG, or WebP');
  });

  it('rejects an image whose declared MIME type does not match its content', async () => {
    const buffer = onePixelPng();
    await expect(storeServiceImage({ buffer, size: buffer.length, mimetype: 'image/jpeg' })).rejects.toThrow('valid JPG, PNG, or WebP');
  });
});
