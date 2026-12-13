import test from 'node:test';
import assert from 'node:assert/strict';
import {newFreeCell, legalMoves, applyMove, undo, isWon, maxRun, hint, autoTarget, restoreFreeCell, score} from '../../src/domain/solitaire/freecell.ts';
import type {FreeCellState} from '../../src/domain/solitaire/freecell.ts';
import type {Card} from '../../src/domain/solitaire/klondike.ts';

const card = (id: string): Card => ({id, suit: id[0] as Card['suit'], rank: Number(id.slice(1)), up: true});
/** A position with the named columns and cells; every other card sits finished on its foundation. */
function arranged(columns: string[][], cells: (string | null)[] = []): FreeCellState {
  const used = new Set([...columns.flat(), ...cells.filter(Boolean) as string[]]);
  const foundations = ['C', 'D', 'H', 'S'].map(suit => {
    const pile: Card[] = [];
    for (let rank = 1; rank <= 13 && !used.has(`${suit}${rank}`); rank++) pile.push(card(`${suit}${rank}`));
    return pile;
  });
  const tableau = columns.map(column => column.map(card));
  while (tableau.length < 8) tableau.push([]);
  return {seed: 1, moves: 0, history: [], foundations, tableau,
    cells: [0, 1, 2, 3].map(i => cells[i] ? card(cells[i]!) : null)};
}

test('deal: 52 unique face-up cards in columns of 7 and 6, same seed same deal', () => {
  const game = newFreeCell(42);
  assert.deepEqual(game.tableau.map(c => c.length), [7, 7, 7, 7, 6, 6, 6, 6]);
  assert.equal(new Set(game.tableau.flat().map(c => c.id)).size, 52);
  assert.ok(game.tableau.flat().every(c => c.up));
  assert.deepEqual(newFreeCell(42), game);
  assert.notDeepEqual(newFreeCell(43).tableau, game.tableau);
});

test('supermove size follows free cells and empty columns', () => {
  const game = arranged([['C13'], ['D13']], [null, null, 'S13', 'H13']);
  assert.equal(maxRun(game, false), 3 * 2 ** 6);
  assert.equal(maxRun(game, true), 3 * 2 ** 5);
  const full = arranged([['C13'], ['D13'], ['H13'], ['S13'], ['C12'], ['D12'], ['H12'], ['S12']], ['C11', 'D11', 'H11', 'S11']);
  assert.equal(maxRun(full, false), 1);
});

test('a run moves only as far as cells and columns allow', () => {
  // Run D10 C9 H8 under a spade king, target S11; one free cell and no empty column: two cards may move.
  const columns = [['S13', 'D10', 'C9', 'H8'], ['C11'], ['H13'], ['D13'], ['C13'], ['H12'], ['D12'], ['S12']];
  const tight = arranged(columns, ['S11', 'D11', 'H11', null]);
  const moves = legalMoves(tight).filter(m => m.from.kind === 'column' && m.from.index === 0 && m.to.kind === 'column');
  assert.deepEqual(moves.map(m => m.count), []); // C11 is black, D10 is red: fits, but run of 3 > limit 2
  const roomy = arranged(columns, ['S11', null, 'H11', null]);
  assert.ok(legalMoves(roomy).some(m => m.from.index === 0 && m.to.kind === 'column' && m.to.index === 1 && m.count === 3));
});

test('safe cards go home on their own, and undo takes back the whole step', () => {
  const game = arranged([['C2', 'H5'], ['C3']], [null, null, null, null]);
  game.foundations = game.foundations.map(pile => pile[0]?.suit === 'C' ? [] : pile);
  game.foundations[0] = [card('C1')];
  // Move H5 to a cell: C2 and then C3 are now free and safe, so both go home.
  const next = applyMove(game, {from: {kind: 'column', index: 0}, to: {kind: 'cell', index: 0}, count: 1});
  assert.equal(next.foundations[0].length, 3);
  assert.equal(next.moves, 1);
  assert.deepEqual(undo(next).tableau, game.tableau);
  assert.throws(() => applyMove(game, {from: {kind: 'column', index: 1}, to: {kind: 'column', index: 0}, count: 1}));
});

test('last card home wins; hint and tap target prefer the foundation', () => {
  const game = arranged([['S13']]);
  const move = hint(game)!;
  assert.equal(move.to.kind, 'foundation');
  assert.deepEqual(autoTarget(game, {kind: 'column', index: 0}), move);
  const won = applyMove(game, move, false);
  assert.ok(isWon(won));
  assert.equal(score(won, 1, 1), 520 - 25);
});

test('restore accepts a saved game and rejects a broken one', () => {
  const game = applyMove(newFreeCell(7), legalMoves(newFreeCell(7))[0]);
  assert.deepEqual(restoreFreeCell(JSON.parse(JSON.stringify(game))), game);
  const broken = JSON.parse(JSON.stringify(game));
  broken.tableau[0].push(broken.tableau[1][0]);
  assert.throws(() => restoreFreeCell(broken));
});

test('a long hint-driven playout stays legal', () => {
  // Not a solver test: it checks that a long run of suggested moves keeps the game legal.
  for (let seed = 1; seed <= 20; seed++) {
    let game = newFreeCell(seed);
    for (let i = 0; i < 300 && !isWon(game); i++) { const m = hint(game); if (!m) break; game = applyMove(game, m); }
    assert.equal([...game.cells.filter(Boolean), ...game.tableau.flat(), ...game.foundations.flat()].length, 52);
  }
});
