// node tools/deepx/dump.js <book a1|a2|b> <start> <count>
// Prints the words of a book's in-depth cards (in file order) with what is needed to write their extras.
const fs = require('fs'), path = require('path');
const [book = 'a1', start = '0', count = '50'] = process.argv.slice(2);
global.window = global;
require(path.join(__dirname, '../../deep-nlf', book + '-zh.js'));
const keys = Object.keys(window.DEEP);
const a = +start, n = +count;
console.log(`# ${book} words ${a}..${Math.min(keys.length, a + n) - 1} of ${keys.length}`);
keys.slice(a, a + n).forEach((k, i) => {
  const d = window.DEEP[k];
  console.log(`${a + i}. ${k} | ${d.pos.split(' ')[0]} | ${d.s.slice(0, 46)} | ${d.ex.map(e => e[0]).join(' // ')} | ${d.sy.map(x => x[0] + ':' + x[1][0] + ':' + x[2].slice(0, 12)).join(', ')}`);
});
