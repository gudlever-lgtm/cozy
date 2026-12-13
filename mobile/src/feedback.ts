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
// Android motors barely spin up below ~30 ms, so shorter buzzes are not felt on most phones.
const buzz:Record<FeedbackName,number|number[]>={card:30,foundation:40,error:[0,40,60,40],coin:50,win:[0,60,80,60,80,120]};
const players:Partial<Record<FeedbackName,AudioPlayer>>={};
let enabled={sound:true,haptics:true};
// Effects mix with the player's own music. iOS respects the silent switch; on Android expo-audio
// would mute everything unless the ringer is on "sound", but games there follow media volume.
void setAudioModeAsync({playsInSilentMode:Platform.OS==='android',interruptionMode:'mixWithOthers'}).catch(()=>{});

export function configureFeedback(next:{sound:boolean;haptics:boolean}){enabled=next;}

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
