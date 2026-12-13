/** Pure, deterministic FreeCell rules. No UI, clock, storage or reward dependencies. */
import type {Card, Suit} from './klondike';

export type Spot = {kind: 'cell' | 'foundation' | 'column'; index: number};
export type FreeCellMove = {from: Spot; to: Spot; count: number};
export type FreeCellPosition = {cells: (Card | null)[]; foundations: Card[][]; tableau: Card[][]; moves: number};
export type FreeCellState = FreeCellPosition & {seed: number; history: FreeCellPosition[]};

const suits: Suit[] = ['C', 'D', 'H', 'S'];
const MAX_UNDO = 100;
const copy = <T>(data: T): T => JSON.parse(JSON.stringify(data));
const red = (card: Card) => card.suit === 'H' || card.suit === 'D';
const rng = (initial: number) => {
  let value = initial >>> 0;
  return () => { value = (value + 0x6D2B79F5) >>> 0; let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296; };
};

/** All 52 cards face up in eight columns: four of seven and four of six. */
export function newFreeCell(seed: number): FreeCellState {
  if (!Number.isSafeInteger(seed)) throw Error('Invalid seed');
  const deck = suits.flatMap(suit => Array.from({length: 13}, (_, i) => ({id: `${suit}${i + 1}`, suit, rank: i + 1, up: true})));
  const random = rng(seed);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const tableau: Card[][] = Array.from({length: 8}, () => []);
  deck.forEach((card, i) => tableau[i % 8].push(card));
  return {seed, cells: [null, null, null, null], foundations: [[], [], [], []], tableau, moves: 0, history: []};
}

function fitsFoundation(card: Card, pile: Card[], foundations: Card[][]) {
  const top = pile.at(-1);
  return top ? top.suit === card.suit && top.rank + 1 === card.rank :
    card.rank === 1 && !foundations.some(other => other[0]?.suit === card.suit);
}
const fitsColumn = (card: Card, column: Card[]) => {
  const top = column.at(-1);
  return !top || (top.rank === card.rank + 1 && red(top) !== red(card));
};
/** Length of the ordered run (alternating colours, falling ranks) at the bottom of a column. */
function runLength(column: Card[]) {
  let n = column.length ? 1 : 0;
  while (n < column.length && fitsColumn(column[column.length - n], [column[column.length - n - 1]])) n++;
  return n;
}
/** Cards that can move as one: each free cell doubles nothing, each empty column (not the target) doubles. */
export function maxRun(state: FreeCellPosition, toEmptyColumn: boolean): number {
  const freeCells = state.cells.filter(cell => !cell).length;
  const emptyColumns = state.tableau.filter(column => !column.length).length - (toEmptyColumn ? 1 : 0);
  return (freeCells + 1) * 2 ** Math.max(0, emptyColumns);
}

export function legalMoves(state: FreeCellPosition): FreeCellMove[] {
  const moves: FreeCellMove[] = [];
  const toFoundation = (card: Card, from: Spot) => state.foundations.forEach((pile, index) => {
    if (fitsFoundation(card, pile, state.foundations)) moves.push({from, to: {kind: 'foundation', index}, count: 1});
  });
  const freeCell = state.cells.findIndex(cell => !cell);
  state.cells.forEach((card, index) => {
    if (!card) return;
    const from: Spot = {kind: 'cell', index};
    toFoundation(card, from);
    state.tableau.forEach((column, to) => { if (fitsColumn(card, column)) moves.push({from, to: {kind: 'column', index: to}, count: 1}); });
  });
  state.tableau.forEach((column, index) => {
    if (!column.length) return;
    const from: Spot = {kind: 'column', index};
    toFoundation(column.at(-1)!, from);
    if (freeCell >= 0) moves.push({from, to: {kind: 'cell', index: freeCell}, count: 1});
    const run = runLength(column);
    state.tableau.forEach((target, to) => {
      if (to === index) return;
      const limit = Math.min(run, maxRun(state, !target.length));
      for (let count = 1; count <= limit; count++) {
        if (fitsColumn(column[column.length - count], target)) moves.push({from, to: {kind: 'column', index: to}, count});
      }
    });
  });
  return moves;
}

/** A card can go home without ever being needed on the table: both opposite-colour piles are close behind. */
function safeHome(card: Card, foundations: Card[][]) {
  if (card.rank <= 2) return true;
  const height = (suit: Suit) => foundations.find(pile => pile[0]?.suit === suit)?.length ?? 0;
  return suits.filter(suit => red({suit} as Card) !== red(card)).every(suit => height(suit) >= card.rank - 1);
}

function take(position: FreeCellPosition, from: Spot, count: number): Card[] {
  if (from.kind === 'cell') { const card = position.cells[from.index]!; position.cells[from.index] = null; return [card]; }
  const pile = from.kind === 'column' ? position.tableau[from.index] : position.foundations[from.index];
  return pile.splice(pile.length - count);
}
function put(position: FreeCellPosition, to: Spot, cards: Card[]) {
  if (to.kind === 'cell') position.cells[to.index] = cards[0];
  else (to.kind === 'column' ? position.tableau : position.foundations)[to.index].push(...cards);
}

