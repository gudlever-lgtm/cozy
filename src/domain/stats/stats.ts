/** Lifetime solitaire statistics. Pure: the app decides when a game starts, is won, and how long it took. */
export type Stats={version:1;played:number;won:number;streak:number;bestStreak:number;
  bestMoves:number|null;bestSeconds:number|null;countedSeed:number|null;wonSeed:number|null;
  dailyWins:string[];seconds:number;clockSeed:number|null};

export const emptyStats=():Stats=>({version:1,played:0,won:0,streak:0,bestStreak:0,bestMoves:null,bestSeconds:null,
  countedSeed:null,wonSeed:null,dailyWins:[],seconds:0,clockSeed:null});

/** Daily deals use seeds yyyymmdd000–yyyymmdd999; ordinary seeds are timestamps far above that range. */
export function dailySeedBase(date=new Date()):number{
  return (date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate())*1000;
}
export function dailyKey(seed:number):string|null{
  const day=Math.floor(seed/1000);
  return day>=20200101&&day<=20991231?String(day):null;
}

/** Counts a game once, on its first move. An unfinished previous game ends the winning streak. */
export function gameStarted(stats:Stats,seed:number):Stats{
  if(stats.countedSeed===seed)return stats;
  const lostPrevious=stats.countedSeed!==null&&stats.countedSeed!==stats.wonSeed;
  // Coming back to an already won deal (a daily replay) is a new attempt, so its win may count again.
  return {...stats,played:stats.played+1,countedSeed:seed,streak:lostPrevious?0:stats.streak,wonSeed:stats.wonSeed===seed?null:stats.wonSeed};
}
export function gameWon(stats:Stats,seed:number,moves:number,seconds:number):Stats{
  if(stats.wonSeed===seed)return stats;
  const base=gameStarted(stats,seed),streak=base.streak+1,day=dailyKey(seed);
  return {...base,won:base.won+1,wonSeed:seed,streak,bestStreak:Math.max(base.bestStreak,streak),
    bestMoves:base.bestMoves===null?moves:Math.min(base.bestMoves,moves),
    bestSeconds:seconds<=0?base.bestSeconds:base.bestSeconds===null?seconds:Math.min(base.bestSeconds,seconds),
    dailyWins:day&&!base.dailyWins.includes(day)?[...base.dailyWins,day].slice(-400):base.dailyWins};
}
export function validateStats(data:unknown):Stats{
  const v=data as Stats;
  const count=(n:unknown)=>Number.isSafeInteger(n)&&(n as number)>=0;
  const optional=(n:unknown)=>n===null||Number.isSafeInteger(n);
  if(!v||v.version!==1||![v.played,v.won,v.streak,v.bestStreak,v.seconds].every(count)||v.won>v.played||
    ![v.bestMoves,v.bestSeconds,v.countedSeed,v.wonSeed,v.clockSeed].every(optional)||
    !Array.isArray(v.dailyWins)||v.dailyWins.some(day=>typeof day!=='string'))throw Error('Invalid stats');
  return v;
}
