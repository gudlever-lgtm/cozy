/** Ten extra solitaires on one small engine. A deal is a list of piles; a move takes the cards from
 * `at` up in pile `from` to pile `to` (from === to means "use this pile", like turning the stock).
 * Pure and deterministic: no UI, clock or storage. */
import type {Card, Difficulty, Suit} from './klondike.ts';
import {createRng, shuffle} from './rng.ts';

export type VariantId = 'pyramid' | 'tripeaks' | 'golf' | 'acesup' | 'montecarlo' | 'baroness' |
  'yukon' | 'scorpion' | 'lucie' | 'albert';
/** Where a pile sits, in card widths (x) and card heights (y). `h` is the height a fanned pile may use. */
export type Slot = {x: number; y: number; kind: 'stock' | 'waste' | 'foundation' | 'tableau' | 'cell' | 'discard';
  fan?: 'down'; h?: number; under?: number[]};
export type Board = {piles: Card[][]; redeals: number; moves: number};
export type Game = Board & {variant: VariantId; seed: number; history: Board[]};
export type PMove = {from: number; at: number; to: number};
type Rules = {
  title: string; blurb: string; slots: Slot[];
  deal(deck: Card[]): Card[][];
  /** Every legal move, the most useful first. */
  moves(b: Board): PMove[];
  /** Changes a private copy of the board. */
  apply(b: Board, m: PMove, seed: number): void;
  won(b: Board): boolean;
};

const suits: Suit[] = ['C', 'D', 'H', 'S'];
const MAX_UNDO = 100;
const red = (c: Card) => c.suit === 'H' || c.suit === 'D';
const top = (b: Board, i: number) => b.piles[i].at(-1);
const range = (from: number, to: number) => Array.from({length: to - from}, (_, i) => from + i);
const take = (deck: Card[], n: number, up = true) => deck.splice(-n).reverse().map(c => ({...c, up}));
const lastMove = (b: Board, from: number, to: number): PMove => ({from, at: b.piles[from].length - 1, to});
const shift = (b: Board, from: number, at: number, to: number) => b.piles[to].push(...b.piles[from].splice(at));
const free = (slots: Slot[], b: Board, i: number) => b.piles[i].length > 0 && !(slots[i].under ?? []).some(j => b.piles[j].length);
const count = (b: Board, piles: number[]) => piles.reduce((sum, i) => sum + b.piles[i].length, 0);
/** Foundation that takes the card next: same suit one higher, or the first empty one for an ace. */
function foundationFor(b: Board, card: Card, piles: number[]) {
  return piles.find(i => { const t = top(b, i); return t ? t.suit === card.suit && t.rank + 1 === card.rank : false; }) ??
    (card.rank === 1 ? piles.find(i => !b.piles[i].length) : undefined);
}
function draw(b: Board, stock: number, waste: number) { const c = b.piles[stock].pop()!; b.piles[waste].push({...c, up: true}); }

// ---- Removal games -------------------------------------------------------------------------------

