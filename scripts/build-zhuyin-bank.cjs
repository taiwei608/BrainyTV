// Run from the project root after changing the original WAVs or MFCC extractor.
const fs = require('node:fs');
const {features,resample} = require('../zhuyin-match.js');

function readClip(number) {
  const bytes = fs.readFileSync('assets/audio/zhuyin/F'+number+'.WAV');
  const start = bytes.indexOf('data')+8;
  const stride = bytes.readUInt16LE(32);
  if (start < 8 || bytes.readUInt16LE(34) !== 16 || stride !== 4) throw Error('Expected stereo PCM16');
  const pcm = new Float32Array(bytes.readUInt32LE(start-4)/stride);
  for (let i=0; i<pcm.length; i++) pcm[i] = bytes.readInt16LE(start+i*stride)/32768;
  return resample(pcm,bytes.readUInt32LE(24));
}

function build() {
  return Array.from({length:37}, (_,i) => {
    const frames = features(readClip(i+1));
    if (!frames.length) throw Error('No signal in F'+(i+1));
    return frames.map(frame => Array.from(frame,x => +x.toFixed(3)));
  });
}
if (require.main === module) {
  const header = '// MFCCs derived from 教育部《國語注音符號手冊》 (CC BY 4.0). See README.md.\n';
  fs.writeFileSync('zhuyin-bank.js',header+'window.ZhuyinBank = [\n'+build().map(x=>JSON.stringify(x)).join(',\n')+'\n];\n');
}
module.exports = {build};
