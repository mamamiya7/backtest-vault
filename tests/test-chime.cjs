'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
async function test(){
 let worker,player,mode,open=false,created=0;
 const heard=[],notes=[];
 const runtime={id:'vault',getURL:f=>'chrome-extension://vault/'+f,getContexts:async()=>open?[{}]:[],
  onMessage:{addListener:fn=>{worker=fn;}},
  sendMessage:async m=>{heard.push(m.kind);player(m,{id:'vault'},()=>{});}};
 const chrome={runtime,action:{onClicked:{addListener(){}}},storage:{local:{get:async()=>({vaultChimes:mode})}},
  offscreen:{createDocument:async options=>{assert.equal(options.reasons[0],'AUDIO_PLAYBACK');created++;open=true;}}};
 const coordinator={handle:async m=>({ok:!m.reject,status:m.status})};
 vm.runInNewContext(source('background.js'),{chrome,importScripts(){},VaultAccounts:{create:()=>({})},VaultExperimentCoordinator:{createCoordinator:()=>coordinator}});
 class AudioContext {
  currentTime=1;
  createOscillator(){return {frequency:{},connect:v=>v,start(t){notes.push([this.frequency.value,t]);},stop(){}};}
  createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}};}
 }
 vm.runInNewContext(source('chime.js'),{chrome:{runtime:{id:'vault',onMessage:{addListener:fn=>{player=fn;}}}},location:{pathname:'/chime.html'},AudioContext});
 const checkpoint=async(status,stage='saved',reject=false)=>{
  const result=await new Promise(resolve=>worker({type:'vault-experiment',action:'checkpoint',stage,status,reject},{},resolve));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(result.ok,!reject);
 };
 await checkpoint('running','capturing');await checkpoint('complete','saved',true);
 assert.equal(created,0);
 await checkpoint('running');await checkpoint('complete');
 assert.deepEqual(heard,['trial','complete']);assert.equal(created,1);assert.equal(notes.length,5);
 assert.ok(notes[4][0]>notes[3][0]&&notes[4][1]>notes[3][1]);
 open=false;mode='final';await checkpoint('running');await checkpoint('complete');
 assert.equal(created,2);assert.deepEqual(heard,['trial','complete','complete']);
 mode='off';await checkpoint('complete');assert.equal(heard.length,3);
 mode='all';open=false;chrome.offscreen.createDocument=async()=>{throw Error('Unavailable');};
 await checkpoint('complete');assert.equal(heard.length,3);
 console.log('PASS: trial and final chimes, no duplicates, failed saves, preference modes, audio recreation and isolation.');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