/** Pyramid: 28 cards in seven rows. Remove free pairs that add up to 13; kings go alone. Two redeals. */
const PYR = {stock: 28, waste: 29, discard: 30};
const pyramidRows = range(0, 7).flatMap(r => range(0, r + 1).map(i => ({r, i})));
const pyramidSlots: Slot[] = [
  ...pyramidRows.map(({r, i}) => ({x: 3 - r / 2 + i, y: r * 0.5, kind: 'tableau' as const,
    under: r < 6 ? [(r + 1) * (r + 2) / 2 + i, (r + 1) * (r + 2) / 2 + i + 1] : []})),
  {x: 0, y: 4.3, kind: 'stock'}, {x: 1.2, y: 4.3, kind: 'waste'}, {x: 6, y: 4.3, kind: 'discard'},
];
function pairMoves(b: Board, open: number[], sum13: boolean, discard: number, near?: (a: number, c: number) => boolean): PMove[] {
  const moves: PMove[] = [];
  for (const a of open) {
    const ca = top(b, a)!;
    if (sum13 && ca.rank === 13) moves.push(lastMove(b, a, discard));
    for (const c of open) {
      if (a === c || (near && !near(a, c))) continue;
      const cc = top(b, c)!;
      if (sum13 ? ca.rank + cc.rank === 13 : ca.rank === cc.rank) moves.push(lastMove(b, a, c));
    }
  }
  return moves;
}
function removePair(b: Board, m: PMove, discard: number) {
  b.piles[discard].push(b.piles[m.from].pop()!);
  if (m.to !== discard) b.piles[discard].push(b.piles[m.to].pop()!);
}
const pyramid: Rules = {
  title: 'Pyramide', blurb: 'Fjern par, der giver 13', slots: pyramidSlots,
  deal: deck => [...range(0, 28).map(() => take(deck, 1)), take(deck, 24, false), [], []],
  moves(b) {
    const open = [...range(0, 28).filter(i => free(pyramidSlots, b, i)), ...(b.piles[PYR.waste].length ? [PYR.waste] : [])];
    const moves = pairMoves(b, open, true, PYR.discard);
    if (b.piles[PYR.stock].length) moves.push(lastMove(b, PYR.stock, PYR.stock));
    else if (b.piles[PYR.waste].length && b.redeals < 2) moves.push({from: PYR.stock, at: 0, to: PYR.stock});
    return moves;
  },
  apply(b, m) {
    if (m.from !== PYR.stock) return removePair(b, m, PYR.discard);
    if (b.piles[PYR.stock].length) return draw(b, PYR.stock, PYR.waste);
    b.piles[PYR.stock] = b.piles[PYR.waste].reverse().map(c => ({...c, up: false})); b.piles[PYR.waste] = []; b.redeals++;
  },
  won: b => count(b, range(0, 28)) === 0,
};

/** TriPeaks: three peaks of face-down cards. Clear free cards one above or below the waste card, ace and king wrap. */
const TRI = {stock: 28, waste: 29};
const triRows = [3, 6, 9, 10];
const triSlots: Slot[] = [
  ...range(0, 3).map(k => ({x: 3 * k + 1.5, y: 0, kind: 'tableau' as const, under: [3 + 2 * k, 4 + 2 * k]})),
  ...range(0, 6).map(j => { const k = j >> 1, m = j & 1;
    return {x: 3 * k + m + 1, y: 0.5, kind: 'tableau' as const, under: [9 + 3 * k + m, 10 + 3 * k + m]}; }),
  ...range(0, 9).map(i => ({x: i + 0.5, y: 1, kind: 'tableau' as const, under: [18 + i, 19 + i]})),
  ...range(0, 10).map(i => ({x: i, y: 1.5, kind: 'tableau' as const})),
  {x: 3, y: 2.9, kind: 'stock'}, {x: 5, y: 2.9, kind: 'waste'},
];
const neighbours = (a: Card, c: Card, wrap: boolean) => Math.abs(a.rank - c.rank) === 1 || (wrap && Math.abs(a.rank - c.rank) === 12);
const tripeaks: Rules = {
  title: 'TriPeaks', blurb: 'Én over eller under, tre toppe', slots: triSlots,
  deal: deck => [...triRows.flatMap((n, row) => range(0, n).map(() => take(deck, 1, row === 3))), take(deck, 23, false), take(deck, 1)],
  moves(b) {
    const w = top(b, TRI.waste)!;
    const moves = range(0, 28).filter(i => free(triSlots, b, i) && neighbours(top(b, i)!, w, true)).map(i => lastMove(b, i, TRI.waste));
    if (b.piles[TRI.stock].length) moves.push(lastMove(b, TRI.stock, TRI.stock));
    return moves;
  },
  apply(b, m) { if (m.from === TRI.stock) draw(b, TRI.stock, TRI.waste); else shift(b, m.from, m.at, m.to); },
  won: b => count(b, range(0, 28)) === 0,
};

