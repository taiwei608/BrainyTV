const {features, rank} = require('./zhuyin-match.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');

// Read the handbook's stereo PCM fixtures and average samples into 16 kHz bins.
function sample(number) {
  const bytes = fs.readFileSync('assets/audio/zhuyin/F' + number + '.WAV');
  const start = bytes.indexOf('data') + 8;
  const rate = bytes.readUInt32LE(24);
  const stride = bytes.readUInt16LE(32);
  const size = bytes.readUInt32LE(start-4);
  const ratio = rate / 16000;
  const pcm = new Float32Array(Math.floor(size / stride / ratio));
  for (let i=0; i<pcm.length; i++) {
    const lo = Math.floor(i*ratio), hi = Math.floor((i+1)*ratio);
    for (let j=lo; j<hi; j++) pcm[i] += bytes.readInt16LE(start+j*stride) / (32768*(hi-lo));
  }
  return pcm;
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
