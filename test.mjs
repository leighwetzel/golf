import assert from 'node:assert/strict';
import { toMinutes, parseTile, pickTile, fmt } from './lib.mjs';

assert.equal(toMinutes('08:00'), 480);
assert.equal(toMinutes('8:00am'), 480);
assert.equal(toMinutes('1:30 pm'), 810);
assert.equal(toMinutes('12:10pm'), 730);
assert.equal(fmt(560), '9:20am');

assert.deepEqual(parseTile('9:20am\nFRONT\n18\n4'), { minutes: 560, holes: 18, spots: 4 });
assert.deepEqual(parseTile('9:10am BACK 9 4'), { minutes: 550, holes: 9, spots: 4 });
assert.deepEqual(parseTile('10:40am FRONT 18 2'), { minutes: 640, holes: 18, spots: 2 });

const tiles = [
  { minutes: 470, holes: 18, spots: 4 }, // 7:50
  { minutes: 480, holes: 18, spots: 1 }, // 8:00, only 1 spot
  { minutes: 490, holes: 18, spots: 4 }, // 8:10
  { minutes: 500, holes: 9, spots: 4 },  // 8:20, back nine
];
assert.equal(pickTile(tiles, 480, 1).minutes, 480, 'exact time wins');
assert.equal(pickTile(tiles, 480, 4).minutes, 490, 'tie goes later');
assert.equal(pickTile(tiles, 520, 4).minutes, 490, 'within 30 min');
assert.equal(pickTile(tiles, 600, 4), null, 'nothing within 30 min');
assert.equal(pickTile([{ minutes: 500, holes: 9, spots: 4 }], 500, 2), null, 'skips 9-hole starts');
console.log('all tests pass');
