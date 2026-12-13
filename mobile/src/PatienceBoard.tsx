import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {autoPatience, legal, variants} from '../../src/domain/solitaire/patience';
import type {Game, PMove} from '../../src/domain/solitaire/patience';
import {CardBack, DraggableCard} from './DraggableCard';
import type {CardBackStyle, CardStyle} from './nativeSettings';

type Props = {game:Game;width:number;height:number;cardStyle:CardStyle;back:CardBackStyle;
  doubleTap:boolean;hintMove:PMove|null;onMove:(move:PMove)=>void;onReject:(reason:string)=>void};
const RATIO = 270/190, GAP = 0.08, STEP = 0.27;

/** Any of the ten extra solitaires, laid out from its slots. Tap a card, then where it goes; double tap plays the best move. */
export function PatienceBoard({game,width,height,cardStyle,back,doubleTap,hintMove,onMove,onReject}:Props){
  const [chosen,setChosen] = useState<{from:number;at:number}|null>(null);
  const {slots} = variants[game.variant];
  const moves = legal(game);
  const spanX = Math.max(...slots.map(s=>s.x+1)), spanY = Math.max(...slots.map(s=>s.y+(s.h??1)));
  const cw = Math.min(66,width/(spanX*(1+GAP)),height/(spanY*RATIO*(1+GAP)));
  const ch = cw*RATIO;

  function tap(pile:number,at:number){
    if(chosen){
      const move=moves.find(m=>m.from===chosen.from&&m.at===chosen.at&&m.to===pile);
      setChosen(null);
      if(move)return onMove(move);
      if(chosen.from===pile&&chosen.at===at)return;
    }
    const use=moves.find(m=>m.from===pile&&m.to===pile); // the stock, or a redeal
    if(use)return onMove(use);
    const own=moves.filter(m=>m.from===pile&&m.at===at);
    // Clearing a card in the removal games takes one tap; anything with a choice of target is picked first.
    if(own.length===1&&['waste','discard'].includes(slots[own[0].to].kind))return onMove(own[0]);
    if(own.length)setChosen({from:pile,at});
    else onReject(chosen?'Ulovligt træk':'Kortet kan ikke flyttes nu');
  }
  function auto(pile:number,at:number){
    setChosen(null);
    const move=autoPatience(game,pile,at);
    if(move)onMove(move);else onReject('Ingen lovlig plads til dette kort');
  }
  const marked=(pile:number,at:number)=>(chosen?.from===pile&&at>=chosen.at)||
    (hintMove&&((hintMove.from===pile&&at>=hintMove.at)||(hintMove.to===pile&&at===game.piles[pile].length-1)));

  return <View style={{width:spanX*cw*(1+GAP),height:spanY*ch*(1+GAP),alignSelf:'center'}}>
    {slots.map((slot,pile)=>{
      const cards=game.piles[pile];
      const left=slot.x*cw*(1+GAP),top=slot.y*ch*(1+GAP);
      const label=slot.kind==='foundation'?'A':slot.kind==='discard'?'✓':slot.kind==='stock'&&moves.some(m=>m.from===pile&&m.to===pile)?'↻':'';
      const step=slot.fan&&cards.length>1?Math.min(ch*STEP,((slot.h??1)*ch-ch)/(cards.length-1)):0;
      // Only fanned piles show more than their top card; a stock shows its back and a count.
      const shown=slot.fan?cards.map((_,i)=>i):cards.length?[cards.length-1]:[];
      if(slot.under&&!cards.length)return null; // a cleared peak or pyramid spot leaves no outline
      return <Pressable key={pile} onPress={()=>tap(pile,Math.max(0,cards.length-1))} accessibilityLabel={`${{stock:'Bunke',waste:'Vendt',foundation:'Grundbunke',discard:'Afleveret',tableau:'Bunke',cell:'Reserve'}[slot.kind]} ${pile+1}`}
        style={{position:'absolute',left,top,width:cw,minHeight:ch}}>
        {!cards.length&&<View style={[styles.slot,{width:cw,height:ch}]}><View style={[styles.empty,{width:cw,height:ch}]}/><Text style={styles.mark}>{label}</Text></View>}
        {slot.kind==='stock'&&cards.length>0?<View><CardBack width={cw} height={ch} cardStyle={cardStyle} back={back}/>
          <View pointerEvents="none" style={styles.count}><Text style={styles.countText}>{cards.length}</Text></View></View>:
        shown.map((at,i)=><View key={cards[at].id} style={{position:i?'absolute':'relative',top:at*step,left:0}}>
          <DraggableCard card={cards[at]} width={cw} height={ch} cardStyle={cardStyle} back={back}
            onTap={()=>cards[at].up?tap(pile,at):onReject('Kortet er ikke vendt')}
            onDoubleTap={doubleTap&&cards[at].up?()=>auto(pile,at):undefined}/>
          {marked(pile,at)&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.chosen]}/>}
        </View>)}
        {slot.kind==='discard'&&cards.length>0&&<View pointerEvents="none" style={styles.count}><Text style={styles.countText}>{cards.length}</Text></View>}
      </Pressable>;
    })}
  </View>;
}

const styles=StyleSheet.create({
  slot:{borderRadius:8,alignItems:'center',justifyContent:'center'},
  empty:{borderRadius:9,backgroundColor:'#194b47a8',borderWidth:2,borderColor:'#d7b775'},
  mark:{position:'absolute',fontSize:20,color:'#fff5d4',fontWeight:'900'},
  chosen:{borderWidth:3,borderColor:'#ffde66',borderRadius:8,backgroundColor:'#ffde6630'},
  count:{position:'absolute',right:-4,top:-6,minWidth:22,height:22,borderRadius:11,paddingHorizontal:4,backgroundColor:'#1f4d8f',borderWidth:2,borderColor:'#f0b22e',alignItems:'center',justifyContent:'center'},
  countText:{color:'#fff9e7',fontSize:11,fontWeight:'900'},
});
