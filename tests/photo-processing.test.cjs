const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const sharp = require('sharp');
require.extensions['.ts'] = (m,f) => m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const {processPhoto} = require('../src/lib/photos/process.ts');
test('a valid synthetic PNG exactly at 12 MiB is accepted and optimized', async () => {
 const input = await require('./photo-fixtures.cjs').twelveMiBPng();
 assert.equal(input.length, 12 * 1024 * 1024);
 const out = await processPhoto(input, 'image/png');
 assert.equal(out.gallery.width, 1920);
 assert.equal(out.thumbnail.width, 640);
 assert.ok(out.gallery.bytes.length < 4 * 1024 * 1024);
});
test('real JPEG orientation, stripped metadata and proportional WebP variants',async()=>{
 const input=await sharp({create:{width:2400,height:1200,channels:3,background:'#ab4352'}}).jpeg().withMetadata({orientation:6}).withExifMerge({IFD0:{Artist:'Technical fixture'},IFD3:{GPSLatitudeRef:'N',GPSLatitude:'0/1 0/1 0/1'}}).toBuffer();
 const out=await processPhoto(input,'image/jpeg');
 for(const [variant,w,h] of [[out.gallery,960,1920],[out.thumbnail,320,640]]){
  const m=await sharp(variant.bytes).metadata();assert.equal(m.format,'webp');assert.equal(m.width,w);assert.equal(m.height,h);assert.equal(m.exif,undefined);assert.equal(m.xmp,undefined);assert.equal(m.icc,undefined);assert.equal(variant.sha256.length,64);
 }
 console.log(JSON.stringify({input:input.length,gallery:out.gallery.bytes.length,thumbnail:out.thumbnail.bytes.length}));
});
test('PNG/WebP accepted without enlargement',async()=>{
 for(const format of ['png','webp']){const b=await sharp({create:{width:31,height:17,channels:3,background:'#fff'}})[format]().toBuffer();const r=await processPhoto(b,'image/'+format);assert.equal(r.gallery.width,31);assert.equal(r.thumbnail.height,17);}
});
test('invalid formats, forged MIME, corrupt input and over byte limit rejected',async()=>{
 const png=await sharp({create:{width:16,height:16,channels:3,background:'#fff'}}).png().toBuffer();
 for(const [b,mime] of [[png,'image/jpeg'],[Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),'image/svg+xml'],[Buffer.from('MZ executable'),'image/png'],[png.subarray(0,40),'image/png'],[Buffer.alloc(12*1024*1024+1),'image/jpeg']])await assert.rejects(processPhoto(b,mime));
});
test('pixel and side limits rejected before full processing',async()=>{
 for(const [width,height] of [[12001,1],[7000,6000]]){const b=await sharp({create:{width,height,channels:3,background:'#fff'}}).png().toBuffer();await assert.rejects(processPhoto(b,'image/png'));}
});
test('animated WebP and APNG rejected',async()=>{
 const pixels=Buffer.alloc(16*32*3);pixels.fill(255,16*16*3);
 const animated=await sharp(pixels,{raw:{width:16,height:32,channels:3,pageHeight:16}}).webp({loop:0,delay:[100,100]}).toBuffer();
 assert.equal((await sharp(animated).metadata()).pages,2);
 await assert.rejects(processPhoto(animated,'image/webp'));
 const png=await sharp({create:{width:16,height:16,channels:3,background:'#fff'}}).png().toBuffer();
 const chunk=Buffer.alloc(20);chunk.writeUInt32BE(8,0);chunk.write('acTL',4);chunk.writeUInt32BE(2,8);
 await assert.rejects(processPhoto(Buffer.concat([png.subarray(0,33),chunk,png.subarray(33)]),'image/png'));
});
test('WebP header preflight rejects animation flag and oversize canvas before decoding',()=>{
 const { inspectWebpHeader } = require('../src/lib/photos/process.ts');
 const b=Buffer.alloc(30);b.write('RIFF');b.writeUInt32LE(22,4);b.write('WEBPVP8X',8);b.writeUInt32LE(10,16);
 b.writeUIntLE(12000,24,3);b.writeUIntLE(1,27,3);
 assert.throws(()=>inspectWebpHeader(b));
 b.writeUIntLE(15,24,3);b[20]=2;assert.throws(()=>inspectWebpHeader(b));
 b[20]=0;assert.deepEqual(inspectWebpHeader(b),{width:16,height:2});
});
test('PNG requires complete terminal IEND',async()=>{
 const b=await sharp({create:{width:16,height:16,channels:3,background:'#fff'}}).png().toBuffer();
 await assert.rejects(processPhoto(b.subarray(0,b.length-12),'image/png'));
 await assert.rejects(processPhoto(Buffer.concat([b,Buffer.from([0])]),'image/png'));
});
function pngChunk(kind,data){const type=Buffer.from(kind);const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);type.copy(out,4);data.copy(out,8);out.writeUInt32BE(require('node:zlib').crc32(Buffer.concat([type,data])),out.length-4);return out;}
test('valid single-frame APNG and WebP animation containers rejected',async()=>{
 const png=await sharp({create:{width:16,height:16,channels:3,background:'#fff'}}).png().toBuffer();
 const actl=Buffer.alloc(8);actl.writeUInt32BE(1);
 const fctl=Buffer.alloc(26);fctl.writeUInt32BE(16,4);fctl.writeUInt32BE(16,8);fctl.writeUInt16BE(1,20);fctl.writeUInt16BE(10,22);
 const apng=Buffer.concat([png.subarray(0,33),pngChunk('acTL',actl),pngChunk('fcTL',fctl),png.subarray(33)]);
 assert.equal((await sharp(apng).metadata()).width,16);await sharp(apng).raw().toBuffer();
 await assert.rejects(processPhoto(apng,'image/png'));
 const raw=Buffer.alloc(16*32*3);raw.fill(255,16*16*3);
 const two=await sharp(raw,{raw:{width:16,height:32,channels:3,pageHeight:16}}).webp({delay:[100,100]}).toBuffer();
 const parts=[two.subarray(0,12)];let frames=0;
 for(let p=12;p<two.length;){const size=two.readUInt32LE(p+4),end=p+8+size+(size%2);if(two.toString('ascii',p,p+4)!=='ANMF'||++frames===1)parts.push(two.subarray(p,end));p=end;}
 const one=Buffer.concat(parts);one.writeUInt32LE(one.length-8,4);
 assert.equal((await sharp(one).metadata()).pages,1);await sharp(one).raw().toBuffer();await assert.rejects(processPhoto(one,'image/webp'));
});
test('XMP stripped and output digests bind exact bytes',async()=>{
 const input=await sharp({create:{width:32,height:16,channels:3,background:'#fff'}}).jpeg().withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>').toBuffer();
 assert.ok((await sharp(input).metadata()).xmp);
 const out=await processPhoto(input,'image/jpeg');
 for(const [variant,max] of [[out.gallery,4*1024*1024],[out.thumbnail,1024*1024]]){assert.equal((await sharp(variant.bytes).metadata()).xmp,undefined);assert.equal(variant.sha256,require('node:crypto').createHash('sha256').update(variant.bytes).digest('hex'));assert.ok(variant.bytes.length<=max);}
});
test('chunk identifiers must preserve high bits',async()=>{
 const b=await sharp({create:{width:16,height:16,channels:3,background:'#fff'}}).png().toBuffer();
 b[b.length-8]|=128;
 await assert.rejects(processPhoto(b,'image/png'));
});
