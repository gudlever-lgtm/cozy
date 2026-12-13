import {File,Paths} from 'expo-file-system';
export type Season='auto'|'spring'|'summer'|'autumn'|'winter';
export type CardStyle='illustrated'|'classic';
export type CardSize='small'|'normal'|'large';
export type CardBackStyle='floral'|'autumn'|'winter'|'botanical'|'woodland'|'stars';
export type AnimationSpeed='calm'|'normal'|'fast';
export type Difficulty='easy'|'normal'|'hard';
export type CozySettings={season:Season;cardStyle:CardStyle;doubleTap:boolean;drawPreference:1|3;
  cardSize:CardSize;cardBack:CardBackStyle;autoHints:boolean;animationSpeed:AnimationSpeed;autoMove:boolean;
  sound:boolean;haptics:boolean;showClock:boolean;difficulty:Difficulty;introSeen:boolean;
  music:boolean;reminder:boolean;table:TableStyle};
export type TableStyle='green'|'blue'|'burgundy'|'plum';
export const defaultSettings:CozySettings={season:'auto',cardStyle:'illustrated',doubleTap:true,drawPreference:3,
  cardSize:'normal',cardBack:'floral',autoHints:false,animationSpeed:'normal',autoMove:true,
  sound:true,haptics:true,showClock:false,difficulty:'normal',introSeen:false,music:true,reminder:false,table:'green'};
const valid=['auto','spring','summer','autumn','winter'];
const active=()=>new File(Paths.document,'cozy-v3-settings.json');
const pending=()=>new File(Paths.document,'cozy-v3-settings.pending.json');
let writing:Promise<void>=Promise.resolve();
export function validateSettings(data:unknown):CozySettings{
  if(!data||typeof data!=='object')throw Error('Invalid settings');
  const value=data as Record<string,unknown>;
  if(![1,2,3,4,5].includes(value.version as number))throw Error('Invalid settings version');
  if(!valid.includes(value.season as string))throw Error('Invalid season');
  if(value.version===1)return {...defaultSettings,season:value.season as Season};
  if(!['illustrated','classic'].includes(value.cardStyle as string)||typeof value.doubleTap!=='boolean'||
    ![1,3].includes(value.drawPreference as number))throw Error('Invalid card settings');
  if(value.version===2)return {...defaultSettings,season:value.season as Season,cardStyle:value.cardStyle as CardStyle,
    doubleTap:value.doubleTap as boolean,drawPreference:value.drawPreference as 1|3};
  if(!['small','normal','large'].includes(value.cardSize as string)||
    !['floral','autumn','winter','botanical','woodland','stars'].includes(value.cardBack as string)||
    !['calm','normal','fast'].includes(value.animationSpeed as string)||
    typeof value.autoHints!=='boolean'||typeof value.autoMove!=='boolean')throw Error('Invalid advanced settings');
  const v3={season:value.season as Season,cardStyle:value.cardStyle as CardStyle,
    doubleTap:value.doubleTap as boolean,drawPreference:value.drawPreference as 1|3,
    cardSize:value.cardSize as CardSize,cardBack:value.cardBack as CardBackStyle,
    autoHints:value.autoHints as boolean,animationSpeed:value.animationSpeed as AnimationSpeed,autoMove:value.autoMove as boolean};
  // Players upgrading from version 3 already know the game, so they skip the introduction.
  if(value.version===3)return {...defaultSettings,...v3,introSeen:true};
  const flags=['sound','haptics','showClock','introSeen'] as const;
  if(flags.some(key=>typeof value[key]!=='boolean'))throw Error('Invalid version 4 settings');
  // Version 4 had "only solvable deals" (the greedy-winnable, easy ones) or fully random deals.
  if(value.version===4&&typeof value.winnable!=='boolean')throw Error('Invalid version 4 settings');
  if(value.version===5&&!['easy','normal','hard'].includes(value.difficulty as string))throw Error('Invalid difficulty');
  const difficulty=value.version===4?(value.winnable?'easy':'normal'):value.difficulty as Difficulty;
  // Music, reminder and table colour came later in version 5, so a file without them gets the defaults.
  const music=value.music??defaultSettings.music,reminder=value.reminder??false,table=value.table??'green';
  if(typeof music!=='boolean'||typeof reminder!=='boolean'||!['green','blue','burgundy','plum'].includes(table as string))throw Error('Invalid version 5 settings');
  return {...v3,sound:value.sound as boolean,haptics:value.haptics as boolean,showClock:value.showClock as boolean,
    difficulty,introSeen:value.introSeen as boolean,music,reminder,table:table as TableStyle};
}
export async function readSettings():Promise<CozySettings>{
  const file=active();return file.exists?validateSettings(JSON.parse(await file.text())):defaultSettings;
}
export async function writeSettings(settings:CozySettings):Promise<void>{
  writing=writing.catch(()=>{}).then(async()=>{
    const file=pending();file.create({overwrite:true});
    await file.write(JSON.stringify({version:5,...settings}));
    await file.move(active(),{overwrite:true});
  });return writing;
}