/** Golf: seven open columns. Clear column cards one above or below the waste card, no wrapping. */
const GOLF = {stock: 7, waste: 8};
const golf: Rules = {
  title: 'Golf', blurb: 'Én over eller under, ryd kolonnerne',
  slots: [...range(0, 7).map(i => ({x: i, y: 0, kind: 'tableau' as const, fan: 'down' as const, h: 2.6})),
    {x: 2, y: 3, kind: 'stock'}, {x: 3.5, y: 3, kind: 'waste'}],
  deal: deck => [...range(0, 7).map(() => take(deck, 5)), take(deck, 16, false), take(deck, 1)],
  moves(b) {
    const w = top(b, GOLF.waste)!;
    const moves = range(0, 7).filter(i => b.piles[i].length && neighbours(top(b, i)!, w, false)).map(i => lastMove(b, i, GOLF.waste));
    if (b.piles[GOLF.stock].length) moves.push(lastMove(b, GOLF.stock, GOLF.stock));
    return moves;
  },
  apply(b, m) { if (m.from === GOLF.stock) draw(b, GOLF.stock, GOLF.waste); else shift(b, m.from, m.at, m.to); },
  won: b => count(b, range(0, 7)) === 0,
};

/** Aces Up (Idioten): discard a card when a higher card of its suit lies on another column. Only the aces stay. */
const ACES = {stock: 4, discard: 5};
const high = (c: Card) => c.rank === 1 ? 14 : c.rank;
const acesup: Rules = {
  title: 'Idioten', blurb: 'Kun esserne må blive tilbage',
  slots: [...range(0, 4).map(i => ({x: i + 0.5, y: 1.15, kind: 'tableau' as const, fan: 'down' as const, h: 4.2})),
    {x: 0, y: 0, kind: 'stock'}, {x: 4, y: 0, kind: 'discard'}],
  deal: deck => [...range(0, 4).map(() => take(deck, 1)), take(deck, 48, false), []],
  moves(b) {
    const cols = range(0, 4);
    const moves = cols.filter(i => { const c = top(b, i);
      return c && cols.some(j => { const t = top(b, j); return j !== i && t && t.suit === c.suit && high(t) > high(c); }); })
      .map(i => lastMove(b, i, ACES.discard));
    for (const i of cols) if (b.piles[i].length > 1) for (const j of cols) if (!b.piles[j].length) moves.push(lastMove(b, i, j));
    if (b.piles[ACES.stock].length) moves.push(lastMove(b, ACES.stock, ACES.stock));
    return moves;
  },
  apply(b, m) {
    if (m.from === ACES.stock) for (let i = 0; i < 4 && b.piles[ACES.stock].length; i++) draw(b, ACES.stock, i);
    else shift(b, m.from, m.at, m.to);
  },
  won: b => b.piles[ACES.discard].length === 48,
};

/** Monte Carlo: remove neighbouring pairs of the same rank; the grid closes up and refills by itself. */
const MC = {stock: 25, discard: 26};
const montecarlo: Rules = {
  title: 'Monte Carlo', blurb: 'Fjern naboer med samme værdi',
  slots: [...range(0, 25).map(i => ({x: i % 5, y: 1.15 + Math.floor(i / 5) * 1.05, kind: 'tableau' as const})),
    {x: 0, y: 0, kind: 'stock'}, {x: 4, y: 0, kind: 'discard'}],
  deal: deck => [...range(0, 25).map(() => take(deck, 1)), take(deck, 27, false), []],
  moves: b => pairMoves(b, range(0, 25).filter(i => b.piles[i].length), false, MC.discard,
    (a, c) => Math.abs(a % 5 - c % 5) <= 1 && Math.abs(Math.floor(a / 5) - Math.floor(c / 5)) <= 1),
  apply(b, m) {
    removePair(b, m, MC.discard);
    // ponytail: closing up and refilling is automatic; the classic game makes the player do both by hand.
    const left = range(0, 25).flatMap(i => b.piles[i]);
    while (left.length < 25 && b.piles[MC.stock].length) left.push({...b.piles[MC.stock].pop()!, up: true});
    range(0, 25).forEach(i => { b.piles[i] = left[i] ? [left[i]] : []; });
  },
  won: b => b.piles[MC.discard].length === 52,
};

