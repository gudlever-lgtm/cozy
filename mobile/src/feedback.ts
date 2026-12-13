import {Platform,Vibration} from 'react-native';
import {createAudioPlayer,setAudioModeAsync} from 'expo-audio';
import type {AudioPlayer} from 'expo-audio';

const sources={
  card:require('../assets/sounds/card.wav'),
  foundation:require('../assets/sounds/foundation.wav'),
  error:require('../assets/sounds/error.wav'),
  coin:require('../assets/sounds/coin.wav'),
  win:require('../assets/sounds/win.wav'),
};
export type FeedbackName=keyof typeof sources;
const buzz:Record<FeedbackName,number|number[]>={card:8,foundation:14,error:[0,25,60,25],coin:18,win:[0,30,70,30,70,60]};
const players:Partial<Record<FeedbackName,AudioPlayer>>={};
let enabled={sound:true,haptics:true};
let ambient:AudioPlayer|null=null;
// Effects mix with the player's own music and stay quiet when the phone is on silent.
void setAudioModeAsync({playsInSilentMode:false,interruptionMode:'mixWithOthers'}).catch(()=>{});

export function configureFeedback(next:{sound:boolean;haptics:boolean}){enabled=next;}

/** Starts or pauses the quiet background loop. Call with false when the app leaves the foreground. */
export function setAmbient(on:boolean){
  try{
    if(on){
      if(!ambient){ambient=createAudioPlayer(require('../assets/sounds/ambient.wav'));ambient.loop=true;ambient.volume=0.22;}
      ambient.play();
    }else ambient?.pause();
  }catch{}
}

/** Never throws: a missing sound or vibrator must not disturb the game. */
export function feedback(name:FeedbackName){
  try{
    // ponytail: Android only. iOS ignores the duration and buzzes for 400 ms; use expo-haptics there if iOS ships.
    if(enabled.haptics&&Platform.OS==='android')Vibration.vibrate(buzz[name]);
    if(!enabled.sound)return;
    const player=players[name]??=createAudioPlayer(sources[name]);
    void player.seekTo(0).catch(()=>{});
    player.play();
  }catch{}
}
