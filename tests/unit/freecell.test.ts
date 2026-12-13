import test from 'node:test';
import assert from 'node:assert/strict';
import {newFreeCell,freeCellLegal,applyFreeCell,undoFreeCell,freeCellWon,freeCellAuto,freeCellHint,freeCellStuck,validateFreeCell} from '../../src/domain/solitaire/freecell.ts';
import type {FreeCellState} from '../../src/domain/solitaire/freecell.ts';
import type {Card} from '../../src/domain/solitaire/klondike.ts';

const card=(id:string):Card=>({id,suit:id[0] as Card['suit'],rank:Number(id.slice(1)),up:true});
const run=['S6','H5','S4','H3','C2'];
/** Column 0 ends in a 5-card run, column 1 is a lone D7; the rest is spread over cells and the other columns. */
function position(filledCells:number,emptyColumn:boolean):FreeCellState{
  const rest=['C','D','H','S'].flatMap(s=>Array.from({length:13},(_,i)=>`${s}${i+1}`)).filter(id=>!run.includes(id)&&id!=='D7');
  const cells=[0,1,2,3].map(i=>i<filledCells?card(rest.pop()!):null);
  const columns:Card[][]=Array.from({length:8},()=>[]);
  columns[0]=['C13',...run].map(card);columns[1]=[card('D7')];
  rest.filter(id=>id!=='C13').forEach((id,i)=>columns[2+i%(emptyColumn?5:6)].push(card(id)));
  return validateFreeCell({seed:1,columns,cells,foundations:[[],[],[],[]],moves:0,history:[]});
}

test('freecell deal is deterministic with 52 unique face-up cards in 7,7,7,7,6,6,6,6',()=>{
  const game=newFreeCell(42);
  assert.deepEqual(game,newFreeCell(42));
  assert.notDeepEqual(game.columns,newFreeCell(43).columns);
  assert.deepEqual(game.columns.map(c=>c.length),[7,7,7,7,6,6,6,6]);
  const cards=game.columns.flat();
  assert.equal(new Set(cards.map(c=>c.id)).size,52);
  assert.ok(cards.every(c=>c.up));
  assert.ok(!freeCellWon(game)&&!freeCellStuck(game));
});

test('freecell rejects illegal moves and applies legal ones',()=>{
  const s=position(0,false);
  assert.ok(!freeCellLegal(s,{from:{kind:'column',index:0,at:0},to:{kind:'column',index:1}})); // C13 breaks the run
  assert.ok(!freeCellLegal(s,{from:{kind:'column',index:0,at:4},to:{kind:'cell',index:0}})); // a run cannot enter a cell
  assert.ok(!freeCellLegal(s,{from:{kind:'column',index:0},to:{kind:'foundation',index:0}})); // C2 before the ace
  assert.ok(!freeCellLegal(s,{from:{kind:'column',index:0},to:{kind:'column',index:1}})); // C2 on D7
  assert.ok(!freeCellLegal(s,{from:{kind:'column',index:0},to:{kind:'column',index:0}}));
  assert.ok(!freeCellLegal(s,{from:{kind:'cell',index:0},to:{kind:'column',index:1}})); // empty cell
  assert.throws(()=>applyFreeCell(s,{from:{kind:'column',index:0},to:{kind:'column',index:1}}));
  const inCell=applyFreeCell(s,{from:{kind:'column',index:0},to:{kind:'cell',index:2}});
  assert.equal(inCell.cells[2]?.id,'C2');
  assert.ok(!freeCellLegal(inCell,{from:{kind:'column',index:0},to:{kind:'cell',index:2}})); // occupied
  assert.ok(!freeCellLegal(inCell,{from:{kind:'cell',index:2},to:{kind:'cell',index:3}}));
});