/** Baroness: five columns; remove kings and pairs of open cards that add up to 13. The stock adds a row. */
const BAR = {stock: 5, discard: 6};
const baroness: Rules = {
  title: 'Baronessen', blurb: 'Par der giver 13, fem kolonner',
  slots: [...range(0, 5).map(i => ({x: i, y: 1.15, kind: 'tableau' as const, fan: 'down' as const, h: 4.4})),
    {x: 0, y: 0, kind: 'stock'}, {x: 4, y: 0, kind: 'discard'}],
  deal: deck => [...range(0, 5).map(() => take(deck, 1)), take(deck, 47, false), []],
  moves(b) {
    const moves = pairMoves(b, range(0, 5).filter(i => b.piles[i].length), true, BAR.discard);
    if (b.piles[BAR.stock].length) moves.push(lastMove(b, BAR.stock, BAR.stock));
    return moves;
  },
  apply(b, m) {
    if (m.from === BAR.stock) for (let i = 0; i < 5 && b.piles[BAR.stock].length; i++) draw(b, BAR.stock, i);
    else removePair(b, m, BAR.discard);
  },
  won: b => b.piles[BAR.discard].length === 52,
};

// ---- Building games ------------------------------------------------------------------------------

type Build = 'alternate' | 'suit';
const fits = (lower: Card | undefined, card: Card, build: Build) => !!lower && lower.up && lower.rank === card.rank + 1 &&
  (build === 'suit' ? lower.suit === card.suit : red(lower) !== red(card));
/** Moves to a foundation and between columns, for games where `group` says how many cards may move at once. */
function buildMoves(b: Board, sources: number[], columns: number[], foundations: number[], o: {
  build: Build; group: 'any' | 'top'; empty: 'king' | 'any' | 'none'}): PMove[] {
  const toFoundation: PMove[] = [], toColumn: PMove[] = [];
  for (const from of sources) {
    const pile = b.piles[from];
    if (!pile.length) continue;
    const f = foundationFor(b, pile.at(-1)!, foundations);
    if (f !== undefined) toFoundation.push(lastMove(b, from, f));
    const starts = o.group === 'top' ? [pile.length - 1] : range(0, pile.length).filter(at => pile[at].up);
    for (const at of starts) for (const to of columns) {
      if (to === from) continue;
      const target = b.piles[to];
      const ok = target.length ? fits(target.at(-1), pile[at], o.build) :
        // Shifting a whole column to an empty one changes nothing.
        (at > 0 || !columns.includes(from)) && (o.empty === 'any' || (o.empty === 'king' && pile[at].rank === 13));
      if (ok) toColumn.push({from, at, to});
    }
  }
  return [...toFoundation, ...toColumn];
}
function reveal(b: Board, columns: number[]) { for (const i of columns) { const t = b.piles[i].at(-1); if (t && !t.up) b.piles[i][b.piles[i].length - 1] = {...t, up: true}; } }
const foundationRow = (piles: number, x0: number): Slot[] => range(0, piles).map(i => ({x: x0 + i, y: 0, kind: 'foundation' as const}));

/** Yukon: Klondike without a stock. Any face-up card moves with everything on top of it. */
const yukonCols = range(0, 7), yukonFound = range(7, 11);
const yukon: Rules = {
  title: 'Yukon', blurb: 'Flyt alle åbne kort, også uden rækkefølge',
  slots: [...yukonCols.map(i => ({x: i, y: 1.15, kind: 'tableau' as const, fan: 'down' as const, h: 6})), ...foundationRow(4, 3)],
  deal: deck => [[...take(deck, 1)], ...range(1, 7).map(i => [...take(deck, i, false), ...take(deck, 5)]), [], [], [], []],
  moves: b => buildMoves(b, yukonCols, yukonCols, yukonFound, {build: 'alternate', group: 'any', empty: 'king'}),
  apply(b, m) { shift(b, m.from, m.at, m.to); reveal(b, yukonCols); },
  won: b => count(b, yukonFound) === 52,
};

