(() => {
  'use strict';
  if (typeof chrome==='undefined'||!chrome.runtime?.id) return;
  if (location.pathname.endsWith('/chime.html')) {
    let audio;
    async function play(kind) {
      if (!audio||audio.state==='closed') audio=new AudioContext();
      if (audio.state==='suspended') await audio.resume();
      const start=audio.currentTime+0.015;
      const notes=kind==='complete'?[523.25,659.25,783.99]:[523.25,659.25];
      notes.forEach((hz,i)=>{
        const tone=audio.createOscillator(),volume=audio.createGain();
        const at=start+i*0.115, end=at+(kind==='complete'&&i===2?0.55:0.32);
        tone.frequency.value=hz;
        volume.gain.setValueAtTime(0,at);
        volume.gain.linearRampToValueAtTime(0.065,at+0.012);
        volume.gain.exponentialRampToValueAtTime(0.0001,end);
        tone.connect(volume).connect(audio.destination);
        tone.onended=()=>{tone.disconnect();volume.disconnect();};
        tone.start(at);tone.stop(end);
      });
    }
    chrome.runtime.onMessage.addListener((message,sender,reply)=>{
      if(sender.id!==chrome.runtime.id||sender.tab||message?.type!=='vault-play-chime'||!['trial','complete'].includes(message.kind))return;
      play(message.kind).then(()=>reply(true),()=>reply(false));
      return true;
    });
    return;
  }
  const help=document.getElementById('help');
  if(!help||!chrome.storage?.local)return;
  const select=document.createElement('select');
  select.setAttribute('aria-label','Backtest sounds');
  select.title='Play a sound for every run, only on completion, or never';
  select.style.cssText='width:auto;max-width:100%;font-size:12px;padding:6px 8px;min-height:32px';
  for(const [value,label] of [['all','Sound · Every run'],['final','Sound · Final only'],['off','Sound · Off']]){
    select.add(new Option(label,value));
  }
  const update=value=>{select.value=['final','off'].includes(value)?value:'all';};
  select.disabled=true;
  help.before(select);
  chrome.storage.local.get('vaultChimes').then(data=>{update(data.vaultChimes);select.disabled=false;}).catch(()=>select.remove());
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes.vaultChimes)update(changes.vaultChimes.newValue);
  });
  select.onchange=async()=>{
    const value=select.value;
    try{
      await chrome.storage.local.set({vaultChimes:value});
      if(value!=='off')await chrome.runtime.sendMessage({type:'vault-preview-chime'});
    }catch{select.title='Could not update sounds. Reload Vault and try again.';}
  };
})();
