import React,{useEffect,useMemo,useRef} from 'react';
import {Animated,Easing,StyleSheet} from 'react-native';

const glyphs=['♠','♥','♦','♣','✦','✨'];
const colors=['#194557','#c6384b','#c6384b','#194557','#f3c95b','#fff1a5'];

/** Card suits and stars rain over the table after a win. One native-driven value moves every piece. */
export function Confetti({width,height,pieces=36}:{width:number;height:number;pieces?:number}){
  const progress=useRef(new Animated.Value(0)).current;
  const layout=useMemo(()=>Array.from({length:pieces},(_,i)=>{
    // Deterministic scatter: no state, same look on every render.
    const r=(n:number)=>{const x=Math.sin((i+1)*n)*10000;return x-Math.floor(x);};
    return {x:r(12.9)*width,drift:(r(78.2)-0.5)*90,start:r(37.7)*0.45,size:18+r(4.1)*18,spin:(r(9.3)>0.5?1:-1)*(360+r(5.5)*540),glyph:i%glyphs.length};
  }),[pieces,width]);
  useEffect(()=>{
    const animation=Animated.loop(Animated.timing(progress,{toValue:1,duration:4200,easing:Easing.linear,useNativeDriver:true}),{iterations:3});
    animation.start();
    return ()=>animation.stop();
  },[progress]);
  return <Animated.View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {layout.map((piece,i)=>{
      const end=Math.min(1,piece.start+0.55);
      return <Animated.Text key={i} style={{position:'absolute',left:piece.x,top:-40,fontSize:piece.size,color:colors[piece.glyph],textShadowColor:'#2b1d0b66',textShadowRadius:3,
        opacity:progress.interpolate({inputRange:[0,piece.start,piece.start+0.01,end-0.08,end,1],outputRange:[0,0,1,1,0,0]}),
        transform:[
          {translateY:progress.interpolate({inputRange:[0,piece.start,end,1],outputRange:[0,0,height+80,height+80]})},
          {translateX:progress.interpolate({inputRange:[0,piece.start,end,1],outputRange:[0,0,piece.drift,piece.drift]})},
          {rotate:progress.interpolate({inputRange:[0,piece.start,end,1],outputRange:['0deg','0deg',`${piece.spin}deg`,`${piece.spin}deg`]})},
        ]}}>{glyphs[piece.glyph]}</Animated.Text>;
    })}
  </Animated.View>;
}
