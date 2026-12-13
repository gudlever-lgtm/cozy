import {File,Paths} from 'expo-file-system';
import {validateFreeCell} from '../../src/domain/solitaire/freecell';
import type {FreeCellState} from '../../src/domain/solitaire/freecell';
const active=()=>new File(Paths.document,'cozy-v3-freecell.json');
const temp=()=>new File(Paths.document,'cozy-v3-freecell.pending.json');
let writing:Promise<void>=Promise.resolve();
/** Rejects on a corrupt file; the caller decides to start over. */
export async function readFreeCell():Promise<FreeCellState|null>{
  const file=active();return file.exists?validateFreeCell(JSON.parse(await file.text())):null;
}
export async function writeFreeCell(state:FreeCellState):Promise<void>{
  writing=writing.catch(()=>{}).then(async()=>{
    const file=temp();file.create({overwrite:true});
    await file.write(JSON.stringify(state));await file.move(active(),{overwrite:true});
  });
  return writing;
}
