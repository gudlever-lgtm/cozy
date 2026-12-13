import React, {useEffect, useMemo, useRef, useState} from 'react';
import type {ImageSourcePropType} from 'react-native';
import type {SvgProps} from 'react-native-svg';
import {Alert, Animated, AppState, BackHandler, Easing, Image, ImageBackground, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {quarantine} from './src/quarantine';
import {applyMove, canAutoFinish, dealIsEasy, dealSeed, hint, isStuck, isWon, legalMoves, newGame, score, undo} from '../src/domain/solitaire/klondike';
import type {Card,Move,State} from '../src/domain/solitaire/klondike';
import {balance, emptyLedger, record, recordOnce} from '../src/domain/rewards/ledger';
import type {Ledger} from '../src/domain/rewards/ledger';
import {loadGame, saveGame} from '../src/persistence/save';
import {nativeSaveStore} from './src/nativeSave';
import {readGarden,writeGarden} from './src/nativeGarden';
import type {DecorationPlacement} from '../src/domain/garden/layout';
import {clampGardenOffset} from '../src/domain/garden/viewport';
import {moveGardenDecoration} from '../src/domain/garden/drag';
import {chapterOpen,decorationPrice,gardenChapters,unlockedChapter,specialDecorationUnlocked} from '../src/domain/garden/chapters';
import type {ChapterId} from '../src/domain/garden/chapters';
import {cozyLayout} from '../src/domain/ui/responsive';
import {defaultSettings,readSettings,writeSettings} from './src/nativeSettings';
import type {Season,CozySettings} from './src/nativeSettings';
import {CardBack,CardFace,DraggableCard} from './src/DraggableCard';
import {DraggableDecoration} from './src/DraggableDecoration';
import {autoPlace} from '../src/domain/solitaire/autoPlace';
import {cardForVisualMove,tableauLandingOffset,visibleTableauIndexes} from '../src/domain/solitaire/visualMoves';
import {CozyButton} from './src/CozyButton';
import {MemoryBoard} from './src/MemoryBoard';
import {newMemoryGame,revealMemory,hideMismatch,memoryWon,nextMemoryLevel} from '../src/domain/minigames/memory';
import {readMemory,writeMemory} from './src/nativeMemory';
import {pruneQuestEvents,recordQuestEvent,quests} from '../src/domain/quests/quests';
import type {QuestEvent,QuestEventKind} from '../src/domain/quests/quests';
import {readQuestEvents,writeQuestEvents} from './src/nativeQuestEvents';
import {checkForCozyUpdate} from './src/checkUpdate';
import {activeModeIndex,cardBackPrices,cardBackUnlocked,dailyStreakBonus,modeUnlocked,solitaireModes,totalSolitaireWins,winReward} from '../src/domain/solitaire/progression';
import {glowTargets,glowTileCount,glowPositions} from '../src/domain/minigames/glow';
import {seasonQuestion} from '../src/domain/minigames/seasons';
import {hiddenRoomObjects,hiddenRoomTitle,hiddenRoomCount,hiddenObjectPosition,hiddenTargetIds,movingObjectStart} from '../src/domain/minigames/hiddenObjects';
import {HiddenProp} from './src/HiddenProp';
import {dailyKey,dailySeedBase,dailyStreak,emptyStats,gameStarted,gameWon} from '../src/domain/stats/stats';
import type {Stats} from '../src/domain/stats/stats';
import {readStats,writeStats} from './src/nativeStats';
import {configureFeedback,feedback,setAmbient} from './src/feedback';
import {setDailyReminder} from './src/reminder';
import {achievements} from '../src/domain/stats/achievements';
import {gardenLevel} from '../src/domain/garden/level';
import {Confetti} from './src/Confetti';
import {Intro} from './src/Intro';
import {FreeCellBoard} from './src/FreeCellBoard';
import {readFreeCell,writeFreeCell} from './src/nativeFreeCell';
import * as freeCell from '../src/domain/solitaire/freecell';
import type {FreeCellMove} from '../src/domain/solitaire/freecell';
import {PatienceBoard} from './src/PatienceBoard';
import {readPatience,writePatience} from './src/nativePatience';
import type {PatienceSave} from './src/nativePatience';
import {hintPatience,newPatience,patienceSeed,play as playPatienceMove,scorePatience,solvePatience,stuckPatience,undoPatience,variantIds,variants,won as patienceWon} from '../src/domain/solitaire/patience';
import type {PMove,VariantId} from '../src/domain/solitaire/patience';
import Birdhouse from '../assets/v3/decorations/birdhouse.svg';
import FlowerCart from '../assets/v3/decorations/flower-cart.svg';
import Lantern from '../assets/v3/decorations/lantern.svg';
import Trellis from '../assets/v3/decorations/trellis.svg';
import WateringCan from '../assets/v3/decorations/watering-can.svg';
import AppleTree from '../assets/v3/decorations/apple-tree.svg';
import Pond from '../assets/v3/decorations/pond.svg';
import Swing from '../assets/v3/decorations/swing.svg';
import Windmill from '../assets/v3/decorations/windmill.svg';
import Greenhouse from '../assets/v3/decorations/greenhouse.svg';
import Gazebo from '../assets/v3/decorations/gazebo.svg';

type Screen = 'garden' | 'cards' | 'mini' | 'quests' | 'settings';
type Source = {kind:'waste' | 'tableau' | 'foundation'; from:number; at:number};
type MeasuredElement={measureInWindow:(callback:(x:number,y:number,width:number,height:number)=>void)=>void};
type Rect={x:number;y:number;width:number;height:number};
type CardFlight={card:Card;run:Card[];faceUp:boolean;mode:'hint'|'finish'|'move';toFoundation:boolean;from:Rect;dx:number;dy:number};
type DragVisual={id:string;card:Card;run:Card[];x:number;y:number};
function measure(element:MeasuredElement|null|undefined):Promise<Rect|null>{
  return new Promise(resolve=>element?element.measureInWindow((x,y,width,height)=>
    resolve(width>0&&height>0?{x,y,width,height}:null)):resolve(null));
}
const tabs = [
  {id:'garden', label:'Have', icon:require('./assets/illustrations/nav-icon-0.webp')},
  {id:'cards',label:'Kabale',icon:require('./assets/illustrations/nav-icon-1.webp')},
  {id:'mini',label:'Minispil',icon:require('./assets/illustrations/nav-icon-2.webp')},
  {id:'quests',label:'Opgaver',icon:require('./assets/illustrations/nav-icon-3.webp')},
  {id:'settings',label:'Indstil',icon:require('./assets/illustrations/nav-icon-4.webp')},
] as const;
// Kinds 3 and 4 are milestone rewards (price 0); the rest are bought with Lysglimt.
// Price is the base price: each copy already in the garden adds it once more (decorationPrice).
const decorations:{name:string;price:number;image?:ImageSourcePropType;Art?:React.ComponentType<SvgProps>}[] = [
  {name:'Bænk',price:10,image:require('./assets/illustrations/bench.webp')},
  {name:'Springvand',price:10,image:require('./assets/illustrations/fountain.webp')},
  {name:'Blomster',price:10,image:require('./assets/illustrations/flower-pots.webp')},
  {name:'Skovven',price:0,image:require('./assets/illustrations/memory-animal-0.webp')},
  {name:'Vinterven',price:0,image:require('./assets/illustrations/memory-animal-1.webp')},
  {name:'Fuglehus',price:20,Art:Birdhouse},
  {name:'Lanterne',price:20,Art:Lantern},
  {name:'Vandkande',price:20,Art:WateringCan},
  {name:'Blomstervogn',price:30,Art:FlowerCart},
  {name:'Espalier',price:30,Art:Trellis},
  {name:'Kaninen',price:150,image:require('./assets/illustrations/memory-animal-2.webp')},
  {name:'Uglen',price:250,image:require('./assets/illustrations/memory-animal-3.webp')},
  {name:'Æbletræ',price:60,Art:AppleTree},
  {name:'Havedam',price:80,Art:Pond},
  {name:'Havegynge',price:100,Art:Swing},
  {name:'Vindmølle',price:120,Art:Windmill},
  {name:'Drivhus',price:180,Art:Greenhouse},
  {name:'Pavillon',price:300,Art:Gazebo},
];
const special=(kind:number):kind is 3|4=>kind===3||kind===4;
const shopBacks=[{id:'botanical',label:'Botanik'},{id:'woodland',label:'Skov'},{id:'stars',label:'Stjerner'}] as const;
const tables=[{id:'green',label:'Grøn',tint:null},{id:'blue',label:'Blå',tint:'#1b4f9a70'},{id:'burgundy',label:'Bordeaux',tint:'#8a1f3a70'},{id:'plum',label:'Blomme',tint:'#5a2a8a70'}] as const;
const TABLE_PRICE=150;
const clock=(seconds:number)=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
const gardenIllustrations={
  spring:require('./assets/illustrations/garden-spring.webp'),
  summer:require('./assets/illustrations/garden-summer.webp'),
  autumn:require('./assets/illustrations/garden-autumn.webp'),
  winter:require('./assets/illustrations/garden-winter.webp'),
};
const hiddenRoomIllustrations=[
  require('./assets/illustrations/hidden-cozy-room.webp'),
  require('./assets/illustrations/hidden-greenhouse.webp'),
  require('./assets/illustrations/hidden-bakery.webp'),
];
const solitaireTable=require('./assets/illustrations/solitaire-table.webp');
const premiumCardBack=require('./assets/illustrations/card-back-premium.webp');
const cozyAppLogo=require('./assets/icon.png');

// ponytail: fixed insets. react-native-safe-area-context breaks the Windows build (260-char path limit in the SDK's ninja); bring it back if notches or the system bar overlap.
const insets={top:28,bottom:18,left:0,right:0};

export default function App() {
  useEffect(()=>{
    const timer=setTimeout(()=>{void checkForCozyUpdate();},6500);
    return ()=>clearTimeout(timer);
  },[]);
  const [screen,setScreen] = useState<Screen>('garden');
  const [miniMenuOpen,setMiniMenuOpen]=useState(false);
  const [miniKind,setMiniKind]=useState<'memory'|'glow'|'season'|'hidden'>('memory');
  const [glowRound,setGlowRound]=useState(()=>Date.now());
  const [glowLevel,setGlowLevel]=useState(1);
  const [glowFound,setGlowFound]=useState<number[]>([]);
  const [glowTried,setGlowTried]=useState<number[]>([]);
  const [seasonRound,setSeasonRound]=useState(()=>Date.now());
  const [seasonAnswer,setSeasonAnswer]=useState<number|null>(null);
  const [seasonStreak,setSeasonStreak]=useState(0);
  const seasonPending=useRef(false);
  const [hiddenRound,setHiddenRound]=useState(()=>Date.now());
  const [hiddenFound,setHiddenFound]=useState<number[]>([]);
  const [hiddenRoom,setHiddenRoom]=useState(1);
  const [hiddenUnlockedRoom,setHiddenUnlockedRoom]=useState(1);
  const [hiddenZoom,setHiddenZoom]=useState(1);
  const [hiddenOffset,setHiddenOffset]=useState({x:0,y:0});
  const [hiddenViewport,setHiddenViewport]=useState({width:390,height:680});
  const hiddenZoomRef=useRef(1);
  const hiddenOffsetRef=useRef({x:0,y:0});
  const hiddenDragOrigin=useRef({x:0,y:0});
  const hiddenGesture=useRef({distance:0,zoom:1,x:0,y:0});
  const hiddenViewportRef=useRef({width:390,height:680});
  function clampHiddenOffset(x:number,y:number,zoom:number){
    const viewport=hiddenViewportRef.current;
    const canvasWidth=Math.max(viewport.width,viewport.height*330/470);
    const canvasHeight=canvasWidth*470/330;
    const limitX=Math.max(0,(canvasWidth*zoom-viewport.width)/2);
    const limitY=Math.max(0,(canvasHeight*zoom-viewport.height)/2)+110;
    return {x:Math.max(-limitX,Math.min(limitX,x)),y:Math.max(-limitY,Math.min(limitY,y))};
  }
  function touchDistance(touches:ReadonlyArray<{pageX:number;pageY:number}>){
    const dx=touches[0].pageX-touches[1].pageX;
    const dy=touches[0].pageY-touches[1].pageY;
    return Math.hypot(dx,dy);
  }
  const hiddenPan=useRef(PanResponder.create({
    onStartShouldSetPanResponder:event=>event.nativeEvent.touches.length>=2,
    onMoveShouldSetPanResponder:(event,gesture)=>event.nativeEvent.touches.length>=2||Math.abs(gesture.dx)>5||Math.abs(gesture.dy)>5,
    onPanResponderGrant:event=>{
      hiddenDragOrigin.current=hiddenOffsetRef.current;
      const touches=event.nativeEvent.touches;
      if(touches.length>=2)hiddenGesture.current={distance:touchDistance(touches),zoom:hiddenZoomRef.current,x:hiddenOffsetRef.current.x,y:hiddenOffsetRef.current.y};
      else hiddenGesture.current.distance=0;
    },
    onPanResponderMove:(event,gesture)=>{
      const touches=event.nativeEvent.touches;
      if(touches.length>=2){
        if(!hiddenGesture.current.distance){hiddenGesture.current={distance:touchDistance(touches),zoom:hiddenZoomRef.current,x:hiddenOffsetRef.current.x,y:hiddenOffsetRef.current.y};return;}
        const zoom=Math.max(1,Math.min(4,hiddenGesture.current.zoom*touchDistance(touches)/Math.max(1,hiddenGesture.current.distance)));
        hiddenZoomRef.current=zoom;setHiddenZoom(zoom);
        const next=clampHiddenOffset(hiddenGesture.current.x,hiddenGesture.current.y,zoom);
        hiddenOffsetRef.current=next;setHiddenOffset(next);
        return;
      }
      if(hiddenGesture.current.distance){hiddenGesture.current.distance=0;hiddenDragOrigin.current=hiddenOffsetRef.current;return;}
      const next=clampHiddenOffset(hiddenDragOrigin.current.x+gesture.dx,hiddenDragOrigin.current.y+gesture.dy,hiddenZoomRef.current);
      hiddenOffsetRef.current=next;setHiddenOffset(next);
    },
    onPanResponderRelease:()=>{hiddenGesture.current.distance=0;},
    onPanResponderTerminate:()=>{hiddenGesture.current.distance=0;},
  })).current;
  function changeHiddenZoom(next:number){
    const zoom=Math.max(1,Math.min(4,next));hiddenZoomRef.current=zoom;setHiddenZoom(zoom);
    const offset=clampHiddenOffset(hiddenOffsetRef.current.x,hiddenOffsetRef.current.y,zoom);
    hiddenOffsetRef.current=offset;setHiddenOffset(offset);
  }
  const [game,setGame] = useState(() => newGame(20261113,3));
  const [ledger,setLedger] = useState<Ledger>(()=>emptyLedger());
  // FreeCell keeps its own deal; `active` says which solitaire is on the table.
  const [freecell,setFreecell]=useState(()=>freeCell.newFreeCell(20261113));
  const [freecellActive,setFreecellActive]=useState(false);
  const [freecellLoaded,setFreecellLoaded]=useState(false);
  const [freecellBlocked,setFreecellBlocked]=useState(false);
  const [freecellHint,setFreecellHint]=useState<FreeCellMove|null>(null);
  // The game on the table, whichever kind: clock, stats, score and the victory overlay follow it.
  // The ten other solitaires share one save; `active` names the one on the table, which then wins over FreeCell.
  const [patience,setPatience]=useState<PatienceSave>({active:null,games:{}});
  const [patienceLoaded,setPatienceLoaded]=useState(false);
  const [patienceBlocked,setPatienceBlocked]=useState(false);
  const [patienceHint,setPatienceHint]=useState<PMove|null>(null);
  const pat=patience.active?patience.games[patience.active]??null:null;
  const tablesLoaded=freecellLoaded&&patienceLoaded;
  const klondikeOff=freecellActive||pat!==null;
  const play=pat?{seed:pat.seed,moves:pat.moves,won:patienceWon(pat)}:freecellActive?{seed:freecell.seed,moves:freecell.moves,won:freeCell.isWon(freecell)}:{seed:game.seed,moves:game.moves,won:isWon(game)};
  useEffect(()=>{
    const reached=ledger.entries.some(entry=>entry.type==='earn'&&entry.reason==='Blomsterdrivhuset: fem ting fundet')?3:
      ledger.entries.some(entry=>entry.type==='earn'&&entry.reason==='Patchworkstuen: fem ting fundet')?2:1;
    setHiddenUnlockedRoom(previous=>Math.max(previous,reached));
  },[ledger]);
  const [questEvents,setQuestEvents]=useState<QuestEvent[]>([]);
  const [questEventsLoaded,setQuestEventsLoaded]=useState(false);
  const [questEventsBlocked,setQuestEventsBlocked]=useState(false);
  const [questCategory,setQuestCategory]=useState<'daily'|'weekly'|'milestone'|'stats'>('daily');
  const [stats,setStats]=useState<Stats>(emptyStats);
  const [statsLoaded,setStatsLoaded]=useState(false);
  const [statsBlocked,setStatsBlocked]=useState(false);
  const seconds=useRef(0);
  const [,setClockTick]=useState(0);
  const [stuckSeen,setStuckSeen]=useState('');
  const [dailyCelebration,setDailyCelebration]=useState(false);
  const celebrationScale=useRef(new Animated.Value(0.3)).current;
  const [loaded,setLoaded] = useState(false);
  const [saveBlocked,setSaveBlocked] = useState(false);
  const [gardenLoaded,setGardenLoaded] = useState(false);
  const [gardenSaveBlocked,setGardenSaveBlocked] = useState(false);
  const [memory,setMemory] = useState(()=>newMemoryGame(20261113));
  const [memoryLoaded,setMemoryLoaded] = useState(false);
  const [memorySaveBlocked,setMemorySaveBlocked] = useState(false);
  const [settings,setSettings] = useState<CozySettings>(defaultSettings);
  const season=settings.season;
  const [settingsLoaded,setSettingsLoaded] = useState(false);
  const [settingsSaveBlocked,setSettingsSaveBlocked] = useState(false);
  const [chosen,setChosen] = useState<Source | null>(null);
  const [expandedColumn,setExpandedColumn] = useState<number|null>(null);
  useEffect(()=>setExpandedColumn(null),[game]);
  const [draggingCard,setDraggingCard] = useState<string|null>(null);
  const [dragVisual,setDragVisual]=useState<DragVisual|null>(null);
  const dragXY=useRef(new Animated.ValueXY()).current;
  const dragDelta=useRef({x:0,y:0});
  const dragToken=useRef(0);
  const tableauTargets=useRef<Array<MeasuredElement|null>>([]);
  const foundationTargets=useRef<Array<MeasuredElement|null>>([]);
  const cardViews=useRef<Record<string,MeasuredElement|null>>({});
  const stockView=useRef<MeasuredElement|null>(null);
  const wasteView=useRef<MeasuredElement|null>(null);
  const effectSurface=useRef<MeasuredElement|null>(null);
  const [flight,setFlight]=useState<CardFlight|null>(null);
  const [autoRunning,setAutoRunning]=useState(false);
  const skipFinish=useRef(false);
  const flightProgress=useRef(new Animated.Value(0)).current;
  const ringPulse=useRef(new Animated.Value(0)).current;
  const victoryProgress=useRef(new Animated.Value(0)).current;
  const effectToken=useRef(0);
  const hintPulseAnimation=useRef<Animated.CompositeAnimation|null>(null);
  const hintGhostAnimation=useRef<Animated.CompositeAnimation|null>(null);
  useEffect(()=>()=>{
    effectToken.current++;
    hintPulseAnimation.current?.stop();hintGhostAnimation.current?.stop();
    flightProgress.stopAnimation();ringPulse.stopAnimation();
  },[flightProgress,ringPulse]);
  const [message,setMessage] = useState('');
  const [invalidFeedback,setInvalidFeedback]=useState(0);
  const invalidMotion=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if(!invalidFeedback)return;
    invalidMotion.stopAnimation();invalidMotion.setValue(0);
    Animated.timing(invalidMotion,{toValue:1,duration:420,useNativeDriver:true}).start();
  },[invalidFeedback,invalidMotion]);
  useEffect(()=>{
    if(!message)return;
    const timer=setTimeout(()=>setMessage(''),6000);
    return ()=>clearTimeout(timer);
  },[message]);
  useEffect(()=>{
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(autoRunning)return true;
      if(screen==='mini'&&miniKind==='hidden'){setMiniKind('memory');return true;}
      if(screen!=='garden'){setScreen('garden');return true;}
      return false;
    });
    return ()=>subscription.remove();
  },[screen,miniKind,autoRunning]);
  function rejectMove(reason:string){feedback('error');setMessage(reason);setInvalidFeedback(count=>count+1);}
  const [zoom,setZoom] = useState(1);
  const [measuredGardenHeight,setMeasuredGardenHeight] = useState(0);
  const [offset,setOffset] = useState({x:0,y:0});
  const [placed,setPlaced] = useState<DecorationPlacement[]>([]);
  const [gardenTool,setGardenTool] = useState<number|null>(null);
  const [gardenToolsOpen,setGardenToolsOpen]=useState(false);
  const [gardenChapter,setGardenChapter]=useState<ChapterId>(0);
  const [movingDecoration,setMovingDecoration] = useState<string|null>(null);
  const panOrigin = useRef({x:0,y:0});
  const gardenViewportRef=useRef({width:1,height:1,zoom:1});
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_,g)=>Math.abs(g.dx)>8 || Math.abs(g.dy)>8,
    onPanResponderGrant:()=>{panOrigin.current=offsetRef.current;},
    onPanResponderMove:(_,g)=>{
      const viewport=gardenViewportRef.current;
      setOffset(clampGardenOffset({x:panOrigin.current.x+g.dx,y:panOrigin.current.y+g.dy},viewport.zoom,viewport.width,viewport.height));
    },
  })).current;
  const offsetRef = useRef(offset);
  offsetRef.current=offset;
  const {width,height} = useWindowDimensions();
  const {landscape,gardenWidth,boardWidth,cardWidth,cardHeight,tableauHeight}=cozyLayout(width-insets.left-insets.right,height,settings.cardSize);
  // FreeCell has eight columns, and its top row adds two framed zones: 40 px of padding, borders and gaps.
  const freecellCardWidth=Math.min(cardWidth,(boardWidth-12-40)/8);
  const navBottom=Math.max(insets.bottom,8);
  const hiddenSceneWidth=Math.max(hiddenViewport.width,hiddenViewport.height*330/470);
  const hiddenSceneHeight=hiddenSceneWidth*470/330;
  // Six full-size bottom cards plus the action buttons fit side-by-side on wider phones.
  const wideLandscapeDock=landscape&&width>=840;
  const animationFactor={calm:1.5,normal:1,fast:0.6}[settings.animationSpeed];
  const won=play.won;
  // Undos and hints asked for cost points; reset with each new deal. ponytail: not saved, so a restart forgives them.
  const [assistState,setAssistState]=useState({seed:play.seed,undos:0,hints:0});
  const assists=assistState.seed===play.seed?assistState:{seed:play.seed,undos:0,hints:0};
  const setAssists=setAssistState;
  const points=pat?scorePatience(pat,assists.undos,assists.hints):freecellActive?freeCell.score(freecell,assists.undos,assists.hints):score(game,assists.undos,assists.hints);
  const today=String(dailySeedBase()/1000);
  // The garden grows with what stands in it: base prices summed, milestone gifts count 20.
  const gardenValue=placed.reduce((sum,item)=>sum+(decorations[item.kind].price||20),0);
  const garden=gardenLevel(gardenValue);
  const tableTint=tables.find(t=>t.id===settings.table)?.tint;
  const daily=!klondikeOff&&dailyKey(game.seed)!==null;
  const dayLabel=daily&&dailyKey(game.seed)!==today?` · ${Number(dailyKey(game.seed)!.slice(6))}/${Number(dailyKey(game.seed)!.slice(4,6))}`:'';
  const winAmount=useMemo(()=>!won?0:pat?winReward(solvePatience(pat.variant,pat.seed)===52):freecellActive?winReward(false):winReward(dealIsEasy(game.seed,game.drawCount,game.maxPasses))+(dailyKey(game.seed)===today?dailyStreakBonus(dailyStreak(stats.dailyWins,today)):0),[won,pat?.variant,freecellActive,game.seed,game.drawCount,game.maxPasses,today]);
  const stuckKey=`${game.seed}-${game.moves}`;
  const stuck=useMemo(()=>game.moves>0&&!isWon(game)&&isStuck(game),[game]);
  // Draw-three shows the two cards under the playable one.
  const fanStep=Math.round(cardWidth*0.22);
  const wasteFan=game.drawCount===3?Math.min(2,Math.max(0,game.waste.length-1)):0;
  const claimable=quests(ledger,placed.length,questEvents).filter(q=>q.complete&&!q.claimed).length;
  useEffect(()=>{
    victoryProgress.stopAnimation();
    if(!loaded||!won){victoryProgress.setValue(0);return;}
    victoryProgress.setValue(0);
    Animated.spring(victoryProgress,{toValue:1,friction:5,tension:32/animationFactor,useNativeDriver:true}).start();
  },[loaded,won,play.seed,victoryProgress,animationFactor]);
  const gardenHeight=measuredGardenHeight || Math.max(200,height-124);
  gardenViewportRef.current={width:gardenWidth,height:gardenHeight,zoom};
  useEffect(()=>setOffset(current=>clampGardenOffset(current,zoom,gardenWidth,gardenHeight)),[zoom,gardenWidth,gardenHeight]);
  const month=new Date().getMonth();
  const actualSeason=season==='auto'?(month===11||month<2?'winter':month<5?'spring':month<8?'summer':'autumn'):season;
  const gardenScene=([actualSeason,'spring','winter','autumn','summer'] as const)[gardenChapter];

  function placeInGarden(x:number,y:number){
    // SVG art and touch surface share the same scaled coordinate system.
    const nx=Math.max(0.04,Math.min(0.94,x/gardenWidth));
    const ny=Math.max(0.08,Math.min(0.91,y/gardenHeight));
    if(movingDecoration){
      setPlaced(items=>items.map(item=>item.id===movingDecoration?{...item,x:nx,y:ny}:item));
      setMovingDecoration(null);
      setMessage('Dekoration flyttet og gemt');
    }else if(gardenTool!==null){
      if(placed.length>=64){setMessage('Haven er fuld');return;}
      const price=decorationPrice(decorations[gardenTool].price,placed.filter(item=>item.kind===gardenTool).length);
      if(special(gardenTool)){
        if(!specialDecorationUnlocked(ledger,gardenTool)){setMessage('Hent først milepælsbelønningen under Opgaver');return;}
        if(placed.some(item=>item.kind===gardenTool)){setMessage('Denne særlige dekoration er allerede placeret');return;}
      }
      const id=`decor-${Date.now()}-${placed.length}`;
      try{
        if(price)setLedger(record(ledger,{id:`garden-purchase-${id}`,type:'spend',amount:price,reason:'Havedekoration'}));
        setPlaced([...placed,{id,kind:gardenTool as DecorationPlacement['kind'],x:nx,y:ny,chapter:gardenChapter}]);
        if(price)feedback('coin');
        setMessage(price?`Dekoration placeret for ${price} Lysglimt`:'Særlig dekoration placeret ✨');
      }catch{setMessage(`Du skal bruge ${price} Lysglimt for at placere denne dekoration`);}
      setGardenTool(null);
    }
  }
  function openChapter(id:ChapterId,title:string,price:number){
    if(balance(ledger)<price){setMessage(`${title} åbnes for ${price} Lysglimt · du har ${balance(ledger)}`);return;}
    const buy=()=>{setLedger(previous=>record(previous,{id:`garden-chapter-${id}`,type:'spend',amount:price,reason:`Åbnede ${title}`}));
      feedback('coin');setGardenChapter(id);setGardenTool(null);setMovingDecoration(null);setZoom(1);setOffset({x:0,y:0});setMessage(`${title} er åbnet ✨`);};
    if(Platform.OS==='web')buy();else Alert.alert(`Åbn ${title}?`,`Prisen er ${price} Lysglimt.`,[{text:'Fortryd',style:'cancel'},{text:'Åbn',onPress:buy}]);
  }
  function removeDecoration(id:string){
    const item=placed.find(d=>d.id===id);if(!item)return;
    setPlaced(items=>items.filter(d=>d.id!==id));setMovingDecoration(null);
    const bought=ledger.entries.find(entry=>entry.id===`garden-purchase-${id}`);
    if(bought){
      setLedger(previous=>record(previous,{id:`garden-refund-${id}`,type:'earn',amount:bought.amount,reason:'Havedekoration fjernet'}));
      setMessage(`Dekoration fjernet · ${bought.amount} Lysglimt retur`);
    }else setMessage('Dekoration fjernet');
  }
  function dragGardenDecoration(id:string,dx:number,dy:number){
    if(Math.abs(dx)<6&&Math.abs(dy)<6)return;
    setPlaced(items=>items.map(item=>item.id===id?moveGardenDecoration(item,dx,dy,zoom,gardenWidth,gardenHeight):item));
    setMovingDecoration(null);setGardenTool(null);
    setMessage('Dekoration flyttet og gemt');
  }

  function unreadable(file:string,block:(blocked:boolean)=>void){
    if(quarantine(file))setMessage('En gemt fil kunne ikke læses. Den er lagt til side, og den del starter forfra.');
    else{block(true);setMessage('En gemt fil kunne ikke læses, og nye ændringer kan ikke gemmes.');}
  }
  useEffect(()=>{
    let mounted=true;
    loadGame(nativeSaveStore).then(saved=>{
      if (!mounted) return;
      if(saved){setGame(saved.solitaire);setLedger(saved.rewards);}
    }).catch(()=>{if(mounted){unreadable('cozy-v3-save.json',setSaveBlocked);}})
      .finally(()=>{if(mounted)setLoaded(true);});
    return ()=>{mounted=false;};
  },[]);

  useEffect(()=>{
    if(!loaded||saveBlocked)return;
    saveGame(nativeSaveStore,game,ledger).catch(()=>setMessage('Kunne ikke gemme spillet på enheden.'));
  },[game,ledger,loaded,saveBlocked]);
  useEffect(()=>{
    let mounted=true;
    readFreeCell().then(saved=>{if(mounted&&saved){setFreecell(saved.game);setFreecellActive(saved.active);}})
      .catch(()=>{if(mounted){unreadable('cozy-v3-freecell.json',setFreecellBlocked);}})
      .finally(()=>{if(mounted)setFreecellLoaded(true);});
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>{
    if(freecellLoaded&&!freecellBlocked)writeFreeCell({active:freecellActive,game:freecell}).catch(()=>setMessage('FreeCell kunne ikke gemmes.'));
  },[freecell,freecellActive,freecellLoaded,freecellBlocked]);
  useEffect(()=>{
    let mounted=true;
    readPatience().then(saved=>{if(mounted&&saved)setPatience(saved);})
      .catch(()=>{if(mounted){unreadable('cozy-v3-patience.json',setPatienceBlocked);}})
      .finally(()=>{if(mounted)setPatienceLoaded(true);});
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>{
    if(patienceLoaded&&!patienceBlocked)writePatience(patience).catch(()=>setMessage('Kabalen kunne ikke gemmes.'));
  },[patience,patienceLoaded,patienceBlocked]);
  useEffect(()=>{
    let mounted=true;
    readQuestEvents().then(events=>{if(mounted)setQuestEvents(pruneQuestEvents(events));})
      .catch(()=>{if(mounted){unreadable('cozy-v3-quest-events.json',setQuestEventsBlocked);}})
      .finally(()=>{if(mounted)setQuestEventsLoaded(true);});
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>{
    if(questEventsLoaded&&!questEventsBlocked)writeQuestEvents(questEvents).catch(()=>setMessage('Opgavefremskridt kunne ikke gemmes.'));
  },[questEvents,questEventsLoaded,questEventsBlocked]);
  function trackQuest(kind:QuestEventKind,id:string){
    setQuestEvents(previous=>recordQuestEvent(previous,{kind,id,at:new Date().toISOString()}));
  }

  useEffect(()=>{
    let mounted=true;
    readGarden().then(items=>{if(mounted)setPlaced(items);})
      .catch(()=>{if(mounted){unreadable('cozy-v3-garden.json',setGardenSaveBlocked);}})
      .finally(()=>{if(mounted)setGardenLoaded(true);});
    return ()=>{mounted=false;};
  },[]);

  useEffect(()=>{
    if(gardenLoaded&&!gardenSaveBlocked)writeGarden(placed).catch(()=>setMessage('Havens ændringer kunne ikke gemmes.'));
  },[placed,gardenLoaded,gardenSaveBlocked]);

  useEffect(()=>{
    let mounted=true;
    readMemory().then(game=>{if(mounted&&game)setMemory(game);})
      .catch(()=>{if(mounted){unreadable('cozy-v3-memory.json',setMemorySaveBlocked);}})
      .finally(()=>{if(mounted)setMemoryLoaded(true);});
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>{
    if(memoryLoaded&&!memorySaveBlocked)writeMemory(memory).catch(()=>setMessage('Vendespillet kunne ikke gemmes.'));
  },[memory,memoryLoaded,memorySaveBlocked]);
  useEffect(()=>{
    let mounted=true;
    readSettings().then(value=>{if(mounted)setSettings(value);})
      .catch(()=>{if(mounted){unreadable('cozy-v3-settings.json',setSettingsSaveBlocked);}})
      .finally(()=>{if(mounted)setSettingsLoaded(true);});
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>configureFeedback({sound:settings.sound,haptics:settings.haptics}),[settings.sound,settings.haptics]);
  useEffect(()=>{
    let mounted=true;
    readStats().then(value=>{if(mounted&&value)setStats(value);})
      .catch(()=>{if(mounted){unreadable('cozy-v3-stats.json',setStatsBlocked);}})
      .finally(()=>{if(mounted)setStatsLoaded(true);});
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>{
    if(statsLoaded&&!statsBlocked)writeStats(stats).catch(()=>setMessage('Statistik kunne ikke gemmes.'));
  },[stats,statsLoaded,statsBlocked]);
  // The clock lives in a ref and is saved with each move, so a tick never writes a file.
  useEffect(()=>{
    if(loaded&&tablesLoaded&&statsLoaded)seconds.current=play.moves>0&&stats.clockSeed===play.seed?stats.seconds:0;
  },[play.seed,loaded,tablesLoaded,statsLoaded]);
  useEffect(()=>{
    if(!loaded||!tablesLoaded||!statsLoaded||play.moves===0||play.won)return;
    setStats(current=>({...gameStarted(current,play.seed),seconds:seconds.current,clockSeed:play.seed}));
  },[play.moves,play.seed,loaded,tablesLoaded,statsLoaded]);
  const clockRunning=screen==='cards'&&play.moves>0&&!play.won;
  useEffect(()=>{
    if(!clockRunning)return;
    const timer=setInterval(()=>{seconds.current++;if(settings.showClock)setClockTick(tick=>tick+1);},1000);
    return ()=>clearInterval(timer);
  },[clockRunning,settings.showClock]);
  // Background loop: only while the app is in front.
  useEffect(()=>{
    if(!settingsLoaded)return;
    setAmbient(settings.music&&AppState.currentState==='active');
    const subscription=AppState.addEventListener('change',state=>setAmbient(settings.music&&state==='active'));
    return ()=>subscription.remove();
  },[settings.music,settingsLoaded]);
  // Each achievement pays out once; the ledger id makes a repeat harmless.
  useEffect(()=>{
    if(!loaded||!statsLoaded)return;
    const earned=achievements.filter(a=>a.done(stats)&&!ledger.entries.some(entry=>entry.id===`achievement-${a.id}`));
    if(!earned.length)return;
    setLedger(previous=>earned.reduce((next,a)=>record(next,{id:`achievement-${a.id}`,type:'earn',amount:a.reward,reason:`Præstation: ${a.title}`}),previous));
    setMessage(`🏆 ${earned.map(a=>a.title).join(', ')} · +${earned.reduce((sum,a)=>sum+a.reward,0)} Lysglimt`);
  },[stats,ledger,loaded,statsLoaded]);
  useEffect(()=>{
    if(settingsLoaded&&!settingsSaveBlocked)writeSettings(settings).catch(()=>setMessage('Indstillinger kunne ikke gemmes.'));
  },[settings,settingsLoaded,settingsSaveBlocked]);
  useEffect(()=>{
    if(!memoryLoaded||memory.revealed.length!==2||memory.tiles[memory.revealed[0]]===memory.tiles[memory.revealed[1]])return;
    const timer=setTimeout(()=>setMemory(current=>hideMismatch(current)),800);
    return ()=>clearTimeout(timer);
  },[memory,memoryLoaded]);
  useEffect(()=>{
    if(!loaded||!memoryLoaded||!memoryWon(memory))return;
    setLedger(previous=>record(previous,{id:`memory-win-${memory.round}`,type:'earn',amount:5,reason:'Skovens vendespil'}));
    if(questEventsLoaded)trackQuest('mini-win',`memory-win-${memory.round}`);
  },[memory,loaded,memoryLoaded,questEventsLoaded]);

  function flipMemory(index:number){
    if(memory.revealed.length===2&&memory.tiles[memory.revealed[0]]!==memory.tiles[memory.revealed[1]])return;
    setMemory(current=>revealMemory(current,index));
  }
  function claimQuest(id:string,reward:number){
    const current=quests(ledger,placed.length,questEvents).find(q=>q.id===id);
    if(!current?.complete||current.claimed||current.reward!==reward)return;
    try{setLedger(previous=>record(previous,{id:`quest-${id}`,type:'earn',amount:reward,reason:'Opgave fuldført'}));feedback('coin');
      if(id.endsWith('-bonus')){
        celebrationScale.setValue(0.3);setDailyCelebration(true);
        Animated.sequence([Animated.spring(celebrationScale,{toValue:1.15,friction:4,useNativeDriver:true}),
          Animated.timing(celebrationScale,{toValue:1,duration:300,useNativeDriver:true})]).start();
        setTimeout(()=>setDailyCelebration(false),2300);
      }
    }
    catch{setMessage('Belønningen kunne ikke indløses');}
  }

  useEffect(()=>{
    if(!loaded||!tablesLoaded||klondikeOff||!isWon(game))return;
    const mode=solitaireModes[activeModeIndex(game.drawCount,game.maxPasses)];
    // recordOnce: a replayed deal paid under older reward sizes keeps its first entry instead of conflicting.
    setLedger(previous=>{
      let next=recordOnce(previous,{id:`solitaire-win-${mode.id}-${game.seed}`,type:'earn',amount:winReward(dealIsEasy(game.seed,game.drawCount,game.maxPasses)),reason:`${mode.title} gennemført`});
      if(dailyKey(game.seed)===today)next=recordOnce(next,{id:`daily-streak-${today}`,type:'earn',amount:dailyStreakBonus(dailyStreak(stats.dailyWins,today)),reason:'Dagens kabale'});
      return next;
    });
    if(questEventsLoaded){trackQuest('solitaire-win',`solitaire-win-${mode.id}-${game.seed}`);
      if(game.drawCount===3)trackQuest('three-win',`three-win-${game.seed}`);}
    if(statsLoaded&&stats.wonSeed!==game.seed){feedback('win');setStats(current=>gameWon(current,game.seed,game.moves,seconds.current,points));}
  },[game,loaded,tablesLoaded,klondikeOff,questEventsLoaded,statsLoaded]);
  useEffect(()=>{
    if(!tablesLoaded||pat||!freecellActive||!freeCell.isWon(freecell))return;
    const id=`solitaire-win-freecell-${freecell.seed}`;
    setLedger(previous=>recordOnce(previous,{id,type:'earn',amount:winReward(false),reason:'FreeCell gennemført'}));
    if(questEventsLoaded)trackQuest('solitaire-win',id);
    if(statsLoaded&&stats.wonSeed!==freecell.seed){feedback('win');setStats(current=>gameWon(current,freecell.seed,freecell.moves,seconds.current,points));}
  },[freecell,tablesLoaded,pat,freecellActive,questEventsLoaded,statsLoaded]);
  useEffect(()=>{
    if(!tablesLoaded||!pat||!patienceWon(pat))return;
    const id=`solitaire-win-${pat.variant}-${pat.seed}`;
    setLedger(previous=>recordOnce(previous,{id,type:'earn',amount:winReward(solvePatience(pat.variant,pat.seed)===52),reason:`${variants[pat.variant].title} gennemført`}));
    if(questEventsLoaded)trackQuest('solitaire-win',id);
    if(statsLoaded&&stats.wonSeed!==pat.seed){feedback('win');setStats(current=>gameWon(current,pat.seed,pat.moves,seconds.current,points));}
  },[pat,tablesLoaded,questEventsLoaded,statsLoaded]);
  function startPatience(variant:VariantId){
    stopVisualCue();seconds.current=0;setPatienceHint(null);setMessage('');setFreecellActive(false);
    const next=newPatience(variant,patienceSeed(variant,Date.now(),settings.difficulty));
    setPatience(current=>({active:variant,games:{...current.games,[variant]:next}}));
  }
  /** Back to a saved deal of this kind if there is one, else a new deal. */
  function openPatience(variant:VariantId){
    const saved=patience.games[variant];
    if(!saved||patienceWon(saved))return startPatience(variant);
    stopVisualCue();setPatienceHint(null);setMessage('');setFreecellActive(false);
    setPatience(current=>({...current,active:variant}));
  }
  function setPat(next:NonNullable<typeof pat>){setPatience(current=>({...current,games:{...current.games,[next.variant]:next}}));}
  function playPatience(move:PMove){
    if(!pat)return;
    setPatienceHint(null);feedback('card');trackQuest('move',`move-${pat.seed}-${pat.moves+1}`);
    const after=playPatienceMove(pat,move);
    setPat(after);
    if(stuckPatience(after))setMessage('Ingen nye træk. Fortryd eller start et nyt spil.');
  }
  function patienceHintNow(){
    if(!pat)return;
    const next=hintPatience(pat);
    if(!next){setMessage('Ingen nye træk');return;}
    setAssists({...assists,hints:assists.hints+1});setPatienceHint(next);
    setMessage(next.from===next.to?'Vend et kort fra bunken':'Prøv de markerede kort');
  }
  function startFreeCell(){
    stopVisualCue();seconds.current=0;setFreecellHint(null);setMessage('');
    // ponytail: plain random deal; nearly every FreeCell deal can be won, so difficulty is not applied here.
    setFreecell(freeCell.newFreeCell(Date.now()));setFreecellActive(true);setPatience(current=>({...current,active:null}));
  }
  function playFreeCell(next:FreeCellMove){
    setFreecellHint(null);feedback('card');trackQuest('move',`move-${freecell.seed}-${freecell.moves+1}`);
    const after=freeCell.applyMove(freecell,next,settings.autoMove);
    setFreecell(after);
    if(freeCell.isStuck(after))setMessage('Ingen træk tilbage. Fortryd eller start et nyt spil.');
  }
  function freecellHintNow(){
    const next=freeCell.hint(freecell);
    if(!next){setMessage('Ingen lovlige træk');return;}
    setAssists({...assists,hints:assists.hints+1});setFreecellHint(next);
    setMessage(next.to.kind==='foundation'?'Læg kortet på en grundbunke':next.to.kind==='cell'?'Læg kortet i en fri celle':`Flyt ${next.count>1?`${next.count} kort`:'kortet'} til kolonne ${next.to.index+1}`);
  }
  function newGameOnTable(){
    if(pat)startPatience(pat.variant);else if(freecellActive)startFreeCell();else startSolitaire(activeModeIndex(game.drawCount,game.maxPasses),true);
  }
  function startSolitaire(index:number,applyPreference=false,daily:Date|false=false){
    if(!modeUnlocked(ledger,index)){setMessage('Gennemfør fem kabaler for at låse Udfordring op');return;}
    stopVisualCue();const effectiveIndex=applyPreference&&index<2?(settings.drawPreference===3?1:0):index;
    const mode=solitaireModes[effectiveIndex];
    const drawCount=index===2?settings.drawPreference:mode.drawCount;
    // A day's deal is normal difficulty and the same for everyone all day; other deals follow the setting.
    const seed=daily?dealSeed(dailySeedBase(daily),'normal',drawCount,mode.maxPasses):dealSeed(Date.now(),settings.difficulty,drawCount,mode.maxPasses);
    seconds.current=0; // a restarted daily deal keeps its seed, so the seed effect would not reset the clock
    setGame(newGame(seed,drawCount,mode.maxPasses));setChosen(null);setMessage('');setFreecellActive(false);setPatience(current=>({...current,active:null}));
  }
  function confirmNewGame(start:()=>void){
    if(play.moves===0||play.won){start();return;}
    Alert.alert('Nyt spil?','Det igangværende spil går tabt.',[{text:'Fortsæt spillet',style:'cancel'},{text:'Nyt spil',onPress:start}]);
  }
  function collectGlow(index:number){
    if(glowTried.includes(index))return;
    setGlowTried(previous=>[...previous,index]);
    if(!glowTargets(glowRound,glowLevel).includes(index))return;
    const found=[...glowFound,index];setGlowFound(found);
    if(found.length===5){feedback('coin');setLedger(previous=>record(previous,{id:`mini-glow-${glowRound}`,type:'earn',amount:5,reason:'Lysglimtjagt fuldført'}));trackQuest('mini-win',`mini-glow-${glowRound}`);}
  }
  function answerSeason(index:number){
    if(seasonPending.current||seasonAnswer!==null)return;
    seasonPending.current=true;
    setSeasonAnswer(index);
    let completed=false;
    if(index===seasonQuestion(seasonRound).correct){
      const next=seasonStreak+1;
      setSeasonStreak(next);
      if(next===3){completed=true;setLedger(previous=>record(previous,{id:`mini-season-${seasonRound}`,type:'earn',amount:5,reason:'Tre korrekte årstidssvar'}));trackQuest('mini-win',`mini-season-${seasonRound}`);}
    }else setSeasonStreak(0);
    setTimeout(()=>{
      setSeasonRound(previous=>previous+1);
      setSeasonAnswer(null);
      if(completed)setSeasonStreak(0);
      seasonPending.current=false;
    },1800);
  }
  function findHiddenObject(index:number){
    const targets=hiddenTargetIds(hiddenRound,hiddenRoom);
    if(!targets.includes(index)||hiddenFound.includes(index))return;
    const next=[...hiddenFound,index];setHiddenFound(next);
    if(next.length===5){
      setLedger(previous=>record(previous,{id:`mini-hidden-${hiddenRound}`,type:'earn',amount:5,reason:`${hiddenRoomTitle(hiddenRoom)}: fem ting fundet`}));
      trackQuest('mini-win',`mini-hidden-${hiddenRound}`);
      setHiddenUnlockedRoom(previous=>Math.max(previous,Math.min(hiddenRoomCount,hiddenRoom+1)));
    }
  }

  function move(to:'tableau' | 'foundation',index:number) {
    if(chosen)executeMove(chosen,to,index);
  }
  function stopVisualCue(){
    effectToken.current++;
    hintPulseAnimation.current?.stop();hintGhostAnimation.current?.stop();
    flightProgress.stopAnimation();ringPulse.stopAnimation();setFlight(null);
  }
  async function locateFlight(state:State,action:Move,mode:'hint'|'finish'|'move'):Promise<boolean>{
    const visual=cardForVisualMove(state,action);
    if(!visual)return false;
    const source=action.kind==='draw'?stockView.current:action.kind==='recycle'||action.kind==='waste'?wasteView.current:cardViews.current[visual.id];
    const destination=action.kind==='draw'?wasteView.current:action.kind==='recycle'?stockView.current:
      action.kind==='foundation'?tableauTargets.current[action.to]:
      action.to==='foundation'?foundationTargets.current[action.index]:tableauTargets.current[action.index];
    const [start,end,base]=await Promise.all([measure(source),measure(destination),measure(effectSurface.current)]);
    if(!start||!end||!base)return false;
    setFlight({card:visual,run:action.kind==='tableau'?state.tableau[action.from].slice(action.at):[visual],faceUp:visual.up&&action.kind!=='recycle',mode,
      toFoundation:(action.kind==='waste'||action.kind==='tableau')&&action.to==='foundation',
      from:{...start,x:start.x-base.x,y:start.y-base.y},
      dx:end.x-start.x,dy:end.y+tableauLandingOffset(state,action)-start.y});
    return true;
  }
  async function playFinish(){
    if(!canAutoFinish(game)||autoRunning)return;
    stopVisualCue();setAutoRunning(true);setChosen(null);skipFinish.current=false;setMessage('Tryk på bordet for at springe animationen over');
    let current=game;
    try{
      for(let step=0;step<52;step++){
        const action=legalMoves(current).find(candidate=>(candidate.kind==='waste'||candidate.kind==='tableau')&&candidate.to==='foundation');
        if(!action)break;
        const located=!skipFinish.current&&await locateFlight(current,action,'finish');
        if(located){
          flightProgress.setValue(0);
          await new Promise<void>(resolve=>setTimeout(resolve,35));
          await new Promise<void>(resolve=>Animated.timing(flightProgress,{toValue:1,duration:Math.round(Math.max(150,360-step*8)*animationFactor),easing:Easing.inOut(Easing.cubic),useNativeDriver:true}).start(()=>resolve()));
        }
        current=applyMove(current,action);
        if(!skipFinish.current)feedback('foundation');
        trackQuest('move',`move-${current.seed}-${current.moves}`);
        setGame(current);setFlight(null);
        if(!skipFinish.current)await new Promise<void>(resolve=>setTimeout(resolve,40));
      }
      setMessage(isWon(current)?'✨ Fantastisk! Kabalen er fuldført! ✨':'Automatisk tømning er afsluttet');
    }finally{setAutoRunning(false);setFlight(null);}
  }
  async function animateLegalMove(action:Move,instant=false){
    if(autoRunning)return;
    stopVisualCue();setChosen(null);setAutoRunning(true);
    try{
      const located=!instant&&await locateFlight(game,action,'move');
      if(located){
        const toFoundation=(action.kind==='waste'||action.kind==='tableau')&&action.to==='foundation';
        flightProgress.setValue(0);
        await new Promise<void>(resolve=>setTimeout(resolve,20));
        await new Promise<void>(resolve=>Animated.timing(flightProgress,{toValue:1,duration:Math.round((toFoundation?560:400)*animationFactor),easing:Easing.out(Easing.cubic),useNativeDriver:true}).start(()=>resolve()));
      }
      trackQuest('move',`move-${game.seed}-${game.moves+1}`);
      setGame(current=>applyMove(current,action));setMessage('');
      feedback((action.kind==='waste'||action.kind==='tableau')&&action.to==='foundation'?'foundation':'card');
    }finally{setFlight(null);setAutoRunning(false);}
  }
  function autoMove(source:Source){
    if(autoRunning)return;stopVisualCue();
    const action=autoPlace(game,source);
    if(action){void animateLegalMove(action);}
    else rejectMove('Ingen lovlig plads til dette kort');
  }
  function executeMove(source:Source,to:'tableau'|'foundation',index:number,instant=false){
    if(autoRunning)return;stopVisualCue();
    if((source.kind==='foundation'&&to==='foundation')||(source.kind==='tableau'&&to==='tableau'&&source.from===index)){setChosen(null);return;}
    const action:Move = source.kind === 'waste' ? {kind:'waste',to,index} :
      source.kind === 'foundation' ? {kind:'foundation',from:source.from,to:index} :
        {kind:'tableau',from:source.from,at:source.at,to,index};
    if (legalMoves(game).some(m => JSON.stringify(m) === JSON.stringify(action))) {
      void animateLegalMove(action,instant);
    } else rejectMove('Ulovligt træk');
    setChosen(null);
  }
  function dropCard(source:Source,x:number,y:number){
    const targets=[...foundationTargets.current.map((view,index)=>({view,index,to:'foundation' as const})),
      ...tableauTargets.current.map((view,index)=>({view,index,to:'tableau' as const}))].filter(t=>t.view);
    let pending=targets.length;
    let winner:({index:number;to:'foundation'|'tableau'})|null=null;
    if(!pending)return;
    targets.forEach(target=>target.view!.measureInWindow((left,top,w,h)=>{
      if(x>=left&&x<=left+w&&y>=top&&y<=top+h&&!winner)winner={index:target.index,to:target.to};
      pending--;
      if(pending===0){
        const chosenTarget=winner as {index:number;to:'foundation'|'tableau'}|null;
        if(chosenTarget)executeMove(source,chosenTarget.to,chosenTarget.index,true);
        else rejectMove('Slip kortet på en bunke');
      }
    }));
  }
  function draw() {
    if(autoRunning)return;stopVisualCue();
    const kind = game.stock.length ? 'draw' : 'recycle';
    if (legalMoves(game).some(m => m.kind === kind)){trackQuest('move',`move-${game.seed}-${game.moves+1}`);setGame(applyMove(game,{kind}));setChosen(null);feedback('card');}
    else rejectMove(game.maxPasses!==null&&game.passes>=game.maxPasses&&game.waste.length?'Bunken kan ikke vendes flere gange':'Ingen flere kort at trække');
  }
  function undoMove(){
    if(!game.history.length)return;
    stopVisualCue();setAssists({...assists,undos:assists.undos+1});setGame(undo(game));setChosen(null);
  }
  function showHint(){
    if(autoRunning)return;stopVisualCue();
    const candidate=hint(game).move;
    if(!candidate){setMessage('Ingen lovlige træk');return;}
    const token=effectToken.current;
    void locateFlight(game,candidate,'hint').then(located=>{
      if(!located||token!==effectToken.current)return;
      ringPulse.setValue(0);flightProgress.setValue(0);
      hintPulseAnimation.current=Animated.loop(Animated.sequence([
        Animated.timing(ringPulse,{toValue:1,duration:Math.round(430*animationFactor),useNativeDriver:true}),
        Animated.timing(ringPulse,{toValue:0,duration:Math.round(430*animationFactor),useNativeDriver:true}),
      ]),{iterations:3});
      hintGhostAnimation.current=Animated.loop(Animated.sequence([
        Animated.delay(130),
        Animated.timing(flightProgress,{toValue:1,duration:Math.round(1100*animationFactor),easing:Easing.inOut(Easing.cubic),useNativeDriver:true}),
        Animated.timing(flightProgress,{toValue:0,duration:1,useNativeDriver:true}),
      ]),{iterations:2});
      hintPulseAnimation.current.start();
      hintGhostAnimation.current.start(()=>{if(token===effectToken.current)setFlight(null);});
    });
    if(candidate.kind==='draw'){setMessage('Træk et kort fra bunken øverst til venstre');return;}
    if(candidate.kind==='recycle'){setMessage('Vend den tomme trækbunke');return;}
    setChosen(null);
    if(candidate.kind==='foundation'){
      setMessage(`Flyt fra grundbunke ${candidate.from+1} til kolonne ${candidate.to+1}`);
      return;
    }
    setMessage(`Flyt til ${candidate.to==='foundation'?'grundbunke':'kolonne'} ${candidate.index+1}`);
  }
  function card(value:import('../src/domain/solitaire/klondike').Card,onPress:()=>void,source?:Source,run?:import('../src/domain/solitaire/klondike').Card[],onLongHold?:()=>void) {
    return <View ref={view=>{cardViews.current[value.id]=view;}} style={{width:cardWidth,height:cardHeight}}><DraggableCard card={value} width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle} back={settings.cardBack} onTap={onPress}
      onLongHold={onLongHold}
      onDoubleTap={settings.autoMove&&settings.doubleTap&&source&&value.up?()=>autoMove(source):undefined}
      floating={dragVisual?.id===value.id||(!!flight&&flight.mode!=='hint'&&flight.run.some(moving=>moving.id===value.id))}
      onDragChange={source?active=>{
        setDraggingCard(active?value.id:null);
        const token=++dragToken.current;
        if(!active){setDragVisual(null);return;}
        dragDelta.current={x:0,y:0};dragXY.setValue({x:0,y:0});
        void Promise.all([measure(cardViews.current[value.id]),measure(effectSurface.current)]).then(([start,base])=>{
          if(token!==dragToken.current||!start||!base)return;
          dragXY.setValue(dragDelta.current);
          setDragVisual({id:value.id,card:value,run:run??[value],x:start.x-base.x,y:start.y-base.y});
        });
      }:undefined}
      onDragMove={source?(dx,dy)=>{dragDelta.current={x:dx,y:dy};dragXY.setValue({x:dx,y:dy});}:undefined}
      run={run}
      onDrop={source&&value.up?(x,y)=>dropCard(source,x,y):undefined}/>
      {chosen&&source&&chosen.kind===source.kind&&chosen.from===source.from&&(source.kind!=='tableau'||source.at>=chosen.at)&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.chosenCard]}/>}</View>;
  }
  useEffect(()=>{
    if(!settings.autoHints||screen!=='cards'||klondikeOff||autoRunning||draggingCard||isWon(game))return;
    const timer=setTimeout(()=>showHint(),9000);
    return ()=>clearTimeout(timer);
  },[game,screen,settings.autoHints,autoRunning,draggingCard,klondikeOff]);
  return <ImageBackground source={screen==='cards'?solitaireTable:gardenIllustrations[screen==='garden'?gardenScene:actualSeason]} resizeMode="cover" style={[styles.root,{paddingTop:insets.top,paddingLeft:insets.left},landscape&&styles.landscapeRoot]}>
    <StatusBar style={screen==='cards'||(screen==='mini'&&miniKind==='hidden')?'light':'dark'}/>
    {screen === 'garden' ? <View style={styles.garden} onLayout={event=>{
      const nextHeight=event.nativeEvent.layout.height;
      setMeasuredGardenHeight(current=>Math.abs(current-nextHeight)>1?nextHeight:current);
    }}>
      <View style={{flex:1,overflow:'hidden'}} {...pan.panHandlers}>
        <Pressable onPress={event=>placeInGarden(event.nativeEvent.locationX,event.nativeEvent.locationY)}
          style={{width:gardenWidth,height:gardenHeight,transform:[{translateX:offset.x},{translateY:offset.y},{scale:zoom}]}}>
          {/* ponytail: chapters reuse the season paintings, mirrored and tinted; swap in real art per chapter when it exists */}
          <Image source={gardenIllustrations[gardenScene]} resizeMode="cover" style={{width:gardenWidth,height:gardenHeight,transform:[{scaleX:gardenChapter?-1:1}]}}/>
          {gardenChapter>0&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:['','#ffb84d2e','#3a4fa03d','#c8641e2e','#ffe08a2e'][gardenChapter]}]}/>}
          {placed.filter(item=>(item.chapter??0)===gardenChapter).map(item=>{const art=decorations[item.kind].image;return <View key={item.id}
            style={{position:'absolute',left:gardenWidth*item.x-42,top:gardenHeight*item.y-42}}>
            <DraggableDecoration image={art} Art={decorations[item.kind].Art} name={decorations[item.kind].name} zoom={zoom}
              selected={movingDecoration===item.id}
              onTap={()=>{setGardenTool(null);setMovingDecoration(item.id);setMessage('Træk dekorationen med fingeren, eller tryk et nyt sted i haven');}}
              onDrop={(dx,dy)=>dragGardenDecoration(item.id,dx,dy)}/>
          </View>;})}
        </Pressable>
      </View>
      <View style={[styles.hud,landscape&&styles.landscapeHud]}>
        <View style={styles.hudText}><Text style={styles.title}>{gardenChapters[gardenChapter].title}</Text><Text>Lysglimt ✨ {balance(ledger)}</Text><Text style={styles.tabText}>{balance(ledger)<10&&placed.length===0?'Vind kabaler for at optjene Lysglimt til haven':`Niveau ${garden.level} · ${garden.name}${garden.next?` · ${gardenValue}/${garden.next}`:''}`}</Text></View>
      </View>
      <View style={styles.chapterPicker}>{gardenChapters.map(chapter=>{const unlocked=unlockedChapter(ledger,chapter.id),open=chapterOpen(ledger,chapter.id,placed.some(item=>item.chapter===chapter.id));return <Pressable key={chapter.id} disabled={!unlocked} style={({pressed})=>[styles.chapterChip,gardenChapter===chapter.id&&styles.chapterChipActive,!open&&styles.chapterChipLocked,pressed&&styles.pressed]} onPress={()=>{
        if(!open){openChapter(chapter.id,chapter.title,chapter.price);return;}
        setGardenChapter(chapter.id);setGardenTool(null);setMovingDecoration(null);setZoom(1);setOffset({x:0,y:0});}}><View pointerEvents="none" style={styles.gloss}/><Text style={[styles.chapterChipText,gardenChapter===chapter.id&&styles.activeText]}>{open?chapter.title:unlocked?`🔓 ${chapter.title} · ${chapter.price} ✨`:`🔒 ${chapter.title} · ${chapter.requiredWins} sejre`}</Text></Pressable>;})}</View>
      <View style={[styles.miniLauncher,landscape&&styles.landscapeMiniLauncher]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Vis minispil" onPress={()=>setMiniMenuOpen(open=>!open)} style={styles.miniLauncherButton}>
          <Image source={tabs[2].icon} style={{width:38,height:38}} resizeMode="contain"/><Text style={styles.miniLauncherText}>Minispil {miniMenuOpen?'⌃':'⌄'}</Text>
        </Pressable>
        {miniMenuOpen&&<View style={styles.miniLauncherList}>{[
          {kind:'memory',title:'🌸 Skovens vendespil'},
          {kind:'glow',title:'✨ Lysglimtjagt'},
          {kind:'season',title:'🍂 Årstidsquiz'},
          {kind:'hidden',title:'🔎 Find fem ting'},
        ].map(item=><Pressable key={item.kind} style={styles.miniLauncherItem} onPress={()=>{setMiniKind(item.kind as typeof miniKind);setScreen('mini');setMiniMenuOpen(false);}}>
          <Text style={styles.miniLauncherText}>{item.title}</Text>
        </Pressable>)}</View>}
      </View>
      <View style={[styles.gardenTools,landscape&&styles.landscapeGardenTools]}>
        {gardenTool!==null||movingDecoration!==null?<>
          <Text style={styles.panelCaption}>Tryk i haven for at {movingDecoration?'flytte':'placere'}</Text>
          <View style={styles.actions}>
            {movingDecoration&&<CozyButton label="Fjern" compact onPress={()=>removeDecoration(movingDecoration)}/>}
            <CozyButton label="Annullér" compact secondary onPress={()=>{setGardenTool(null);setMovingDecoration(null);}}/>
          </View>
        </>:!gardenToolsOpen?<CozyButton wide label="Indret haven ⌃" onPress={()=>setGardenToolsOpen(true)}/>:<>
        <CozyButton wide secondary label="Skjul ⌄" onPress={()=>setGardenToolsOpen(false)}/>
        {placed.some(item=>(item.chapter??0)===gardenChapter)&&<View style={styles.placedPicker}>
          <Text style={styles.placedPickerLabel}>Flyt en placeret dekoration:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{maxWidth:gardenWidth-40}}
            contentContainerStyle={{gap:6,paddingHorizontal:3,paddingVertical:3}}>
            {placed.filter(item=>(item.chapter??0)===gardenChapter).map((item,index)=><Pressable key={item.id} accessibilityRole="button"
              accessibilityLabel={`Vælg ${decorations[item.kind].name} nummer ${index+1} til flytning`}
              onPress={()=>{setMovingDecoration(item.id);setGardenTool(null);setMessage('Tryk på et nyt sted i haven');}}
              style={[styles.placedChip,movingDecoration===item.id&&styles.placedChipActive]}>
              <Text style={styles.placedChipText}>{decorations[item.kind].name} {index+1}</Text>
            </Pressable>)}
          </ScrollView>
        </View>}
        <View style={styles.actions}>
          <CozyButton label="− Zoom" compact secondary onPress={()=>setZoom(v=>Math.max(1,v-0.25))}/>
          <CozyButton label="Nulstil" compact secondary onPress={()=>{setZoom(1);setOffset({x:0,y:0});}}/>
          <CozyButton label="+ Zoom" compact secondary onPress={()=>setZoom(v=>Math.min(2.5,v+0.25))}/>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>{decorations.map((d,i)=><Pressable key={d.name}
          style={[styles.decorButton,gardenTool===i&&styles.selected,special(i)&&!specialDecorationUnlocked(ledger,i)&&styles.lockedDecoration]} onPress={()=>{
            if(special(i)&&!specialDecorationUnlocked(ledger,i)){setMessage(i===3?'Skovven låses op med milepælen "5 kabalesejre" under Opgaver':'Vinterven låses op med milepælen "En blomstrende have · 10" under Opgaver');return;}
            setGardenTool(i);setMovingDecoration(null);}}
          accessibilityLabel={`Vælg ${d.name}`}>{d.Art?<d.Art width={52} height={52}/>:<Image source={d.image} resizeMode="contain" style={{width:52,height:52}}/>}<Text style={styles.tabText}>{special(i)&&!specialDecorationUnlocked(ledger,i)?'🔒 ':''}{d.name}{d.price?` · ${decorationPrice(d.price,placed.filter(item=>item.kind===i).length)} ✨`:''}</Text></Pressable>)}</ScrollView>
        </>}
      </View>
    </View> : screen === 'cards' ? <View style={{flex:1}}><ImageBackground source={solitaireTable} resizeMode="cover" style={StyleSheet.absoluteFill}/>{tableTint&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:tableTint}]}/>}<ScrollView key={landscape?'cards-landscape':'cards-portrait'} style={styles.board} contentContainerStyle={[styles.boardContent,landscape&&styles.landscapeBoardContent]}>
      <Text style={[styles.boardTitle,landscape&&styles.landscapeBoardTitle]}>{pat?variants[pat.variant].title:freecellActive?'FreeCell':daily?`Dagens kabale${dayLabel}`:solitaireModes[activeModeIndex(game.drawCount,game.maxPasses)].title}</Text><Text style={styles.boardMeta}>Flytninger: {play.moves}{settings.showClock?` · ⏱ ${clock(seconds.current)} · Point ${points}`:''} · Lysglimt ✨ {balance(ledger)}{!klondikeOff&&game.maxPasses!==null?` · Vendinger tilbage: ${Math.max(0,game.maxPasses-game.passes)}`:''}</Text>
      {pat?<PatienceBoard game={pat} width={boardWidth-12} height={Math.max(260,height-insets.top-navBottom-300)} cardStyle={settings.cardStyle} back={settings.cardBack}
        doubleTap={settings.autoMove&&settings.doubleTap} hintMove={patienceHint} onMove={playPatience} onReject={rejectMove}/>:
      freecellActive?<FreeCellBoard game={freecell} cardWidth={freecellCardWidth} cardHeight={freecellCardWidth*cardHeight/cardWidth} cardStyle={settings.cardStyle} back={settings.cardBack}
        doubleTap={settings.autoMove&&settings.doubleTap} hintMove={freecellHint} onMove={playFreeCell} onReject={rejectMove}/>:
      <View style={[styles.piles,{minHeight:tableauHeight,flexGrow:landscape?0:1},landscape&&styles.landscapePiles]}>{game.tableau.map((pile,index)=><Pressable ref={view=>{tableauTargets.current[index]=view;}} key={index} onPress={()=>move('tableau',index)}
        accessibilityLabel={`Kolonne ${index+1}`} style={{width:cardWidth,minHeight:tableauHeight,zIndex:draggingCard&&pile.some(c=>c.id===draggingCard)?100:0}}>
        {visibleTableauIndexes(pile,expandedColumn===index).map((at,visibleIndex)=>{const value=pile[at];return <View key={value.id} style={{marginTop:visibleIndex?-cardHeight+(expandedColumn===index?40:27):0,zIndex:draggingCard===value.id?999:visibleIndex,elevation:draggingCard===value.id?15:0}}>
          {card(value,()=>chosen?move('tableau',index):value.up&&setChosen({kind:'tableau',from:index,at}),{kind:'tableau',from:index,at},pile.slice(at),()=>setExpandedColumn(previous=>previous===index?null:index))}
          {value.up&&visibleIndex<visibleTableauIndexes(pile).length-1&&expandedColumn!==index&&visibleTableauIndexes(pile).length<visibleTableauIndexes(pile,true).length&&
            <Pressable accessibilityRole="button" accessibilityLabel="Vis alle kort i kolonnen" hitSlop={6} onPress={()=>setExpandedColumn(index)} style={styles.collapsedCount}><Text style={styles.columnCountText}>+{visibleTableauIndexes(pile,true).length-visibleTableauIndexes(pile).length}</Text></Pressable>}
          {!value.up&&pile.filter(c=>!c.up).length>1&&<View pointerEvents="none" style={styles.columnCount}><Text style={styles.columnCountText}>{pile.filter(c=>!c.up).length}</Text></View>}
        </View>;})}
        {!pile.length&&<View style={[styles.slot,{height:cardHeight}]}><View style={[styles.emptySlot,{width:cardWidth,height:cardHeight}]}/></View>}
      </Pressable>)}</View>}
    </ScrollView>
    {won&&<Confetti width={width} height={height}/>}
    {!klondikeOff&&stuck&&!autoRunning&&stuckSeen!==stuckKey&&<View style={styles.victory}><Text style={styles.victoryText}>Ingen oplagte træk</Text><Text style={styles.victorySubtitle}>Bunken er gennemset, og intet kort kan komme videre.</Text>
      <View style={styles.settingRow}><CozyButton compact secondary label="Fortryd" onPress={undoMove}/><CozyButton compact secondary label="Spil videre" onPress={()=>setStuckSeen(stuckKey)}/><CozyButton compact label="Nyt spil" onPress={()=>startSolitaire(activeModeIndex(game.drawCount,game.maxPasses),true)}/></View></View>}
    {won&&<Animated.View pointerEvents="box-none" style={[styles.victory,{opacity:victoryProgress,transform:[{scale:victoryProgress.interpolate({inputRange:[0,1],outputRange:[0.75,1]})}]}]}><Text style={styles.victoryStars}>✦ ✨ ✦</Text><Text style={styles.victoryText}>Tillykke!</Text><Text style={styles.victorySubtitle}>En vidunderlig kabale er fuldført</Text><Text style={styles.victorySubtitle}>{play.moves} flytninger{seconds.current?` · ${clock(seconds.current)}`:''} · {points} point</Text><Text style={styles.victoryStars}>✨ +{winAmount} Lysglimt ✨</Text><CozyButton wide label="Nyt spil" onPress={newGameOnTable}/></Animated.View>}
    <View style={[styles.solitaireDock,landscape&&styles.landscapeDock]}>
      <View style={[styles.bottomControls,wideLandscapeDock&&styles.wideBottomControls]}>
      {!klondikeOff&&<View style={[styles.bottomPiles,wideLandscapeDock&&styles.wideBottomPiles]}>
        <View style={styles.drawZone} accessibilityLabel="Trækbunke og vendte kort">
          <View style={styles.zoneLabels}><Text style={styles.zoneLabel}>TRÆK</Text><Text style={styles.zoneLabel}>VENDT</Text></View>
          <View style={styles.zoneCards}>
        <Pressable ref={view=>{stockView.current=view;}} onPress={draw} disabled={autoRunning} accessibilityLabel="Træk fra bunken" style={[styles.slot,{width:cardWidth,height:cardHeight}]}>
          {game.stock.length ? <CardBack width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle} back={settings.cardBack}/> : <><View style={[styles.emptySlot,{width:cardWidth,height:cardHeight}]}/><Text style={styles.emptyMark}>{!game.waste.length?'':game.maxPasses!==null&&game.passes>=game.maxPasses?'✕':'↻'}</Text></>}</Pressable>
        <View style={{width:cardWidth+(game.drawCount===3?2*fanStep:0),height:cardHeight}}>
          {game.waste.slice(-1-wasteFan,-1).map((under,i)=><View key={under.id} pointerEvents="none" style={{position:'absolute',left:i*fanStep}}><CardFace card={under} width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle}/></View>)}
          <View ref={view=>{wasteView.current=view;}} style={{position:'absolute',left:wasteFan*fanStep,width:cardWidth,height:cardHeight}}>{game.waste.length ? card(game.waste.at(-1)!,()=>setChosen({kind:'waste',from:0,at:0}),{kind:'waste',from:0,at:0}) :
          <View style={[styles.slot,{width:cardWidth,height:cardHeight}]}><View style={[styles.emptySlot,{width:cardWidth,height:cardHeight}]}/></View>}</View></View>
          </View>
        </View>
        <View style={styles.foundationZone} accessibilityLabel="Pladser til esserne">
          <Text style={styles.zoneLabel}>ESSER · GRUNDBUNKER</Text>
          <View style={styles.zoneCards}>
            {game.foundations.map((pile,index)=><Pressable ref={view=>{foundationTargets.current[index]=view;}} key={index} onPress={()=>chosen?move('foundation',index):pile.length?setChosen({kind:'foundation',from:index,at:pile.length-1}):undefined}
              accessibilityLabel={`Grundbunke ${index+1}`} style={[styles.slot,{width:cardWidth,height:cardHeight}]}>
              {pile.length ? card(pile.at(-1)!,()=>chosen?move('foundation',index):setChosen({kind:'foundation',from:index,at:pile.length-1}),{kind:'foundation',from:index,at:pile.length-1}) : <><View style={[styles.emptySlot,{width:cardWidth,height:cardHeight}]}/><Text style={styles.emptyMark}>A</Text></>}</Pressable>)}
          </View>
        </View>
      </View>}
      <View style={[styles.compactActions,wideLandscapeDock&&styles.wideCompactActions]}>
        {(pat?[
          {icon:'↶',label:'Fortryd',disabled:pat.history.length===0,onPress:()=>{setAssists({...assists,undos:assists.undos+1});setPatienceHint(null);setPat(undoPatience(pat));}},
          {icon:'✧',label:'Tip',disabled:false,onPress:patienceHintNow},
          {icon:'↻',label:'Nyt spil',disabled:false,onPress:()=>confirmNewGame(()=>startPatience(pat.variant))},
        ]:freecellActive?[
          {icon:'↶',label:'Fortryd',disabled:freecell.history.length===0,onPress:()=>{setAssists({...assists,undos:assists.undos+1});setFreecellHint(null);setFreecell(freeCell.undo(freecell));}},
          {icon:'✧',label:'Tip',disabled:false,onPress:freecellHintNow},
          {icon:'↻',label:'Nyt spil',disabled:false,onPress:()=>confirmNewGame(startFreeCell)},
        ]:[
          {icon:'↶',label:'Fortryd',disabled:autoRunning||game.history.length===0,onPress:undoMove},
          {icon:'✧',label:'Tip',disabled:autoRunning,onPress:()=>{if(hint(game).move)setAssists({...assists,hints:assists.hints+1});showHint();}},
          {icon:'⇧',label:'Auto-tøm',disabled:!settings.autoMove||!canAutoFinish(game)||autoRunning,onPress:()=>{void playFinish();}},
          {icon:'↻',label:'Nyt spil',disabled:autoRunning,onPress:()=>confirmNewGame(()=>startSolitaire(activeModeIndex(game.drawCount,game.maxPasses),true))},
        ]).map(action=><Pressable key={action.label} accessibilityRole="button" accessibilityLabel={action.label} accessibilityHint={klondikeOff?undefined:action.label==='Fortryd'&&game.history.length===0?'Tilgængelig efter dit første træk':action.label==='Auto-tøm'&&!canAutoFinish(game)?'Tilgængelig når resten af kabalen kan afsluttes automatisk':undefined} accessibilityState={{disabled:action.disabled}} disabled={action.disabled} onPress={action.onPress}
          style={({pressed})=>[styles.iconAction,action.disabled&&styles.iconActionDisabled,pressed&&styles.pressed]}><View pointerEvents="none" style={styles.gloss}/><Text style={styles.iconActionGlyph}>{action.icon}</Text><Text style={styles.iconActionLabel}>{action.label}</Text></Pressable>)}
      </View>
      </View>
      {!!message&&<Animated.View style={[styles.feedbackMessage,invalidFeedback>0&&['Ulovligt træk','Slip kortet på en bunke','Ingen lovlig plads til dette kort','Ingen flere kort at trække','Bunken kan ikke vendes flere gange'].includes(message)&&styles.invalidMessage,
        {transform:[{translateX:invalidMotion.interpolate({inputRange:[0,0.2,0.4,0.6,0.8,1],outputRange:[0,-6,5,-3,2,0]})}]}]}>
        <Text numberOfLines={1} style={[styles.boardInfo,landscape&&styles.landscapeInfo]}>{message}</Text>
      </Animated.View>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modePicker}>
        <Pressable accessibilityRole="button" accessibilityState={{selected:daily}} disabled={autoRunning} style={({pressed})=>[styles.modeButton,daily&&styles.modeButtonActive,pressed&&styles.pressed]} onPress={()=>confirmNewGame(()=>startSolitaire(0,true,new Date()))}>
          <View pointerEvents="none" style={styles.gloss}/><Text style={[styles.modeText,daily&&styles.activeText]}>📅 Dagens kabale</Text>
          <Text style={[styles.modeSmall,daily&&styles.activeText]}>{stats.dailyWins.includes(today)?'✓ Løst i dag':'Ny hver dag'}</Text>
        </Pressable>
        {solitaireModes.map((mode,index)=>{const unlocked=modeUnlocked(ledger,index);const selected=!daily&&!klondikeOff&&index===activeModeIndex(game.drawCount,game.maxPasses);return <Pressable key={mode.id} accessibilityRole="button" accessibilityState={{disabled:!unlocked,selected}} disabled={!unlocked||autoRunning} style={({pressed})=>[styles.modeButton,selected&&styles.modeButtonActive,!unlocked&&styles.modeButtonLocked,pressed&&styles.pressed]} onPress={()=>confirmNewGame(()=>{if(index<2)setSettings(current=>({...current,drawPreference:index===1?3:1}));startSolitaire(index);})}>
          <View pointerEvents="none" style={styles.gloss}/><Text style={[styles.modeText,selected&&styles.activeText]}>{unlocked?mode.title:`🔒 ${mode.title}`}</Text>
          <Text style={[styles.modeSmall,selected&&styles.activeText]}>{unlocked?mode.description:`${totalSolitaireWins(ledger)}/5 sejre`}</Text>
        </Pressable>;})}
        <Pressable accessibilityRole="button" accessibilityState={{selected:freecellActive&&!pat}} disabled={autoRunning} style={({pressed})=>[styles.modeButton,freecellActive&&styles.modeButtonActive,pressed&&styles.pressed]} onPress={()=>confirmNewGame(startFreeCell)}>
          <View pointerEvents="none" style={styles.gloss}/><Text style={[styles.modeText,freecellActive&&styles.activeText]}>FreeCell</Text>
          <Text style={[styles.modeSmall,freecellActive&&styles.activeText]}>Fire frie celler, alle kort synlige</Text>
        </Pressable>
        {variantIds.map(id=>{const selected=pat?.variant===id;return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected}} disabled={autoRunning} style={({pressed})=>[styles.modeButton,selected&&styles.modeButtonActive,pressed&&styles.pressed]} onPress={()=>selected?undefined:confirmNewGame(()=>openPatience(id))}>
          <View pointerEvents="none" style={styles.gloss}/><Text style={[styles.modeText,selected&&styles.activeText]}>{variants[id].title}</Text>
          <Text style={[styles.modeSmall,selected&&styles.activeText]}>{variants[id].blurb}</Text>
        </Pressable>;})}
      </ScrollView>
    </View>{autoRunning&&<Pressable accessibilityLabel="Spring animation over" onPress={()=>{skipFinish.current=true;}} style={StyleSheet.absoluteFill}/>}</View> : screen==='mini' ? <ImageBackground source={gardenIllustrations[actualSeason]} resizeMode="cover" style={{flex:1}}>
      <ScrollView style={styles.board} contentContainerStyle={{paddingHorizontal:landscape?8:10,paddingBottom:24,paddingTop:landscape?12:62,alignItems:'center'}}>
        <View style={[styles.illustratedPanel,{width:'100%',maxWidth:landscape?540:390}]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.miniTabs}>{[{id:'memory',label:'Vendespil'},{id:'glow',label:'Lysglimtjagt'},{id:'season',label:'Årstidsquiz'},{id:'hidden',label:'Find 5 ting'}].map(item=><Pressable key={item.id} onPress={()=>setMiniKind(item.id as typeof miniKind)} style={({pressed})=>[styles.miniTab,miniKind===item.id&&styles.miniTabActive,pressed&&styles.pressed]}><View pointerEvents="none" style={styles.gloss}/><Text style={[styles.modeText,miniKind===item.id&&styles.activeText]}>{item.label}</Text></Pressable>)}</ScrollView>
          {miniKind==='memory'?<MemoryBoard game={memory} onFlip={flipMemory} landscape={landscape} onNew={()=>setMemory(current=>newMemoryGame(Math.max(Date.now(),current.round+1),nextMemoryLevel(current)))}/>:
          miniKind==='glow'?<View style={styles.miniGameContent}><Text style={styles.title}>✨ Lysglimtjagt</Text><Text style={styles.panelCaption}>Niveau {glowLevel} af 4 · Kig grundigt efter fem Lysglimt i skoven</Text><ImageBackground source={gardenIllustrations[actualSeason]} resizeMode="cover" imageStyle={{borderRadius:18}} style={styles.glowForest}>
            {glowPositions(glowRound,glowLevel).map((position,index)=>{
              const found=glowFound.includes(index);
              const tried=glowTried.includes(index);
              const scenery=['🌿','🍄','🌸','🍃','🌼','🪵','🌱','🍂','🦋','🌳','🌾','🍀'];
              return <Pressable key={index} accessibilityRole="button" accessibilityLabel={found?'Lysglimt fundet':'Undersøg skoven'} onPress={()=>collectGlow(index)} style={[styles.glowForestSpot,{left:`${position.x}%`,top:`${position.y}%`}] }>
                <Text style={{fontSize:found?32:position.size,opacity:tried&&!found?0.3:found?1:0.83}}>{found?'✨':tried?'🍂':scenery[(index*7+glowRound)%scenery.length]}</Text>
              </Pressable>;
            })}
          </ImageBackground><Text style={styles.panelCaption}>{glowFound.length}/5 fundet {glowFound.length===5?'· +5 Lysglimt!':''}</Text><CozyButton wide label={glowFound.length===5&&glowLevel<4?'Næste niveau':'Ny jagt'} onPress={()=>{if(glowFound.length===5)setGlowLevel(previous=>Math.min(4,previous+1));setGlowRound(Math.max(Date.now(),glowRound+1));setGlowFound([]);setGlowTried([]);}}/></View>:
          miniKind==='season'?<View style={styles.miniGameContent}><Text style={styles.title}>🍂 Årstidsquiz</Text><Text style={styles.panelCaption}>Svar rigtigt tre gange i træk · {Math.min(3,seasonStreak)}/3</Text><Text style={styles.panelCaption}>{seasonQuestion(seasonRound).question}</Text>{seasonQuestion(seasonRound).answers.map((option,index)=><CozyButton key={option} wide secondary={seasonAnswer!==index} disabled={seasonAnswer!==null} label={option} onPress={()=>answerSeason(index)}/>)}{seasonAnswer!==null&&<Text style={styles.panelCaption}>{seasonAnswer===seasonQuestion(seasonRound).correct?(seasonStreak>=3?'Tre rigtige! +5 Lysglimt ✨':'Rigtigt! Fortsæt din stime 🌿'):`Ikke helt — det rigtige svar er ${seasonQuestion(seasonRound).answers[seasonQuestion(seasonRound).correct]}. Din stime starter forfra 🌿`}</Text>}</View>:
          <View style={styles.miniGameContent}><Text style={styles.panelCaption}>Find fem ting åbnes i fuld skærm.</Text></View>}
        </View>
      </ScrollView></ImageBackground> :
      screen==='settings'?<ImageBackground source={gardenIllustrations[actualSeason]} resizeMode="cover" style={{flex:1}}><ScrollView style={styles.board} contentContainerStyle={styles.questList}>
        <View style={[styles.illustratedPanel,styles.settingsPanel]}>
        <Image source={cozyAppLogo} accessibilityLabel="Cozy Solitaire logo" style={styles.brandIcon}/>
        <Text style={styles.brandTitle}>Cozy Solitaire</Text>
        <Text style={styles.title}>Indstillinger</Text><Text style={styles.panelCaption}>Vælg havens årstid 🌷</Text>
        {(['auto','spring','summer','autumn','winter'] as Season[]).map(value=><CozyButton
          key={value} wide secondary={value!==season} label={`${value===season?'✓ ':''}${{auto:'Automatisk',spring:'Forår',summer:'Sommer',autumn:'Efterår',winter:'Vinter'}[value]}`}
          onPress={()=>setSettings(current=>({...current,season:value}))}/>)}
        <Text style={styles.title}>Kabaleindstillinger 🃏</Text>
        <Text style={styles.panelCaption}>Kortenes udseende (ændres med det samme)</Text>
        <View style={styles.settingRow}>
          <CozyButton label="Illustreret" compact secondary={settings.cardStyle!=='illustrated'} onPress={()=>setSettings(current=>({...current,cardStyle:'illustrated'}))}/>
          <CozyButton label="Klassisk" compact secondary={settings.cardStyle!=='classic'} onPress={()=>setSettings(current=>({...current,cardStyle:'classic'}))}/>
        </View>
        <Text style={styles.panelCaption}>Dobbelttryk for automatisk flytning{settings.autoMove?'':' (kræver automatisk flytning nedenfor)'}</Text>
        <CozyButton wide label={settings.doubleTap?'✓ Aktiveret':'Deaktiveret'} secondary={!settings.doubleTap} disabled={!settings.autoMove} onPress={()=>setSettings(current=>({...current,doubleTap:!current.doubleTap}))}/>
        <Text style={styles.panelCaption}>Træk ét eller tre kort i næste nye spil (standard: tre)</Text>
        <View style={styles.settingRow}>
          <CozyButton label="Ét kort" compact secondary={settings.drawPreference!==1} onPress={()=>setSettings(current=>({...current,drawPreference:1}))}/>
          <CozyButton label="Tre kort" compact secondary={settings.drawPreference!==3} onPress={()=>setSettings(current=>({...current,drawPreference:3}))}/>
        </View>
        <Text style={styles.panelCaption}>Begge trækmåder er altid tilgængelige. Valget bruges i næste nye spil. Fem sejre låser Udfordring op.</Text>
        <Text style={styles.panelCaption}>Kortstørrelse</Text>
        <View style={styles.settingRow}>{([{id:'small',label:'Lille'},{id:'normal',label:'Normal'},{id:'large',label:'Stor'}] as const).map(option=><CozyButton key={option.id} compact label={option.label} secondary={settings.cardSize!==option.id} onPress={()=>setSettings(current=>({...current,cardSize:option.id}))}/>)}</View>
        <Text style={styles.panelCaption}>Kortbagside</Text>
        <View style={styles.settingRow}>{([{id:'floral',label:'Blomster'},{id:'autumn',label:'Efterår'},{id:'winter',label:'Vinter'}] as const).map(option=>{const unlocked=cardBackUnlocked(ledger,option.id);return <Pressable key={option.id} disabled={!unlocked} onPress={()=>setSettings(current=>({...current,cardBack:option.id}))} style={[styles.backChoice,settings.cardBack===option.id&&styles.backChoiceActive,!unlocked&&{opacity:0.48}]}><CardBack width={46} height={66} back={option.id}/><Text style={styles.modeText}>{unlocked?option.label:`🔒 ${option.label}`}</Text></Pressable>;})}</View>
        <Text style={styles.panelCaption}>Vind 2 kabaler for Efterår og 5 for Vinter · {totalSolitaireWins(ledger)} sejre</Text>
        <View style={styles.settingRow}>{shopBacks.map(option=>{const owned=cardBackUnlocked(ledger,option.id),price=cardBackPrices[option.id];return <Pressable key={option.id} onPress={()=>{
          if(owned){setSettings(current=>({...current,cardBack:option.id}));return;}
          if(balance(ledger)<price){setMessage(`${option.label} koster ${price} Lysglimt`);return;}
          const buy=()=>{setLedger(previous=>record(previous,{id:`shop-back-${option.id}`,type:'spend',amount:price,reason:'Kortbagside'}));setSettings(current=>({...current,cardBack:option.id}));feedback('coin');};
          // Alert buttons do nothing on web, where the app is only used for testing.
          if(Platform.OS==='web')buy();else Alert.alert(`Køb ${option.label}?`,`Prisen er ${price} Lysglimt.`,[{text:'Fortryd',style:'cancel'},{text:'Køb',onPress:buy}]);
        }} style={[styles.backChoice,settings.cardBack===option.id&&styles.backChoiceActive]}><CardBack width={46} height={66} back={option.id}/><Text style={styles.modeText}>{owned?option.label:`${price} ✨`}</Text></Pressable>;})}</View>
        <Text style={styles.panelCaption}>Køb flere bagsider for Lysglimt · du har {balance(ledger)} ✨</Text>
        <Text style={styles.panelCaption}>Lyd og vibration</Text>
        <View style={styles.settingRow}>
          <CozyButton compact label={settings.sound?'✓ Lyd':'Lyd fra'} secondary={!settings.sound} onPress={()=>setSettings(current=>({...current,sound:!current.sound}))}/>
          <CozyButton compact label={settings.haptics?'✓ Vibration':'Vibration fra'} secondary={!settings.haptics} onPress={()=>setSettings(current=>({...current,haptics:!current.haptics}))}/>
        </View>
        <View style={styles.settingRow}>
          <CozyButton compact label={settings.music?'✓ Musik':'Musik fra'} secondary={!settings.music} onPress={()=>setSettings(current=>({...current,music:!current.music}))}/>
          <CozyButton compact label={settings.reminder?'✓ Påmind':'Påmind fra'} secondary={!settings.reminder} onPress={()=>{
            const on=!settings.reminder;
            setDailyReminder(on).then(active=>{setSettings(current=>({...current,reminder:active}));if(on&&!active)setMessage('Påmindelser er ikke tilladt på denne enhed');})
              .catch(()=>setMessage('Påmindelsen kunne ikke sættes'));
          }}/>
        </View>
        <Text style={styles.panelCaption}>Påmind sender en besked kl. 18 om dagens kabale</Text>
        <Text style={styles.panelCaption}>Bordfarve</Text>
        <View style={styles.settingRow}>{tables.map(option=>{const owned=option.id==='green'||ledger.entries.some(entry=>entry.id===`shop-table-${option.id}`);return <Pressable key={option.id} accessibilityRole="button" accessibilityLabel={`Bordfarve ${option.label}`} onPress={()=>{
          const use=()=>setSettings(current=>({...current,table:option.id}));
          if(owned){use();return;}
          if(balance(ledger)<TABLE_PRICE){setMessage(`${option.label} koster ${TABLE_PRICE} Lysglimt`);return;}
          const buy=()=>{setLedger(previous=>record(previous,{id:`shop-table-${option.id}`,type:'spend',amount:TABLE_PRICE,reason:'Bordfarve'}));use();feedback('coin');};
          if(Platform.OS==='web')buy();else Alert.alert(`Køb ${option.label}?`,`Prisen er ${TABLE_PRICE} Lysglimt.`,[{text:'Fortryd',style:'cancel'},{text:'Køb',onPress:buy}]);
        }} style={[styles.backChoice,settings.table===option.id&&styles.backChoiceActive]}><View style={{width:46,height:46,borderRadius:10,overflow:'hidden',backgroundColor:'#2f6b3f'}}>{option.tint&&<View style={[StyleSheet.absoluteFill,{backgroundColor:option.tint.slice(0,7)}]}/>}</View><Text style={styles.modeText}>{owned?option.label:`${TABLE_PRICE} ✨`}</Text></Pressable>;})}</View>
        <Text style={styles.panelCaption}>Sværhedsgrad (gælder fra næste nye spil). Alle spil kan løses.</Text>
        <View style={styles.settingRow}>{([{id:'easy',label:'Let'},{id:'normal',label:'Normal'},{id:'hard',label:'Svær'}] as const).map(option=><CozyButton key={option.id} compact label={option.label} secondary={settings.difficulty!==option.id} onPress={()=>setSettings(current=>({...current,difficulty:option.id}))}/>)}</View>
        <Text style={styles.info}>Let: kan vindes uden planlægning (+15 ✨). Normal: blandet. Svær: kræver planlægning (+30 ✨).</Text>
        <Text style={styles.panelCaption}>Vis tid og point under spillet</Text>
        <CozyButton wide label={settings.showClock?'✓ Vises':'Skjult'} secondary={!settings.showClock} onPress={()=>setSettings(current=>({...current,showClock:!current.showClock}))}/>
        <Text style={styles.panelCaption}>Trækhjælp (diskret pulsering og flyvende kort)</Text>
        <CozyButton wide label={settings.autoHints?'✓ Aktiveret':'Deaktiveret'} secondary={!settings.autoHints} onPress={()=>setSettings(current=>({...current,autoHints:!current.autoHints}))}/>
        <Text style={styles.panelCaption}>Animationshastighed</Text>
        <View style={styles.settingRow}>{([{id:'calm',label:'Rolig'},{id:'normal',label:'Normal'},{id:'fast',label:'Hurtig'}] as const).map(option=><CozyButton key={option.id} compact label={option.label} secondary={settings.animationSpeed!==option.id} onPress={()=>setSettings(current=>({...current,animationSpeed:option.id}))}/>)}</View>
        <Text style={styles.panelCaption}>Automatisk flytning og automatisk tømning</Text>
        <CozyButton wide label={settings.autoMove?'✓ Tilladt':'Slået fra'} secondary={!settings.autoMove} onPress={()=>setSettings(current=>({...current,autoMove:!current.autoMove}))}/>
        <Text style={styles.info}>Gratis hygge – ingen reklamer og ingen køb.</Text>
        <CozyButton label="Vis introduktion" wide secondary onPress={()=>setSettings(current=>({...current,introSeen:false}))}/>
        <CozyButton label="Søg efter opdatering" wide secondary onPress={()=>{void checkForCozyUpdate(true);}}/>
        </View>
      </ScrollView></ImageBackground>:<ImageBackground source={gardenIllustrations[actualSeason]} resizeMode="cover" style={{flex:1}}><ScrollView style={styles.board} contentContainerStyle={styles.questList}>
        <View style={styles.sectionHeader}><Text style={styles.title}>📜 Hyggelige opgaver ✨</Text><Text style={styles.panelCaption}>Løs opgaver i dit eget tempo, og optjen Lysglimt</Text></View>
        <View style={styles.questTabs}>{([{id:'daily',label:'I dag 🌷'},{id:'weekly',label:'Denne uge 🍃'},{id:'milestone',label:'Milepæle 🏆'},{id:'stats',label:'Statistik 📊'}] as const).map(tab=><Pressable key={tab.id} onPress={()=>setQuestCategory(tab.id)} style={({pressed})=>[styles.questTab,questCategory===tab.id&&styles.questTabActive,pressed&&styles.pressed]}><View pointerEvents="none" style={styles.gloss}/><Text style={[styles.modeText,questCategory===tab.id&&styles.activeText]}>{tab.label}</Text></Pressable>)}</View>
        {quests(ledger,placed.length,questEvents).filter(q=>q.category===questCategory).map(q=><View key={q.id} style={styles.quest}>
          <View style={styles.questInner}><Text style={styles.questTitle}>{q.title}</Text><Text style={styles.info}>{q.description}</Text>
            <View style={styles.questProgress}><View style={[styles.questProgressFill,{width:`${Math.min(100,q.progress/q.target*100)}%`}]}/></View>
            <Text style={styles.questStatus}>{q.claimed?'✓ Indløst':q.complete?'✨ Klar til belønning':`${Math.min(q.progress,q.target)}/${q.target}`} · +{q.reward} ✨</Text>
            {q.complete&&!q.claimed&&<CozyButton label="Hent belønning" wide onPress={()=>claimQuest(q.id,q.reward)}/>}</View>
        </View>)}
        {questCategory==='stats'&&(()=>{
          const now=new Date(),year=now.getFullYear(),month=now.getMonth(),days=new Date(year,month+1,0).getDate();
          const lead=(new Date(year,month,1).getDay()+6)%7; // Monday first
          const key=(day:number)=>String(year*10000+(month+1)*100+day);
          return <><View style={styles.quest}><View style={styles.questInner}><Text style={styles.questTitle}>Kabale</Text>
            <View style={styles.statGrid}>{[['Spillet',stats.played],['Vundet',stats.won],['Vinderandel',stats.played?`${Math.round(stats.won/stats.played*100)} %`:'–'],
              ['Sejre i træk',stats.streak],['Bedste række',stats.bestStreak],['Bedste tid',stats.bestSeconds===null?'–':clock(stats.bestSeconds)],['Færrest træk',stats.bestMoves??'–'],['Bedste score',stats.bestScore??'–']].map(([label,value])=>
              <View key={label} style={styles.statCell}><Text style={styles.statValue}>{value}</Text><Text style={styles.info}>{label}</Text></View>)}</View></View></View>
          <View style={styles.quest}><View style={styles.questInner}><Text style={styles.questTitle}>📅 Dagens kabale · {now.toLocaleDateString('da-DK',{month:'long'})}</Text>
            <View style={styles.statGrid}>{Array.from({length:lead+days},(_,i)=>{const day=i-lead+1,solved=day>0&&stats.dailyWins.includes(key(day));
              return <Pressable key={i} disabled={day<1||day>now.getDate()} accessibilityRole="button" accessibilityLabel={`Spil kabalen fra ${day}.`}
                onPress={()=>confirmNewGame(()=>{startSolitaire(0,true,new Date(year,month,day));setScreen('cards');})}
                style={({pressed})=>[styles.dayCell,solved&&styles.daySolved,day===now.getDate()&&styles.dayToday,pressed&&styles.pressed]}>{day>0&&<Text style={styles.modeText}>{solved?'✓':day}</Text>}</Pressable>;})}</View>
            <Text style={styles.info}>{stats.dailyWins.length} dage løst i alt · {dailyStreak(stats.dailyWins,today)-(stats.dailyWins.includes(today)?0:1)} dage i træk · tryk på en tidligere dag for at spille den</Text>
            <Text style={styles.info}>Dagens kabale giver +10 ✨ ekstra pr. dag i træk (op til +50)</Text>
            <CozyButton wide label={stats.dailyWins.includes(today)?'Spil dagens kabale igen':'Spil dagens kabale'} onPress={()=>confirmNewGame(()=>{startSolitaire(0,true,new Date());setScreen('cards');})}/></View></View>
          <View style={styles.quest}><View style={styles.questInner}><Text style={styles.questTitle}>🏆 Præstationer · {achievements.filter(a=>a.done(stats)).length}/{achievements.length}</Text>
            {achievements.map(a=>{const done=a.done(stats);return <View key={a.id} style={[styles.achievement,!done&&{opacity:0.55}]}><Text style={styles.modeText}>{done?'✓':'○'} {a.title} · +{a.reward} ✨</Text><Text style={styles.info}>{a.description}</Text></View>;})}</View></View></>;
        })()}
      </ScrollView></ImageBackground>}
    {screen==='mini'&&miniKind==='hidden'&&<View style={styles.hiddenFullscreen}>
      <View style={styles.hiddenFullscreenScene} onLayout={event=>{
        const {width:nextWidth,height:nextHeight}=event.nativeEvent.layout;
        if(nextWidth>0&&nextHeight>0){hiddenViewportRef.current={width:nextWidth,height:nextHeight};setHiddenViewport(previous=>previous.width===nextWidth&&previous.height===nextHeight?previous:{width:nextWidth,height:nextHeight});}
      }} {...hiddenPan.panHandlers}>
        <View style={[styles.hiddenCanvas,{position:'absolute',left:(hiddenViewport.width-hiddenSceneWidth)/2,top:(hiddenViewport.height-hiddenSceneHeight)/2,width:hiddenSceneWidth,height:hiddenSceneHeight,transform:[{translateX:hiddenOffset.x},{translateY:hiddenOffset.y},{scale:hiddenZoom}]}]}>
          <Image source={hiddenRoomIllustrations[hiddenRoom-1]} resizeMode="stretch" style={{width:'100%',height:'100%'}}/>
          {hiddenRoomObjects(hiddenRoom).map((object,index)=>{
            const position=hiddenObjectPosition(index,hiddenRound,hiddenRoom);
            return <Pressable key={object.name} accessibilityRole="button" accessibilityLabel={hiddenFound.includes(index)?`${object.name} fundet`:'Undersøg detalje'} onPress={()=>findHiddenObject(index)} style={[styles.hiddenSpot,{left:`${position.x}%`,top:`${position.y}%`}] }>
              {index>=movingObjectStart&&<HiddenProp kind={index-movingObjectStart}/>}
              {hiddenFound.includes(index)&&<Text style={styles.hiddenCheck}>✓</Text>}
            </Pressable>;
          })}
        </View>
      </View>
      <View style={[styles.hiddenFullscreenTop,{top:insets.top+8,left:insets.left+8,right:insets.right+8}]}>
        <View style={styles.hiddenFullscreenHeader}><Pressable accessibilityRole="button" accessibilityLabel="Tilbage til minispil" onPress={()=>setMiniKind('memory')} style={styles.hiddenFullscreenButton}><Text style={styles.hiddenFullscreenButtonText}>← Tilbage</Text></Pressable>
        <View style={styles.hiddenRoomPicker}>{Array.from({length:hiddenRoomCount},(_,index)=>index+1).map(room=><Pressable key={room} disabled={room>hiddenUnlockedRoom} onPress={()=>{setHiddenRoom(room);setHiddenRound(previous=>Math.max(Date.now(),previous+1));setHiddenFound([]);changeHiddenZoom(1);}} style={[styles.hiddenRoomTab,hiddenRoom===room&&styles.hiddenRoomTabActive,room>hiddenUnlockedRoom&&{opacity:0.45}]}><Text style={styles.modeText}>{room>hiddenUnlockedRoom?'🔒 ':''}{room===1?'Stue':room===2?'Drivhus':'Bageri'}</Text></Pressable>)}</View></View>
        <View style={styles.hiddenChecklist}>{hiddenTargetIds(hiddenRound,hiddenRoom).map(id=><Text key={id} style={[styles.hiddenListItem,hiddenFound.includes(id)&&styles.hiddenListFound]}>{hiddenFound.includes(id)?'✓ ':'○ '}{hiddenRoomObjects(hiddenRoom)[id].name}</Text>)}</View>
      </View>
      <View style={[styles.hiddenFullscreenBottom,{bottom:insets.bottom+8,left:insets.left+8,right:insets.right+8}]}><View style={styles.hiddenZoomControls}><Pressable accessibilityRole="button" accessibilityLabel="Zoom ud" style={styles.hiddenZoomButton} onPress={()=>changeHiddenZoom(hiddenZoom-0.5)}><Text style={styles.hiddenZoomGlyph}>−</Text></Pressable><Text style={styles.hiddenFullscreenHint}>{hiddenFound.length}/5 fundet · {Math.round(hiddenZoom*100)} %{hiddenFound.length===5?' · +5 Lysglimt ✨':''}</Text><Pressable accessibilityRole="button" accessibilityLabel="Zoom ind" style={styles.hiddenZoomButton} onPress={()=>changeHiddenZoom(hiddenZoom+0.5)}><Text style={styles.hiddenZoomGlyph}>+</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Ny jagt" style={styles.hiddenFullscreenButton} onPress={()=>{if(hiddenFound.length===5&&hiddenRoom<hiddenRoomCount)setHiddenRoom(previous=>previous+1);setHiddenRound(previous=>Math.max(Date.now(),previous+1));setHiddenFound([]);changeHiddenZoom(1);}}><Text style={styles.hiddenFullscreenButtonText}>{hiddenFound.length===5&&hiddenRoom<hiddenRoomCount?'Næste rum':'Ny jagt'}</Text></Pressable></View></View>
    </View>}
    {settingsLoaded&&!settings.introSeen&&<Intro onDone={()=>setSettings(current=>({...current,introSeen:true}))}/>}
    {dailyCelebration&&<View pointerEvents="none" style={styles.bonusOverlay}>
      <Animated.View style={{transform:[{scale:celebrationScale}],alignItems:'center'}}><Text style={styles.bonusStar}>⭐ ✨ ⭐</Text><Text style={styles.bonusCaption}>Dagens opgaver fuldført!</Text><Text style={styles.bonusCaption}>+20 Lysglimt ✨</Text></Animated.View>
    </View>}
    <View ref={view=>{effectSurface.current=view;}} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {flight&&(()=>{
        // Three looks: a faint ghost for hints, a spinning arc with a big star burst onto the
        // foundations, and a lifted hop with a squash and a small sparkle onto a column.
        const p=flightProgress,ghost=flight.mode==='hint',ace=!ghost&&flight.toFoundation,lean=flight.dx>=0?12:-12;
        const burst=p.interpolate({inputRange:[0,0.8,0.86,1],outputRange:[0,0,1,0]});
        const sparks=ace?[[-1,-1],[1,-1],[-1,1],[1,1],[0,-1.3],[0,1.3],[-1.3,0],[1.3,0]]:[[-1,-0.6],[1,-0.6],[0,-1]];
        return <>
        {ghost&&<Animated.View style={[styles.hintRing,{left:flight.from.x-4,top:flight.from.y-4,width:cardWidth+8,height:cardHeight+8,
          opacity:ringPulse.interpolate({inputRange:[0,1],outputRange:[0.45,1]}),
          transform:[{scale:ringPulse.interpolate({inputRange:[0,1],outputRange:[1,1.07]})}]}]}/>}
        <Animated.View style={{position:'absolute',left:flight.from.x,top:flight.from.y,width:cardWidth,height:cardHeight,
          ...(ghost?null:styles.flyingCard),
          opacity:ghost?p.interpolate({inputRange:[0,0.12,0.8,1],outputRange:[0,0.65,0.57,0]}):1,
          transform:[{translateX:p.interpolate({inputRange:[0,0.8,1],outputRange:[0,flight.dx,flight.dx]})},
            {translateY:ghost?p.interpolate({inputRange:[0,0.5,1],outputRange:[0,flight.dy*0.5-Math.min(34,Math.abs(flight.dy)*0.12+12),flight.dy]}):
              ace?p.interpolate({inputRange:[0,0.42,0.8,0.9,1],outputRange:[0,flight.dy*0.5-80,flight.dy,flight.dy-6,flight.dy]}):
              p.interpolate({inputRange:[0,0.4,0.8,0.9,1],outputRange:[0,flight.dy*0.4-30,flight.dy,flight.dy+6,flight.dy]})},
            {rotate:ghost?'0deg':ace?p.interpolate({inputRange:[0,0.8,1],outputRange:['0deg','360deg','360deg']}):
              p.interpolate({inputRange:[0,0.35,0.8,0.9,1],outputRange:['0deg',`${lean}deg`,`${-lean*0.3}deg`,'0deg','0deg']})},
            {scale:ghost?p.interpolate({inputRange:[0,0.5,1],outputRange:[1,1.11,0.95]}):
              ace?p.interpolate({inputRange:[0,0.42,0.8,0.9,1],outputRange:[1,1.35,0.92,1.06,1]}):
              p.interpolate({inputRange:[0,0.35,0.8,0.9,1],outputRange:[1,1.16,0.94,1.04,1]})}]}}>
          {flight.faceUp?<CardFace card={flight.card} width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle}/>:<CardBack width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle} back={settings.cardBack}/>}
          {!ghost&&flight.run.slice(1).map((next,index)=><View key={next.id} style={{position:'absolute',top:(index+1)*27,left:0}}>
            <CardFace card={next} width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle}/>
          </View>)}
          {ace&&<Animated.Text style={{position:'absolute',top:-14,right:-10,fontSize:25,color:'#fff1a5',textShadowColor:'#f4d866',textShadowRadius:10,opacity:p.interpolate({inputRange:[0,0.2,0.8,1],outputRange:[0,1,0.8,0]})}}>✦</Animated.Text>}
        </Animated.View>
        {!ghost&&<>
          <Animated.View style={[styles.hintRing,{left:flight.from.x+flight.dx-4,top:flight.from.y+flight.dy-4,width:cardWidth+8,height:cardHeight+8,opacity:burst,
            transform:[{scale:p.interpolate({inputRange:[0,0.8,1],outputRange:[0.9,0.9,ace?1.4:1.18]})}]}]}/>
          {sparks.map(([x,y])=><Animated.Text key={`${x}${y}`} style={{position:'absolute',left:flight.from.x+flight.dx+cardWidth/2-9,top:flight.from.y+flight.dy+(ace?cardHeight/2:0)-12,fontSize:ace?22:16,color:'#fff1a5',textShadowColor:'#f4d866',textShadowRadius:8,opacity:burst,
            transform:[{translateX:p.interpolate({inputRange:[0,0.8,1],outputRange:[0,0,x*cardWidth*(ace?0.95:0.7)]})},{translateY:p.interpolate({inputRange:[0,0.8,1],outputRange:[0,0,y*cardHeight*(ace?0.75:0.45)]})},
              {rotate:p.interpolate({inputRange:[0,0.8,1],outputRange:['0deg','0deg','90deg']})}]}}>{ace?'✦':'✧'}</Animated.Text>)}
        </>}
        </>;
      })()}
      {dragVisual&&<Animated.View style={{position:'absolute',left:dragVisual.x,top:dragVisual.y,
        width:cardWidth,height:cardHeight,zIndex:10000,elevation:100,
        transform:dragXY.getTranslateTransform()}}>
        <CardFace card={dragVisual.card} width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle}/>
        {dragVisual.run.slice(1).map((next,index)=><View key={next.id} style={{position:'absolute',top:(index+1)*27,left:0}}>
          <CardFace card={next} width={cardWidth} height={cardHeight} cardStyle={settings.cardStyle}/>
        </View>)}
      </Animated.View>}
    </View>
    {message&&screen!=='cards'&&<Pressable accessibilityRole="button" accessibilityLabel="Luk besked" onPress={()=>setMessage('')} style={[styles.notice,{top:insets.top+8},landscape&&{right:104+insets.right}]}>
      <Text style={styles.info}>{message} · Luk ×</Text>
    </Pressable>}
    <View style={[styles.nav,{height:78+navBottom,paddingBottom:navBottom},landscape&&styles.landscapeNav,landscape&&{width:92+insets.right,paddingRight:insets.right}]}>{tabs.map(tab=><Pressable key={tab.id} accessibilityRole="tab" disabled={autoRunning}
      accessibilityState={{selected:screen===tab.id,disabled:autoRunning}} onPress={()=>{stopVisualCue();setScreen(tab.id);setChosen(null);setMessage('');}}
      style={[styles.tab,landscape&&styles.landscapeTab]}><View style={screen===tab.id?styles.activeIcon:styles.inactiveIcon}><Image source={tab.icon} resizeMode="contain" style={styles.tabIcon}/>{tab.id==='quests'&&claimable>0&&<View style={styles.tabBadge}><Text style={styles.tabBadgeText}>{claimable}</Text></View>}</View>
      <Text style={[styles.tabText,screen===tab.id&&styles.activeLabel]}>{tab.label}</Text></Pressable>)}</View>
  </ImageBackground>;
}

