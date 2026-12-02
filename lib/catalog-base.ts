// Data and helpers that are safe for the browser: no correct answers or tolerances here.
export type Lang='en'|'ru'|'kk';
export type Localized=Record<Lang,string>;
export const L=(en:string,ru:string,kk:string):Localized=>({en,ru,kk});
export type PublicPart={label:Localized;unit:string};
export type PublicProblem={id:string;topic:number;kind:'foundation'|'challenge';title:Localized;stem:Localized;parts:PublicPart[];hint:Localized;source?:string;diagram?:'projectile'|'forces'|'balloon';minutes:number};
export const topicNames=[L('Measurement','Измерения','Өлшеулер'),L('Kinematics','Кинематика','Кинематика'),L('Dynamics','Динамика','Динамика'),L('Forces','Силы','Күштер'),L('Work, energy & power','Работа, энергия и мощность','Жұмыс, энергия және қуат'),L('Circular motion','Движение по окружности','Шеңбер бойымен қозғалыс'),L('Gravitational fields','Гравитационное поле','Гравитациялық өріс'),L('Oscillations','Колебания','Тербелістер'),L('Thermal physics','Тепловая физика','Жылу физикасы'),L('Waves','Волны','Толқындар'),L('Superposition','Суперпозиция','Суперпозиция'),L('Electric fields','Электрическое поле','Электр өрісі'),L('Electric current','Электрический ток','Электр тогы'),L('DC circuits','Цепи постоянного тока','Тұрақты ток тізбектері')];
export const gradeTopics:Record<string,number[]>={'7':[0,1,3,4],'8':[8,11,12,13],'9':[1,2,4,6,7,9],'10':[0,1,2,3,4,5,8],'11':[7,9,10,11,12,13],'12':[5,6,7,8,10,11],a:Array.from({length:14},(_,i)=>i),uni:Array.from({length:14},(_,i)=>i)};
export function parseAnswer(value:unknown):number|null{if(typeof value!=='string'||value.length>80)return null;const s=value.trim().replace(',','.').replace(/−/g,'-');if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return null;const n=Number(s);return Number.isFinite(n)?n:null}
