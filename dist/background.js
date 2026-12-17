'use strict';
importScripts('core.js','presentation.js','intelligence.js','source-layouts.js','setup.js','experiments.js','commercial-config.js','accounts.js','experiment-coordinator.js');
async function probe(tabId){
 let timeout;try{return await Promise.race([chrome.tabs.sendMessage(tabId,{type:'vault-runner-status'},{frameId:0}),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('RZone did not respond.')),2500);})]);}finally{clearTimeout(timeout);}
}
async function configure(tabId,changes={},lookup,choiceOptions={}){
 const deadline=Date.now()+60000,message='RZone did not finish connecting. Check its tab and reconnect.';
 let timeout,live=true;
 const current=()=>live&&Date.now()<deadline;
 const check=()=>{if(!current())throw Error(message);};
 const ownPage=url=>typeof url==='string'&&(url===chrome.runtime.getURL('index.html')||url.startsWith(chrome.runtime.getURL('index.html')+'?')||url.startsWith(chrome.runtime.getURL('index.html')+'#'));
 const work=async()=>{
  let source,previous;
  try{
   source=await chrome.tabs.get(tabId);check();
   const tabs=await chrome.tabs.query({active:true,windowId:source.windowId});check();
   previous=tabs.find(tab=>ownPage(tab.url)&&(!tab.pendingUrl||ownPage(tab.pendingUrl)));
   // RZone animates its dialogs. Keep its rendering active while reading and
   // closing the settings we opened; hidden tabs may pause that animation.
   await chrome.tabs.update(tabId,{active:true});check();
   const message=lookup?{type:lookup.kind==='symbol'?'vault-runner-symbol-search':'vault-runner-rule-search',...Object.fromEntries(Object.entries(lookup).filter(([key])=>key!=='kind'))}:{type:'vault-runner-config',changes,...choiceOptions};
   return await chrome.tabs.sendMessage(tabId,message,{frameId:0});
  }finally{
   if(previous&&source&&current()){
    try{
     const tabs=await chrome.tabs.query({active:true,windowId:source.windowId});
     if(current()&&tabs.some(tab=>tab.id===tabId)){
      const tab=await chrome.tabs.get(previous.id);
      if(current()&&tab.windowId===source.windowId&&ownPage(tab.url)&&(!tab.pendingUrl||ownPage(tab.pendingUrl))){
       // Recheck after the lookup so a user switch is not overwritten.
       const active=await chrome.tabs.query({active:true,windowId:source.windowId});
       if(current()&&active.some(tab=>tab.id===tabId))await chrome.tabs.update(previous.id,{active:true});
      }
     }
    }catch{/* A closed or changed Vault tab must not turn a successful read into a failure. */}
   }
  }
 };
 try{return await Promise.race([work(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error(message)),60000);})]);}finally{live=false;clearTimeout(timeout);}
}
async function openSource(knownTabs){
 const byRecency=[...knownTabs].sort((a,b)=>b.seenAt-a.seenAt);
 for(const tab of byRecency){
  try{const status=await probe(tab.id);if(status?.session===tab.session){await chrome.tabs.update(tab.id,{active:true});return {tabId:tab.id};}}catch{/* Closed/reloaded tabs cannot be reused. */}
 }
 // Chrome can hide the URL of a tab whose content script was disconnected
 // by an extension reload. Reopen the registered tab for manual recovery.
 for(const {id} of byRecency){
  try{
   const tab=await chrome.tabs.get(id),url=tab.pendingUrl||tab.url;
   if(!url||url.startsWith('https://zone.definedgesecurities.com/')){
    await chrome.tabs.update(id,{active:true});return {tabId:id};
   }
  }catch{/* The user may have closed the tab. */}
 }
 const tab=await chrome.tabs.create({url:'https://zone.definedgesecurities.com/index.html#research'});return {tabId:tab.id};
}
const account=VaultAccounts.create();
const tabExists=async id=>{try{return !!await chrome.tabs.get(id);}catch{return false;}};
const coordinator=VaultExperimentCoordinator.createCoordinator({storage:chrome.storage.local,runtime:chrome.runtime,probe,configure,openSource,account,tabExists});
const trialFocus=new Map();
const isVaultPage=url=>typeof url==='string'&&url.split(/[?#]/,1)[0]===chrome.runtime.getURL('index.html');
async function focusTrialSource(id,source){
 if(trialFocus.has(id)||!source)return;
 const [previous]=await chrome.tabs.query({active:true,windowId:source.windowId});
 if(!isVaultPage(previous?.url)||previous.pendingUrl&&!isVaultPage(previous.pendingUrl))return;
 await chrome.tabs.update(source.id,{active:true});
 trialFocus.set(id,{sourceId:source.id,windowId:source.windowId,vaultId:previous.id});
}
async function returnFromTrial(id){
 const focus=trialFocus.get(id);
 trialFocus.delete(id);
 if(!focus)return;
 const vault=await chrome.tabs.get(focus.vaultId);
 if(vault.windowId!==focus.windowId||!isVaultPage(vault.url)||vault.pendingUrl&&!isVaultPage(vault.pendingUrl))return;
 const [active]=await chrome.tabs.query({active:true,windowId:focus.windowId});
 if(active?.id===focus.sourceId)await chrome.tabs.update(focus.vaultId,{active:true});
}
chrome.action.onClicked.addListener(() => chrome.tabs.create({url: chrome.runtime.getURL('index.html')}));
async function openVault(message){
 let url=chrome.runtime.getURL('index.html');
 if(Object.hasOwn(message,'runId')){
  const id=message.runId;
  if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,120}$/.test(id))throw Error('The saved run link is invalid.');
  const key='run:'+id,stored=await chrome.storage.local.get(key),run=stored[key];
  if(!run||run.id!==id||run.demo===true||run.source!=='https://zone.definedgesecurities.com/index.html#research')throw Error('This saved run is no longer available in Vault.');
  Vault.validate(run);
  url+='?run='+encodeURIComponent(id);
 }
 await chrome.tabs.create({url});
 return {ok:true};
}
// An extension audio document works independently of the RZone tab's visibility.
// Never put audio startup or playback on the trial acknowledgement path.
let openingAudio;
async function ensureAudio(){
 const url=chrome.runtime.getURL('chime.html');
 const contexts=chrome.runtime.getContexts
   ?await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[url]})
   :(await self.clients.matchAll()).filter(client=>client.url===url);
 if(!contexts.length)await chrome.offscreen.createDocument({url:'chime.html',reasons:['AUDIO_PLAYBACK'],justification:'Play short backtest completion sounds while Vault is minimized.'});
}
async function chime(kind){
 try{
  if(!chrome.offscreen)return;
  const {vaultChimes:mode}=await chrome.storage.local.get('vaultChimes');
  if(mode==='off'||mode==='final'&&kind==='trial')return;
  if(kind==='preview')kind=mode==='final'?'complete':'trial';
  openingAudio??=ensureAudio().finally(()=>{openingAudio=null;});
  await openingAudio;
  await chrome.runtime.sendMessage({type:'vault-play-chime',kind});
 }catch{/* A missing audio device must never interrupt a backtest. */}
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if(message?.type==='vault-preview-chime'&&sender.id===chrome.runtime.id&&sender.url?.split(/[?#]/)[0]===chrome.runtime.getURL('index.html')){
    void chime('preview');reply({ok:true});return false;
  }
  if(message?.type==='vault-manual-chime'&&sender.id===chrome.runtime.id&&sender.frameId===0&&sender.url?.startsWith('https://zone.definedgesecurities.com/')&&['trial','complete'].includes(message.kind)){
    void chime(message.kind);reply({ok:true});return false;
  }
  if(message?.type==='vault-account'){
    const url=chrome.runtime.getURL('index.html');
    if(sender.id!==chrome.runtime.id||!(sender.url===url||sender.url?.startsWith(url+'?'))){reply({ok:false,error:'Only the Vault dashboard can access accounts.'});return false;}
    account.handle(message).then(result=>reply({ok:true,result}),error=>reply({ok:false,error:error.message}));return true;
  }
  if(message?.type==='vault-experiment'){coordinator.handle(message,sender).then(async result=>{
    if(result.ok&&message.action==='checkpoint'&&message.stage==='saved')void chime(result.status==='complete'?'complete':'trial');
    if(result.ok&&message.action==='claim'&&result.trial)await focusTrialSource(message.id,sender.tab).catch(()=>{});
    if(result.ok&&(message.action==='fail'||message.action==='checkpoint'&&message.stage==='saved'&&result.status!=='running'))await returnFromTrial(message.id).catch(()=>{});
    if(result.ok&&(message.action==='start'||result.recovering))void chrome.tabs.sendMessage(result.tabId??message.tabId,{type:'vault-runner-wake'},{frameId:0}).catch(()=>{});
    reply(result);
  },error=>reply({ok:false,error:error.message}));return true;}
  if (message?.type === 'open-vault' && sender.id===chrome.runtime.id && Number.isInteger(sender.tab?.id) && (sender.frameId??0)===0 && sender.url?.startsWith('https://zone.definedgesecurities.com/')) {
    openVault(message).then(reply,error=>reply({ok:false,error:error.message}));
    return true;
  }
});
