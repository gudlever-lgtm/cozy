import React, {useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {autoTarget, legalMoves, maxRun} from '../../src/domain/solitaire/freecell';
import type {FreeCellMove, FreeCellState, Spot} from '../../src/domain/solitaire/freecell';
import type {Card} from '../../src/domain/solitaire/klondike';
import {DraggableCard} from './DraggableCard';
import type {CardBackStyle, CardStyle} from './nativeSettings';

type Measured = {measureInWindow:(callback:(x:number,y:number,width:number,height:number)=>void)=>void} | null;
type Chosen = {from:Spot;count:number};
type Props = {game:FreeCellState;cardWidth:number;cardHeight:number;cardStyle:CardStyle;back:CardBackStyle;
  doubleTap:boolean;hintMove:FreeCellMove|null;onMove:(move:FreeCellMove)=>void;onReject:(reason:string)=>void};
const STEP = 27; // same visible overlap as the Klondike columns and DraggableCard's dragged run

/** Four free cells and four foundations on top, eight face-up columns below. Tap, double tap or drag. */
export function FreeCellBoard({game,cardWidth,cardHeight,cardStyle,back,doubleTap,hintMove,onMove,onReject}:Props){
  const [chosen,setChosen] = useState<Chosen|null>(null);
  const [dragging,setDragging] = useState<number|null>(null);
  const targets = useRef<Record<string,Measured>>({});
  const key = (spot:Spot) => `${spot.kind}-${spot.index}`;

  function attempt(from:Spot,count:number,to:Spot){
    setChosen(null);
    if(from.kind===to.kind&&from.index===to.index)return;
    const move=legalMoves(game).find(m=>m.count===count&&key(m.from)===key(from)&&key(m.to)===key(to));
    if(move){onMove(move);return;}
    const limit=maxRun(game,to.kind==='column'&&!game.tableau[to.index].length);
    onReject(count>limit&&to.kind==='column'?`Kun ${limit} kort kan flyttes ad gangen`:'Ulovligt træk');
  }
  function tap(to:Spot,select?:Chosen){
    if(chosen)attempt(chosen.from,chosen.count,to);
    else if(select)setChosen(select);
  }
  function auto(from:Spot){
    setChosen(null);
    const move=autoTarget(game,from);
    if(move)onMove(move);else onReject('Ingen lovlig plads til dette kort');
  }
  function drop(from:Spot,count:number,x:number,y:number){
    const entries=Object.entries(targets.current).filter(([,view])=>view);
    let pending=entries.length,hit:string|null=null;
    entries.forEach(([id,view])=>view!.measureInWindow((left,top,w,h)=>{
      if(!hit&&x>=left&&x<=left+w&&y>=top&&y<=top+h)hit=id;
      if(--pending>0)return;
      if(!hit){onReject('Slip kortet på en bunke');return;}
      const [kind,index]=(hit as string).split('-');
      attempt(from,count,{kind:kind as Spot['kind'],index:Number(index)});
    }));
  }
  const marked=(from:Spot,at=0,length=1)=>(chosen&&key(chosen.from)===key(from)&&at>=length-chosen.count)||
    (hintMove&&key(hintMove.from)===key(from)&&at>=length-hintMove.count);
  function card(value:Card,from:Spot,count:number,run:Card[],at=0,length=1){
    // A run is only picked up when it is in order; otherwise just the bottom card moves.
    const ordered=count===1||run.every((c,i)=>i===0||(c.rank+1===run[i-1].rank&&(c.suit==='H'||c.suit==='D')!==(run[i-1].suit==='H'||run[i-1].suit==='D')));
    return <View style={{width:cardWidth,height:cardHeight}}>
      <DraggableCard card={value} width={cardWidth} height={cardHeight} cardStyle={cardStyle} back={back} run={run}
        onTap={()=>tap(from,ordered?{from,count}:undefined)}
        onDoubleTap={doubleTap&&ordered?()=>auto(from):undefined}
        onDragChange={active=>setDragging(active&&from.kind==='column'?from.index:null)}
        onDrop={ordered&&from.kind!=='foundation'?(x,y)=>drop(from,count,x,y):undefined}/>
      {marked(from,at,length)&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,styles.chosen]}/>}
    </View>;
  }
  const slot=(spot:Spot,content:React.ReactNode,mark:string)=><Pressable key={key(spot)} ref={view=>{targets.current[key(spot)]=view;}}
    onPress={()=>tap(spot)} accessibilityLabel={spot.kind==='cell'?`Fri celle ${spot.index+1}`:`Grundbunke ${spot.index+1}`}
    style={[styles.slot,{width:cardWidth,height:cardHeight}]}>
    {content??<><View style={[styles.empty,{width:cardWidth,height:cardHeight}]}/><Text style={styles.emptyMark}>{mark}</Text></>}
  </Pressable>;

  return <View style={styles.board}>
    <View style={styles.top}>
      <View style={styles.zone}><Text style={styles.label}>FRIE CELLER</Text><View style={styles.row}>
        {game.cells.map((value,index)=>{const spot:Spot={kind:'cell',index};
          return slot(spot,value?card(value,spot,1,[value]):null,'');})}
      </View></View>
      <View style={[styles.zone,styles.home]}><Text style={styles.label}>GRUNDBUNKER</Text><View style={styles.row}>
        {game.foundations.map((pile,index)=>{const spot:Spot={kind:'foundation',index};
          return slot(spot,pile.length?card(pile.at(-1)!,spot,1,[pile.at(-1)!]):null,'A');})}
      </View></View>
    </View>
    <View style={styles.columns}>{game.tableau.map((column,index)=>{const spot:Spot={kind:'column',index};
      return <Pressable key={index} ref={view=>{targets.current[key(spot)]=view;}} onPress={()=>tap(spot)} accessibilityLabel={`Kolonne ${index+1}`}
        style={{width:cardWidth,minHeight:cardHeight+STEP*6,zIndex:dragging===index?100:0}}>
        {column.map((value,at)=><View key={value.id} style={{marginTop:at?-cardHeight+STEP:0}}>
          {card(value,spot,column.length-at,column.slice(at),at,column.length)}
        </View>)}
        {!column.length&&<View style={[styles.empty,{width:cardWidth,height:cardHeight}]}/>}
      </Pressable>;})}
    </View>
  </View>;
}

const styles=StyleSheet.create({
  board:{gap:10},
  top:{flexDirection:'row',justifyContent:'space-between',gap:4},
  zone:{backgroundColor:'#71532ca3',borderWidth:1.5,borderColor:'#f0ce89',borderRadius:13,padding:3},
  home:{backgroundColor:'#20554eaf',borderColor:'#a6dbbf'},
  row:{flexDirection:'row',gap:3},
  label:{fontSize:10,fontWeight:'900',color:'#fff3c9',textAlign:'center',letterSpacing:0.5,marginBottom:1,textShadowColor:'#132c25',textShadowRadius:4},
  columns:{flexDirection:'row',justifyContent:'space-between'},
  slot:{borderRadius:8,alignItems:'center',justifyContent:'center'},
  empty:{borderRadius:9,backgroundColor:'#194b47a8',borderWidth:2,borderColor:'#d7b775'},
  emptyMark:{position:'absolute',fontSize:20,color:'#fff5d4',fontWeight:'900'},
  chosen:{borderWidth:3,borderColor:'#ffde66',borderRadius:8,backgroundColor:'#ffde6630'},
});
