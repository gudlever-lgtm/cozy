import React, {useEffect, useRef, useState} from 'react';
import {Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {applyFreeCell, freeCellAuto, freeCellHint, freeCellLegal, freeCellRun, freeCellStuck, freeCellWon, newFreeCell, undoFreeCell} from '../../src/domain/solitaire/freecell';
import type {FreeCellFrom, FreeCellMove, FreeCellState, FreeCellTo} from '../../src/domain/solitaire/freecell';
import type {Card} from '../../src/domain/solitaire/klondike';
import {CardFace} from './DraggableCard';
import {CozyButton} from './CozyButton';
import {feedback} from './feedback';
import {readFreeCell, writeFreeCell} from './nativeFreecell';
import type {CardStyle} from './nativeSettings';

const ranks:Record<number,string>={1:'A',11:'J',12:'Q',13:'K'};
const suitSign:Record<string,string>={C:'♣',D:'♦',H:'♥',S:'♠'};
const label=(card:Card)=>`${ranks[card.rank]??card.rank} ${suitSign[card.suit]}`;
const DOUBLE_TAP_MS=380;

export function FreeCell({width,height,cardStyle,onWin,onExit}:{
  width:number;height:number;cardStyle:CardStyle;onWin:(seed:number,moves:number)=>void;onExit:()=>void;
}){
  const [state,setState]=useState<FreeCellState|null>(null);
  const [selected,setSelected]=useState<FreeCellFrom|null>(null);
  const [hintId,setHintId]=useState<string|null>(null);
  const [message,setMessage]=useState('');
  const lastTap=useRef({id:'',time:0});
  const hintTimer=useRef<ReturnType<typeof setTimeout>|null>(null);

  useEffect(()=>{
    let alive=true;
    // An unreadable save is not worth an error screen: deal a fresh game instead.
    readFreeCell().catch(()=>null).then(saved=>{if(alive)setState(saved??newFreeCell(Date.now()));});
    return ()=>{alive=false;if(hintTimer.current)clearTimeout(hintTimer.current);};
  },[]);
  useEffect(()=>{if(state)void writeFreeCell(state).catch(()=>{});},[state]);

  if(!state)return <View style={{flex:1}}/>;
  const game=state; // narrowed copy for the closures below
  const won=freeCellWon(game),stuck=!won&&freeCellStuck(game);

  // Never wider than the spec, but in landscape the height is the tighter limit.
  const cw=Math.max(24,Math.min(Math.floor((width-18)/8)-2,Math.floor(height*0.2/1.4)));
  const ch=Math.round(cw*1.4);
  const buttonsHeight=width<376?104:52; // four 90 px buttons wrap to two rows on narrow screens
  const room=height-(26+ch+10+20+buttonsHeight+12);
  const tallest=Math.max(...game.columns.map(column=>column.length));
  const overlap=tallest>1?Math.max(12,Math.min(ch*0.36,(room-ch)/(tallest-1))):0;

  const selectedIds=new Set((selected&&freeCellRun(game,selected)||[]).map(card=>card.id));
  const fail=(text:string)=>{feedback('error');setMessage(text);};

  function play(move:FreeCellMove){
    const next=applyFreeCell(game,move);
    lastTap.current.id=''; // the tap that completed a move must not start a double tap
    setState(next);setSelected(null);setHintId(null);setMessage('');
    if(freeCellWon(next)){feedback('win');onWin(next.seed,next.moves);} // a won game accepts no more moves, so this fires once per seed
    else feedback(move.to.kind==='foundation'?'foundation':'card');
  }
  function restart(){setState(newFreeCell(Date.now()));setSelected(null);setHintId(null);setMessage('');}
  function undo(){setState(undoFreeCell(game));setSelected(null);setHintId(null);setMessage('');}
  function askRestart(){
    if(game.moves===0||won||Platform.OS==='web')return restart();
    Alert.alert('Nyt spil?','Det igangværende spil går tabt.',[{text:'Annuller',style:'cancel'},{text:'Nyt spil',onPress:restart}]);
  }
  function hint(){
    const move=freeCellHint(game);
    const card=move&&freeCellRun(game,move.from)?.[0];
    if(!card)return setMessage('Ingen tip lige nu');
    setSelected(null);setMessage('');setHintId(card.id);
    if(hintTimer.current)clearTimeout(hintTimer.current);
    hintTimer.current=setTimeout(()=>setHintId(null),1500);
  }

  function tapCard(card:Card,from:FreeCellFrom,to:FreeCellTo){
    if(won)return;
    const now=Date.now(),double=lastTap.current.id===card.id&&now-lastTap.current.time<DOUBLE_TAP_MS;
    lastTap.current={id:double?'':card.id,time:now};
    if(double){
      const move=freeCellAuto(game,from);
      setSelected(null);
      return move?play(move):fail('Kortet kan ikke flyttes');
    }
    if(selected&&selectedIds.has(card.id)&&freeCellRun(game,selected)![0].id===card.id)return setSelected(null);
    if(selected&&freeCellLegal(game,{from:selected,to}))return play({from:selected,to});
    // Not a destination, so the tap picks this card up instead (if it can be picked up).
    const movable=!!freeCellRun(game,from);
    // Only a pile's top card is a plausible destination; tapping deeper just changes the selection.
    const top=from.kind==='cell'||from.at===game.columns[from.index].length-1;
    if((selected&&top)||!movable)fail(movable?'Det træk er ikke tilladt':'Kortene ligger ikke i rækkefølge');
    else setMessage('');
    setSelected(movable?from:null);
  }
  function tapSlot(targets:FreeCellTo[]){
    if(!selected||won)return;
    const to=targets.find(target=>freeCellLegal(game,{from:selected,to:target}));
    if(to)play({from:selected,to});else{fail('Det træk er ikke tilladt');setSelected(null);}
  }

  const face=(card:Card,from:FreeCellFrom|null,to:FreeCellTo)=><Pressable key={card.id} accessibilityRole="button" accessibilityLabel={label(card)}
    accessibilityState={{selected:selectedIds.has(card.id)}} onPress={()=>from?tapCard(card,from,to):tapSlot([to])} style={{width:cw,height:ch}}>
    <CardFace card={card} width={cw} height={ch} cardStyle={cardStyle}/>
    {(selectedIds.has(card.id)||hintId===card.id)&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.glow,hintId===card.id&&styles.hintGlow]}/>}
  </Pressable>;
  const slot=(key:string,name:string,sign:string,onPress:()=>void)=><Pressable key={key} accessibilityRole="button" accessibilityLabel={name}
    onPress={onPress} style={[styles.slot,{width:cw,height:ch}]}><Text style={styles.slotSign}>{sign}</Text></Pressable>;
  const foundationTargets=game.foundations.map((_,index):FreeCellTo=>({kind:'foundation',index}));
  const gap=<View style={{width:2}}/>;

  return <View style={{flex:1,width,alignItems:'center'}}>
    <Text accessibilityRole="header" style={styles.header}>FreeCell · Flytninger: {game.moves}</Text>
    <View style={styles.row}>
      {game.cells.map((card,index)=><View key={`cell${index}`} style={styles.cell}>
        {card?face(card,{kind:'cell',index},{kind:'cell',index}):slot(`c${index}`,'Fri celle','',()=>tapSlot([{kind:'cell',index}]))}
      </View>)}
      {gap}
      {game.foundations.map((pile,index)=><View key={`foundation${index}`} style={styles.cell}>
        {pile.length?face(pile[pile.length-1],null,{kind:'foundation',index}):slot(`f${index}`,'Målbunke','A',()=>tapSlot(foundationTargets))}
      </View>)}
    </View>
    <Text numberOfLines={1} accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>
    <ScrollView style={{flex:1,alignSelf:'stretch'}} contentContainerStyle={{alignItems:'center',paddingBottom:6}}>
      <View style={styles.row}>
        {game.columns.map((column,index)=><Pressable key={index} accessibilityLabel={`Kolonne ${index+1}`} onPress={()=>tapSlot([{kind:'column',index}])}
          style={[styles.cell,{width:cw+2,height:ch+Math.max(0,column.length-1)*overlap}]}>
          {!column.length&&<View style={[styles.slot,{width:cw,height:ch}]}/>}
          {column.map((card,at)=><View key={card.id} style={{position:'absolute',left:1,top:at*overlap}}>
            {face(card,{kind:'column',index,at},{kind:'column',index})}
          </View>)}
        </Pressable>)}
      </View>
    </ScrollView>
    {(won||stuck)&&<View style={styles.panel}>
      <Text style={styles.panelTitle}>{won?'Tillykke!':'Ingen træk tilbage'}</Text>
      {won&&<Text style={styles.panelText}>Løst på {game.moves} flytninger</Text>}
      <View style={styles.buttons}>
        {stuck&&<CozyButton compact secondary label="Fortryd" disabled={!game.history.length} onPress={undo}/>}
        <CozyButton compact label="Nyt spil" onPress={restart}/>
      </View>
    </View>}
    <View style={styles.buttons}>
      <CozyButton compact secondary label="Fortryd" disabled={won||!game.history.length} onPress={undo}/>
      <CozyButton compact secondary label="Tip" disabled={won} onPress={hint}/>
      <CozyButton compact label="Nyt spil" onPress={askRestart}/>
      <CozyButton compact secondary label="Klondike" onPress={onExit}/>
    </View>
  </View>;
}

