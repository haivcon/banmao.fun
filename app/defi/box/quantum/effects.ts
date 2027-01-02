import {clips} from "./clips";
export type Cue=keyof typeof clips;
const preference="banmao.quantum.sound.v1";
let enabled=false;
const levelKey="banmao.quantum.volume";
let volume=70;
let activeGain:GainNode|undefined;
let scale=0;
export function restoreVolume(){
  try{
    const value=localStorage.getItem(levelKey);
    if(value&&Number.isFinite(Number(value)))volume=Math.min(100,Math.max(0,Number(value)));
  }catch{}
  return volume;
}
export function setVolume(value:number){
  volume=value;
  if(activeGain)activeGain.gain.value=scale*volume/100;
  try{localStorage.setItem(levelKey,String(value))}catch{}
}
let context:AudioContext|undefined;
const buffers=new Map<Cue,Promise<AudioBuffer>>();
let serial=0;
let source:AudioBufferSourceNode|undefined;

export function restoreSound(){
  try{enabled=localStorage.getItem(preference)==="on"}catch{}
  return enabled;
}
export function setSound(on:boolean){
  enabled=on;
  try{localStorage.setItem(preference,on?"on":"off")}catch{}
  if(!on){serial++;source?.stop();return}
  void cue("cat");
}
export async function cue(kind:Cue){
  if(!enabled||typeof window==="undefined"||document.hidden)return;
  try{
    const ctx=context??=new AudioContext();
    const token=++serial;
    if(ctx.state==="suspended")await ctx.resume();
    if(!buffers.has(kind)){
      const bytes=Uint8Array.from(atob(clips[kind].split(",")[1]),c=>c.charCodeAt(0));
      buffers.set(kind,ctx.decodeAudioData(bytes.buffer));
    }
    const buffer=await buffers.get(kind);
    if(!buffer||!enabled||token!==serial)return;
    const gain=ctx.createGain();
    activeGain=gain;scale=kind==="tap"?0.10:0.32;gain.gain.value=scale*volume/100;
    const next=ctx.createBufferSource();
    next.buffer=buffer;
    next.connect(gain).connect(ctx.destination);
    source?.stop();source=next;
    next.start();
  }catch{/* Audio is optional and must never block wallet actions. */}
}
