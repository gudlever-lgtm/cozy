/** Pure, deterministic Klondike rules. No UI, clock, storage or reward dependencies. */
export type Suit = 'C' | 'D' | 'H' | 'S';
export type Card = { id: string; suit: Suit; rank: number; up: boolean };
export type Move =
  | { kind: 'draw' }
  | { kind: 'recycle' }
  | { kind: 'waste'; to: 'foundation' | 'tableau'; index: number }
  | { kind: 'tableau'; from: number; at: number; to: 'foundation' | 'tableau'; index: number }
  | { kind: 'foundation'; from: number; to: number };
export type Position = {
  tableau: Card[][]; foundations: Card[][]; stock: Card[]; waste: Card[];
  passes: number; moves: number;
};
export type State = Position & {
  seed: number; drawCount: 1 | 3; maxPasses: number | null;
  history: Position[];
};

const suits: Suit[] = ['C', 'D', 'H', 'S'];
export const MAX_UNDO = 100;
const copy = <T>(data: T): T => JSON.parse(JSON.stringify(data));
const color = (card: Card) => card.suit === 'H' || card.suit === 'D' ? 'red' : 'black';
const rng = (initial: number) => {
  let value = initial >>> 0;
  return () => { value = (value + 0x6D2B79F5) >>> 0; let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296; };
};

export function newGame(seed: number, drawCount: 1 | 3 = 1, maxPasses: number | null = null): State {
  if (!Number.isSafeInteger(seed) || ![1, 3].includes(drawCount) ||
      (maxPasses !== null && (!Number.isInteger(maxPasses) || maxPasses < 0))) throw Error('Invalid game options');
  const deck = suits.flatMap(suit => Array.from({length: 13}, (_, i) => ({id: `${suit}${i + 1}`, suit, rank: i + 1, up: false})));
  const random = rng(seed);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const tableau: Card[][] = Array.from({length: 7}, () => []);
  for (let col = 0; col < 7; col++) for (let row = 0; row <= col; row++) {
    const card = deck.pop()!; card.up = row === col; tableau[col].push(card);
  }
  return {seed, drawCount, maxPasses, tableau, foundations: [[], [], [], []], stock: deck,
    waste: [], passes: 0, moves: 0, history: []};
}

function canTableau(card: Card, column: Card[]) {
  const top = column.at(-1);
  return top ? top.up && top.rank === card.rank + 1 && color(top) !== color(card) : card.rank === 13;
}
function canFoundation(card: Card, pile: Card[], foundations: Card[][]) {
  const top = pile.at(-1);
  // Only one foundation may own each suit, even if the ace has been moved back.
  return top ? top.suit === card.suit && top.rank + 1 === card.rank :
    card.rank === 1 && !foundations.some(other => other.some(existing => existing.suit === card.suit));
}
function validRun(cards: Card[]) {
  return cards.length > 0 && cards.every((card, i) => card.up && (i === 0 ||
    (cards[i - 1].rank === card.rank + 1 && color(cards[i - 1]) !== color(card))));
}
function reveal(column: Card[]) { if (column.length) column[column.length - 1].up = true; }

export function legalMoves(state: State): Move[] {
  const moves: Move[] = [];
  if (state.stock.length) moves.push({kind: 'draw'});
  if (!state.stock.length && state.waste.length && (state.maxPasses === null || state.passes < state.maxPasses)) moves.push({kind: 'recycle'});
  const waste = state.waste.at(-1);
  if (waste) {
    state.foundations.forEach((pile, index) => { if (canFoundation(waste, pile, state.foundations)) moves.push({kind: 'waste', to: 'foundation', index}); });
    state.tableau.forEach((pile, index) => { if (canTableau(waste, pile)) moves.push({kind: 'waste', to: 'tableau', index}); });
  }
  state.tableau.forEach((pile, from) => pile.forEach((card, at) => {
    if (!validRun(pile.slice(at))) return;
    if (at === pile.length - 1) state.foundations.forEach((foundation, index) => {
      if (canFoundation(card, foundation, state.foundations)) moves.push({kind: 'tableau', from, at, to: 'foundation', index});
    });
    state.tableau.forEach((target, index) => {
      if (index !== from && canTableau(card, target)) moves.push({kind: 'tableau', from, at, to: 'tableau', index});
    });
  }));
  state.foundations.forEach((pile, from) => {
    const card = pile.at(-1); if (!card) return;
    state.tableau.forEach((target, to) => { if (canTableau(card, target)) moves.push({kind: 'foundation', from, to}); });
  });
  return moves;
}

