import type {Stats} from './stats.ts';
import {dailyStreak} from './stats.ts';

/** Goals that give points a purpose. Each pays its reward once, through the ledger id `achievement-<id>`. */
export type Achievement={id:string;title:string;description:string;reward:number;done:(stats:Stats)=>boolean};
const under=(value:number|null,limit:number)=>value!==null&&value<=limit;
export const achievements:Achievement[]=[
  {id:'win-1',title:'Første sejr',description:'Vind en kabale',reward:10,done:s=>s.won>=1},
  {id:'win-10',title:'Ti sejre',description:'Vind 10 kabaler',reward:25,done:s=>s.won>=10},
  {id:'win-50',title:'Halvtreds sejre',description:'Vind 50 kabaler',reward:100,done:s=>s.won>=50},
  {id:'streak-3',title:'Tre i træk',description:'Vind 3 kabaler i træk',reward:20,done:s=>s.bestStreak>=3},
  {id:'streak-7',title:'Syv i træk',description:'Vind 7 kabaler i træk',reward:60,done:s=>s.bestStreak>=7},
  {id:'time-300',title:'Hurtige hænder',description:'Vind på under 5 minutter',reward:20,done:s=>under(s.bestSeconds,300)},
  {id:'time-180',title:'Lynhurtig',description:'Vind på under 3 minutter',reward:50,done:s=>under(s.bestSeconds,180)},
  {id:'moves-120',title:'Få træk',description:'Vind med højst 120 flytninger',reward:20,done:s=>under(s.bestMoves,120)},
  {id:'score-700',title:'700 point',description:'Få 700 point i ét spil',reward:30,done:s=>(s.bestScore??0)>=700},
  {id:'score-900',title:'900 point',description:'Få 900 point i ét spil',reward:60,done:s=>(s.bestScore??0)>=900},
  {id:'daily-7',title:'En uge med dagens kabale',description:'Løs dagens kabale 7 dage i træk',reward:40,done:s=>dailyStreak(s.dailyWins)>=7||s.dailyWins.length>=30},
  {id:'daily-30',title:'Tredive dage',description:'Løs dagens kabale 30 gange',reward:150,done:s=>s.dailyWins.length>=30},
  {id:'freecell-1',title:'FreeCell',description:'Vind en FreeCell',reward:15,done:s=>s.freecellWon>=1},
  {id:'freecell-10',title:'FreeCell-mester',description:'Vind 10 FreeCell',reward:50,done:s=>s.freecellWon>=10},
];