const styles=StyleSheet.create({
  header:{height:26,lineHeight:26,color:'#fff1d5',fontSize:15,fontWeight:'900'},
  row:{flexDirection:'row',justifyContent:'center'},
  cell:{marginHorizontal:1},
  message:{height:20,lineHeight:20,color:'#fff1d5',fontSize:12,fontWeight:'700'},
  slot:{borderRadius:7,borderWidth:1.5,borderColor:'#e8c98a',backgroundColor:'#1f4d43',alignItems:'center',justifyContent:'center'},
  slotSign:{color:'#e8c98a',fontSize:16,fontWeight:'900',opacity:0.7},
  glow:{borderRadius:7,borderWidth:3,borderColor:'#dfad55'},
  hintGlow:{borderColor:'#fff3d6',backgroundColor:'#dfad5555'},
  panel:{position:'absolute',top:'30%',alignSelf:'center',minWidth:230,padding:14,borderRadius:16,borderWidth:3,borderColor:'#dfad55',backgroundColor:'#fff3d6',alignItems:'center',elevation:8},
  panelTitle:{color:'#5a3e16',fontSize:20,fontWeight:'900'},
  panelText:{color:'#5a3e16',fontSize:13,fontWeight:'700',marginTop:2},
  buttons:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center'},
});
