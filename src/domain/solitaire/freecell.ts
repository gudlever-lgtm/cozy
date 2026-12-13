/** Pure, deterministic FreeCell rules. No UI, clock or storage dependencies. */
import type {Card, Suit} from './klondike.ts';

export type FreeCellSnapshot = { columns: Card[][]; cells: (Card | null)[]; foundations: Card[][]; moves: number };
export type FreeCellState = FreeCellSnapshot & { seed: number; history: FreeCellSnapshot[] };
export type FreeCellFrom = { kind: 'column' | 'cell'; index: number; at?: number };
export type FreeCellTo = { kind: 'column' | 'cell' | 'foundation'; index: number };
export type FreeCellMove = { from: FreeCellFrom; to: FreeCellTo };

const suits: Suit[] = ['C', 'D', 'H', 'S'];
const MAX_UNDO = 100;
const red = (card: Card) => card.suit === 'H' || card.suit === 'D';
const stacks = (lower: Card, upper: Card) => lower.rank === upper.rank + 1 && red(lower) !== red(upper);
// Same generator as klondike.ts so a seed means the same shuffle quality everywhere.
const rng = (initial: number) => {
  let value = initial >>> 0;
  return () => { value = (value + 0x6D2B79F5) >>> 0; let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296; };
};

export function newFreeCell(seed: number): FreeCellState {
  if (!Number.isSafeInteger(seed)) throw Error('Invalid seed');
  const deck: Card[] = suits.flatMap(suit => Array.from({length: 13}, (_, i) => ({id: `${suit}${i + 1}`, suit, rank: i + 1, up: true})));
  const random = rng(seed);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const columns: Card[][] = Array.from({length: 8}, () => []);
  deck.forEach((card, i) => columns[i % 8].push(card));
  return {seed, columns, cells: [null, null, null, null], foundations: [[], [], [], []], moves: 0, history: []};
}

/** The cards a source refers to, or null if it is empty or not a movable run. */
export function freeCellRun(state: FreeCellSnapshot, from: FreeCellFrom): Card[] | null {
  if (from.kind === 'cell') { const card = state.cells[from.index]; return card ? [card] : null; }
  const column = state.columns[from.index];
  if (!column?.length) return null;
  const at = from.at ?? column.length - 1;
  if (!Number.isInteger(at) || at < 0 || at >= column.length) return null;
  const cards = column.slice(at);
  return cards.every((card, i) => i === 0 || stacks(cards[i - 1], card)) ? cards : null;
}

export function freeCellLegal(state: FreeCellSnapshot, {from, to}: FreeCellMove): boolean {
  const cards = freeCellRun(state, from);
  if (!cards) return false;
  if (to.kind === 'foundation') {
    const pile = state.foundations[to.index];
    if (!pile || cards.length !== 1) return false;
    const top = pile.at(-1);
    return top ? top.suit === cards[0].suit && top.rank + 1 === cards[0].rank :
      cards[0].rank === 1; // foundation cards never leave, so an ace cannot already own another pile
  }
  // Cell to cell is pointless, so it is not a move.
  if (to.kind === 'cell') return from.kind === 'column' && cards.length === 1 && state.cells[to.index] === null;
  const target = state.columns[to.index];
  if (!target || (from.kind === 'column' && from.index === to.index)) return false;
  const top = target.at(-1);
  if (top && !stacks(top, cards[0])) return false;
  const emptyCells = state.cells.filter(cell => cell === null).length;
  const emptyColumns = state.columns.filter(column => !column.length).length - (top ? 0 : 1);
  return cards.length <= (emptyCells + 1) * 2 ** emptyColumns;
}

export function applyFreeCell(state: FreeCellState, move: FreeCellMove): FreeCellState {
  if (!freeCellLegal(state, move)) throw Error('Illegal move');
  const {from, to} = move;
  // Cards are never mutated, so the old arrays can serve as the undo snapshot.
  const snapshot: FreeCellSnapshot = {columns: state.columns, cells: state.cells, foundations: state.foundations, moves: state.moves};
  const columns = state.columns.map(column => [...column]), cells = [...state.cells], foundations = state.foundations.map(pile => [...pile]);
  let cards: Card[];
  if (from.kind === 'cell') { cards = [cells[from.index]!]; cells[from.index] = null; }
  else cards = columns[from.index].splice(from.at ?? columns[from.index].length - 1);
  if (to.kind === 'cell') cells[to.index] = cards[0];
  else (to.kind === 'column' ? columns : foundations)[to.index].push(...cards);
  return {seed: state.seed, columns, cells, foundations, moves: state.moves + 1, history: [...state.history, snapshot].slice(-MAX_UNDO)};
}

export function undoFreeCell(state: FreeCellState): FreeCellState {
  const previous = state.history.at(-1);
  return previous ? {...previous, seed: state.seed, history: state.history.slice(0, -1)} : state;
}

export const freeCellWon = (state: FreeCellSnapshot): boolean => state.foundations.reduce((sum, pile) => sum + pile.length, 0) === 52;

