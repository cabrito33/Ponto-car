const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const sharp = require('sharp');
require.extensions['.ts'] = (m,f) => m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,f);
const {processPhoto} = require('../src/lib/photos/process.ts');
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
