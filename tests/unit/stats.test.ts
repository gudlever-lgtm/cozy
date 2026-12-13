import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyStats,gameStarted,gameWon,validateStats,dailySeedBase,dailyKey,dailyStreak,finalScore} from '../../src/domain/stats/stats.ts';
import {achievements} from '../../src/domain/stats/achievements.ts';
import {gardenLevel} from '../../src/domain/garden/level.ts';
import {dealSeed,isEasyDeal,isSolvableDeal} from '../../src/domain/solitaire/klondike.ts';
import {newGame,applyMove,isWon,isStuck,greedySolve,winnableSeed,score,legalMoves} from '../../src/domain/solitaire/klondike.ts';

test('stats count each game once and track streaks, records and daily wins',()=>{
  let s=gameStarted(gameStarted(emptyStats(),1),1);
  assert.equal(s.played,1);
  s=gameWon(gameWon(s,1,120,300),1,90,10);
  assert.deepEqual([s.won,s.streak,s.bestMoves,s.bestSeconds],[1,1,120,300]);
  s=gameWon(s,2,100,400);
  assert.deepEqual([s.played,s.won,s.streak,s.bestStreak,s.bestMoves,s.bestSeconds],[2,2,2,2,100,300]);
  s=gameStarted(s,3);s=gameStarted(s,4); // game 3 abandoned
  assert.deepEqual([s.played,s.streak,s.bestStreak],[4,0,2]);
  const daily=dailySeedBase(new Date(2026,11,12))+7;
  assert.equal(dailyKey(daily),'20261212');assert.equal(dailyKey(Date.now()),null);assert.equal(dailyKey(20261113),null);
  s=gameWon(s,daily,80,200);
  assert.deepEqual(s.dailyWins,['20261212']);
  assert.deepEqual(validateStats(JSON.parse(JSON.stringify(s))),s);
  assert.throws(()=>validateStats({...s,won:99}));
});

test('greedy wins replay as legal moves; winnable seeds are solvable in both draw modes',()=>{
  let wins=0;
  for(let seed=1;seed<=200;seed++)if(greedySolve(seed,3))wins++;
  assert.ok(wins>=5,`only ${wins}/200 greedy wins`);
  for(const draw of [1,3] as const){
    const seed=winnableSeed(5000,draw,draw===3?3:null);
    let state=newGame(seed,draw,draw===3?3:null);
    for(const move of greedySolve(seed,draw,draw===3?3:null)!)state=applyMove(state,move);
    assert.ok(isWon(state));assert.equal(score(state),520+105);
  }
});

test('a game is stuck only when no card on the table or in the stock can be played',()=>{
  const fresh=newGame(20261113,3);
  assert.equal(isStuck(fresh),false);assert.equal(score(fresh),0);
  // Play a losing deal greedily to its dead end: the bot's failure point has no useful move left.
  let seed=1;while(greedySolve(seed,3,0))seed++;
  let state=newGame(seed,3,0);
  for(let i=0;i<400&&!isStuck(state);i++){
    const moves=legalMoves(state);
    const move=moves.find(m=>(m.kind==='tableau'||m.kind==='waste')&&m.to==='foundation')
      ??moves.find(m=>m.kind==='tableau'&&m.to==='tableau'&&(m.at>0?!state.tableau[m.from][m.at-1].up:state.tableau[m.index].length>0))
      ??moves.find(m=>m.kind==='waste')??moves.find(m=>m.kind==='draw');
    if(!move)break;
    state=applyMove(state,move);
  }
  assert.equal(isStuck(state),true);assert.equal(isWon(state),false);
});

test('replaying a won deal after another game counts as a new attempt',()=>{
  let s=gameWon(emptyStats(),20261212001,90,60);
  s=gameStarted(s,5);
  s=gameWon(gameStarted(s,20261212001),20261212001,80,50);
  assert.deepEqual([s.played,s.won,s.streak,s.dailyWins.length],[3,2,1,1]);
});

test('score, daily streak, achievements and garden level',()=>{
  assert.equal(finalScore(625,15,100,true),625-15+400);
  assert.equal(finalScore(100,500,100,false),0);
  const today=new Date(2026,11,13);
  assert.equal(dailyStreak(['20261211','20261212','20261213'],today),3);
  assert.equal(dailyStreak(['20261211','20261212'],today),2); // today still open
  assert.equal(dailyStreak(['20261210'],today),0);
  const s=gameWon(emptyStats(),5,100,200,825);
  assert.equal(s.bestScore,825);
  assert.deepEqual(achievements.filter(a=>a.done(s)).map(a=>a.id),['win-1','time-300','moves-120','score-700']);
  assert.equal(new Set(achievements.map(a=>a.id)).size,achievements.length);
  const {penalty,bestScore,freecellWon,...old}=emptyStats();
  assert.equal(validateStats(old).freecellWon,0); // files from before these fields still load
  assert.deepEqual(gardenLevel(0),{level:1,name:'Bar jord',next:10});
  assert.equal(gardenLevel(5000).next,null);
});
test('difficulty picks deals of the right kind',()=>{
  const easy=dealSeed(1e12,'easy',1,null),hard=dealSeed(1e12,'hard',1,null);
  assert.ok(isEasyDeal(easy,1,null));
  assert.ok(!isEasyDeal(hard,1,null)&&isSolvableDeal(hard,1,null));
  assert.equal(dealSeed(1e12,'random',1,null),1e12);
});
