import test from 'node:test';
import assert from 'node:assert/strict';
import {variantIds, variants, newPatience, legal, play, undoPatience, hintPatience, stuckPatience, won, restorePatience, solvePatience, patienceSeed, autoPatience} from '../../src/domain/solitaire/patience.ts';
import type {Game, VariantId} from '../../src/domain/solitaire/patience.ts';
import type {Card, Suit} from '../../src/domain/solitaire/klondike.ts';

/** "H12" is an open queen of hearts, "-S1" a face-down ace of spades. Piles left out are empty. */
const card = (id: string): Card => {
  const up = !id.startsWith('-'), raw = id.replace('-', '');
  return {id: raw, suit: raw[0] as Suit, rank: Number(raw.slice(1)), up};
};
function arranged(variant: VariantId, piles: Record<number, string[]>, redeals = 0): Game {
  return {variant, seed: 5, redeals, moves: 0, history: [],
    piles: variants[variant].slots.map((_, i) => (piles[i] ?? []).map(card))};
}
const has = (g: Game, from: number, to: number) => legal(g).some(m => m.from === from && m.to === to);

test('every variant deals all 52 cards into its piles, the same way for the same seed', () => {
  for (const v of variantIds) {
    const g = newPatience(v, 42);
    assert.equal(g.piles.length, variants[v].slots.length, v);
    assert.equal(new Set(g.piles.flat().map(c => c.id)).size, 52, v);
    assert.deepEqual(newPatience(v, 42), g, v);
    assert.notDeepEqual(newPatience(v, 43).piles, g.piles, v);
    assert.ok(legal(g).length > 0, `${v} has an opening move`);
    assert.equal(won(g), false);
  }
});

test('play, undo and restore round-trip; illegal moves and corrupt saves are refused', () => {
  for (const v of variantIds) {
    const g = newPatience(v, 7), next = play(g, legal(g)[0]);
    assert.equal(next.moves, 1);
    assert.deepEqual(undoPatience(next).piles, g.piles, v);
    assert.deepEqual(restorePatience(JSON.parse(JSON.stringify(next))), next, v);
    assert.throws(() => play(g, {from: 99, at: 0, to: 0}));
  }
  const g = newPatience('golf', 1);
  assert.throws(() => restorePatience({...g, variant: 'spider'}));
  assert.throws(() => restorePatience({...g, piles: g.piles.slice(1)}));
  assert.throws(() => restorePatience({...g, piles: [[...g.piles[0], g.piles[1][0]], ...g.piles.slice(1)]}));
});

test('pyramid: free cards that add up to 13 pair off, kings go alone, covered cards wait', () => {
  // Bottom row starts at pile 21; pile 15 (row 5) is covered by 21 and 22.
  const g = arranged('pyramid', {15: ['S6'], 21: ['H6'], 22: ['C7'], 23: ['D13'], 29: ['S8']});
  assert.ok(has(g, 21, 22));
  assert.ok(has(g, 23, 30));
  assert.ok(!has(g, 15, 22), 'covered card cannot pair');
  const after = play(g, {from: 21, at: 0, to: 22});
  assert.equal(after.piles[30].length, 2);
  assert.ok(has(after, 15, 23) === false && legal(after).some(m => m.from === 23 && m.to === 30));
});

test('tripeaks wraps ace and king and turns uncovered cards; golf does not wrap', () => {
  const t = arranged('tripeaks', {9: ['-H5'], 18: ['S1'], 19: ['D9'], 29: ['C13']});
  assert.ok(has(t, 18, 29) && !has(t, 19, 29));
  const after = play(t, {from: 18, at: 0, to: 29});
  assert.equal(after.piles[9][0].up, false, 'pile 9 is still covered by pile 19');
  const cleared = play({...after, piles: after.piles.map((p, i) => i === 19 ? [card('C2')] : p)}, {from: 19, at: 0, to: 29});
  assert.equal(cleared.piles[9][0].up, true);
  const golf = arranged('golf', {0: ['S1'], 1: ['H12'], 8: ['C13']});
  assert.ok(!has(golf, 0, 8) && has(golf, 1, 8));
});