export function applyMove(state: State, move: Move): State {
  if (!legalMoves(state).some(candidate => JSON.stringify(candidate) === JSON.stringify(move))) throw Error('Illegal move');
  // States are never mutated, so earlier positions are shared instead of re-copied.
  // ponytail: undo capped at MAX_UNDO steps to bound the save file; store moves instead if deeper undo matters.
  const {history, seed, drawCount, maxPasses, ...position} = state;
  const next: State = {seed, drawCount, maxPasses, ...copy(position), history: [...history, position].slice(-MAX_UNDO)};
  if (move.kind === 'draw') {
    for (let i = 0; i < next.drawCount && next.stock.length; i++) {
      const card = next.stock.pop()!; card.up = true; next.waste.push(card);
    }
  } else if (move.kind === 'recycle') {
    next.stock = next.waste.reverse().map(card => ({...card, up: false}));
    next.waste = []; next.passes++;
  } else if (move.kind === 'waste') {
    next[move.to === 'tableau' ? 'tableau' : 'foundations'][move.index].push(next.waste.pop()!);
  } else if (move.kind === 'tableau') {
    const cards = next.tableau[move.from].splice(move.at);
    next[move.to === 'tableau' ? 'tableau' : 'foundations'][move.index].push(...cards);
    reveal(next.tableau[move.from]);
  } else {
    next.tableau[move.to].push(next.foundations[move.from].pop()!);
  }
  next.moves++;
  return next;
}

export function undo(state: State): State {
  if (!state.history.length) return copy(state);
  const previous = copy(state.history.at(-1)!);
  return {...state, ...previous, history: state.history.slice(0, -1)};
}

/** A tableau move is only worth making if it turns a card or frees a column;
 * anything else can be undone by the next one and loops forever. */
function usefulTableauMove(state: State, m: Move): boolean {
  return m.kind === 'tableau' && m.to === 'tableau' &&
    (m.at > 0 ? !state.tableau[m.from][m.at - 1].up : state.tableau[m.index].length > 0);
}

/** True when nothing on the table helps and no card left in the stock can be played.
 * ponytail: ignores partial-run shuffles that occasionally unblock a game, so the UI says "no obvious moves". */
export function isStuck(state: State): boolean {
  if (isWon(state)) return false;
  if (legalMoves(state).some(m => m.kind === 'waste' || usefulTableauMove(state, m) ||
      (m.kind === 'tableau' && m.to === 'foundation'))) return false;
  const fits = (card: Card) => state.foundations.some(pile => canFoundation(card, pile, state.foundations)) ||
    state.tableau.some(pile => canTableau(card, pile));
  let stock = [...state.stock], waste = [...state.waste], recycled = false;
  for (;;) {
    if (stock.length) {
      waste.push(...stock.splice(-state.drawCount).reverse());
      if (fits(waste.at(-1)!)) return false;
    } else if (waste.length && !recycled && (state.maxPasses === null || state.passes < state.maxPasses)) {
      // Nothing leaves the stock, so one full pass after a turn shows every reachable card.
      stock = waste.reverse(); waste = []; recycled = true;
    } else return true;
  }
}

/** Plays one deal with a simple greedy strategy. Returns its moves if it wins, else null.
 * A win proves the deal is solvable; a loss proves nothing. */