test('freecell run length is limited by empty cells and columns',()=>{
  const move={from:{kind:'column' as const,index:0,at:1},to:{kind:'column' as const,index:1}};
  assert.ok(freeCellLegal(position(0,false),move)); // 5 <= (4+1)*1
  assert.ok(!freeCellLegal(position(1,false),move)); // 5 > (3+1)*1
  assert.ok(!freeCellLegal(position(3,true),move)); // 5 > (1+1)*2
  assert.ok(freeCellLegal(position(2,true),move)); // 5 <= (2+1)*2
  // An empty destination does not count towards its own limit.
  const full=position(4,true);
  assert.ok(!freeCellLegal(full,{from:{kind:'column',index:0,at:4},to:{kind:'column',index:7}}));
  assert.ok(freeCellLegal(full,{from:{kind:'column',index:0,at:5},to:{kind:'column',index:7}}));
  const moved=applyFreeCell(position(0,false),move);
  assert.deepEqual(moved.columns[1].map(c=>c.id),['D7',...run]);
  assert.deepEqual(freeCellAuto(position(0,false),move.from),move);
});

test('freecell undo restores the previous position and history is capped',()=>{
  const start=newFreeCell(7);
  const move=freeCellHint(start)!;
  assert.ok(freeCellLegal(start,move));
  const next=applyFreeCell(start,move);
  assert.deepEqual([next.moves,next.history.length],[1,1]);
  assert.deepEqual(undoFreeCell(next),start);
  assert.equal(undoFreeCell(start),start);
  let s=position(0,false); // shuttle a card between a cell and its column
  for(let i=0;i<120;i++)s=applyFreeCell(s,i%2?{from:{kind:'cell',index:0},to:{kind:'column',index:0}}:{from:{kind:'column',index:0},to:{kind:'cell',index:0}});
  assert.deepEqual([s.moves,s.history.length],[120,100]);
});

test('freecell validate round-trips saves and rejects garbage',()=>{
  const game=applyFreeCell(newFreeCell(3),freeCellHint(newFreeCell(3))!);
  assert.deepEqual(validateFreeCell(JSON.parse(JSON.stringify(game))),game);
  for(const bad of [null,'x',{},{...game,seed:'1'},{...game,columns:game.columns.slice(1)},{...game,moves:-1},{...game,history:[{}]}])
    assert.throws(()=>validateFreeCell(bad));
  const duplicate=JSON.parse(JSON.stringify(game));
  duplicate.columns[0][0]=duplicate.columns[1][0];
  assert.throws(()=>validateFreeCell(duplicate));
  const missing=JSON.parse(JSON.stringify(game));
  missing.columns[0].pop();
  assert.throws(()=>validateFreeCell(missing));
});

test('freecell detects wins and dead ends',()=>{
  const suits=['C','D','H','S'];
  const won=validateFreeCell({seed:1,columns:Array.from({length:8},()=>[]),cells:[null,null,null,null],
    foundations:suits.map(s=>Array.from({length:13},(_,i)=>card(`${s}${i+1}`))),moves:60,history:[]});
  assert.ok(freeCellWon(won)&&!freeCellStuck(won));
  assert.equal(freeCellHint(won),null);
  // Cells full, kings and twos on top, threes and aces buried: nothing can move.
  const tops=suits.flatMap(s=>[`${s}13`,`${s}2`]),held=suits.map(s=>`${s}5`);
  const rest=suits.flatMap(s=>Array.from({length:13},(_,i)=>`${s}${i+1}`)).filter(id=>!tops.includes(id)&&!held.includes(id))
    .sort((x,y)=>Number(y.slice(1)==='3')-Number(x.slice(1)==='3'));
  const columns:Card[][]=Array.from({length:8},()=>[]);
  [...rest,...tops].forEach((id,i)=>columns[i%8].push(card(id)));
  const stuck=validateFreeCell({seed:1,columns,cells:held.map(card),foundations:[[],[],[],[]],moves:0,history:[]});
  assert.ok(freeCellStuck(stuck));
  assert.equal(freeCellHint(stuck),null);
});
