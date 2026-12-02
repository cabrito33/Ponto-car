// Synthetic test data only. No external photographs or personal metadata.
const sharp = require('sharp');
const { randomBytes } = require('node:crypto');
const { crc32 } = require('node:zlib');

exports.twelveMiBPng = async function twelveMiBPng() {
  const png = await sharp(randomBytes(2048 * 2040 * 3), {
    raw: { width: 2048, height: 2040, channels: 3 },
  }).png({ compressionLevel: 0 }).toBuffer();
  const paddingSize = 12 * 1024 * 1024 - png.length - 12;
  if (paddingSize < 8) throw Error('Fixture unexpectedly exceeds byte budget');
  const chunk = Buffer.alloc(paddingSize + 12, 97);
  chunk.writeUInt32BE(paddingSize);
  chunk.write('tEXt', 4);
  chunk.write('Comment\0', 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return Buffer.concat([png.subarray(0, -12), chunk, png.subarray(-12)]);
};
