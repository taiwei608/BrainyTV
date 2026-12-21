const {features, rank, resample} = require('./zhuyin-match.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');

// Read the handbook's stereo PCM fixtures and use the microphone resampler.
function sample(number) {
  const bytes = fs.readFileSync('assets/audio/zhuyin/F' + number + '.WAV');
  const start = bytes.indexOf('data') + 8;
  const rate = bytes.readUInt32LE(24);
  const stride = bytes.readUInt16LE(32);
  const size = bytes.readUInt32LE(start-4);
  const pcm = new Float32Array(size/stride);
  for (let i=0; i<pcm.length; i++) pcm[i] = bytes.readInt16LE(start+i*stride)/32768;
  return resample(pcm,rate);
}
const clips = Array.from({length:37}, (_,i) => sample(i+1));
const bank = clips.map(features);
assert.ok(bank.every(frames => frames.length > 0));
assert.deepEqual(rank(new Float32Array(16000),bank),[]);
assert.deepEqual(rank(new Float32Array(800).fill(.3),bank),[]);
clips.forEach((clip,index) => {
  const quiet = new Float32Array(clip.length+3200);
  quiet.set(clip.map(x => x*.4),1600);
  const results = rank(quiet,bank);
  assert.equal(results.length,3);
  assert.equal(results[0].index,index);
  assert.equal(new Set(results.map(item => item.index)).size,3);
  assert.ok(results.every(item => item.similarity >= 0 && item.similarity <= 100));
});
console.log('PASS: silence, short impulse and 37 volume-scaled reference clips with padding.');

const sandbox = { window: {} };
require('node:vm').runInNewContext(fs.readFileSync('zhuyin-bank.js','utf8'),sandbox);
const packed = sandbox.window.ZhuyinBank;
assert.equal(JSON.stringify(packed), JSON.stringify(require('./scripts/build-zhuyin-bank.cjs').build()));
clips.forEach((clip,i) => assert.equal(rank(clip,packed)[0].index,i));
for (const rate of [44100,48000]) {
  const pcm = Float32Array.from({length:rate},(_,i)=>Math.sin(2*Math.PI*440*i/rate));
  const converted = resample(pcm,rate);
  assert.equal(converted.length,16000);
  assert.ok(converted.slice(20,-20).every((x,i)=>Math.abs(x-Math.sin(2*Math.PI*440*(i+20)/16000))<.01));
}
