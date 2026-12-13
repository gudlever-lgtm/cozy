import type {Ledger} from '../rewards/ledger';

export const solitaireModes = [
  {id:'classic',title:'Klondike · Ét kort',description:'Træk ét kort ad gangen',drawCount:1,maxPasses:null},
  {id:'three',title:'Klondike · Tre kort',description:'Træk tre kort ad gangen',drawCount:3,maxPasses:null},
  {id:'challenge',title:'Klondike · Udfordring',description:'Bunken kan vendes tre gange',drawCount:3,maxPasses:3},
] as const;

export type SolitaireModeId=typeof solitaireModes[number]['id'];
export function winsForMode(ledger:Ledger,id:SolitaireModeId):number{
  return ledger.entries.filter(entry=>entry.type==='earn'&&
    (entry.id.startsWith(`solitaire-win-${id}-`) || (id==='classic'&&entry.id.startsWith('klondike-win-')))).length;
}
export function modeUnlocked(ledger:Ledger,index:number):boolean{
  return index===0||index===1||(index===2&&totalSolitaireWins(ledger)>=5);
}
export function totalSolitaireWins(ledger:Ledger):number{
  return ledger.entries.filter(entry=>entry.type==='earn'&&
    (entry.id.startsWith('solitaire-win-')||entry.id.startsWith('klondike-win-'))).length;
}
export const cardBackPrices={botanical:120,woodland:120,stars:250} as const;
/** Lysglimt for a won deal: a deal the plain greedy player wins pays less than one that needs planning. */
export const winReward=(easy:boolean)=>easy?15:30;
/** Extra Lysglimt for today's deal: 10 per day in the daily streak, at most 50. */
export const dailyStreakBonus=(streak:number)=>Math.min(5,Math.max(1,streak))*10;
export type CardBackId='floral'|'autumn'|'winter'|keyof typeof cardBackPrices;
export function cardBackUnlocked(ledger:Ledger,back:CardBackId):boolean{
  if(back in cardBackPrices)return ledger.entries.some(entry=>entry.type==='spend'&&entry.id===`shop-back-${back}`);
  return back==='floral'||totalSolitaireWins(ledger)>=(back==='autumn'?2:5);
}
export function activeModeIndex(drawCount:1|3,maxPasses:number|null):number{
  return maxPasses!==null?2:drawCount===3?1:0;
}
