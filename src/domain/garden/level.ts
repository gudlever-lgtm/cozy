/** The garden grows with what is placed in it: the level follows the total value of the decorations. */
export const gardenLevels=[
  {at:0,name:'Bar jord'},{at:10,name:'Spirende have'},{at:40,name:'Lille have'},{at:100,name:'Hyggehave'},
  {at:220,name:'Blomsterhave'},{at:400,name:'Drømmehave'},{at:700,name:'Paradishave'},{at:1100,name:'Mesterhave'},
] as const;
export function gardenLevel(value:number):{level:number;name:string;next:number|null}{
  const level=gardenLevels.findLastIndex(step=>value>=step.at);
  return {level:level+1,name:gardenLevels[level].name,next:gardenLevels[level+1]?.at??null};
}
