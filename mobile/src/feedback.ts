import {Platform,Vibration} from 'react-native';
import {createAudioPlayer,setAudioModeAsync} from 'expo-audio';
import {AndroidHaptics,performAndroidHapticsAsync} from 'expo-haptics';
import type {AudioPlayer} from 'expo-audio';

const sources={
  card:require('../assets/sounds/card.wav'),
  foundation:require('../assets/sounds/foundation.wav'),
  error:require('../assets/sounds/error.wav'),
  coin:require('../assets/sounds/coin.wav'),
  win:require('../assets/sounds/win.wav'),
};
export type FeedbackName=keyof typeof sources;
// Android drops plain Vibrator calls (no usage) on many phones, so use the system's touch haptics
// like the keyboard does. Confirm/Reject need Android 11; older phones fall back to Long_Press.
const haptic:Record<FeedbackName,AndroidHaptics>={card:AndroidHaptics.Virtual_Key,foundation:AndroidHaptics.Keyboard_Tap,error:AndroidHaptics.Reject,coin:AndroidHaptics.Confirm,win:AndroidHaptics.Confirm};
const players:Partial<Record<FeedbackName,AudioPlayer>>={};
let enabled={sound:true,haptics:true};
// Effects mix with the player's own music. iOS respects the silent switch; on Android expo-audio
// would mute everything unless the ringer is on "sound", but games there follow media volume.
void setAudioModeAsync({playsInSilentMode:Platform.OS==='android',interruptionMode:'mixWithOthers'}).catch(()=>{});

export function configureFeedback(next:{sound:boolean;haptics:boolean}){enabled=next;}

/** Never throws: a missing sound or vibrator must not disturb the game. */
export function feedback(name:FeedbackName){
  try{
    // ponytail: Android only; use expo-haptics impactAsync if iOS ships.
    if(enabled.haptics&&Platform.OS==='android')void performAndroidHapticsAsync(haptic[name])
      .catch(()=>performAndroidHapticsAsync(AndroidHaptics.Long_Press)).catch(()=>Vibration.vibrate(40));
    if(!enabled.sound)return;
    const player=players[name]??=createAudioPlayer(sources[name]);
    void player.seekTo(0).catch(()=>{});
    player.play();
  }catch{}
}
