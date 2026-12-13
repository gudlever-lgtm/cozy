import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {color, font} from './theme';
import {Texture, UiIcon} from './Art';
import type {IconName} from './Art';

export function CozyButton({label,onPress,wide=false,secondary=false,compact=false,disabled=false}:{
  label:string;onPress:()=>void;wide?:boolean;secondary?:boolean;compact?:boolean;disabled?:boolean;
}){
  const w=wide?212:compact?90:104;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.button,secondary?styles.secondary:styles.primary,{width:w,opacity:disabled?0.45:1,transform:[{translateY:pressed&&!disabled?2:0}]},pressed&&!disabled&&styles.pressed]}>
    {secondary&&<Texture/>}
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label,{color:secondary?color.ink:color.onMoss}]}>{label}</Text>
  </Pressable>;
}

// Moss primary and parchment secondary, both drawn in code so they never stretch.
const styles=StyleSheet.create({
  button:{overflow:'hidden',height:46,marginVertical:1,borderRadius:14,borderWidth:2,borderBottomWidth:5,justifyContent:'center',alignItems:'center',paddingHorizontal:6,shadowColor:color.shadow,shadowOpacity:0.3,shadowRadius:4,shadowOffset:{width:0,height:2},elevation:4},
  primary:{backgroundColor:color.moss,borderColor:color.mossDark,borderBottomColor:color.mossShadow},
  secondary:{backgroundColor:color.parchment,borderColor:color.rim,borderBottomColor:color.parchmentEdge},
  pressed:{borderBottomWidth:3,elevation:1},
  label:{fontFamily:font.bold,fontSize:14},
  track:{flexDirection:'row',alignSelf:'stretch',padding:3,gap:3,borderRadius:12,backgroundColor:color.parchmentDeep},
  segment:{flex:1,minHeight:40,borderRadius:9,justifyContent:'center',alignItems:'center',paddingHorizontal:2},
  segmentOn:{backgroundColor:color.moss,shadowColor:color.mossShadow,shadowOpacity:0.5,shadowRadius:0,shadowOffset:{width:0,height:2},elevation:2},
  segmentText:{fontFamily:font.bold,fontSize:12,color:color.inkSoft},
  toggleRow:{flexDirection:'row',alignSelf:'stretch',alignItems:'center',justifyContent:'space-between',gap:10,minHeight:46,borderTopWidth:1,borderTopColor:color.parchmentEdge,borderStyle:'dashed'},
  toggleLabel:{flex:1,fontFamily:font.body,fontSize:14,color:color.ink},
  switch:{width:46,height:26,borderRadius:13,backgroundColor:'#cdb88a'},
  knob:{position:'absolute',top:3,left:3,width:20,height:20,borderRadius:10,backgroundColor:color.parchment,elevation:2,shadowColor:color.shadow,shadowOpacity:0.4,shadowRadius:1,shadowOffset:{width:0,height:1}},
});

/** One choice out of a few, as a sunken parchment track with a moss pill on the chosen one. */
export function Segmented<T extends string|number>({options,value,onChange}:{options:readonly {id:T;label:string}[];value:T;onChange:(id:T)=>void}){
  return <View accessibilityRole="radiogroup" style={styles.track}>{options.map(option=>{const on=option.id===value;return <Pressable key={String(option.id)}
    accessibilityRole="radio" accessibilityState={{selected:on}} accessibilityLabel={option.label} onPress={()=>onChange(option.id)} style={[styles.segment,on&&styles.segmentOn]}>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.segmentText,on&&{color:color.onMoss}]}>{option.label}</Text></Pressable>;})}</View>;
}

/** A settings row: label on the left, an on/off switch on the right. */
export function Toggle({label,value,onChange,disabled=false,icon}:{label:string;value:boolean;onChange:(next:boolean)=>void;disabled?:boolean;icon?:IconName}){
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{checked:value,disabled}} disabled={disabled}
    onPress={()=>onChange(!value)} style={[styles.toggleRow,disabled&&{opacity:0.45}]}>
    {icon&&<UiIcon name={icon} size={28}/>}<Text style={styles.toggleLabel}>{label}</Text>
    <View style={[styles.switch,value&&{backgroundColor:color.moss}]}><View style={[styles.knob,value&&{left:23}]}/></View>
  </Pressable>;
}
