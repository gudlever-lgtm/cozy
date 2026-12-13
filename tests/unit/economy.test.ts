import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyLedger,record,recordOnce} from '../../src/domain/rewards/ledger.ts';
import {chapterOpen,decorationPrice} from '../../src/domain/garden/chapters.ts';
import {dailyStreakBonus,winReward} from '../../src/domain/solitaire/progression.ts';
import {dealIsEasy,dealSeed,greedySolve,newGame,score} from '../../src/domain/solitaire/klondike.ts';
import {dailyStreak,emptyStats,gameWon,validateStats} from '../../src/domain/stats/stats.ts';

test('decorations get dearer per copy, chapters open when bought or already in use',()=>{
  assert.deepEqual([0,1,4].map(n=>decorationPrice(10,n)),[10,20,50]);
  let ledger=record(emptyLedger(),{id:'w',type:'earn',amount:200,reason:'x'});
  assert.equal(chapterOpen(ledger,0),true);
  assert.equal(chapterOpen(ledger,1),false);
  assert.equal(chapterOpen(ledger,1,true),true);
  ledger=record(ledger,{id:'garden-chapter-1',type:'spend',amount:150,reason:'x'});
  assert.equal(chapterOpen(ledger,1),true);
});

test('recordOnce keeps the first payment when a reward size changed',()=>{
  const ledger=record(emptyLedger(),{id:'solitaire-win-classic-1',type:'earn',amount:25,reason:'x'});
  assert.equal(recordOnce(ledger,{id:'solitaire-win-classic-1',type:'earn',amount:30,reason:'x'}),ledger);
});

test('rewards: planning pays double, daily streak bonus caps at 50',()=>{
  assert.equal(winReward(true),15);assert.equal(winReward(false),30);
  assert.deepEqual([0,1,3,9].map(dailyStreakBonus),[10,10,30,50]);
});

test('daily streak counts back across a month end and stops at a gap',()=>{
  assert.equal(dailyStreak(['20261130','20261129','20261127'],'20261201'),3);
  assert.equal(dailyStreak([],'20261201'),1);
});

test('difficulty: easy deals the greedy player wins, hard deals it loses',()=>{
  for(const draw of [1,3] as const){
    const easy=dealSeed(7000,'easy',draw),hard=dealSeed(7000,'hard',draw),normal=dealSeed(7000,'normal',draw);
    assert.ok(greedySolve(easy,draw));
    assert.ok(!dealIsEasy(hard,draw)&&hard!==7000,'hard seed found and not greedy-winnable');
    assert.ok(normal>=7000&&normal<=Math.min(easy,hard));
  }
});

test('undos and hints cost points; best score is kept and old stats still load',()=>{
  const game=newGame(1);
  assert.equal(score(game,1,1),Math.max(0,score(game)-25));
  let s=gameWon(emptyStats(),1,100,60,400);
  s=gameWon(s,2,100,60,300);
  assert.equal(s.bestScore,400);
  const {bestScore:_,...old}=s;
  assert.equal(validateStats(old).bestScore,undefined);
});