const wholeColumn = (state: FreeCellSnapshot, from: FreeCellFrom) =>
  from.kind === 'column' && (from.at ?? state.columns[from.index].length - 1) === 0;

/** Best destination for a card or run: foundation, then a non-empty column, an empty column, a free cell. */
export function freeCellAuto(state: FreeCellSnapshot, from: FreeCellFrom): FreeCellMove | null {
  const columns = state.columns.map((column, index) => ({column, index}));
  const targets: FreeCellTo[] = [
    ...state.foundations.map((_, index) => ({kind: 'foundation' as const, index})),
    ...columns.filter(c => c.column.length).map(c => ({kind: 'column' as const, index: c.index})),
    // Shifting a whole column to an empty one changes nothing.
    ...(wholeColumn(state, from) ? [] : columns.filter(c => !c.column.length).map(c => ({kind: 'column' as const, index: c.index}))),
    ...state.cells.map((_, index) => ({kind: 'cell' as const, index})),
  ];
  const to = targets.find(target => freeCellLegal(state, {from, to: target}));
  return to ? {from, to} : null;
}

function sources(state: FreeCellSnapshot): FreeCellFrom[] {
  return [
    ...state.cells.flatMap((card, index) => card ? [{kind: 'cell' as const, index}] : []),
    ...state.columns.flatMap((column, index) => column.map((_, at) => ({kind: 'column' as const, index, at}))),
  ].filter(from => freeCellRun(state, from));
}

// ponytail: one-ply heuristic, not a solver; swap in a search if hints need to be reliably good.
export function freeCellHint(state: FreeCellSnapshot): FreeCellMove | null {
  let best: FreeCellMove | null = null, bestScore = 9;
  for (const from of sources(state)) {
    const move = freeCellAuto(state, from);
    if (!move) continue;
    const column = from.kind === 'column' ? state.columns[from.index] : null;
    // A run already resting on a fitting card gains nothing by hopping to another column.
    const settled = !!column && from.at! > 0 && stacks(column[from.at! - 1], column[from.at!]);
    const score = move.to.kind === 'foundation' ? 0 : move.to.kind === 'cell' ? 4 :
      settled ? 5 : state.columns[move.to.index].length ? 1 : 3;
    if (score < bestScore) { best = move; bestScore = score; }
  }
  return best;
}

export function freeCellStuck(state: FreeCellSnapshot): boolean {
  if (freeCellWon(state)) return false;
  const targets: FreeCellTo[] = (['foundation', 'column', 'cell'] as const).flatMap(kind =>
    Array.from({length: kind === 'column' ? 8 : 4}, (_, index) => ({kind, index})));
  return !sources(state).some(from => targets.some(to => freeCellLegal(state, {from, to})));
}

function validateSnapshot(data: unknown): FreeCellSnapshot {
  const bad = (): never => { throw Error('Invalid FreeCell data'); };
  const d = data as {columns?: unknown; cells?: unknown; foundations?: unknown; moves?: unknown} | null;
  if (!d || typeof d !== 'object') return bad();
  const piles = (value: unknown, length: number): unknown[][] =>
    Array.isArray(value) && value.length === length && value.every(Array.isArray) ? value : bad();
  const card = (value: unknown): Card => {
    const c = value as {suit?: Suit; rank?: number} | null;
    if (!c || typeof c !== 'object' || !suits.includes(c.suit!) || !Number.isInteger(c.rank) || c.rank! < 1 || c.rank! > 13) return bad();
    return {id: `${c.suit}${c.rank}`, suit: c.suit!, rank: c.rank!, up: true};
  };
  if (!Array.isArray(d.cells) || d.cells.length !== 4 || !Number.isInteger(d.moves) || (d.moves as number) < 0) return bad();
  const columns = piles(d.columns, 8).map(column => column.map(card));
  const foundations = piles(d.foundations, 4).map(pile => pile.map(card));
  const cells = d.cells.map(cell => cell === null ? null : card(cell));
  const all = [...columns.flat(), ...foundations.flat(), ...cells.filter(cell => cell !== null)];
  if (all.length !== 52 || new Set(all.map(c => c.id)).size !== 52 ||
      !foundations.every(pile => pile.every((c, i) => c.rank === i + 1 && c.suit === pile[0].suit))) return bad();
  return {columns, cells, foundations, moves: d.moves as number};
}

/** Rebuilds saved data into a trusted state; throws unless it holds exactly the 52 unique cards. */
export function validateFreeCell(data: unknown): FreeCellState {
  const d = data as {seed?: unknown; history?: unknown} | null;
  if (!d || typeof d !== 'object' || !Number.isSafeInteger(d.seed) || !Array.isArray(d.history) || d.history.length > MAX_UNDO)
    throw Error('Invalid FreeCell data');
  return {...validateSnapshot(d), seed: d.seed as number, history: d.history.map(validateSnapshot)};
}
