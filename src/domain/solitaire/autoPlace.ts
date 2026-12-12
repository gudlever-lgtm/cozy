import {legalMoves, type Move, type State} from './klondike.ts';

/** Prefer foundations, then the tableau column closest to the card. */
export function autoPlace(state: State, source: {kind:'waste'|'tableau'|'foundation';from:number;at:number}): Move | null {
  const origin=source.kind==='tableau'?source.from:0;
  const candidates=legalMoves(state).filter(move => {
    if(source.kind==='waste')return move.kind==='waste';
    if(source.kind==='tableau')return move.kind==='tableau'&&move.from===source.from&&move.at===source.at;
    return move.kind==='foundation'&&move.from===source.from;
  });
  // An ace fits any free foundation: take the one below the card (four foundations span seven columns).
  return candidates.filter((move):move is Extract<Move,{to:'foundation'|'tableau'}>=>(move.kind==='waste'||move.kind==='tableau')&&move.to==='foundation')
    .sort((a,b)=>Math.abs(a.index-origin/2)-Math.abs(b.index-origin/2))[0]
    ?? candidates.filter((move):move is Extract<Move,{to:'foundation'|'tableau'}>=>(move.kind==='waste'||move.kind==='tableau')&&move.to==='tableau')
      // The waste pile sits at the left edge, so its nearest column is the leftmost.
      .sort((a,b)=>Math.abs(a.index-origin)-Math.abs(b.index-origin))[0]
    ?? candidates[0] ?? null;
}
