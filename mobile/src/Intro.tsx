import React,{useState} from 'react';
import {Image,StyleSheet,Text,View} from 'react-native';
import {CozyButton} from './CozyButton';
import {color,font,shape} from './theme';
import {Texture} from './Art';

const pages=[
  {icon:require('../assets/illustrations/nav-icon-0.webp'),title:'Velkommen til Cozy Solitaire',text:'Læg kabale, optjen Lysglimt og indret din egen have. Alt er gratis, uden reklamer.'},
  {icon:require('../assets/illustrations/nav-icon-1.webp'),title:'Sådan flytter du kort',text:'Træk et kort hen på en bunke, eller dobbelttryk, så flyver det selv til nærmeste plads. Tryk på bunken nederst til venstre for at trække nye kort.'},
  {icon:require('../assets/illustrations/nav-icon-2.webp'),title:'Små hjælpere',text:'Mærket +3 på en kolonne viser skjulte kort. Tryk på det, eller hold fingeren på kolonnen. Tip viser et træk, og Fortryd tager det sidste tilbage.'},
  {icon:require('../assets/illustrations/nav-icon-3.webp'),title:'Haven og opgaverne',text:'Hver sejr giver Lysglimt. Brug dem på dekorationer og kortbagsider. Under Opgaver finder du daglige mål, dagens kabale og din statistik.'},
];

/** First-run walkthrough. Also reachable from Settings. */
export function Intro({onDone}:{onDone:()=>void}){
  const [page,setPage]=useState(0);
  const current=pages[page],last=page===pages.length-1;
  return <View style={styles.backdrop} accessibilityViewIsModal>
    <View style={styles.panel}><Texture/>
      <Image source={current.icon} resizeMode="contain" style={styles.icon}/>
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
  backdrop:{position:'absolute',left:0,right:0,top:0,bottom:0,zIndex:300,elevation:40,backgroundColor:'#2a1b10b0',alignItems:'center',justifyContent:'center',padding:18},
  panel:{...shape.panel,width:'100%',maxWidth:380,alignItems:'center',gap:12,padding:22},
  icon:{width:64,height:80},
  title:{fontSize:26,fontFamily:font.title,color:color.ink,textAlign:'center'},
  text:{fontSize:16,lineHeight:23,fontFamily:font.body,color:color.inkSoft,textAlign:'center'},
  dots:{fontSize:14,color:color.rim,letterSpacing:2},
  row:{flexDirection:'row',gap:10},
});