/** Moves cards that are safe to send home. Returns the moves made, for animation or counting. */
function autoHome(position: FreeCellPosition): number {
  let made = 0;
  for (let found = true; found;) {
    found = false;
    const sources: Spot[] = [...position.cells.map((_, index) => ({kind: 'cell' as const, index})),
      ...position.tableau.map((_, index) => ({kind: 'column' as const, index}))];
    for (const from of sources) {
      const card = from.kind === 'cell' ? position.cells[from.index] : position.tableau[from.index].at(-1);
      if (!card || !safeHome(card, position.foundations)) continue;
      const index = position.foundations.findIndex(pile => fitsFoundation(card, pile, position.foundations));
      if (index < 0) continue;
      put(position, {kind: 'foundation', index}, take(position, from, 1));
      made++; found = true;
    }
  }
  return made;
}

const same = (a: FreeCellMove, b: FreeCellMove) =>
  a.count === b.count && a.from.kind === b.from.kind && a.from.index === b.from.index && a.to.kind === b.to.kind && a.to.index === b.to.index;

/** Applies a legal move; with `auto`, safe cards then go home in the same undo step. */
export function applyMove(state: FreeCellState, move: FreeCellMove, auto = true): FreeCellState {
  if (!legalMoves(state).some(candidate => same(candidate, move))) throw Error('Illegal move');
  const {history, seed, ...position} = state;
  const next: FreeCellState = {seed, ...copy(position), history: [...history, position].slice(-MAX_UNDO)};
  put(next, move.to, take(next, move.from, move.count));
  if (auto) autoHome(next);
  next.moves++;
  return next;
}

export function undo(state: FreeCellState): FreeCellState {
  if (!state.history.length) return state;
  return {...state, ...copy(state.history.at(-1)!), history: state.history.slice(0, -1)};
}

export const isWon = (state: FreeCellPosition) => state.foundations.every(pile => pile.length === 13);
export const isStuck = (state: FreeCellPosition) => !isWon(state) && legalMoves(state).length === 0;
/** Ten points per card on the foundations, minus 10 per undo and 15 per hint asked for. */
export const score = (state: FreeCellPosition, undos = 0, hints = 0) =>
  Math.max(0, state.foundations.reduce((sum, pile) => sum + pile.length, 0) * 10 - undos * 10 - hints * 15);

/** Best single move to suggest. ponytail: a ranked guess, not a solver; it can walk in circles on a hard deal. */
export function hint(state: FreeCellState): FreeCellMove | null {
  const moves = legalMoves(state);
  const whole = (m: FreeCellMove) => m.from.kind === 'column' && m.count === state.tableau[m.from.index].length;
  const ontoCard = (m: FreeCellMove) => m.to.kind === 'column' && state.tableau[m.to.index].length > 0;
  return moves.find(m => m.to.kind === 'foundation')
    ?? moves.find(m => m.from.kind === 'column' && ontoCard(m) && !whole(m))
    ?? moves.find(m => m.from.kind === 'cell' && ontoCard(m))
    ?? moves.find(m => m.from.kind === 'cell' && m.to.kind === 'column')
    ?? moves.find(m => m.from.kind === 'column' && m.to.kind === 'column' && !whole(m))
    ?? moves.find(m => m.to.kind === 'cell')
    ?? null;
}

/** Where a tapped card goes on its own: home first, then onto a card, an empty column, a free cell. */
export function autoTarget(state: FreeCellState, from: Spot): FreeCellMove | null {
  const mine = legalMoves(state).filter(m => m.from.kind === from.kind && m.from.index === from.index);
  const longest = (list: FreeCellMove[]) => list.sort((a, b) => b.count - a.count)[0];
  return mine.find(m => m.to.kind === 'foundation')
    ?? longest(mine.filter(m => m.to.kind === 'column' && state.tableau[m.to.index].length > 0))
    ?? longest(mine.filter(m => m.to.kind === 'column'))
    ?? mine.find(m => m.to.kind === 'cell') ?? null;
}

export function restoreFreeCell(data: unknown): FreeCellState {
  const s = data as FreeCellState;
  if (!s || !Number.isSafeInteger(s.seed) || !Array.isArray(s.cells) || s.cells.length !== 4 ||
      !Array.isArray(s.foundations) || s.foundations.length !== 4 || !Array.isArray(s.tableau) || s.tableau.length !== 8 ||
      !Array.isArray(s.history) || !Number.isInteger(s.moves) || s.moves < 0) throw Error('Invalid FreeCell game');
  const cards = [...s.cells.filter((c): c is Card => !!c), ...s.tableau.flat(), ...s.foundations.flat()];
  if (cards.length !== 52 || new Set(cards.map(c => c.id)).size !== 52 ||
      cards.some(c => !suits.includes(c.suit) || c.rank < 1 || c.rank > 13 || c.id !== `${c.suit}${c.rank}` || !c.up)) throw Error('Corrupt FreeCell cards');
  if (s.foundations.some(pile => pile.some((c, i) => c.rank !== i + 1 || c.suit !== pile[0].suit))) throw Error('Corrupt foundation');
  return s;
}
