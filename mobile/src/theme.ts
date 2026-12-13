import {Nunito_600SemiBold} from '@expo-google-fonts/nunito/600SemiBold';
import {Nunito_800ExtraBold} from '@expo-google-fonts/nunito/800ExtraBold';
import {Alegreya_800ExtraBold} from '@expo-google-fonts/alegreya/800ExtraBold';

// Storybook look, approved 2026-12-13 (mockup "Cozy eventyrbog-design").
// Every screen outside the card board takes its colours, type and chip shape from here.
export const fontFiles={Nunito_600SemiBold,Nunito_800ExtraBold,Alegreya_800ExtraBold};
export const font={body:'Nunito_600SemiBold',bold:'Nunito_800ExtraBold',title:'Alegreya_800ExtraBold'};

export const color={
  parchment:'#f4e8cc',parchmentLight:'#fbf3dc',parchmentDeep:'#e2cfa2',parchmentEdge:'#c9ad78',
  ink:'#3d2b1f',inkSoft:'#6b5440',rim:'#7a5a3a',
  moss:'#4b6a30',mossLight:'#64863f',mossDark:'#34502a',mossShadow:'#2c4322',
  wood:'#5b3a24',woodDark:'#432a18',woodEdge:'#c99a4b',
  berry:'#a8423a',glow:'#f0c25a',onMoss:'#fbf3dc',shadow:'#2a1b10',
};

const lift={shadowColor:color.shadow,shadowOpacity:0.28,shadowRadius:4,shadowOffset:{width:0,height:2},elevation:3};

// Shared shapes: panel (a page of the book), chip (tabs, mode and chapter buttons) and its selected state.
export const shape={
  panel:{backgroundColor:color.parchment,borderRadius:18,borderWidth:2,borderColor:color.rim,overflow:'hidden' as const,...lift,shadowOpacity:0.35,shadowRadius:10,elevation:6},
  chip:{backgroundColor:color.parchment,borderRadius:12,borderWidth:2,borderColor:color.rim,borderBottomWidth:4,borderBottomColor:color.parchmentEdge,...lift,overflow:'hidden' as const},
  chipActive:{backgroundColor:color.moss,borderColor:color.mossDark,borderBottomColor:color.mossShadow},
  chipText:{color:color.ink,fontFamily:font.bold,fontSize:12},
  chipTextActive:{color:color.onMoss},
};
