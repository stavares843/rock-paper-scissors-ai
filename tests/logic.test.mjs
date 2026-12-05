import { classifyGesture, MarkovOpponent, result, COUNTER } from '../docs/logic.js';
import assert from 'node:assert/strict';
// fake hand: wrist at origin, fingers along +y; extended tip at y=1.0, folded tip at y=0.35, pip at 0.5
function hand(ext) { // ext: [index, middle, ring, pinky]
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0.2 }));
  lm[0] = { x: 0, y: 0 };
  [[8, 6], [12, 10], [16, 14], [20, 18]].forEach(([t, p], k) => { const x = (k - 1.5) * 0.1; lm[p] = { x, y: 0.5 }; lm[t] = { x, y: ext[k] ? 1.0 : 0.35 }; });
  return lm;
}
assert.equal(classifyGesture(hand([0,0,0,0])), 'rock');
assert.equal(classifyGesture(hand([1,1,1,1])), 'paper');
assert.equal(classifyGesture(hand([1,1,0,0])), 'scissors');
assert.equal(classifyGesture(hand([1,0,0,0])), null);
assert.equal(classifyGesture([]), null);
assert.equal(result('rock','scissors'),'win'); assert.equal(result('rock','paper'),'loss'); assert.equal(result('paper','paper'),'draw');
// predictable player cycling rock->paper->scissors gets beaten
const ai = new MarkovOpponent({ randomness: 0 });
const cycle = ['rock','paper','scissors']; let aiWins = 0, rounds = 60;
for (let i = 0; i < rounds; i++) { const p = cycle[i % 3]; const { move } = ai.choose(); if (result(move, p) === 'win') aiWins++; ai.record(p); }
console.log('AI wins vs cycling player:', aiWins, '/', rounds);
assert.ok(aiWins > rounds * 0.8);
// random player: AI ~1/3
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const ai2 = new MarkovOpponent({ random: rnd }); let w = 0, l = 0;
for (let i = 0; i < 3000; i++) { const p = cycle[Math.floor(rnd() * 3)]; const { move } = ai2.choose(); const r = result(move, p); if (r === 'win') w++; if (r === 'loss') l++; ai2.record(p); }
console.log('vs random player: AI win', (w/3000).toFixed(3), 'loss', (l/3000).toFixed(3));
assert.ok(Math.abs(w/3000 - 1/3) < 0.05);
const ai3 = new MarkovOpponent(); assert.equal(ai3.predict(), null);
console.log('all tests passed');
