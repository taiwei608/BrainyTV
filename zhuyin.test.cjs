const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('app.js', 'utf8');
const context = vm.createContext({ Math: Object.create(Math) });
vm.runInContext(source.slice(source.indexOf('const ZHUYIN ='), source.indexOf('function generatePokemonQuestion')), context);
for (const name of ['questionWeight', 'makeChoiceOptions', 'shuffle', 'selectedLevel']) {
  const start = source.indexOf('function ' + name + '(');
  vm.runInContext(source.slice(start, source.indexOf('\n}', start) + 2), context);
}
assert.equal(context.selectedLevel('zhuyin'), 'symbols');
const symbols = [...'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩ'];
const record = { questionStats: {} };
for (const [i, symbol] of symbols.entries()) {
  context.Math.random = () => (i + 0.5) / symbols.length;
  const q = context.generateQuestion(record, 'zhuyin', 'symbols');
  assert.equal(q.answer, symbol);
  assert.equal(q.sound, 'assets/audio/zhuyin/F' + (i + 1) + '.WAV');
  assert.equal(fs.readFileSync(q.sound).toString('ascii', 8, 12), 'WAVE');
  const choices = context.makeChoiceOptions(q);
  assert.equal(choices.length, 4);
  assert.equal(new Set(choices).size, 4);
  assert.ok(choices.includes(symbol) && choices.every(x => symbols.includes(x)));
}
context.Math.random = () => 0.05;
record.questionStats['ㄅ'] = { wrong: 1 };
assert.equal(context.generateQuestion(record, 'zhuyin').answer, 'ㄅ');
console.log('PASS: 37 Zhuyin recordings, four distinct choices and mistake weighting.');
