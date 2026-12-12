import React,{useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {CozyButton} from './CozyButton';

const pages=[
  {icon:'🃏',title:'Velkommen til Cozy Solitaire',text:'Læg kabale, optjen Lysglimt ✨ og indret din egen have. Alt er gratis, uden reklamer.'},
  {icon:'👆',title:'Sådan flytter du kort',text:'Træk et kort hen på en bunke, eller dobbelttryk, så flyver det selv til nærmeste plads. Tryk på bunken nederst til venstre for at trække nye kort.'},
  {icon:'🔎',title:'Små hjælpere',text:'Mærket +3 på en kolonne viser skjulte kort. Tryk på det, eller hold fingeren på kolonnen. Tip viser et træk, og Fortryd tager det sidste tilbage.'},
  {icon:'🌷',title:'Haven og opgaverne',text:'Hver sejr giver Lysglimt. Brug dem på dekorationer og kortbagsider. Under Opgaver finder du daglige mål, dagens kabale og din statistik.'},
];

/** First-run walkthrough. Also reachable from Settings. */
export function Intro({onDone}:{onDone:()=>void}){
  const [page,setPage]=useState(0);
  const current=pages[page],last=page===pages.length-1;
  return <View style={styles.backdrop} accessibilityViewIsModal>
    <View style={styles.panel}>
      <Text style={styles.icon}>{current.icon}</Text>
      <Text style={styles.title}>{current.title}</Text>
      <Text style={styles.text}>{current.text}</Text>
      <Text style={styles.dots}>{pages.map((_,i)=>i===page?'●':'○').join(' ')}</Text>
      <View style={styles.row}>
        {!last&&<CozyButton label="Spring over" secondary onPress={onDone}/>}
        <CozyButton label={last?'Kom i gang':'Næste'} onPress={()=>last?onDone():setPage(page+1)}/>
      </View>
    </View>
  </View>;
}
const styles=StyleSheet.create({
  backdrop:{position:'absolute',left:0,right:0,top:0,bottom:0,zIndex:300,elevation:40,backgroundColor:'#1c2b25c8',alignItems:'center',justifyContent:'center',padding:18},
  panel:{width:'100%',maxWidth:380,alignItems:'center',gap:12,padding:22,borderRadius:24,borderWidth:4,borderColor:'#dfad55',backgroundColor:'#fff3d6'},
  icon:{fontSize:52},
  title:{fontSize:22,fontWeight:'900',color:'#1c5663',textAlign:'center'},
  text:{fontSize:16,lineHeight:23,fontWeight:'600',color:'#4b3f29',textAlign:'center'},
  dots:{fontSize:14,color:'#9a7a45',letterSpacing:2},
  row:{flexDirection:'row',gap:10},
});