/** Scorpion: build down in suit, any face-up card moves with what lies on it. Finished king-to-ace runs leave the table. */
const SC = {stock: 7}, scCols = range(0, 7), scFound = range(8, 12);
function clearRuns(b: Board) {
  for (const i of scCols) {
    const run = b.piles[i].slice(-13);
    if (run.length === 13 && run.every((c, k) => c.up && c.rank === 13 - k && c.suit === run[0].suit)) {
      b.piles[scFound.find(f => !b.piles[f].length)!].push(...b.piles[i].splice(-13).reverse());
    }
  }
}
const scorpion: Rules = {
  title: 'Skorpionen', blurb: 'Byg i kulør, flyt hele bunker',
  slots: [...scCols.map(i => ({x: i, y: 1.15, kind: 'tableau' as const, fan: 'down' as const, h: 6})),
    {x: 0, y: 0, kind: 'stock'}, ...foundationRow(4, 3)],
  deal: deck => [...scCols.map(i => i < 4 ? [...take(deck, 3, false), ...take(deck, 4)] : take(deck, 7)), take(deck, 3, false), [], [], [], []],
  moves(b) {
    const moves = buildMoves(b, scCols, scCols, [], {build: 'suit', group: 'any', empty: 'king'});
    if (b.piles[SC.stock].length) moves.push(lastMove(b, SC.stock, SC.stock));
    return moves;
  },
  apply(b, m) {
    if (m.from === SC.stock) for (let i = 0; i < 3 && b.piles[SC.stock].length; i++) draw(b, SC.stock, i);
    else shift(b, m.from, m.at, m.to);
    reveal(b, scCols); clearRuns(b);
  },
  won: b => count(b, scFound) === 52,
};

/** La Belle Lucie: 18 fans of three. Build down in suit, one card at a time. Two redeals of what is left. */
const LU = {redeal: 22}, luFans = range(0, 18), luFound = range(18, 22);
const lucie: Rules = {
  title: 'Den Vakre Louise', blurb: 'Vifter af tre, byg i kulør',
  slots: [...luFans.map(i => ({x: i % 6, y: 1.15 + Math.floor(i / 6) * 1.75, kind: 'tableau' as const, fan: 'down' as const, h: 1.65})),
    ...foundationRow(4, 0), {x: 5, y: 0, kind: 'stock'}],
  deal: deck => [...luFans.map(i => take(deck, i < 17 ? 3 : 1)), [], [], [], [], []],
  moves(b) {
    const moves = buildMoves(b, luFans, luFans, luFound, {build: 'suit', group: 'top', empty: 'none'});
    if (b.redeals < 2 && count(b, luFans)) moves.push({from: LU.redeal, at: 0, to: LU.redeal});
    return moves;
  },
  apply(b, m, seed) {
    if (m.from !== LU.redeal) return shift(b, m.from, m.at, m.to);
    const left = shuffle(luFans.flatMap(i => b.piles[i]), createRng(seed + 7919 * (b.redeals + 1)));
    luFans.forEach((i, k) => { b.piles[i] = left.slice(k * 3, k * 3 + 3); });
    b.redeals++;
  },
  won: b => count(b, luFound) === 52,
};

/** King Albert: nine columns and seven open reserve cards. Build down in alternating colours, one card at a time. */
const kaCols = range(0, 9), kaReserve = range(9, 16), kaFound = range(16, 20);
const albert: Rules = {
  title: 'King Albert', blurb: 'Ni kolonner og syv reservekort',
  slots: [...kaCols.map(i => ({x: i, y: 2.3, kind: 'tableau' as const, fan: 'down' as const, h: 5})),
    ...kaReserve.map(i => ({x: i - 8, y: 1.1, kind: 'cell' as const})), ...foundationRow(4, 2.5)],
  deal: deck => [...kaCols.map(i => take(deck, i + 1)), ...kaReserve.map(() => take(deck, 1)), [], [], [], []],
  moves: b => buildMoves(b, [...kaCols, ...kaReserve], kaCols, kaFound, {build: 'alternate', group: 'top', empty: 'any'}),
  apply(b, m) { shift(b, m.from, m.at, m.to); },
  won: b => count(b, kaFound) === 52,
};