const styles=StyleSheet.create({
  landscapeRoot:{flexDirection:'row'},
  landscapeHud:{right:undefined,width:258,height:86},
  landscapeGardenTools:{maxWidth:'90%',padding:5,gap:3},
  landscapeDock:{width:'100%',paddingHorizontal:5,paddingVertical:2,justifyContent:'center'},
  landscapeInfo:{fontSize:11,marginVertical:2},
  landscapeActions:{flexDirection:'row',flexWrap:'nowrap',gap:5,alignItems:'center'},
  landscapePiles:{marginTop:7},
  landscapeBoardContent:{paddingTop:2,paddingBottom:4},
  landscapeBoardTitle:{fontSize:19},
  landscapeNav:{width:92,height:'100%',flexDirection:'column',paddingBottom:0,paddingHorizontal:3,borderTopWidth:0,borderLeftWidth:4,borderLeftColor:'#d5a14c'},
  landscapeTab:{width:'100%',flex:1,paddingTop:0,gap:0},
  landscapeMiniLauncher:{top:12,right:110},
  chapterPicker:{position:'absolute',top:116,left:10,gap:4,zIndex:12,maxWidth:230,alignItems:'flex-start'},
  chapterChip:{borderColor:'#f0b22e',borderWidth:2.5,borderBottomWidth:4.5,borderBottomColor:'#c27f12',backgroundColor:'#fff5d8',shadowColor:'#3b2a0c',shadowOpacity:0.3,shadowRadius:3,shadowOffset:{width:0,height:2},elevation:4,overflow:'hidden',borderRadius:14,paddingHorizontal:11,paddingVertical:8},
  chapterChipActive:{backgroundColor:'#2c93de',borderColor:'#f7c742',borderBottomColor:'#b97a0f'},
  chapterChipLocked:{opacity:0.72},
  chapterChipText:{color:'#5a3e16',fontSize:12,fontWeight:'900'},
  lockedDecoration:{opacity:0.45},
  miniLauncher:{position:'absolute',top:118,right:16,zIndex:20,alignItems:'flex-end'},
  miniLauncherButton:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'#fff1cff5',borderColor:'#ddad57',borderWidth:3,borderRadius:18,padding:5,elevation:9},
  miniLauncherText:{color:'#285563',fontSize:13,fontWeight:'900'},
  miniLauncherList:{marginTop:5,backgroundColor:'#fff1cff9',borderColor:'#ddad57',borderWidth:3,borderRadius:16,padding:5,gap:4,elevation:10},
  miniLauncherItem:{paddingVertical:8,paddingHorizontal:12,backgroundColor:'#ffebbe',borderRadius:12},
  miniTabs:{flexDirection:'row',gap:6,paddingVertical:7,paddingHorizontal:6,alignItems:'center'},
  miniTab:{borderColor:'#f0b22e',borderWidth:2.5,borderBottomWidth:4.5,borderBottomColor:'#c27f12',backgroundColor:'#fff5d8',shadowColor:'#3b2a0c',shadowOpacity:0.3,shadowRadius:3,shadowOffset:{width:0,height:2},elevation:4,overflow:'hidden',paddingHorizontal:12,paddingVertical:7,borderRadius:16,minHeight:38,justifyContent:'center'},
  miniTabActive:{backgroundColor:'#2c93de',borderColor:'#f7c742',borderBottomColor:'#b97a0f'},
  miniGameContent:{alignItems:'center',gap:12,padding:12},
  glowGrid:{flexDirection:'row',flexWrap:'wrap',width:252,justifyContent:'center',gap:6},
  glowTile:{width:56,height:56,borderRadius:13,borderWidth:2,borderColor:'#d8ac63',backgroundColor:'#f9e5b8',alignItems:'center',justifyContent:'center'},
  glowSymbol:{fontSize:30},
  glowForest:{width:310,maxWidth:'100%',height:340,borderRadius:18,overflow:'hidden',borderWidth:3,borderColor:'#a18451',backgroundColor:'#9fca94'},
  glowForestSpot:{position:'absolute',width:43,height:43,alignItems:'center',justifyContent:'center'},
  hiddenChecklist:{width:'100%',flexDirection:'row',flexWrap:'wrap',gap:5,justifyContent:'center'},
  hiddenRoomPicker:{flexDirection:'row',justifyContent:'center',gap:6,flexWrap:'wrap'},
  hiddenRoomTab:{paddingVertical:6,paddingHorizontal:9,backgroundColor:'#ffe8b6',borderWidth:1.5,borderColor:'#d7ab60',borderRadius:12},
  hiddenRoomTabActive:{backgroundColor:'#bee7ce',borderColor:'#568e77'},
  hiddenListItem:{fontSize:11,fontWeight:'800',color:'#513f31',backgroundColor:'#fff5d8',paddingHorizontal:8,paddingVertical:5,borderRadius:12},
  hiddenListFound:{color:'#247a4b',textDecorationLine:'line-through',backgroundColor:'#d1f1d4'},
  hiddenScene:{maxWidth:'100%',borderRadius:18,overflow:'hidden',borderWidth:3,borderColor:'#b78c55',backgroundColor:'#c9e2b8'},
  hiddenCanvas:{width:330,height:470},
  hiddenFullscreen:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:50,elevation:20,backgroundColor:'#2d382b'},
  hiddenFullscreenScene:{position:'absolute',top:0,right:0,bottom:0,left:0,overflow:'hidden'},
  hiddenFullscreenTop:{position:'absolute',left:8,right:8,top:38,gap:7,padding:8,borderRadius:16,backgroundColor:'#fff2d4e8'},
  hiddenFullscreenHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
  hiddenFullscreenTitle:{fontSize:17,fontWeight:'900',color:'#31505a',flexShrink:1},
  hiddenFullscreenButton:{borderRadius:12,borderWidth:1.5,borderColor:'#ac874e',backgroundColor:'#f8e1ae',minHeight:38,paddingHorizontal:12,justifyContent:'center',alignItems:'center'},
  hiddenFullscreenButtonText:{fontSize:12,fontWeight:'900',color:'#355965'},
  hiddenFullscreenBottom:{position:'absolute',bottom:20,left:8,right:8,borderRadius:16,backgroundColor:'#fff2d4eb',padding:8,gap:5},
  hiddenFullscreenHint:{color:'#385b60',fontSize:11,fontWeight:'800',textAlign:'center',flexShrink:1},
  hiddenZoomControls:{width:'100%',flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
  hiddenZoomButton:{width:42,height:38,borderRadius:12,backgroundColor:'#bfe8d0',borderColor:'#568b78',borderWidth:2,alignItems:'center',justifyContent:'center'},
  hiddenZoomGlyph:{color:'#275c50',fontSize:25,fontWeight:'900',lineHeight:29},
  hiddenSpot:{position:'absolute',width:38,height:38,alignItems:'center',justifyContent:'center'},
  hiddenSymbol:{fontSize:16,textShadowColor:'#342b22a0',textShadowRadius:3},
  hiddenSymbolFound:{opacity:0.65},
  hiddenCheck:{position:'absolute',right:0,bottom:0,color:'#27713e',fontWeight:'900',fontSize:15,backgroundColor:'#eaffde',borderRadius:12},
  modePicker:{gap:5,paddingVertical:2,paddingHorizontal:3},
  modeButton:{borderColor:'#f0b22e',borderWidth:2.5,borderBottomWidth:4.5,borderBottomColor:'#c27f12',backgroundColor:'#fff5d8',shadowColor:'#3b2a0c',shadowOpacity:0.3,shadowRadius:3,shadowOffset:{width:0,height:2},elevation:4,overflow:'hidden',borderRadius:14,paddingHorizontal:10,paddingVertical:8,minWidth:113},
  modeButtonActive:{backgroundColor:'#2c93de',borderColor:'#f7c742',borderBottomColor:'#b97a0f'},
  modeButtonLocked:{opacity:0.58},
  modeText:{fontWeight:'900',fontSize:12,color:'#31525b',textAlign:'center'},
  modeSmall:{fontWeight:'700',fontSize:11,color:'#6c5b42',textAlign:'center'},
  settingRow:{flexDirection:'row',gap:8,justifyContent:'center'},
  statGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'flex-start',width:'100%',marginVertical:8},
  statCell:{width:'33.3%',alignItems:'center',paddingVertical:6},statValue:{fontSize:20,fontWeight:'900',color:'#1c5663'},
  dayCell:{width:'14.28%',height:34,alignItems:'center',justifyContent:'center',borderRadius:17},
  achievement:{width:'100%',paddingVertical:5,borderTopWidth:1,borderTopColor:'#e8cf9a'},
  daySolved:{backgroundColor:'#bfe3b4'},dayToday:{borderWidth:2,borderColor:'#d79a32'},
  backChoice:{alignItems:'center',padding:5,borderRadius:12,borderWidth:2,borderColor:'#ddbf83',backgroundColor:'#fff2d3'},
  backChoiceActive:{borderColor:'#f0b22e',backgroundColor:'#d9efff',borderWidth:3},
  classicBack:{backgroundColor:'#31688b',borderRadius:7,borderWidth:4,borderColor:'#fffaf0'},
  brandIcon:{width:88,height:88,borderRadius:22,borderWidth:3,borderColor:'#f7d987'},
  brandTitle:{fontSize:20,fontWeight:'900',color:'#285563'},
  gloss:{position:'absolute',top:2,left:6,right:6,height:'42%',borderRadius:10,backgroundColor:'#ffffff59'},
  pressed:{transform:[{scale:0.95},{translateY:1}]},
  activeText:{color:'#ffffff',textShadowColor:'#15466e',textShadowRadius:2,textShadowOffset:{width:0,height:1}},
  flyingCard:{borderRadius:7,backgroundColor:'#fff9ed',shadowColor:'#0b1d1a',shadowOpacity:0.45,shadowRadius:10,shadowOffset:{width:0,height:8},elevation:18},
  hintRing:{position:'absolute',borderRadius:13,borderWidth:4,borderColor:'#ffde66',backgroundColor:'#fff3a028',shadowColor:'#fff7b1',shadowOpacity:0.95,shadowRadius:14,elevation:12},
  victory:{position:'absolute',top:'27%',left:12,right:12,zIndex:30,alignItems:'center',backgroundColor:'#fff3dff0',borderWidth:4,borderColor:'#eabf5f',borderRadius:24,padding:16,shadowColor:'#ffd36c',shadowOpacity:0.7,shadowRadius:18},
  victoryStars:{fontSize:18,fontWeight:'900',color:'#b68727',textAlign:'center',marginVertical:3},
  victoryText:{fontSize:28,fontWeight:'900',color:'#8c6220'},victorySubtitle:{fontSize:15,fontWeight:'700',color:'#35695c'},
  root:{flex:1,backgroundColor:'#f5ecd8'},garden:{flex:1,overflow:'hidden'},
  hud:{position:'absolute',top:14,left:16,right:16,height:92,backgroundColor:'#fff1cfef',borderRadius:23,borderWidth:4,borderColor:'#e5af55',shadowColor:'#4a2b17',shadowOpacity:0.3,shadowRadius:8,elevation:7},hudText:{position:'absolute',top:11,left:18,right:18},
  title:{fontSize:23,fontWeight:'900',color:'#1c5663',textShadowColor:'#fffaf0',textShadowRadius:2},gardenTools:{position:'absolute',bottom:8,alignSelf:'center',maxWidth:'96%',alignItems:'center',backgroundColor:'#fff4d9f5',padding:7,borderRadius:20,borderWidth:3,borderColor:'#e8b95f',gap:6,shadowColor:'#382b18',shadowRadius:8,shadowOpacity:0.28,elevation:6},decorButton:{minWidth:82,alignItems:'center',padding:4,backgroundColor:'#ffe6b0',borderRadius:13,borderWidth:2,borderColor:'#d9af64'},
  placedPicker:{alignItems:'center',gap:2},placedPickerLabel:{fontSize:12,fontWeight:'800',color:'#285563'},placedChip:{minHeight:34,paddingHorizontal:10,justifyContent:'center',borderRadius:12,backgroundColor:'#fff6dd',borderWidth:2,borderColor:'#cfa15e'},placedChipActive:{backgroundColor:'#bfe9ad',borderColor:'#38885d'},placedChipText:{fontSize:12,fontWeight:'800',color:'#35524d'},
  boardTitle:{fontSize:23,fontWeight:'800',textAlign:'center',color:'#fbeccf',textShadowColor:'#172a18',textShadowRadius:5,textShadowOffset:{width:0,height:2}},
  boardMeta:{color:'#fff1d5',textAlign:'center',fontWeight:'800',marginTop:5,alignSelf:'center',backgroundColor:'#183b34d8',borderWidth:1.5,borderColor:'#e4c586',borderRadius:12,paddingHorizontal:10,paddingVertical:2,overflow:'hidden'},boardInfo:{marginVertical:3,textAlign:'center',color:'#f8e8c5',fontWeight:'700',fontSize:12},
  feedbackMessage:{paddingHorizontal:9,borderRadius:9},
  invalidMessage:{backgroundColor:'#704533b8',borderWidth:1,borderColor:'#dbb385'},
  illustratedPanel:{backgroundColor:'#fff1cfef',borderRadius:24,borderWidth:4,borderColor:'#dfad55',shadowColor:'#49351f',shadowRadius:15,shadowOpacity:0.32,elevation:7,padding:5},settingsPanel:{alignItems:'center',width:'100%',maxWidth:380,padding:18,gap:10},sectionHeader:{alignItems:'center',width:'100%',maxWidth:420,padding:14,borderRadius:20,backgroundColor:'#fff1cfef',borderWidth:3,borderColor:'#dfad55'},panelCaption:{color:'#285563',fontSize:14,fontWeight:'800',textAlign:'center'},
  nav:{height:96,flexDirection:'row',backgroundColor:'#fff1d6',alignItems:'center',paddingHorizontal:6,paddingBottom:18,borderTopWidth:4,borderTopColor:'#d5a14c',shadowColor:'#49341f',shadowOpacity:0.22,shadowRadius:5,elevation:9},
  tab:{flex:1,justifyContent:'center',alignItems:'center',gap:1,paddingTop:3},selected:{backgroundColor:'#fce3a6'},
  activeIcon:{transform:[{scale:1.1}]},inactiveIcon:{opacity:0.86},tabIcon:{width:38,height:40},activeLabel:{color:'#123f71',fontWeight:'900'},
  tabText:{fontSize:11,color:'#604d30',fontWeight:'700'},
  tabBadge:{position:'absolute',top:-2,right:-8,minWidth:18,height:18,borderRadius:9,paddingHorizontal:4,alignItems:'center',justifyContent:'center',backgroundColor:'#c6384b',borderWidth:1.5,borderColor:'#fff6dd'},
  tabBadgeText:{color:'#fff',fontSize:10,fontWeight:'900'},
  board:{flex:1},boardContent:{paddingHorizontal:6,paddingTop:12,paddingBottom:10},piles:{flexDirection:'row',justifyContent:'space-between',marginTop:15},
  bottomControls:{width:'100%',alignItems:'center'},
  wideBottomControls:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6},
  bottomPiles:{flexDirection:'row',width:'100%',justifyContent:'space-around',alignItems:'center',gap:4},
  wideBottomPiles:{width:'55%'},
  solitaireDock:{paddingHorizontal:5,paddingTop:6,paddingBottom:4,alignItems:'center',backgroundColor:'#183b34e8',borderTopWidth:3,borderTopColor:'#f0b22e',borderTopLeftRadius:20,borderTopRightRadius:20},
  compactActions:{flexDirection:'row',width:'100%',justifyContent:'space-evenly',alignItems:'center',gap:4,marginTop:4},
  wideCompactActions:{width:'44%',marginTop:0},
  iconAction:{flex:1,maxWidth:92,minHeight:48,alignItems:'center',justifyContent:'center',borderColor:'#f0b22e',borderWidth:2.5,borderBottomWidth:4.5,borderBottomColor:'#c27f12',backgroundColor:'#fff5d8',shadowColor:'#3b2a0c',shadowOpacity:0.3,shadowRadius:3,shadowOffset:{width:0,height:2},elevation:4,overflow:'hidden',borderRadius:16,paddingVertical:2},
  iconActionDisabled:{opacity:0.38},
  iconActionGlyph:{fontSize:23,lineHeight:25,color:'#1f75c2',fontWeight:'900',textShadowColor:'#ffffff',textShadowRadius:2,textShadowOffset:{width:0,height:1}},
  iconActionLabel:{fontSize:11,color:'#5a3e16',fontWeight:'900'},
  drawZone:{backgroundColor:'#71532ca3',borderWidth:1.5,borderColor:'#f0ce89',borderRadius:13,padding:3,shadowColor:'#e7bb70',shadowOpacity:0.25,shadowRadius:4},
  foundationZone:{backgroundColor:'#20554eaf',borderWidth:1.5,borderColor:'#a6dbbf',borderRadius:13,padding:3,shadowColor:'#9dd6bb',shadowOpacity:0.25,shadowRadius:4,alignSelf:'center'},
  zoneLabels:{flexDirection:'row',gap:5,justifyContent:'space-around'},
  zoneCards:{flexDirection:'row',gap:5,justifyContent:'center'},
  zoneLabel:{fontSize:11,fontWeight:'900',color:'#fff3c9',textAlign:'center',letterSpacing:0.5,marginBottom:1,textShadowColor:'#132c25',textShadowRadius:4},
  columnCount:{position:'absolute',top:3,right:3,minWidth:24,height:24,paddingHorizontal:4,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'#174f5b',borderWidth:2,borderColor:'#ffe3a3',elevation:4},
  collapsedCount:{position:'absolute',top:2,right:2,minWidth:24,height:22,paddingHorizontal:4,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:'#8a5a1c',borderWidth:1.5,borderColor:'#ffe3a3',elevation:4},
  chosenCard:{borderWidth:3,borderColor:'#ffde66',borderRadius:8,backgroundColor:'#ffde6630',shadowColor:'#ffe680',shadowOpacity:0.9,shadowRadius:10,elevation:8},
  columnCountText:{color:'#fff8db',fontSize:12,fontWeight:'900'},
  slot:{borderRadius:8,alignItems:'center',justifyContent:'center'},emptySlot:{borderRadius:9,backgroundColor:'#194b47a8',borderWidth:2,borderColor:'#d7b775',shadowColor:'#091b1e',shadowOpacity:0.2,shadowRadius:3},emptyMark:{position:'absolute',fontSize:20,color:'#fff5d4',fontWeight:'900'},
  rank:{position:'absolute',top:5,left:4,fontWeight:'800',fontSize:12},info:{marginVertical:15,textAlign:'center',color:'#65573d'},
  actions:{flexDirection:'row',gap:7,justifyContent:'center',flexWrap:'wrap'},button:{padding:12,minHeight:44,backgroundColor:'#e9d6aa',borderRadius:9},
  questList:{alignItems:'center',padding:18,gap:14},quest:{width:'100%',maxWidth:420,minHeight:154,alignItems:'center',backgroundColor:'#fff3d6f5',borderRadius:21,borderWidth:4,borderColor:'#e0ab52',shadowColor:'#49351f',shadowRadius:9,shadowOpacity:0.28,elevation:5},questInner:{width:'100%',alignItems:'center',padding:17},
  questTitle:{fontSize:20,fontWeight:'900',color:'#205667'},
  questTabs:{flexDirection:'row',gap:5,justifyContent:'center',flexWrap:'wrap'},
  questTab:{borderColor:'#f0b22e',borderWidth:2.5,borderBottomWidth:4.5,borderBottomColor:'#c27f12',backgroundColor:'#fff5d8',shadowColor:'#3b2a0c',shadowOpacity:0.3,shadowRadius:3,shadowOffset:{width:0,height:2},elevation:4,overflow:'hidden',borderRadius:16,padding:10},
  questTabActive:{backgroundColor:'#2c93de',borderColor:'#f7c742',borderBottomColor:'#b97a0f'},
  questProgress:{height:14,width:'100%',maxWidth:320,backgroundColor:'#dcc9a1',borderRadius:9,borderWidth:2,borderColor:'#b99559',overflow:'hidden'},
  questProgressFill:{height:'100%',backgroundColor:'#7bbd80',borderRadius:8},
  questStatus:{color:'#5e5639',fontWeight:'800',marginTop:9,textAlign:'center'},
  bonusOverlay:{position:'absolute',top:'28%',left:18,right:18,alignItems:'center',justifyContent:'center',backgroundColor:'#fff0c6f5',borderRadius:24,borderWidth:4,borderColor:'#f3c95b',padding:20,zIndex:200,elevation:30},
  bonusStar:{fontSize:35,textAlign:'center'},
  bonusCaption:{fontSize:20,fontWeight:'900',color:'#806025',textAlign:'center'},
  notice:{position:'absolute',left:12,right:12,zIndex:60,elevation:25,minHeight:48,borderRadius:12,backgroundColor:'#fff7e5',borderWidth:1,borderColor:'#c8a16b',paddingHorizontal:10},
});
