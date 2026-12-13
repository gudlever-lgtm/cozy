import {File,Paths} from 'expo-file-system';
import {restorePatience,variants} from '../../src/domain/solitaire/patience';
import type {Game,VariantId} from '../../src/domain/solitaire/patience';

/** One saved deal per extra solitaire, and which of them (if any) is on the table. */
export type PatienceSave={active:VariantId|null;games:Partial<Record<VariantId,Game>>};
const active=()=>new File(Paths.document,'cozy-v3-patience.json');
const temp=()=>new File(Paths.document,'cozy-v3-patience.pending.json');
let writing:Promise<void>=Promise.resolve();
export async function readPatience():Promise<PatienceSave|null>{
  const file=active();if(!file.exists)return null;
  const data=JSON.parse(await file.text()) as PatienceSave;
  const games:PatienceSave['games']={};
  // One damaged deal only costs that deal.
  for(const game of Object.values(data.games??{}))try{const g=restorePatience(game);games[g.variant]=g;}catch{}
  return {active:data.active&&variants[data.active]&&games[data.active]?data.active:null,games};
}
export async function writePatience(save:PatienceSave):Promise<void>{
  writing=writing.catch(()=>{}).then(async()=>{
    const file=temp();file.create({overwrite:true});
    await file.write(JSON.stringify(save));await file.move(active(),{overwrite:true});
  });
  return writing;
}