export const variants: Record<VariantId, Rules> = {pyramid, tripeaks, golf, acesup, montecarlo, baroness, yukon, scorpion, lucie, albert};
export const variantIds = Object.keys(variants) as VariantId[];

// ---- Engine --------------------------------------------------------------------------------------

const clone = (b: Board): Board => ({piles: b.piles.map(p => p.slice()), redeals: b.redeals, moves: b.moves});
const board = (g: Game): Board => ({piles: g.piles, redeals: g.redeals, moves: g.moves});
const same = (a: PMove, b: PMove) => a.from === b.from && a.at === b.at && a.to === b.to;
const key = (b: Board) => b.redeals + b.piles.map(p => p.map(c => c.up ? c.id : `-${c.id}`).join(',')).join('|');

export function newPatience(variant: VariantId, seed: number): Game {
  if (!variants[variant] || !Number.isSafeInteger(seed)) throw Error('Invalid game options');
  const deck: Card[] = suits.flatMap(suit => range(1, 14).map(rank => ({id: `${suit}${rank}`, suit, rank, up: false})));
  return {variant, seed, piles: variants[variant].deal(shuffle(deck, createRng(seed))), redeals: 0, moves: 0, history: []};
}
export const legal = (g: Game | Board & {variant: VariantId}): PMove[] => won(g) ? [] : variants[g.variant].moves(g);
export const won = (g: Board & {variant: VariantId}) => variants[g.variant].won(g);
function step(variant: VariantId, b: Board, m: PMove, seed: number): Board {
  const next = clone(b), {slots} = variants[variant];
  variants[variant].apply(next, m, seed); next.moves++;
  // A card in a peak turns over once nothing covers it.
  slots.forEach((slot, i) => { const c = next.piles[i][0];
    if (slot.under && c && !c.up && free(slots, next, i)) next.piles[i] = [{...c, up: true}]; });
  return next;
}
export function play(g: Game, m: PMove): Game {
  if (!legal(g).some(c => same(c, m))) throw Error('Illegal move');
  // Cards are never changed in place, so the old piles serve as the undo snapshot.
  return {...step(g.variant, g, m, g.seed), variant: g.variant, seed: g.seed, history: [...g.history, board(g)].slice(-MAX_UNDO)};
}
export function undoPatience(g: Game): Game {
  const previous = g.history.at(-1);
  return previous ? {...previous, variant: g.variant, seed: g.seed, history: g.history.slice(0, -1)} : g;
}
/** First move, best first, that leads somewhere this game has not been yet: skips moves that just undo the last one. */
export function hintPatience(g: Game): PMove | null {
  const seen = new Set([...g.history, g].map(key));
  return legal(g).find(m => !seen.has(key(step(g.variant, g, m, g.seed)))) ?? null;
}
export const stuckPatience = (g: Game) => !won(g) && hintPatience(g) === null;
/** The best move for a double tap on a card: the first legal one that starts there. */
export const autoPatience = (g: Game, from: number, at: number) => legal(g).find(m => m.from === from && m.at === at) ?? null;

/** Cards out of play: on a foundation or discard pile, or (TriPeaks, Golf) cleared onto the waste. */
function cleared(variant: VariantId, b: Board): number {
  const slots = variants[variant].slots;
  return b.piles.reduce((sum, p, i) => sum + (slots[i].kind === 'foundation' || slots[i].kind === 'discard' ||
    (slots[i].kind === 'waste' && variant !== 'pyramid') ? p.length : 0), 0);
}
/** Plays one deal greedily, best move first, never revisiting a position, and returns the cards cleared (52 is a win).
 * With `random`, the order is sometimes shuffled so repeated tries explore other lines. */
