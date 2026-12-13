import type {Ledger} from '../rewards/ledger.ts';

/** Each chapter needs a number of solitaire wins and is then opened for Lysglimt: the long-term goal to save up for. */
export const gardenChapters=[
  {id:0,title:'Din have',requiredWins:0,price:0},
  {id:1,title:'Blomsterengen',requiredWins:5,price:150},
  {id:2,title:'Vinterlysningen',requiredWins:15,price:400},
  {id:3,title:'Høstlunden',requiredWins:30,price:800},
  {id:4,title:'Sommerhaven',requiredWins:50,price:1500},
] as const;
export type ChapterId=typeof gardenChapters[number]['id'];

export function totalSolitaireWins(ledger:Ledger):number{
  return ledger.entries.filter(entry=>entry.type==='earn'&&
    (entry.id.startsWith('klondike-win-')||entry.id.startsWith('solitaire-win-'))).length;
}
export function unlockedChapter(ledger:Ledger,chapter:ChapterId):boolean{
  return totalSolitaireWins(ledger)>=gardenChapters[chapter].requiredWins;
}
/** Open when bought, or when it already holds decorations from before chapters cost Lysglimt. */
export function chapterOpen(ledger:Ledger,chapter:ChapterId,inUse=false):boolean{
  return chapter===0||inUse||ledger.entries.some(entry=>entry.type==='spend'&&entry.id===`garden-chapter-${chapter}`);
}
/** Every copy of a decoration already in the garden makes the next one cost its base price once more. */
export const decorationPrice=(base:number,owned:number)=>base*(1+owned);
export function specialDecorationUnlocked(ledger:Ledger,kind:3|4):boolean{
  const questId=kind===3?'quest-wins-5':'quest-garden-10';
  return ledger.entries.some(entry=>entry.id===questId&&entry.type==='earn');
}