export function greedySolve(seed: number, drawCount: 1 | 3 = 1, maxPasses: number | null = null, random?: () => number): Move[] | null {
  const s = newGame(seed, drawCount, maxPasses); // private copy, mutated in place for speed
  const played: Move[] = [];
  let progress = true;
  for (let step = 0; step < 3000; step++) {
    if (s.foundations.every(pile => pile.length === 13)) return played;
    let move: Move | null = null;
    const waste = s.waste.at(-1);
    for (let from = 0; from < 7 && !move; from++) {
      const top = s.tableau[from].at(-1); if (!top) continue;
      const index = s.foundations.findIndex(pile => canFoundation(top, pile, s.foundations));
      if (index >= 0) move = {kind: 'tableau', from, at: s.tableau[from].length - 1, to: 'foundation', index};
    }
    if (!move && waste) {
      const index = s.foundations.findIndex(pile => canFoundation(waste, pile, s.foundations));
      if (index >= 0) move = {kind: 'waste', to: 'foundation', index};
    }
    // With `random` the player varies: it starts at another column and sometimes holds a run back.
    const first = random ? Math.floor(random() * 7) : 0, hold = !!random && random() < 0.2;
    for (let k = 0; k < 7 && !move && !hold; k++) {
      const from = (first + k) % 7;
      const at = s.tableau[from].findIndex(card => card.up); if (at < 0) continue;
      const card = s.tableau[from][at];
      if (at === 0 && card.rank === 13) continue; // a king on the bottom gains nothing by moving
      const index = s.tableau.findIndex((pile, i) => i !== from && canTableau(card, pile));
      if (index >= 0) move = {kind: 'tableau', from, at, to: 'tableau', index};
    }
    if (!move && waste) {
      const index = s.tableau.findIndex(pile => canTableau(waste, pile));
      if (index >= 0) move = {kind: 'waste', to: 'tableau', index};
    }
    if (move) progress = true;
    else if (s.stock.length) move = {kind: 'draw'};
    else if (s.waste.length && progress && (maxPasses === null || s.passes < maxPasses)) { move = {kind: 'recycle'}; progress = false; }
    else return null;
    played.push(move);
    if (move.kind === 'draw') {
      for (let i = 0; i < drawCount && s.stock.length; i++) { const card = s.stock.pop()!; card.up = true; s.waste.push(card); }
    } else if (move.kind === 'recycle') {
      s.stock = s.waste.reverse(); s.stock.forEach(card => { card.up = false; }); s.waste = []; s.passes++;
    } else if (move.kind === 'waste') {
      s[move.to === 'tableau' ? 'tableau' : 'foundations'][move.index].push(s.waste.pop()!);
    } else if (move.kind === 'tableau') {
      s[move.to === 'tableau' ? 'tableau' : 'foundations'][move.index].push(...s.tableau[move.from].splice(move.at));
      reveal(s.tableau[move.from]);
    }
  }
  return null;
}

/** First seed at or after `start` that the greedy player wins, so the deal is known to be solvable. */
export function winnableSeed(start: number, drawCount: 1 | 3 = 1, maxPasses: number | null = null, tries = 400): number {
  for (let i = 0; i < tries; i++) if (greedySolve(start + i, drawCount, maxPasses)) return start + i;
  return start;
}

export type Difficulty = 'easy' | 'normal' | 'hard' | 'random';
/** A deal is easy when the plain greedy player wins it. */
export const isEasyDeal = (seed: number, drawCount: 1 | 3, maxPasses: number | null) => !!greedySolve(seed, drawCount, maxPasses);
/** Solvable, proved by the greedy player or one of 40 varied attempts. */
export function isSolvableDeal(seed: number, drawCount: 1 | 3, maxPasses: number | null): boolean {
  if (greedySolve(seed, drawCount, maxPasses)) return true;
  const random = rng(seed ^ 0x5bd1e995);
  for (let i = 0; i < 40; i++) if (greedySolve(seed, drawCount, maxPasses, random)) return true;
  return false;
}
/** First seed at or after `start` that fits the difficulty: easy = the greedy player wins,
 * normal = proved solvable, hard = solvable but the greedy player fails, random = no check.
 * ponytail: "hard" is "not obvious", not a measured difficulty; grade by solution length if players ask for more. */
