import {File,Paths} from 'expo-file-system';
import {validateStats} from '../../src/domain/stats/stats';
import type {Stats} from '../../src/domain/stats/stats';

const active=()=>new File(Paths.document,'cozy-v3-stats.json');
const pending=()=>new File(Paths.document,'cozy-v3-stats.pending.json');
let writing:Promise<void>=Promise.resolve();

export async function readStats():Promise<Stats|null>{
  const file=active();return file.exists?validateStats(JSON.parse(await file.text())):null;
}
export async function writeStats(stats:Stats):Promise<void>{
  writing=writing.catch(()=>{}).then(async()=>{
    const file=pending();file.create({overwrite:true});
    await file.write(JSON.stringify(stats));await file.move(active(),{overwrite:true});
  });
  return writing;
}
