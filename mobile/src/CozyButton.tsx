import React from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';

const premiumButton=require('../assets/illustrations/button-premium.webp');

export function CozyButton({label,onPress,wide=false,secondary=false,compact=false,disabled=false}:{
  label:string;onPress:()=>void;wide?:boolean;secondary?:boolean;compact?:boolean;disabled?:boolean;
}){
  const w=wide?212:compact?90:104;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.button,{width:w,opacity:disabled?0.42:1,transform:[{scale:pressed&&!disabled?0.94:1},{translateY:pressed&&!disabled?1:0}]}]}>
    {secondary?<View style={styles.secondary}><View style={styles.gloss}/></View>
      :<Image source={premiumButton} resizeMode="stretch" style={styles.background}/>}
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label,secondary?styles.secondaryLabel:styles.primaryLabel]}>{label}</Text>
  </Pressable>;
}

const styles=StyleSheet.create({
  button:{height:48,justifyContent:'center',alignItems:'center'},
  background:{width:'100%',height:'100%'},
  // Cream twin of the premium button: same gold rim, a raised bottom edge and a gloss.
  secondary:{position:'absolute',top:3,bottom:3,left:3,right:3,borderRadius:20,borderWidth:3,borderBottomWidth:5,borderColor:'#f0b22e',borderBottomColor:'#c27f12',backgroundColor:'#fff5d8',overflow:'hidden',shadowColor:'#3b2a0c',shadowOpacity:0.3,shadowRadius:3,shadowOffset:{width:0,height:2},elevation:4},
  gloss:{position:'absolute',top:1,left:8,right:8,height:'42%',borderRadius:12,backgroundColor:'#ffffff66'},
  label:{position:'absolute',left:6,right:6,textAlign:'center',fontSize:13,fontWeight:'900',textShadowOffset:{width:0,height:1},textShadowRadius:1},
  primaryLabel:{color:'#fff9e7',textShadowColor:'#17354b'},
  secondaryLabel:{color:'#5a3e16',textShadowColor:'#fffaf0'},
});