export function dealSeed(start: number, difficulty: Difficulty, drawCount: 1 | 3 = 1, maxPasses: number | null = null, tries = 300): number {
  if (difficulty === 'random') return start;
  for (let i = 0; i < tries; i++) {
    const seed = start + i, easy = isEasyDeal(seed, drawCount, maxPasses);
    if (difficulty === 'easy' ? easy : difficulty === 'normal' ? easy || isSolvableDeal(seed, drawCount, maxPasses)
      : !easy && isSolvableDeal(seed, drawCount, maxPasses)) return seed;
  }
  return winnableSeed(start, drawCount, maxPasses);
}

/** Ten points per card on the foundations, five per turned tableau card. */
export function score(state: State): number {
  const hidden = state.tableau.reduce((sum, pile) => sum + pile.filter(card => !card.up).length, 0);
  return state.foundations.reduce((sum, pile) => sum + pile.length, 0) * 10 + (21 - hidden) * 5;
}

export function hint(state: State): {move: Move | null; reason: string} {
  const moves = legalMoves(state);
  const useful = (m: Move) => usefulTableauMove(state, m);
  const move = moves.find(m => (m.kind === 'tableau' || m.kind === 'waste') && m.to === 'foundation')
    ?? moves.find(useful) ?? moves.find(m => m.kind === 'waste')
    ?? moves.find(m => m.kind === 'draw' || m.kind === 'recycle') ?? moves[0] ?? null;
  return {move, reason: move ? 'legal-move' : 'no-legal-moves'};
}

export function isWon(state: State): boolean { return state.foundations.every(pile => pile.length === 13); }
export function snapshot(state: State): string { return JSON.stringify(state); }
export function restore(serialized: string): State {
  const parsed = JSON.parse(serialized) as State;
  if (!parsed || !Array.isArray(parsed.tableau) || parsed.tableau.length !== 7 ||
      !Array.isArray(parsed.foundations) || parsed.foundations.length !== 4 ||
      !Array.isArray(parsed.stock) || !Array.isArray(parsed.waste) || !Array.isArray(parsed.history)) throw Error('Invalid snapshot');
  const cards = [...parsed.stock, ...parsed.waste, ...parsed.tableau.flat(), ...parsed.foundations.flat()];
  if (cards.length !== 52 || new Set(cards.map(c => c.id)).size !== 52 ||
      cards.some(c => !suits.includes(c.suit) || c.rank < 1 || c.rank > 13 || c.id !== `${c.suit}${c.rank}`)) throw Error('Corrupt snapshot');
  if (![1, 3].includes(parsed.drawCount) || !Number.isSafeInteger(parsed.seed) ||
      !Number.isInteger(parsed.passes) || parsed.passes < 0 ||
      !Number.isInteger(parsed.moves) || parsed.moves < 0 ||
      (parsed.maxPasses !== null && (!Number.isInteger(parsed.maxPasses) || parsed.maxPasses < 0)) ||
      parsed.history.length > parsed.moves) throw Error('Corrupt options');
  for (const pile of parsed.foundations) {
    if (pile.some((c, i) => !c.up || c.rank !== i + 1 || c.suit !== pile[0]?.suit)) throw Error('Corrupt foundation');
  }
  const owners = parsed.foundations.filter(pile => pile.length).map(pile => pile[0].suit);
  if (new Set(owners).size !== owners.length) throw Error('Duplicate foundation suit');
  if (parsed.tableau.some(pile => pile.some((c, i) => i > 0 && pile[i - 1].up && !c.up))) throw Error('Corrupt tableau');
  return parsed;
}

/** A safe automatic finish never starts while stock/waste or face-down cards remain. */
export function canAutoFinish(state: State): boolean {
  return state.stock.length === 0 && state.waste.length === 0 &&
    state.tableau.every(pile => pile.every(card => card.up));
}

/** Applies legal foundation moves only when all remaining cards are visible. */
export function autoFinish(state: State): State {
  if (!canAutoFinish(state)) return copy(state);
  let current = state;
  for (let i = 0; i < 52; i++) {
    const move = legalMoves(current).find(m => (m.kind === 'waste' || m.kind === 'tableau') && m.to === 'foundation');
    if (!move) break;
    current = applyMove(current, move);
  }
  return current;
}
