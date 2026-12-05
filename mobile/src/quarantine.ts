import {File,Paths} from 'expo-file-system';

/** Moves an unreadable save aside (kept as *.corrupt.json) so saving works again. False if that failed. */
export function quarantine(name:string):boolean{
  try{
    const file=new File(Paths.document,name);
    if(file.exists)void Promise.resolve(file.move(new File(Paths.document,name.replace('.json','.corrupt.json')),{overwrite:true})).catch(()=>{});
    return true;
  }catch{return false;}
}
