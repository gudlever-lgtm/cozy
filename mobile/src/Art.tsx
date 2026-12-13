import React from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';
import type {TextStyle} from 'react-native';

// Hand-painted UI art (2026-12-13). Icons are 192 px squares, textures 512 px seamless tiles.
export const icons={
  lock:require('../assets/ui/icon-lock.webp'),
  glow:require('../assets/ui/icon-lysglimt.webp'),
  undo:require('../assets/ui/icon-undo.webp'),
  hint:require('../assets/ui/icon-hint.webp'),
  auto:require('../assets/ui/icon-auto.webp'),
  newGame:require('../assets/ui/icon-newgame.webp'),
  daily:require('../assets/ui/icon-daily.webp'),
  week:require('../assets/ui/icon-week.webp'),
  trophy:require('../assets/ui/icon-trophy.webp'),
  stats:require('../assets/ui/icon-stats.webp'),
  sound:require('../assets/ui/icon-sound.webp'),
  vibration:require('../assets/ui/icon-vibration.webp'),
};
export type IconName=keyof typeof icons;
const parchment=require('../assets/ui/parchment.webp');
const wood=require('../assets/ui/wood.webp');

export function UiIcon({name,size=24}:{name:IconName;size?:number}){
  return <Image source={icons[name]} resizeMode="contain" accessibilityElementsHidden importantForAccessibility="no" style={{width:size,height:size}}/>;
}

/** Fills its parent with a repeating texture. The parent needs overflow:'hidden' and its own radius. */
export function Texture({kind='paper'}:{kind?:'paper'|'wood'}){
  return <Image pointerEvents="none" source={kind==='wood'?wood:parchment} resizeMode="repeat" style={StyleSheet.absoluteFill}/>;
}

/** An amount of Lysglimt: the number followed by the painted firefly light. */
export function Glow({amount,style,size=18,prefix=''}:{amount:number|string;style?:TextStyle|TextStyle[];size?:number;prefix?:string}){
  return <View style={styles.row}><Text style={style}>{prefix}{amount}</Text><UiIcon name="glow" size={size}/></View>;
}

/** A label with an icon in front, such as a lock on a locked chapter. */
export function IconLabel({icon,label,style,size=16}:{icon:IconName;label:string;style?:TextStyle|(TextStyle|false|undefined)[];size?:number}){
  return <View style={styles.row}><UiIcon name={icon} size={size}/><Text style={style}>{label}</Text></View>;
}

const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3}});
