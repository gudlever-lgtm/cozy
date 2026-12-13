import {File,Paths} from 'expo-file-system';
import {restoreFreeCell} from '../../src/domain/solitaire/freecell';
import type {FreeCellState} from '../../src/domain/solitaire/freecell';

/** The FreeCell deal and whether it is the solitaire on the table. */
export type FreeCellSave={active:boolean;game:FreeCellState};
const active=()=>new File(Paths.document,'cozy-v3-freecell.json');
const temp=()=>new File(Paths.document,'cozy-v3-freecell.pending.json');
let writing:Promise<void>=Promise.resolve();
export async function readFreeCell():Promise<FreeCellSave|null>{
  const file=active();if(!file.exists)return null;
  const data=JSON.parse(await file.text()) as FreeCellSave;
  return {active:data.active===true,game:restoreFreeCell(data.game)};
}
export async function writeFreeCell(save:FreeCellSave):Promise<void>{
  writing=writing.catch(()=>{}).then(async()=>{
    const file=temp();file.create({overwrite:true});
    await file.write(JSON.stringify(save));await file.move(active(),{overwrite:true});
  });
  return writing;
}