export function solvePatience(variant: VariantId, seed: number, random?: () => number, limit = 600): number {
  let b: Board = newPatience(variant, seed);
  const seen = new Set([key(b)]);
  for (let i = 0; i < limit && !variants[variant].won(b); i++) {
    let moves = variants[variant].moves(b);
    if (random && random() < 0.35) moves = shuffle(moves, random);
    let next: Board | null = null;
    for (const m of moves) { const after = step(variant, b, m, seed), k = key(after); if (!seen.has(k)) { seen.add(k); next = after; break; } }
    if (!next) break;
    b = next;
  }
  return variants[variant].won(b) ? 52 : cleared(variant, b);
}
function playouts(variant: VariantId, seed: number, n = 6) {
  const random = createRng(seed ^ 0x5bd1e995);
  for (let i = 0; i < n; i++) if (solvePatience(variant, seed, random) === 52) return true;
  return false;
}
/** easy: the deal the greedy player gets furthest with. normal: the first deal a playout wins.
 * hard: a deal a playout wins but the greedy player does not, else the one the greedy player gets least far with.
 * ponytail: playouts, not a solver; for games the greedy player rarely wins (King Albert, Golf, Aces Up)
 * a normal or hard deal is not proven solvable. */
export function patienceSeed(variant: VariantId, start: number, difficulty: Difficulty, tries = 30): number {
  let best = start, bestScore = difficulty === 'easy' ? -1 : 53;
  for (let i = 0; i < tries; i++) {
    const seed = start + i, greedy = solvePatience(variant, seed);
    if (difficulty === 'easy' && greedy === 52) return seed;
    if (difficulty === 'normal' && (greedy === 52 || playouts(variant, seed))) return seed;
    if (difficulty === 'hard' && greedy < 52 && playouts(variant, seed)) return seed;
    if (difficulty === 'easy' ? greedy > bestScore : difficulty === 'hard' && greedy < bestScore) { best = seed; bestScore = greedy; }
  }
  return best;
}
/** Cards out of play count 10 points each; undos and hints cost like in the other games. */
export const scorePatience = (g: Game, undos = 0, hints = 0) => Math.max(0, cleared(g.variant, g) * 10 - undos * 10 - hints * 15);

/** Rebuilds saved data into a trusted game; throws unless it holds exactly the 52 unique cards in the right piles. */
export function restorePatience(data: unknown): Game {
  const bad = (): never => { throw Error('Invalid saved game'); };
  const d = data as Partial<Game> | null;
  if (!d || typeof d !== 'object' || typeof d.variant !== 'string' || !variants[d.variant as VariantId] ||
      !Number.isSafeInteger(d.seed) || !Array.isArray(d.history) || d.history.length > MAX_UNDO) return bad();
  const variant = d.variant as VariantId, slots = variants[variant].slots.length;
  const checkBoard = (v: unknown): Board => {
    const x = v as Partial<Board> | null;
    if (!x || !Array.isArray(x.piles) || x.piles.length !== slots || !Number.isInteger(x.redeals) || x.redeals! < 0 ||
        !Number.isInteger(x.moves) || x.moves! < 0) return bad();
    const piles = x.piles.map(p => Array.isArray(p) ? p.map(c => {
      const card = c as Partial<Card> | null;
      if (!card || !suits.includes(card.suit!) || !Number.isInteger(card.rank) || card.rank! < 1 || card.rank! > 13) return bad();
      return {id: `${card.suit}${card.rank}`, suit: card.suit!, rank: card.rank!, up: card.up === true};
    }) : bad());
    const all = piles.flat();
    if (all.length !== 52 || new Set(all.map(c => c.id)).size !== 52) return bad();
    return {piles, redeals: x.redeals!, moves: x.moves!};
  };
  return {...checkBoard(d), variant, seed: d.seed!, history: d.history.map(checkBoard)};
}
