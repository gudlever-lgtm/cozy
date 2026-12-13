import {Platform} from 'react-native';
import * as Notifications from 'expo-notifications';

/** Turns the daily "dagens kabale" reminder on or off. Resolves to whether it is on afterwards.
 * ponytail: fixed at 18:00 and fires even when today's deal is solved; reschedule per day if that annoys. */
export async function setDailyReminder(on:boolean):Promise<boolean>{
  if(Platform.OS==='web')return false;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if(!on)return false;
  const current=await Notifications.getPermissionsAsync();
  if(!current.granted&&!(await Notifications.requestPermissionsAsync()).granted)return false;
  if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('daily',
    {name:'Dagens kabale',importance:Notifications.AndroidImportance.DEFAULT});
  await Notifications.scheduleNotificationAsync({
    content:{title:'Dagens kabale venter 🌷',body:'Et nyt spil er klar. Hold din række i gang.'},
    trigger:{type:Notifications.SchedulableTriggerInputTypes.DAILY,hour:18,minute:0,channelId:'daily'},
  });
  return true;
}