test('aces up discards the lower of two cards in a suit and keeps aces', () => {
  const g = arranged('acesup', {0: ['H5'], 1: ['H1'], 2: ['S3', 'S9'], 4: ['-C2']});
  assert.ok(has(g, 0, 5) && !has(g, 1, 5));
  assert.ok(has(g, 2, 3), 'a covered card can move to the empty column');
  assert.equal(play(g, {from: 4, at: 0, to: 4}).piles.slice(0, 4).reduce((s, p) => s + p.length, 0), 5);
});

test('monte carlo pairs neighbours only and closes up from the stock', () => {
  const g = arranged('montecarlo', {0: ['H5'], 6: ['S5'], 2: ['D5'], 3: ['C9'], 25: ['-C2']});
  assert.ok(has(g, 0, 6) && !has(g, 0, 2));
  const after = play(g, {from: 0, at: 0, to: 6});
  assert.deepEqual(after.piles.slice(0, 4).map(p => p[0]?.id), ['D5', 'C9', 'C2', undefined]);
});

test('baroness removes kings and 13-pairs, the stock deals a card to each column', () => {
  const g = arranged('baroness', {0: ['H13'], 1: ['S4'], 2: ['D9'], 5: ['-C1', '-C2']});
  assert.ok(has(g, 0, 6) && has(g, 1, 2));
  const dealt = play(g, {from: 5, at: 1, to: 5});
  assert.deepEqual(dealt.piles.slice(0, 2).map(p => p.at(-1)!.id), ['C2', 'C1']);
});

test('yukon moves any open card with what lies on it, scorpion clears a finished run', () => {
  const y = arranged('yukon', {0: ['-S2', 'H9', 'C4', 'D1'], 1: ['S10']});
  assert.ok(legal(y).some(m => m.from === 0 && m.at === 1 && m.to === 1));
  const moved = play(y, {from: 0, at: 1, to: 1});
  assert.deepEqual(moved.piles[0].map(c => c.up), [true]);
  assert.equal(autoPatience(y, 0, 3)?.to, 7, 'double tap sends the ace home');
  const run = Array.from({length: 12}, (_, i) => `S${13 - i}`);
  const s = arranged('scorpion', {0: run, 1: ['S1']});
  const done = play(s, {from: 1, at: 0, to: 0});
  assert.equal(done.piles[0].length, 0);
  assert.equal(done.piles[8].length, 13);
});

test('la belle lucie builds in suit onto fans and redeals twice', () => {
  const g = arranged('lucie', {0: ['H7'], 1: ['C3', 'H6'], 2: ['S6']});
  assert.ok(has(g, 1, 0) && !has(g, 2, 0));
  let r = play(g, {from: 22, at: 0, to: 22});
  r = play(r, {from: 22, at: 0, to: 22});
  assert.equal(r.redeals, 2);
  assert.ok(!has(r, 22, 22));
});

test('king albert plays from the reserve but never onto it', () => {
  const g = arranged('albert', {0: ['H8'], 9: ['S7'], 10: ['C1']});
  assert.ok(has(g, 9, 0) && has(g, 10, 16));
  assert.ok(!legal(g).some(m => m.to >= 9 && m.to < 16));
});

test('hints skip moves that only go back, so a dead game is stuck', () => {
  const g = arranged('golf', {0: ['S9'], 8: ['C2']});
  assert.equal(hintPatience(g), null);
  assert.equal(stuckPatience(g), true);
});

test('easy deals are won by the greedy player', () => {
  for (const v of ['pyramid', 'tripeaks', 'yukon'] as VariantId[]) {
    const seed = patienceSeed(v, 500, 'easy');
    assert.equal(solvePatience(v, seed), 52, v);
  }
});
