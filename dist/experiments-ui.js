/* Experiment workspace. Demo commands never cross the extension boundary. */

(function(root){

'use strict';

const E=root.VaultExperiments,P=root.VaultPresentation,I=root.VaultIntelligence,S=root.VaultSetup;

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};

const button=(label,fn,cls='secondary')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;};

const input=(value,type='text')=>{const n=el('input');n.type=type;n.value=value;return n;};

const label=(text,control)=>{const l=el('label',text);l.append(control);return l;};

const select=options=>{const s=el('select');for(const [value,text] of options){const o=el('option',text);o.value=value;s.append(o);}return s;};

const disclosure=(title,body)=>{const d=el('details');d.append(el('summary',title),body);return d;};

const metricName=x=>({calmar:'Calmar',returns:'Return',drawdown:'Drawdown'}[x]||x);
const fmt=(n,percent=false,signed=false)=>P.cell(typeof n==='number'&&Number.isFinite(n)?n.toFixed(2):n,{kind:percent?'percent':'number',signed}).text;
const dateRangeText=value=>{const range=E.dateRange?.(value);if(!range)return 'Select date range';const format=date=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));return format(range.from)+' → '+format(range.to);};
const settingDisplay=(field,value)=>field?.type==='date-range'?dateRangeText(value):typeof value==='boolean'?(value?'On':'Off'):field?.type==='number'?P.cell(value,{kind:field.integer?'count':/%/.test(field.label||'')?'percent':'number'}).text:field?.options?.find(o=>o.value===value)?.label??String(value??'—');
const trialSettingDisplay=(experiment,trial,field)=>{const period=E.trialPeriod(experiment,trial);return settingDisplay(field,field.key==='execution.period'?period.from+'/'+period.to:field.key==='execution.from'||field.key==='execution.to'?period[field.key.slice(10)]:trial.patch[field.key]);};
const trialNames={
 'momentum.group':'Group','momentum.rs.benchmark':'RS benchmark','momentum.rs.rule':'RS rule',
 'portfolio.max-open':'Max open trades','marketFilter.index.symbol':'Trend index',
 'marketFilter.numerator.symbol':'Trend RS numerator','marketFilter.denominator.symbol':'Trend RS denominator'
};
function trialValues(e,trial,dimensions){
 const first=e.trials[0],period=E.trialPeriod(e,trial),reference=E.trialPeriod(e,first);
 const items=dimensions.map(field=>{
  const value=t=>field.type==='number'?String(t.patch[field.key])+(/%/.test(field.label)?'%':''):trialSettingDisplay(e,t,field);
  return {label:trialNames[field.key]||field.label,value:value(trial),base:value(first)};
 });
 const differences=items.filter(x=>x.value!==x.base).map(x=>x.label+' · '+x.base+' → '+x.value);
 if(!dimensions.some(d=>/^execution\.(period|from|to)$/.test(d.key))&&(period.from!==reference.from||period.to!==reference.to))
  differences.push('Dates · '+reference.from+' – '+reference.to+' → '+period.from+' – '+period.to);
 const details=el('details',undefined,'trial-values'),summary=el('summary');
 const lines=items.map(x=>x.label+' · '+x.value);
 const heading=trial===first?'Reference trial':differences.length?'Changes from Trial '+first.ordinal:'Same values as Trial '+first.ordinal;
 const context={...e.baseline.setup?.config,...trial.patch},fixed=[];
 function include(key,label=trialNames[key]){
  if(context[key]!=null&&context[key]!==''&&!dimensions.some(d=>d.key===key))fixed.push(label+' · '+context[key]);
 }
 include('momentum.chart','Entry chart');include('execution.chart','Exit chart');include('momentum.timeframe','Timeframe');
 include('momentum.group');include('portfolio.max-open');
 for(let i=1;i<=3;i++)if(context['momentum.strategy.'+i+'.enabled'])include('momentum.strategy.'+i+'.rule','Entry '+i);
 if(context['execution.exit.enabled'])include('execution.exit.rule','Exit');
 if(context['momentum.rs']){include('momentum.rs.benchmark');include('momentum.rs.rule');}
 if(context['momentum.market-filter']){
  include('marketFilter.chart','Trend chart');
  if(context['marketFilter.mode']==='RS'){include('marketFilter.numerator.symbol');include('marketFilter.denominator.symbol');}
  else include('marketFilter.index.symbol');
  include('marketFilter.method','Trend method');
  const method=context['marketFilter.method'];
  if(method)include('marketFilter.'+String(method).toLowerCase().replaceAll(' ',''),method+' period');
  include('marketFilter.action','Trend action');
 }
 const info=[heading,...differences,...(lines.length?['Test values',...lines]:[]),'Setup',...fixed,period.from+' – '+period.to];
 summary.title=info.join('\n');
 summary.setAttribute('aria-label','Trial '+trial.ordinal+'. '+lines.join(', ')+'. Show settings and differences.');
 if(!items.length)summary.textContent='View setup';
 for(const [i,x] of items.entries()){
  const part=el('span',undefined,x.value!==x.base?'trial-different':'');
  if(i)summary.append(document.createTextNode(' · '));
  if(x.label!=='Group'&&dimensions.length>1)part.append(el('small',x.label+' '));
  part.append(el('strong',x.value));summary.append(part);
 }
 details.append(summary,el('strong',heading));
 for(const change of differences)details.append(el('div',change,'trial-different'));
 details.append(el('strong','Setup'));
 for(const line of [...fixed,period.from+' – '+period.to])details.append(el('div',line));
 return details;
}
const stateName=x=>({draft:'Ready to start',running:'Running',pausing:'Stopping after current trial',paused:'Paused',complete:'Complete','needs-review':'Needs review',queued:'Queued',deferred:'For later',applying:'Checking and applying settings','strategy-submitting':'Waiting for strategy results','strategy-complete':'Strategy completed','portfolio-submitting':'Waiting for portfolio report',capturing:'Saving report',saved:'Saved',uncertain:'Needs review',skipped:'Skipped'}[x]||x);
const elapsed=(from,to)=>{const start=Date.parse(from),end=Date.parse(to);if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return null;const seconds=(end-start)/1000,whole=Math.round(seconds);return seconds<60?seconds.toFixed(1)+' s':Math.floor(whole/60)+' min '+whole%60+' s';};

let cleanup=()=>{};
// Keep an unfinished setup while navigating this tab. Source sessions are
// checked again on return; these drafts never enter archives or run on resume.
const setupDrafts=new WeakMap();

async function render({target,store,runs,onOpen:openSaved,onExit,onNotice,table,download,baselineRun,startNew=false,studyId=null}){

 cleanup();document.body.classList.add('experiments-mode');let timer,selected=null,experiments=[],tabs=[],disposed=false,simulation=false,refreshing=false;
 let refreshSource=()=>{},wizard=null,deletionDialog=null,renderedList='',renderedDetail='',loadGeneration=0,localSetup=false,setupLibrary=null,studyQuery='',studySort='recent';const sourceChoices=new Map(),decisionGroups=new Map();
 const onOpen=run=>openSaved(run,selected);
 const stamp=e=>e?JSON.stringify([e.id,e.revision,e.status,e.owner,e.trials.map(t=>[t.status,t.error])]):'';
 const listStamp=()=>experiments.map(stamp).join('|');

 const extension=!store.demo&&location.protocol==='chrome-extension:'&&typeof chrome!=='undefined'&&!!chrome.runtime?.sendMessage;

 const alive=()=>!disposed&&target.isConnected&&panel.isConnected&&target.contains(panel);

 const notice=el('p','','notice');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');

 const panel=el('div',undefined,'experiment-workspace');target.replaceChildren(panel);panel.append(notice);

 const environment=el('div',undefined,'experiment-environment '+(store.demo?'is-sample':extension?'is-extension':'is-viewer'));
 environment.append(el('strong',store.demo?'Sample workspace':extension?'RZone automation':'Archive viewer'),el('span',store.demo?'Fictional results · no RZone backtests run.':extension?'Runs execute in your selected RZone tab.':'Review results and prepare plans. Execution is available in the installed Vault.'));
 panel.append(environment);

 const content=el('div');panel.append(content);
 let timeoutDialog=null,dismissedTimeout='';
 const motion=root.VaultWorkspaceMotion?.create(panel),calendars=[];
 const clearCalendars=()=>{for(const calendar of calendars.splice(0))calendar.destroy();};
 const calendarOpen=()=>calendars.some(calendar=>calendar.button.getAttribute('aria-expanded')==='true');
 const attachCalendar=(container,fromInput,toInput,options={})=>{if(!root.VaultDateRange)return null;const calendar=root.VaultDateRange.attach({container,fromInput,toInput,...options});calendars.push(calendar);return calendar;};
 const keepSetup=()=>{
  if(!wizard||wizard.submitting)return;
  // The workbench rebuilds these DOM references, callbacks, and derived fields on resume.
  const {controls,conditionals,countUpdates,fields,catalog,...draft}=wizard;
  if(wizard.connecting||wizard.ruleLookup)notice.textContent='';
  setupDrafts.set(store,structuredClone({...draft,connecting:false,warmingChart:null,loadingFilter:null,choiceCheckStatus:null,ruleLookup:null,reviewOpen:false,editorOpen:null,generation:draft.generation+1}));
 };

 const dispose=()=>{if(disposed)return;keepSetup();disposed=true;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);clearCalendars();motion?.destroy();deletionDialog?.remove();timeoutDialog?.remove();deletionDialog=null;document.body.classList.remove('experiments-mode');};cleanup=dispose;

 async function command(action,data={}){

  if(store.demo)throw Error('Use the isolated simulation controls in demo mode.');

  if(!extension)throw Error('Open the installed extension to run RZone. Plans can be prepared in this browser viewer.');

  let timeout;
  try{
   const request=chrome.runtime.sendMessage({type:'vault-experiment',action,...data});
   // Bound the whole connection request, including time spent waiting for the
   // background queue. A late reply must not replace a newer setup or retry.
   const r=['configure','lookup-rule','lookup-symbol'].includes(action)?await Promise.race([request,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error(action.startsWith('lookup-')?'RZone did not finish searching. Check its tab, then search again. No backtest was started.':'RZone did not finish connecting. Check its tab, close any open dialog, then retry the connection here. No backtest was started.')),70000);})]):await request;
   if(!r?.ok)throw Error(r?.error||'Extension disconnected.');return r;
  }finally{clearTimeout(timeout);}

 }

 async function load(){
  const generation=++loadGeneration,live=!!selected&&!wizard&&experiments.some(e=>e.id===selected&&['running','pausing','needs-review'].includes(e.status));
  const data=extension?await command('list',{passive:!live}):{experiments:await store.allExperiments(),tabs:[]},nextRuns=await store.all();
  if(generation!==loadGeneration||disposed)return;
  localSetup ||= data.localSetup===true;
  experiments=data.experiments;tabs=data.tabs;runs=nextRuns;motion?.observe(experiments);
 }

 async function action(fn){try{notice.textContent='';notice.className='notice';await fn();}catch(e){notice.textContent=e.message;notice.className='notice error';}}

 function syncTimeoutPrompt(){
  if(!extension||document.visibilityState==='hidden')return;
  const study=experiments.find(e=>['running','pausing'].includes(e.status)&&e.trials.some(t=>E.waitingForResult(t.status)));
  const trial=study?.trials.find(t=>E.waitingForResult(t.status)),deadlineAt=trial&&E.trialDeadline(study,trial);
  const key=trial?.id+'-'+deadlineAt;
  if(trial&&trial.execution?.keepDeadline===deadlineAt)dismissedTimeout=key;
  if(timeoutDialog){if(dismissedTimeout!==key&&timeoutDialog.dataset.timeout===key&&E.timeoutWarning(study,deadlineAt,Date.now()))return;timeoutDialog.remove();timeoutDialog=null;}
  if(!trial||dismissedTimeout===key||!E.timeoutWarning(study,deadlineAt,Date.now())||document.querySelector('dialog[open]'))return;
  const dialog=el('dialog',undefined,'study-delete-dialog'),title=el('h3','Give this trial more time?'),actions=el('div',undefined,'study-delete-actions'),error=el('p','','notice error');
  const dismiss=()=>{dismissedTimeout=key;dialog.remove();if(timeoutDialog===dialog)timeoutDialog=null;};
  title.id='trial-timeout-title';dialog.setAttribute('aria-labelledby',title.id);dialog.dataset.timeout=key;
  dialog.oncancel=event=>{event.preventDefault();dismiss();};
  error.setAttribute('role','alert');
  const keep=button('Keep current timeout',async()=>{
   keep.disabled=true;
   try{await command('keep-timeout',{id:study.id,trialId:trial.id,deadlineAt});dismiss();}
   catch(failure){error.textContent=failure.message;keep.disabled=false;}
  }),extend=button('Reset to '+study.timeoutMinutes+' min',async()=>{
   extend.disabled=true;
   try{await command('extend-timeout',{id:study.id,trialId:trial.id,deadlineAt});dismiss();await load();notice.textContent='Trial '+trial.ordinal+' timeout extended.';}
   catch(failure){(dialog.isConnected?error:notice).textContent=failure.message;}
   finally{extend.disabled=false;}
  },'primary');
  actions.append(keep,extend);
  dialog.append(title,el('p',study.name+' · Trial '+trial.ordinal+' of '+study.trials.length+' is still waiting for RZone. Vault extends automatically when the stock count increases. Keep current timeout turns this off for this deadline.'),error,actions);
  timeoutDialog=dialog;panel.append(dialog);if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');keep.focus();
 }

 function deleteControl(e,compact=false){
  const b=button(compact?'Delete':'Delete study',()=>confirmDeletion(e,b),'quiet study-delete');
  b.setAttribute('aria-label','Delete study: '+e.name);b.dataset.deleteStudy=e.id;return b;
 }

 function confirmDeletion(e,trigger){
  if(deletionDialog)return;
  // An older poll must not repaint the removed study after confirmation.
  loadGeneration++;
  e=experiments.find(x=>x.id===e.id)||e;
  const dialog=el('dialog',undefined,'study-delete-dialog'),reason=E.deletionReason(e),title=el('h3','Delete study?'),description=el('p'),name=el('strong',e.name),error=el('p',reason,'notice error'),actions=el('div',undefined,'study-delete-actions');let busy=false;
  deletionDialog=dialog;title.id='study-delete-title';description.id='study-delete-description';error.setAttribute('role','alert');
  dialog.setAttribute('aria-labelledby',title.id);dialog.setAttribute('aria-describedby',description.id);
  description.append('This removes ',name,' and its trial plan. Saved backtest runs stay in your library.');
  const close=()=>{if(busy)return;dialog.remove();deletionDialog=null;if(trigger.isConnected)trigger.focus();};
  const cancel=button('Cancel',close,'secondary'),remove=button('Delete study',async()=>{
   if(busy)return;busy=true;remove.disabled=true;cancel.disabled=true;remove.textContent='Deleting…';error.textContent='';
   try{
    if(extension)await command('delete',{id:e.id});else await store.removeExperiment(e.id);
   }catch(err){error.textContent=err.message;busy=false;cancel.disabled=false;remove.disabled=false;remove.textContent='Delete study';cancel.focus();return;}
   busy=false;dialog.remove();deletionDialog=null;if(!alive())return;
   // Reflect successful removal even if a later refresh cannot reach storage.
   experiments=experiments.filter(x=>x.id!==e.id);sourceChoices.delete(e.id);decisionGroups.delete(e.id);list();
   notice.textContent='Study deleted. Saved runs remain in your library.';notice.className='notice';
   const heading=content.querySelector('h2');heading.tabIndex=-1;heading.focus();
  },'study-delete-confirm');
  remove.disabled=!!reason;cancel.autofocus=true;actions.append(cancel,remove);dialog.append(title,description,el('p','This cannot be undone. Export the study first if you want a copy.','mini'),error,actions);panel.append(dialog);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');cancel.focus();
 }

 function recoveryCard(stage,message){
  const guide=root.Vault.recoveryGuide(stage,message);
  if(!guide)return document.createDocumentFragment();
  const card=el('aside',undefined,'vault-recovery'),more=el('details'),steps=el('ol');
  card.setAttribute('aria-label','Recovery help');
  for(const step of guide.steps)steps.append(el('li',step));
  more.append(el('summary','How to recover'),steps);
  card.append(el('strong',guide.next),more);
  return card;
 }
 function sourceControls(id,state,cleanup){
  const picker=select([['','Select RZone tab']]),help=el('p','','mini');
  const error=el('div','','notice error');
  error.setAttribute('role','alert');error.hidden=true;
  let starting=false;
  picker.setAttribute('aria-label','RZone tab');picker.dataset.rzone='true';help.setAttribute('role','status');
  const ready=t=>t.ready&&(localSetup||t.chart==='Candle');
  const remaining=experiments.find(e=>e.id===id)?.trials.filter(t=>t.status==='queued').length||1;
  const start=button(cleanup?'Reconnect and resume':state==='draft'?'Run '+remaining+' '+(remaining===1?'test':'tests'):'Resume tests',()=>action(async()=>{
   if(starting)return;
   const tab=tabs.find(t=>String(t.id)===picker.value);
   error.hidden=true;error.textContent='';
   starting=true;start.disabled=true;help.hidden=false;help.textContent='Connecting to RZone…';
   try{
    if(!localSetup&&(!tab||!ready(tab)))throw Error('Connect a ready RZone backtesting tab first.');
    await command('start',{id,tabId:tab?.id,autoSelect:localSetup});await load();detail(id);
   }catch(failure){
    if(!localSetup)throw failure;
    error.textContent=failure.message;error.hidden=false;
    error.append(recoveryCard('resume',failure.message));
    error.scrollIntoView?.({block:'nearest'});
   }finally{starting=false;if(start.isConnected)refreshSource();}
  }),'primary');
  function sync(){
   if(starting)return;
   const available=tabs.filter(ready);let chosen=sourceChoices.get(id)||'';
   if(!chosen&&available.length===1){chosen=String(available[0].id);sourceChoices.set(id,chosen);}
   const current=tabs.find(t=>String(t.id)===chosen);
   // Never rebuild a focused native menu: Chrome can dismiss its open choices.
   if(document.activeElement!==picker){
    const opts=[['','Select RZone tab'],...tabs.map(t=>[String(t.id),'RZone · '+(t.chart||'not ready')+(ready(t)?'':' · unavailable')+' · tab '+t.id])];
    if(chosen&&!current)opts.push([chosen,'RZone · not connected']);
    if(JSON.stringify([...picker.options].map(o=>[o.value,o.textContent]))!==JSON.stringify(opts))picker.replaceChildren(...[...select(opts).options]);
    picker.value=chosen;
   }
   const target=tabs.find(t=>String(t.id)===picker.value);start.disabled=!localSetup&&(!target||!ready(target));
   help.textContent=target?(target.reason||(!ready(target)?'Open a supported RZone backtesting form.':'')):chosen?'RZone is not responding. Open its tab to reconnect.':'Open RZone Momentum BackTesting and close any report or settings dialogs.';
   help.hidden=!help.textContent||!error.hidden;
  }
  picker.onchange=()=>{sourceChoices.set(id,picker.value);error.hidden=true;sync();};picker.onblur=sync;refreshSource=sync;sync();
  return [picker,start,help,error,...(localSetup?[button('Open RZone',()=>action(()=>command('open-source')),'quiet')]:[])];
 }

 function heading(title,back){const h=el('div',undefined,'comparison-intro journey-heading');const text=el('div');if(back){const crumb=el('div',undefined,'study-breadcrumb');crumb.append(button('My studies',()=>list(),'quiet'),el('span',wizard?' / New test':' / Study'));text.append(crumb);}text.append(el('h2',title));h.append(text);if(!back)h.append(button('Run library',onExit,'quiet'));return h;}

 function journey(stage){const nav=el('nav',undefined,'study-journey'),steps=el('ol'),names=[['setup','Set up'],['run','Run tests'],['review','Review results']],current=names.findIndex(([key])=>key===stage);nav.setAttribute('aria-label','Study progress');for(const [i,[key,title]] of names.entries()){const item=el('li');item.dataset.stage=key;item.className=i<current?'is-done':i===current?'is-current':'';if(i===current)item.setAttribute('aria-current','step');item.append(el('span',String(i+1),'journey-number'),el('strong',title),el('small',i===current?'You are here':i<current?'Complete':'','journey-state'));steps.append(item);}nav.append(steps);return nav;}

 function list(){keepSetup();clearCalendars();motion?.enter(content,'list');selected=null;wizard=null;renderedList=listStamp();environment.hidden=extension;panel.classList.remove('is-setup','has-workbench');content.replaceChildren(heading('My studies'));const intro=el('div',undefined,'experiment-intro');intro.append(el('p','Set up a test, follow its progress, then review the results.','muted'),button(setupDrafts.has(store)?'Continue setup':'New test',()=>action(()=>newTest()),'primary'),button('Use a saved run',()=>builder(),'quiet'));content.append(intro);

  if(!experiments.length){const empty=el('div',undefined,'experiment-empty');empty.append(el('h3','One setup. All your test results together.'),el('p','Start with one test or try several values. Vault keeps the settings, progress and results in one study.'));content.append(empty);}

  else{
   const cards=el('div',undefined,'experiment-cards'),filters=el('div',undefined,'experiment-form-grid');
   const query=input(studyQuery,'search'),sort=select([['recent','Recently updated'],['newest','Newest created'],['name','Name']]);sort.value=studySort;
   const status=el('p',undefined,'muted');status.setAttribute('role','status');
   const draw=()=>{
    const term=studyQuery.trim().toLocaleLowerCase();
    const visible=[...experiments].reverse().filter(e=>[e.name,stateName(e.status)].join(' ').toLocaleLowerCase().includes(term));
    visible.sort((a,b)=>studySort==='name'?a.name.localeCompare(b.name):studySort==='newest'?b.createdAt.localeCompare(a.createdAt):(b.updatedAt||b.createdAt).localeCompare(a.updatedAt||a.createdAt));
    status.textContent=visible.length?visible.length+' of '+experiments.length+' studies':'No studies match your search.';
    cards.replaceChildren();
    for(const e of visible){const card=el('article',undefined,'study-card'),b=button('',()=>detail(e.id),'experiment-card'),created=el('time');created.dateTime=e.createdAt;created.textContent='Created '+new Date(e.createdAt).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});b.append(el('small',(e.demo?'Sample · ':'')+stateName(e.status)),el('strong',e.name),el('span',e.trials.filter(t=>t.status==='saved').length+' / '+e.trials.length+(e.demo?' sample results':' saved')),created);card.append(b,deleteControl(e,true));cards.append(card);}
   };
   query.oninput=()=>{studyQuery=query.value;draw();};sort.onchange=()=>{studySort=sort.value;draw();};
   filters.append(label('Find a study',query),label('Sort studies',sort));content.append(filters,status,cards);draw();
  }

 }

 async function newTest(initial=null,authorised=false,study=null,copyStudy=false){
  const savedContext=initial?S.savedRunContext(initial):null;
  if(initial&&(initial.demo===true)!==(store.demo===true))throw Error('Real and fictional saved settings cannot be mixed.');
  if(initial&&!authorised&&!store.demo&&window.VaultAccountUI?.enabled())return window.VaultAccountUI.requireFeature('reuse').then(()=>newTest(initial,true));
  const draft=!initial&&setupDrafts.get(store);if(draft&&(!study||draft.draftId===study.id)){selected=null;wizard=structuredClone(draft);if(setupSourceValid()){setupPage();if(extension&&!localSetup&&(wizard.choiceCache?.checkedAt&&!choicesFromToday(wizard.choiceCache)||wizard.choiceWarmAttempt&&wizard.choiceWarmAttempt.day!==localChoiceDay()))void action(()=>refreshSetupChoices());}return;}
  selected=null;wizard={step:0,sourceId:'',sourceSession:null,template:null,config:null,dimensions:[],ruleDrafts:new Map(),ruleSearchDrafts:new Map(),contextDrafts:new Map(),choiceCache:null,warmingChart:null,ruleLookup:null,name:store.demo?'Sample momentum study':'Momentum study',mode:'grid',budget:30,objective:'returns',ceiling:25,minTrades:store.demo?10:30,seed:42,timeout:20,connecting:false,connectionError:'',autoConnectAttempted:false,generation:0,stale:false,reviewOpen:false,editorOpen:null};
  if(initial){setupDrafts.delete(store);wizard.reuseRun=structuredClone(initial);wizard.reuseApplied=false;wizard.name=((initial.name||'Saved run').slice(0,110)+' · copy');}
  if(store.demo){if(!S)throw Error('Test setup is unavailable. Refresh Vault.');const c=savedContext?.config;wizard.template=S.demoTemplate(c?{momentumChart:c['momentum.chart'],executionChart:c['execution.chart'],momentumBrickMode:c['momentum.brick.mode'],executionBrickMode:c['execution.brick.mode']}:{});wizard.config=initial?S.configFromRun(initial,wizard.template):S.defaults(wizard.template);wizard.reuseApplied=!!initial;wizard.step=1;}
  if(localSetup){
   const state=wizard;
   setupLibrary = await command('setup-library');
   if(wizard!==state||!alive())return;
   if(setupLibrary.marketFilterAutoAttempted)state.marketFilterAutoDay=localChoiceDay();
   const source=study?{...study.baseline.setup.template,nseBenchmarkSeeded:setupLibrary.nseBenchmarkSeeded}:localTemplate(savedContext?.config);
   if(source){
    acceptSetupSource(state,source);
    if(study){
     const {id,name,mode,budget,objective,ceiling,minTrades,seed,timeoutMinutes,baseline,dimensions}=study;
     Object.assign(state,{draftId:copyStudy?undefined:id,name:copyStudy?name.slice(0,113)+' · copy':name,mode,budget,objective,ceiling,minTrades,seed,timeout:timeoutMinutes,config:structuredClone(baseline.setup.config),dimensions:dimensions.map(({key,values})=>({key,values:structuredClone(values)}))});
     const tab=tabs.find(t=>String(t.id)===sourceChoices.get(id));
     if(tab){state.sourceId=String(tab.id);state.sourceSession=tab.session;}
    }
    else if(initial){
     try{state.config=S.configFromRun(initial,state.template);state.reuseApplied=true;}
     catch(error){state.connectionError=error.message;setupPage();return;}
    }
    else if(state.config['momentum.rs']){
     const rule=S.fieldsForUI(state.template,state.config).flatMap(group=>group.fields).find(field=>field.key==='momentum.rs.rule');
     if(!rule||!S.availableRule(rule,state.config['momentum.rs.rule']))state.config['momentum.rs']=false;
    }
    state.step=1;
   }
  }
  setupPage();
 }

 function localDescriptor(stage,config,preferred){
  const chart=config?.[stage+'.chart'],mode=config?.[stage+'.brick.mode'],exitMode=config?.[stage+'.exit.brick.mode'];
  const options=[preferred,...(setupLibrary?.templates||[])].filter(Boolean).map(t=>t.stages[stage]).filter(Boolean);
  const matches=options.filter(descriptor=>{
   const layout=root.VaultSourceLayouts.stage(stage,descriptor.fields);
   return (!chart||layout.chart===chart)&&(!mode||descriptor.fields[layout.modeIndex]?.value===mode)&&(!exitMode||descriptor.fields[layout.exitModeIndex]?.value===exitMode)&&(stage!=='execution'||!config?.['execution.selection']||layout.selection===config['execution.selection']);
  });
  return stage==='momentum'&&config?.['momentum.rs']?matches.find(d=>d.relativeStrength)||matches[0]:matches[0];
 }
 function localTemplate(config,preferred=setupLibrary?.templates[0]){
  if(!preferred)return null;
  const momentum=localDescriptor('momentum',config,preferred),execution=localDescriptor('execution',config,preferred),marketFilter=localDescriptor('marketFilter',config,preferred);
  if(!momentum||!execution)return null;
  return {...preferred,stages:{momentum,execution,portfolio:preferred.stages.portfolio,...(marketFilter?{marketFilter}:{})},nseBenchmarkSeeded:setupLibrary.nseBenchmarkSeeded};
 }
 function selectedSource(state){
  const candidates=tabs.filter(tab=>tab.capable??tab.ready),tab=candidates.find(t=>String(t.id)===state.sourceId)||(candidates.length===1?candidates[0]:null);
  if(!tab)throw Error('Open RZone’s Momentum BackTesting page and select its tab.');
  state.sourceId=String(tab.id);state.sourceSession=tab.session;
  return tab;
 }

 async function prepareSavedContext(state,source,generation,showPhase){
  if(!state.reuseRun)return source;
  const saved=S.savedRunContext(state.reuseRun),desired=state.reuseApplied?state.config:saved.config,session=source.session;
  for(const key of ['momentum.chart','momentum.market','execution.chart','momentum.brick.mode','execution.brick.mode']){
   if(!Object.hasOwn(desired,key))continue;
   const fields=S.fieldsForUI(S.template(source)).flatMap(group=>group.fields),field=fields.find(f=>f.key===key);
   if(!field||field.value===desired[key])continue;
   showPhase('Restoring saved '+field.label.toLowerCase()+'…');
   const response=await command('configure',{tabId:Number(state.sourceId),changes:{[field.stage]:{[field.sourceIndex??field.index]:desired[key]}}});
   if(!alive()||wizard!==state||generation!==state.generation)return null;
   if(response.source?.session!==session)throw Error('RZone changed while loading the saved settings. Connect again.');source=response.source;
  }
  for(const [key,loadFilter]of [['momentum.rs','relativeStrength'],['momentum.market-filter','marketFilter']]){
   if(!desired[key]&&!state.dimensions.some(d=>d.key===key&&Array.isArray(d.values)&&d.values.includes(true)))continue;
   const field=S.fieldsForUI(S.template(source)).flatMap(group=>group.fields).find(f=>f.key===key);if(!field?.needsDiscovery)continue;
   showPhase('Loading '+field.label+' settings…');
   const response=await command('configure',{tabId:Number(state.sourceId),loadFilter});if(!alive()||wizard!==state||generation!==state.generation)return null;if(response.source?.session!==session)throw Error('RZone changed while loading the saved settings. Connect again.');source=response.source;
  }
  for(const key of ['momentum.rs.market','momentum.rs.source','marketFilter.chart','marketFilter.brick.mode','marketFilter.exit.brick.mode']){
   if(!Object.hasOwn(desired,key))continue;const field=S.fieldsForUI(S.template(source)).flatMap(group=>group.fields).find(f=>f.key===key);if(!field||field.value===desired[key]||field.cachedCategories?.includes(desired[key]))continue;
   showPhase('Restoring saved '+field.label.toLowerCase()+'…');
   const response=await command('configure',{tabId:Number(state.sourceId),changes:{[field.stage]:{[field.sourceIndex??field.index]:desired[key]}}});if(!alive()||wizard!==state||generation!==state.generation)return null;if(response.source?.session!==session)throw Error('RZone changed while loading the saved settings. Connect again.');source=response.source;
  }
  return source;
 }

 function setupSourceValid(){
  if(!wizard||store.demo||localSetup||!wizard.template)return true;
  const source=tabs.find(t=>String(t.id)===wizard.sourceId);
  if(!source||source.session!==wizard.sourceSession){
   wizard.generation++;wizard.template=null;wizard.sourceSession=null;wizard.step=0;wizard.stale=true;wizard.connecting=false;
   notice.textContent='RZone changed or disconnected. Your entries are kept; reconnect and review them before running.';setupPage();return false;
  }
  return true;
 }

 const choiceCharts=['Candle','P&F','Renko'];
 const localChoiceDay=()=>new Date().toDateString();
 const choicesFromToday=cache=>!!cache?.checkedAt&&new Date(cache.checkedAt).toDateString()===new Date().toDateString();
 const stageContext=(config,stage)=>config?[config[stage+'.chart'],config[stage+'.brick.mode']||'',...(stage==='marketFilter'?[config[stage+'.exit.brick.mode']||'']:[])].join(':'):null;
 const contextStages=['momentum','execution','marketFilter'];
 const chartContext=config=>config?contextStages.map(stage=>stageContext(config,stage)).join('|'):null;
 const chartSpecific=key=>/\.(?:chart|signal-mode|box|brick|price|radar|strategy|exit)(?:\.|$)/.test(key)||/\.rs\./.test(key)||/\.price-mode$/.test(key);
 function cacheReceipt(state,source){
  const cache=source?.choiceCache;if(!cache||!['live','cache'].includes(cache.source)||!Array.isArray(cache.charts)||cache.charts.some(c=>!choiceCharts.includes(c))||!(Number.isFinite(Date.parse(cache.checkedAt))||cache.checkedAt===null&&!cache.charts.length))return false;
  state.choiceCache={checkedAt:cache.checkedAt,source:cache.source,scope:cache.scope,charts:[...new Set(cache.charts)],pendingCharts:choiceCharts.filter(c=>!cache.charts.includes(c)),notSaved:cache.notSaved===true,warmInterruptedChart:choiceCharts.includes(cache.warmInterruptedChart)?cache.warmInterruptedChart:null};
  return true;
 }
 function acceptSetupSource(state,source){
  const template=S.template(source),config=S.defaults(template),previous=chartContext(state.config),next=chartContext(config),switching=previous&&previous!==next;
  let draft=state.config;
  if(switching){
   state.contextDrafts.set(previous,structuredClone({config:state.config,dimensions:state.dimensions,ruleDrafts:state.ruleDrafts,ruleSearchDrafts:state.ruleSearchDrafts}));
   const saved=state.contextDrafts.get(next),changed=new Set(contextStages.filter(stage=>stageContext(state.config,stage)!==stageContext(config,stage))),canCarry=key=>{
    const stage=key.split('.')[0];if(!changed.has(stage)||!chartSpecific(key))return true;
    // A filter has independent trend and exit brick modes. Changing one mode
    // replaces only that brick's size/mode; the other reviewed inputs stay put.
    if(stage==='marketFilter'&&state.config['marketFilter.chart']===config['marketFilter.chart']){
     if(key.startsWith('marketFilter.brick.'))return state.config['marketFilter.brick.mode']===config['marketFilter.brick.mode'];
     if(key.startsWith('marketFilter.exit.brick.'))return state.config['marketFilter.exit.brick.mode']===config['marketFilter.exit.brick.mode'];
     return true;
    }
    return false;
   };
   if(changed.has('execution')&&!saved&&state.config['execution.exit.enabled']===false)config['execution.exit.enabled']=false;
   // Chart drafts restore only settings owned by the stage being switched.
   // Dates, sizing and the unchanged stage always retain their latest edits.
   const merge=(current,stored,key)=>[...current.filter(item=>canCarry(key(item))),...structuredClone(stored.filter(item=>!canCarry(key(item))))];
   draft=Object.fromEntries(merge(Object.entries(state.config),Object.entries(saved?.config||{}),item=>item[0]));
   state.dimensions=merge(state.dimensions,saved?.dimensions||[],item=>item.key);
   state.ruleDrafts=new Map(merge([...state.ruleDrafts],[...(saved?.ruleDrafts||[])],item=>item[0]));
   state.ruleSearchDrafts=new Map(merge([...state.ruleSearchDrafts],[...(saved?.ruleSearchDrafts||[])],item=>item[0].split('|')[0]));
   state.editorOpen=null;
  }
  if(draft)for(const group of S.fieldsForUI(template))for(const field of group.fields)if((!field.disabled||state.reuseRun)&&!field.chartContext&&Object.hasOwn(draft,field.key))config[field.key]=draft[field.key];
  // A bounded recheck may return the main form before reloading an enabled
  // optional filter. Keep its existing draft until its controls arrive again.
  if(draft)for(const [key,value]of Object.entries(draft))if(!Object.hasOwn(config,key)&&(key.startsWith('momentum.rs.')||key.startsWith('marketFilter.')))config[key]=value;
  state.template=template;state.nseBenchmarkSeeded=source.nseBenchmarkSeeded??0;state.sourceSession=source.session;state.config=config;state.stale=false;state.symbolSearchResults?.clear();state.ruleSearchFeedback?.clear();state.choiceCache=null;cacheReceipt(state,source);
 }

 async function warmSetupChoices(state,generation,{force=false}={}){
  if(!state.choiceCache||store.demo)return;
  const day=localChoiceDay(),prior=state.choiceWarmAttempt;
  const warmError=failed=>'Could not check '+failed.chart+' choices. '+failed.message+' Your current '+state.config['momentum.chart']+' settings are kept. Use Recheck all choices to retry.';
  if(state.choiceCache.notSaved){state.connectionError='Vault could not save today’s dropdown choices. Your form is available; the background scan is paused to avoid repeating it.';setupPage();return;}
  if(!force&&state.choiceCache.pendingCharts.length&&state.choiceCache.warmInterruptedChart){state.connectionError=warmError({chart:state.choiceCache.warmInterruptedChart,message:'Automatic checking stopped earlier today and will not restart on reopening.'});setupPage();return;}
  if(!force&&prior?.day===day&&prior.sourceId===state.sourceId&&prior.session===state.sourceSession){if(prior.failed&&state.choiceCache.pendingCharts.includes(prior.failed.chart))state.connectionError=warmError(prior.failed);return;}
  // Reserve the whole pass before its first request. A failed or interrupted
  // pass must not resume through an unrelated chart/filter edit the same day.
  const pending=[...state.choiceCache.pendingCharts],attempt={day,sourceId:state.sourceId,session:state.sourceSession,charts:pending};state.choiceWarmAttempt=attempt;
  if(!pending.length)return;state.connecting=true;
  try{
   for(const chart of pending){
    if(!alive()||wizard!==state||generation!==state.generation)return;if(!state.choiceCache.pendingCharts.includes(chart))continue;state.warmingChart=chart;setupPage();
    const response=await command('configure',{tabId:Number(state.sourceId),warmChart:chart});
    if(!alive()||wizard!==state||generation!==state.generation)return;if(response.source?.session!==state.sourceSession){state.template=null;state.sourceSession=null;state.choiceCache=null;state.step=0;state.stale=true;throw Error('RZone changed while checking choices. Reconnect before continuing.');}
    if(!cacheReceipt(state,response.source)||!state.choiceCache.charts.includes(chart))throw Error('RZone did not finish checking '+chart+' choices.');
    if(state.choiceCache.notSaved)throw Error('Vault could not save today’s dropdown choices. The remaining background checks are paused.');
   }
  }catch(error){if(alive()&&wizard===state&&generation===state.generation){attempt.failed={chart:state.warmingChart,message:error.message};state.connectionError=warmError(attempt.failed);}}
  finally{state.connecting=false;state.warmingChart=null;if(alive()&&wizard===state&&generation===state.generation)setupPage();}
 }

 async function loadEnabledFilters(state,generation){
  const wasConnecting=state.connecting;let rendered=false;
  try{
   for(const [key,loadFilter] of [['momentum.rs','relativeStrength'],['momentum.market-filter','marketFilter']]){
    if(!alive()||wizard!==state||generation!==state.generation)return false;
    const field=S.fieldsForUI(state.template,state.config).flatMap(g=>g.fields).find(f=>f.key===key);if(!field?.needsDiscovery||!setupEnabled(state,key))continue;
    state.connecting=true;state.loadingFilter=field.label;rendered=true;setupPage();const session=state.sourceSession,response=await command('configure',{tabId:Number(state.sourceId),loadFilter});
    if(!alive()||wizard!==state||generation!==state.generation)return false;if(response.source?.session!==session)throw Error('RZone changed while reading filter settings. Connect again.');acceptSetupSource(state,response.source);
    if(S.fieldsForUI(state.template,state.config).flatMap(g=>g.fields).find(f=>f.key===key)?.needsDiscovery)throw Error('RZone did not finish loading '+field.label+' settings. Try loading them again.');
   }
   return true;
  }finally{state.connecting=wasConnecting;state.loadingFilter=null;if(rendered&&alive()&&wizard===state)setupPage();}
 }

 async function refreshSetupChoices(changes,{recheckAllChoices=false,chartSwitch=null,loadFilter=null,automaticMarketFilter=false}={}){
  const state=wizard;if(!state||state.connecting||store.demo)return;if(!setupSourceValid())return;
  const includeRelativeStrength=chartSwitch&&chartSwitch.key==='momentum.chart'&&setupEnabled(state,'momentum.rs');
  const generation=++state.generation;state.connecting=true;state.connectionError='';for(const control of content.querySelectorAll('.setup-form input,.setup-form select,.setup-form button,.setup-builder button'))control.disabled=true;
  state.choiceCheckStatus=recheckAllChoices?'Rechecking all choices from RZone…':loadFilter?'Loading '+(loadFilter==='relativeStrength'?'Relative Strength':'Market Trend Filter')+' settings…':chartSwitch?'Loading '+chartSwitch.value+' settings…':'Refreshing the choices from RZone…';
  setupPage();
  try{
   const optionalLookup=localSetup&&(loadFilter||changes?.marketFilter);
   if(optionalLookup)selectedSource(state);
   const response=await command('configure',{tabId:Number(state.sourceId),...(changes?{changes}:{}),...(includeRelativeStrength?{includeRelativeStrength:true}:{}),...(recheckAllChoices?{recheckAllChoices:true}:{}),...(loadFilter?{loadFilter}:{}),...(optionalLookup?{filterTemplate:state.template}:{}),...(automaticMarketFilter?{automaticMarketFilter:true}:{})});
   if(!alive()||wizard!==state||generation!==state.generation)return;
   let source=response.source;
   if(chartSwitch){
    const config=S.defaults(S.template(source)),stage=chartSwitch.key.split('.')[0];
    if(config[chartSwitch.key]!==chartSwitch.value)throw Error('RZone did not switch to '+chartSwitch.value+'. Your previous settings are kept.');
    if(localSetup){
     if(stage==='execution'&&config['execution.selection']!==state.config['execution.selection'])throw Error('Match the exit Selection type in RZone, then search again.');
     source={...source,stages:{...state.template.stages,[stage]:source.stages[stage]}};
    }
   }
   acceptSetupSource(state,source);
   if(loadFilter&&S.fieldsForUI(state.template,state.config).flatMap(g=>g.fields).find(f=>f.key===(loadFilter==='relativeStrength'?'momentum.rs':'momentum.market-filter'))?.needsDiscovery)throw Error('RZone did not finish loading these filter settings. Try loading them again.');
   notice.textContent='';
   if(localSetup){setupLibrary.templates.unshift(source);state.pendingSourceSearch=null;}
   else if(await loadEnabledFilters(state,generation))await warmSetupChoices(state,generation,{force:recheckAllChoices});
  }
  catch(error){if(!alive()||wizard!==state||generation!==state.generation)return;state.connectionError=error.message;throw error;}
  finally{state.connecting=false;state.choiceCheckStatus=null;if(alive()&&wizard===state)setupPage();}
 }

 function switchSetupChart(state,field,value){
  if(wizard!==state||state.connecting||state.ruleLookup)return;
  if(state.config[field.key]===value){if(state.pendingSourceSearch){state.pendingSourceSearch=null;state.connectionError='';setupPage();}return;}
  if(store.demo){const options={momentumChart:state.config['momentum.chart'],executionChart:state.config['execution.chart'],marketFilterChart:state.config['marketFilter.chart']};for(const stage of ['momentum','execution','marketFilter'])if(options[stage+'Chart']==='Renko')options[stage+'BrickMode']=state.config[stage+'.brick.mode'];options.marketFilterExitBrickMode=state.config['marketFilter.exit.brick.mode'];options[field.stage+(field.key.endsWith('.chart')?'Chart':field.key.includes('.exit.')?'ExitBrickMode':'BrickMode')]=value;if(options[field.stage+'Chart']!=='Renko')delete options[field.stage+'BrickMode'];acceptSetupSource(state,S.demoTemplate(options));setupPage();return;}
  const changes={[field.stage]:{[field.sourceIndex??field.index]:value}},chartSwitch={key:field.key,value};
  if(localSetup){
   const config={...state.config,[field.key]:value};
   if(field.key.endsWith('.chart')){delete config[field.stage+'.brick.mode'];delete config[field.stage+'.exit.brick.mode'];}
   const source=localTemplate(config,state.template);
   if(source&&(field.stage!=='marketFilter'||source.stages.marketFilter)){
    acceptSetupSource(state,source);state.pendingSourceSearch=null;state.connectionError='';
   }else{
    state.pendingSourceSearch={changes,chartSwitch};
    state.connectionError=field.stage==='marketFilter'?'Vault has no saved choices for '+value+'. Search RZone for those choices to continue.':'';
   }
   setupPage();return;
  }
  return refreshSetupChoices(changes,{chartSwitch});
 }

 async function searchSetupRule(state,field,rawQuery){
  if(wizard!==state||state.connecting||state.ruleLookup||!setupSourceValid())return;
  if(localSetup)selectedSource(state);
  const query=rawQuery.trim(),category=state.config[field.sourceKey],draftKey=field.key+'|'+category,generation=state.generation,session=state.sourceSession,sourceId=state.sourceId,template=state.template;
  if(!query||query.length>200||/[\u0000-\u001f\u007f]/.test(query)){const error='Enter a rule name to search (up to 200 characters).';(state.ruleSearchFeedback||=new Map()).set(draftKey,{query,error});setupPage();throw Error(error);}
  state.ruleSearchFeedback?.delete(draftKey);
  const request={fieldKey:field.key,category,query};state.ruleLookup=request;state.ruleSearchDrafts.set(draftKey,query);setupPage();
  const current=()=>alive()&&wizard===state&&state.generation===generation&&state.sourceSession===session&&state.sourceId===sourceId&&state.template===template&&state.config[field.sourceKey]===category&&state.ruleSearchDrafts.get(draftKey)?.trim()===query;
  try{
   const response=await command('lookup-rule',{tabId:Number(sourceId),session,...(field.stage!=='momentum'?{stage:field.stage}:{}),parentIndex:field.index-1,category,query,...(localSetup?{lookupTemplate:template}:{})});if(!current()||!setupSourceValid())return;
   const result=response.result;if(!result||(result.stage??'momentum')!==field.stage||result.parentIndex!==field.index-1||result.childIndex!==field.index||result.category!==category||result.query!==query||result.controlType!=='text'||!Array.isArray(result.options))throw Error('RZone returned choices for a different rule search. Search again.');
   const next=structuredClone(template),stage=field.sourceContainer?next.stages[field.stage][field.sourceContainer]:next.stages[field.stage],catalogue=stage.ruleCatalogues[field.index],options=structuredClone(result.options);
   if(stage.fields[field.index-1].value===category){
    // Keep the original source reading intact, without presenting an old
    // committed value as an available result of a different keyword search.
    const original=stage.fields[field.index].value,choice=stage.options[field.index]?.find(o=>o.value===original);
    if(original&&choice&&!options.some(o=>(typeof o==='string'?o:o?.label)===original)){if(options.length>=3000)throw Error('Too many rule matches. Search with a more specific name.');options.push({...choice,disabled:true});}
    stage.options[field.index]=options;
   }
   catalogue.categories[category]=options;(catalogue.searchQueries||={})[category]=query;
   state.template=S.template(next);(state.ruleSearchFeedback||=new Map()).set(draftKey,{query,count:result.options.length});notice.textContent='';
  }catch(error){if(current()){(state.ruleSearchFeedback||=new Map()).set(draftKey,{query,error:error.message});throw error;}}
  finally{if(state.ruleLookup===request)state.ruleLookup=null;if(alive()&&wizard===state)setupPage();}
 }

 async function searchSetupSymbol(state,field,rawQuery,{localOnly=false}={}){
  if(wizard!==state||state.connecting||state.ruleLookup||!setupSourceValid())return;
  if(localSetup&&!localOnly)selectedSource(state);
  const query=rawQuery.trim();if(!query||query.length>200||/[\u0000-\u001f\u007f]/.test(query))throw Error('Enter a symbol name to search (up to 200 characters).');
  const market=state.config[field.marketKey],draftKey=field.key+'|'+market,generation=state.generation,session=state.sourceSession,sourceId=state.sourceId,template=state.template,request={fieldKey:field.key,market,query};state.ruleLookup=request;state.ruleSearchDrafts.set(draftKey,query);setupPage();content.querySelector('[data-symbol-search="'+field.key+'"]')?.focus();let accepted=false;
  const current=()=>alive()&&wizard===state&&state.generation===generation&&state.sourceSession===session&&state.sourceId===sourceId&&state.template===template&&state.config[field.marketKey]===market&&state.ruleSearchDrafts.get(draftKey)?.trim()===query;
  try{
   const queryContext={stage:field.stage,fieldIndex:field.index,market,query};
   const response=localOnly?await command('lookup-symbol-local',queryContext):await command('lookup-symbol',{tabId:Number(sourceId),session,...queryContext,...(localSetup?{lookupTemplate:template}:{})});if(!current()||!setupSourceValid())return;
   const result=response.result;if(!result||(result.session!==undefined&&result.session!==session)||result.stage!==field.stage||result.fieldIndex!==field.index||result.market!==market||result.query!==query||result.controlType!=='text'||!Array.isArray(result.options)||result.knownOptions!==undefined&&!Array.isArray(result.knownOptions))throw Error('RZone returned choices for a different symbol search. Search again.');
   const next=structuredClone(template),stage=field.sourceContainer?next.stages[field.stage][field.sourceContainer]:next.stages[field.stage],previous=stage.options[field.index]||[],known=result.knownOptions||[];
   const merged=S.mergeSymbolChoices(S.mergeSymbolChoices(previous,result.options,market),known,market),byLabel=new Map(merged.map(option=>[option.label,option])),dimension=state.dimensions.find(d=>d.key===field.key);
   const required=[state.config[field.key],stage.fields[field.index].value,...(Array.isArray(dimension?.values)?dimension.values:[])],priority=[...new Set([...required,...result.options.map(option=>option.label)])].filter(name=>byLabel.has(name));
   if(priority.length>3000)throw Error('Narrow the symbol search to keep your selected test values and every returned match.');
   const order=[...new Set([...priority,...known.map(option=>option.label),...merged.map(option=>option.label)])].filter(name=>byLabel.has(name)),options=order.slice(0,3000).map(name=>byLabel.get(name));
   stage.options[field.index]=options;(stage.symbolQueries||={})[field.index]={market,query};state.template=S.template(next);(state.symbolSearchResults||=new Map()).set(draftKey,{query,labels:[...new Set(result.options.map(option=>option.label))],count:result.options.length,cached:result.cached===true,preloaded:result.preloaded===true,truncated:order.length>3000||result.knownOptionsTruncated===true});accepted=true;notice.textContent='';
  }catch(error){if(current())throw error;}
  finally{const focusResults=accepted&&(!document.activeElement||document.activeElement===document.body||document.activeElement.dataset?.symbolSearch===field.key);if(state.ruleLookup===request)state.ruleLookup=null;if(alive()&&wizard===state){setupPage();if(focusResults)content.querySelector('[data-symbol-search="'+field.key+'"]')?.focus();}}
 }

 async function preloadNseBenchmarks(state,field){
  if(wizard!==state||state.connecting||state.ruleLookup||!setupSourceValid()||state.config[field.marketKey]!=='NSE')return;
  if(localSetup)selectedSource(state);
  const session=state.sourceSession,generation=state.generation,request={fieldKey:field.key},queries=S.nseBenchmarkQueries;
  state.ruleLookup=request;state.connecting=true;let truncated=false;
  const current=()=>alive()&&wizard===state&&state.generation===generation&&state.sourceSession===session;
  try{
   const batchSize=5;
   for(let i=0;i<queries.length;i+=batchSize){
    state.choiceCheckStatus='Loading NSE benchmarks · '+(state.nseBenchmarkSeeded??0)+' of '+queries.length+' searches complete';
    setupPage();
    const seedQueries=queries.slice(i,i+batchSize);
    const {result}=await command('lookup-symbol',{tabId:Number(state.sourceId),session,stage:field.stage,fieldIndex:field.index,market:'NSE',query:seedQueries[0],seedQueries,...(localSetup?{lookupTemplate:state.template}:{})});
    if(!current())return;
    if(!Array.isArray(result?.knownOptions)||!Number.isInteger(result.seeded)||result.seeded<0||result.seeded>queries.length)throw Error('RZone returned an invalid benchmark list.');
    const next=structuredClone(state.template),descriptor=next.stages.momentum.relativeStrength,options=descriptor.options[field.index]||[];
    const selected=new Set([state.config[field.key],descriptor.fields[field.index].value,...(state.dimensions.find(d=>d.key===field.key)?.values||[])]);
    const merged=S.mergeSymbolChoices(options,result.knownOptions,'NSE');
    descriptor.options[field.index]=[...merged.filter(option=>selected.has(option.value)),...merged.filter(option=>!selected.has(option.value)).reverse()].slice(0,3000).sort((a,b)=>a.label.localeCompare(b.label));
    state.template=S.template(next);
    state.nseBenchmarkSeeded=result.seeded;
    truncated=!!result.knownOptionsTruncated||merged.length>3000;
   }
   notice.textContent=truncated?'Type a name to search the full preloaded list. RZone can look up any missing matches.':'NSE benchmarks are available in the Benchmark dropdown.';
  }finally{
   if(state.ruleLookup===request){state.ruleLookup=null;state.choiceCheckStatus=null;state.connecting=false;}
   if(alive()&&wizard===state)setupPage();
  }
 }

 function setupPage(){
  clearCalendars();motion?.enter(content,'setup');
  if(!wizard)return;const state=wizard;selected=null;panel.classList.add('is-setup');const globalDemo=document.getElementById('demo-banner');environment.hidden=!!(store.demo&&globalDemo&&!globalDemo.hidden)||extension;panel.classList.toggle('has-workbench',state.step>0);content.replaceChildren(heading('Set up your test',true),journey('setup'));
  const shell=el('div',undefined,'experiment-builder setup-builder');content.append(shell);
  if(state.reuseRun){const from=el('div',undefined,'setup-reuse-context');from.append(el('strong','Based on '+(state.reuseRun.name||'saved run')),el('span','Edit the settings below. Running saves a new study.'));shell.append(from);}
  if(!store.demo&&!extension){shell.append(el('h3','Open your installed Vault'),el('p','New tests use the settings and available choices from your RZone session. Open Backtest Vault from Chrome’s extensions to connect it.','muted'),button('Use a saved run',()=>builder(),'quiet'));return;}
  if(state.step===0){
   shell.append(el('h3',localSetup?'Load setup choices':'Connect to RZone'),el('p',localSetup?'Vault has no saved choices for this setup yet. Search your signed-in RZone tab to load them.':'Vault collects the available settings from your signed-in RZone tab. No backtest starts yet.','muted'));
   if(state.stale)shell.append(el('p','Your previous entries will be available to review after reconnecting.','setup-kept'));
   const picker=select([['','Choose RZone tab']]),hint=el('p','','mini'),connectionError=el('p','','notice error setup-connection-error'),actions=el('div',undefined,'setup-actions'),connect=button('Connect RZone',()=>action(async()=>{
    const tab=tabs.find(t=>String(t.id)===state.sourceId);if(!tab||!(tab.capable??tab.ready))throw Error(tab?.reason||'Open RZone and sign in before connecting.');
    const generation=++state.generation;state.autoConnectAttempted=true;state.connecting=true;state.connectionError='';sync();showPhase('Reading current settings from RZone…');
    try{
     const response=await command('configure',{tabId:tab.id});if(!alive()||wizard!==state||generation!==state.generation)return;
     const source=await prepareSavedContext(state,response.source,generation,showPhase);if(!source||!alive()||wizard!==state||generation!==state.generation)return;
     acceptSetupSource(state,source);if(state.reuseRun&&!state.reuseApplied){state.config=S.configFromRun(state.reuseRun,state.template);state.reuseApplied=true;}state.step=1;state.connecting=false;notice.textContent='';setupPage();if(localSetup)setupLibrary.templates.unshift(source);else if(await loadEnabledFilters(state,generation))await warmSetupChoices(state,generation);
    }catch(error){if(!alive()||wizard!==state||generation!==state.generation)return;state.connectionError=error.message;if(state.step!==0){state.step=0;state.template=null;state.sourceSession=null;state.connecting=false;setupPage();}throw error;}
    finally{state.connecting=false;if(wizard===state&&state.step===0)sync();}
   }),'primary');picker.dataset.rzone='setup';picker.setAttribute('aria-label','RZone tab');connectionError.setAttribute('role','alert');
   const phase=el('p','','mini'),progress=el('progress');
   phase.setAttribute('role','status');progress.setAttribute('aria-label','RZone connection progress');
   function showPhase(text){if(phase.textContent!==text)phase.textContent=text;}
   function sync(){
    if(wizard!==state||state.step!==0)return;
    phase.hidden=progress.hidden=!state.connecting;if(!state.connecting)showPhase('');const available=tabs.filter(t=>t.capable??t.ready);if(!state.sourceId&&available.length===1)state.sourceId=String(available[0].id);
    if(document.activeElement!==picker){const options=[['','Choose RZone tab'],...tabs.map(t=>[String(t.id),'RZone'+((t.capable??t.ready)?'':' · unavailable')+' · tab '+t.id])];if(state.sourceId&&!tabs.some(t=>String(t.id)===state.sourceId))options.push([state.sourceId,'RZone · not connected']);if(JSON.stringify([...picker.options].map(o=>[o.value,o.textContent]))!==JSON.stringify(options))picker.replaceChildren(...[...select(options).options]);picker.value=state.sourceId;}
    const source=tabs.find(t=>String(t.id)===state.sourceId);connect.disabled=state.connecting||!source||!(source.capable??source.ready);connect.textContent=state.connecting?'Reading available settings…':localSetup?'Search RZone for setup choices':'Connect RZone';picker.disabled=state.connecting;hint.textContent=source?.reason||(!source?'Open RZone and sign in. Vault will detect the tab here.':'');hint.hidden=!hint.textContent;
    connectionError.textContent=state.connectionError;connectionError.hidden=!state.connectionError;
    if(!localSetup&&!state.autoConnectAttempted&&!state.stale&&!state.connecting&&available.length===1&&String(available[0].id)===state.sourceId){
     state.autoConnectAttempted=true;const sourceId=state.sourceId,generation=state.generation;
     queueMicrotask(()=>{if(alive()&&wizard===state&&state.step===0&&state.generation===generation&&state.sourceId===sourceId&&tabs.filter(t=>t.capable??t.ready).length===1&&!connect.disabled)connect.click();});
    }
   }
   picker.onchange=()=>{state.autoConnectAttempted=true;state.sourceId=picker.value;state.template=null;state.sourceSession=null;state.generation++;sync();};picker.onblur=sync;refreshSource=sync;sync();
   actions.append(connect,button('Open RZone',()=>action(async()=>{await command('open-source');await load();sync();}),'quiet'));shell.append(label('Source',picker),hint,connectionError,phase,progress,actions);return;
  }
  if(!state.template){state.step=0;setupPage();return;}
  if(extension){const sourceBar=el('div',undefined,'setup-source-bar'),cache=state.choiceCache;let status=localSetup?'Using saved choices · Checked in RZone when you run':'Connected to RZone';if(state.loadingFilter)status='Loading '+state.loadingFilter+' settings…';else if(state.warmingChart)status='Checking '+state.warmingChart+' choices… · '+(cache?.charts.length||0)+' of '+choiceCharts.length+' chart checks complete';else if(state.choiceCheckStatus)status=state.choiceCheckStatus;else if(cache&&!cache.pendingCharts.length){const when=new Date(cache.checkedAt);status=choicesFromToday(cache)&&(cache.source==='cache'||['shared-native','daily'].includes(cache.scope))?'Using today’s dropdown choices':'Choices checked '+(choicesFromToday(cache)?'today':when.toLocaleDateString('en-IN'));}else if(cache?.charts.length)status='Choices ready: '+cache.charts.join(' · ');const refresh=button(localSetup?'Search RZone for choices':'Recheck all choices',()=>action(async()=>{if(localSetup)selectedSource(state);const pending=state.pendingSourceSearch;return pending?refreshSetupChoices(pending.changes,{chartSwitch:pending.chartSwitch}):refreshSetupChoices(undefined,{recheckAllChoices:true});}),'quiet');refresh.disabled=state.connecting||!!state.ruleLookup;const receipt=el('span',status,'mini');receipt.setAttribute('role','status');receipt.setAttribute('aria-live','polite');if(cache?.checkedAt)receipt.title='Last checked '+new Date(cache.checkedAt).toLocaleString('en-IN');sourceBar.append(receipt);if(state.warmingChart||state.loadingFilter||state.choiceCheckStatus){const progress=el('progress');progress.setAttribute('aria-label','RZone choices check progress');if(state.warmingChart){progress.max=choiceCharts.length;progress.value=cache?.charts.length||0;}sourceBar.append(progress);}sourceBar.append(refresh);shell.append(sourceBar);}
  if(state.connectionError&&!state.pendingSourceSearch?.changes.momentum&&!state.pendingSourceSearch?.changes.execution){const error=el('p',state.connectionError,'notice error setup-connection-error');error.setAttribute('role','alert');shell.append(error);}
  shell.classList.add('source-workbench');
  if(localSetup&&tabs.filter(t=>t.capable??t.ready).length>1){const picker=select([['','Choose RZone tab'],...tabs.filter(t=>t.capable??t.ready).map(t=>[String(t.id),'RZone · tab '+t.id])]);picker.value=state.sourceId;picker.onchange=()=>{state.sourceId=picker.value;};shell.append(label('RZone tab',picker));}
  buildWorkbench(shell,state);
 }

 function setupPlan(state){
  return {id:'preview',name:state.name,baseline:S.configToBaseline(state.config,state.template,{id:state.reuseRun?.id||'setup-preview',name:state.name,demo:store.demo}),dimensions:setupDimensions(state).map(d=>({key:d.key,values:d.values})),mode:state.mode,budget:state.budget,objective:state.objective,ceiling:state.ceiling,minTrades:state.minTrades,seed:state.seed,timeoutMinutes:state.timeout};
 }

 const setupEnabled=(state,key)=>!key||!!state.config[key]||state.dimensions.some(d=>d.key===key&&Array.isArray(d.values)&&d.values.includes(true));
 const marketTrendChoicesMissing=state=>setupEnabled(state,'momentum.market-filter')&&!state.fields.has('marketFilter.method');
 const marketTrendExitIssue=state=>S.marketTrendExitIssue(state.config,state.dimensions);
 const setupDimensions=state=>setupEnabled(state,'momentum.rs')?state.dimensions:state.dimensions.filter(d=>!d.key.startsWith('momentum.rs.'));
 function relativeStrengthRuleIssue(state){
  if(!setupEnabled(state,'momentum.rs'))return '';
  const key='momentum.rs.rule',field=state.fields.get(key),dimension=state.dimensions.find(d=>d.key===key);
  if(!field)return 'Load the Relative Strength choices to continue.';
  const values=dimension?(Array.isArray(dimension.values)?dimension.values:[]):[state.config[key]];
  if(values.length&&values.every(value=>S.availableRule(field,value)))return '';
  if(field.searchable&&!field.options.some(option=>S.availableRule(field,option.value)))return 'Search RZone for a Relative Strength rule.';
  return dimension&&values.length>1?'Choose an available Relative Strength rule for each test value.':'Choose a Relative Strength rule.';
 }
 const setupFieldActive=(state,field)=>(field.activeWhen||[]).every(condition=>{const dimension=state.dimensions.find(d=>d.key===condition.key),values=dimension&&Array.isArray(dimension.values)?dimension.values:[state.config[condition.key]];return values.some(value=>condition.values.includes(value));});
 const priceKeys=key=>/^marketFilter(?:\.exit)?\.price-mode$/.test(key)?[key.slice(0,-'.price-mode'.length)+'.price.close-only',key.slice(0,-'.price-mode'.length)+'.price.high-low']:null;
 const setupFieldValue=(state,field)=>{const keys=priceKeys(field.key);return keys?(!!state.config[keys[0]]===!!state.config[keys[1]]?'':state.config[keys[0]]?'close-only':'high-low'):state.config[field.key];};
 function rememberRuleCategory(state,field){
  const children=[...state.fields.values()].filter(f=>f.rule&&f.sourceKey===field.key);
  for(const child of children){
   let drafts=state.ruleDrafts.get(child.key);if(!drafts){drafts=new Map();state.ruleDrafts.set(child.key,drafts);}
   const dimension=state.dimensions.find(d=>d.key===child.key);drafts.set(state.config[field.key],{value:state.config[child.key],dimension:dimension?structuredClone(dimension):null});
  }
  return children;
 }
 function switchRuleCategory(state,field,category){
  const previous=state.config[field.key];if(previous===category)return true;
  const children=rememberRuleCategory(state,field);
  const nextConfig={...state.config,[field.key]:category},nextFields=S.fieldsForUI(state.template,nextConfig).flatMap(g=>g.fields);
  let dimensions=state.dimensions.filter(d=>!children.some(f=>f.key===d.key));
  for(const child of children){
   const saved=state.ruleDrafts.get(child.key).get(category),next=nextFields.find(f=>f.key===child.key);
   const placeholder=next?.options.find(o=>o.value===''||/^[-\s]*select\b/i.test(o.label||o.value));
   nextConfig[child.key]=saved?saved.value:placeholder?.value??'';
   if(saved?.dimension)dimensions.push(structuredClone(saved.dimension));
  }
  if(dimensions.length>6){notice.textContent='Use at most six changing settings in one test batch. Remove a test range before restoring this category.';return false;}
  state.generation++;state.config=nextConfig;state.dimensions=dimensions;state.editorOpen=null;setupPage();
  content.querySelector('[data-setup-field="'+field.key+'"]')?.focus();return true;
 }
 function workbenchChanged(state){
  // A field's visible alternatives are its source of truth. Returning to one
  // value must keep an included value, never revive an unseen old baseline.
  for(const dimension of state.dimensions){const field=state.catalog?.find(f=>f.key===dimension.key);if(!field||field.type==='boolean'||field.type==='date-range')continue;try{const value=E.values(dimension.values,field)[0],keys=priceKeys(field.key);if(keys){state.config[keys[0]]=value==='close-only';state.config[keys[1]]=value==='high-low';}else state.config[field.key]=value;}catch{}}
  for(const item of state.controls||[]){
   if(!item.control.isConnected)continue;
   const f=item.field,inspect=f.key.endsWith('.chart')&&f.options?.length>1;
   item.control.disabled=state.connecting||!!(item.lookupButton&&state.ruleLookup)||!!(f.disabled&&!inspect)||!setupEnabled(state,f.enabledBy)||!setupFieldActive(state,f);
   if(!item.auxiliary&&state.dimensions.some(d=>d.key===f.key)&&f.type!=='boolean'&&!(f.symbol&&document.activeElement===item.control&&state.ruleSearchDrafts.has(f.key+'|'+state.config[f.marketKey]))){const value=String(setupFieldValue(state,f)??'');if(item.control.type==='radio')item.control.checked=item.control.value===value;else item.control.value=value;}
  }
  for(const item of state.conditionals||[])item.wrap.hidden=!setupFieldActive(state,item.field);
  for(const update of state.countUpdates||[])update();
 }

 function variationEditor(state,field){
  const candidate=state.catalog.find(f=>f.key===field.key);if(!candidate||candidate.type==='boolean'||candidate.type==='enum'&&!candidate.options.length)return null;
  const holder=el('div',undefined,'source-variation'),toggle=button('Test values',()=>{},'source-test-values'),editor=el('div',undefined,'source-values-editor'),chips=el('div',undefined,'source-value-tokens');holder.dataset.variationFor=field.key;editor.dataset.editorFor=field.key;editor.hidden=state.editorOpen!==field.key;holder.append(chips,toggle,editor);
  const dimension=()=>state.dimensions.find(d=>d.key===field.key);
  const snapshots=state.variationBefore||=new Map();let before=snapshots.get(field.key)||null;
  function cancelValues(){if(!before)return;state.dimensions=state.dimensions.filter(d=>d.key!==field.key);if(before.dimension)state.dimensions.push(structuredClone(before.dimension));for(const [key,value]of Object.entries(before.config))state.config[key]=value;for(const item of state.controls.filter(item=>item.field.key===field.key&&!item.auxiliary)){const value=String(setupFieldValue(state,field)??'');if(item.control.type==='radio')item.control.checked=item.control.value===value;else item.control.value=value;}before=null;snapshots.delete(field.key);state.editorOpen=null;editor.hidden=true;draw();workbenchChanged(state);toggle.focus();}
  editor.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancelValues();}});
  const summary=()=>{const d=dimension();toggle.textContent=d?'Edit values':'Test values';toggle.disabled=state.connecting;toggle.setAttribute('aria-label','Test values for '+field.label);toggle.classList.toggle('is-active',!!d);toggle.setAttribute('aria-expanded',String(!editor.hidden));chips.replaceChildren();chips.hidden=!d;holder.closest('.source-field')?.classList.toggle('has-test-values',!!d);if(d){try{const values=E.values(d.values,candidate);for(const value of values.slice(0,3)){const chip=button(settingDisplay(field,value),()=>{const remaining=values.filter(v=>v!==value);if(remaining.length){d.values=['date','enum'].includes(candidate.type)?remaining:remaining.join(', ');d.editorMode='values';}else{state.dimensions=state.dimensions.filter(x=>x.key!==field.key);state.editorOpen=null;editor.hidden=true;}draw();workbenchChanged(state);toggle.focus();},'source-value-token');chip.title='Remove '+settingDisplay(field,value);chip.setAttribute('aria-label','Remove '+field.label+' test value '+settingDisplay(field,value));chip.disabled=state.connecting;chips.append(chip);}if(values.length>3)chips.append(el('span','+'+(values.length-3),'source-token-overflow'));}catch{chips.append(el('span','Review values','source-token-error'));}}if(state.connecting)for(const n of editor.querySelectorAll('button,input,select'))n.disabled=true;};
  function draw(){
   const d=dimension();editor.replaceChildren();if(!d)return;editor.append(el('strong',field.label));
   const current=setupFieldValue(state,field);
   if(candidate.type==='date'){
    if(!Array.isArray(d.values))d.values=[String(d.values||current)];
    const list=el('div',undefined,'source-date-values');
    d.values.forEach((value,index)=>{const row=el('div',undefined,'source-date-value'),n=input(value,'date');n.setAttribute('aria-label',field.label+' test date '+(index+1));n.required=true;n.oninput=()=>{d.values[index]=n.value;workbenchChanged(state);};const remove=button('Remove',()=>{d.values.splice(index,1);draw();workbenchChanged(state);},'quiet');remove.setAttribute('aria-label','Remove '+field.label+' test date '+(index+1));row.append(n,remove);list.append(row);});
    const add=button('Add date',()=>{d.values.push('');draw();workbenchChanged(state);const n=editor.querySelector('.source-date-value:last-child input');n?.focus();},'quiet');add.disabled=d.values.length>=100;editor.append(list,add);
   }else if(candidate.type==='enum'){
    const choices=candidate.options;
    const list=el('div',undefined,'source-value-choices');
    const missing=Array.isArray(d.values)?d.values.filter(value=>!choices.some(o=>o.value===value)).map(value=>({value,label:value+' · unavailable'})):[];
    for(const option of [...choices,...missing]){const checkbox=input('','checkbox');checkbox.checked=Array.isArray(d.values)&&d.values.includes(option.value);checkbox.onchange=()=>{const values=Array.isArray(d.values)?d.values:[];d.values=checkbox.checked?[...values,option.value]:values.filter(v=>v!==option.value);workbenchChanged(state);};list.append(label(option.label,checkbox));}
    if(choices.length>12){const search=input('','search');search.placeholder='Find a choice';search.setAttribute('aria-label','Find '+field.label+' test values');search.oninput=()=>{const query=search.value.trim().toLocaleLowerCase();for(const item of list.children)item.hidden=!item.textContent.toLocaleLowerCase().includes(query);};editor.append(search);}editor.append(list);
   }else{
    const seedRange=()=>{
     const parts=typeof d.values==='string'?d.values.split(':'):[];
     if(parts.length===3){d.range={from:parts[0],to:parts[1],step:parts[2]};d.rangePreservesValues=false;return;}
     try{
      const values=E.values(d.values,candidate),step=values.length>1?Number((values[1]-values[0]).toFixed(8)):1,range={from:String(values[0]),to:String(values.at(-1)),step:String(step)};
      if(step>0&&JSON.stringify(E.values(range.from+':'+range.to+':'+range.step,candidate))===JSON.stringify(values)){d.range=range;d.rangePreservesValues=false;return;}
     }catch{}
     // A non-arithmetic list cannot be represented by one positive-step range.
     // Opening its range editor must not replace the already planned values.
     d.range={from:'',to:'',step:'1'};d.rangePreservesValues=true;
    };
    const modes=el('div',undefined,'source-value-modes');for(const mode of ['Values','Range']){const b=button(mode,()=>{const next=mode.toLowerCase();if(next===(d.editorMode||'values'))return;if(next==='range')seedRange();else{try{d.values=E.values(d.values,candidate).join(', ');}catch{if(Array.isArray(d.values))d.values=d.values.join(', ');}}d.editorMode=next;draw();workbenchChanged(state);},'quiet');b.setAttribute('aria-pressed',String((d.editorMode||'values')===mode.toLowerCase()));modes.append(b);}editor.append(modes);
    if(d.editorMode==='range'){
     const fields=el('div',undefined,'source-range-inputs'),kept=el('p','Current values stay until you edit this range.','mini');if(!d.range)seedRange();kept.hidden=!d.rangePreservesValues;
     for(const [key,title] of [['from','From'],['to','To'],['step','Step']]){const n=input(d.range[key],'number');n.step=candidate.integer?'1':'any';n.setAttribute('aria-label',field.label+' range '+title.toLowerCase());n.oninput=()=>{d.range[key]=n.value;d.rangePreservesValues=false;kept.hidden=true;d.values=d.range.from+':'+d.range.to+':'+d.range.step;workbenchChanged(state);};fields.append(label(title,n));}editor.append(fields,kept);
    }else{
     const n=input(Array.isArray(d.values)?d.values.join(', '):String(d.values??''));n.placeholder='Enter values, separated by commas';n.setAttribute('aria-label',field.label+' test values');n.oninput=()=>{d.values=n.value;delete d.range;delete d.rangePreservesValues;workbenchChanged(state);};editor.append(label('Values, separated by commas',n));
    }
   }
   const actions=el('div',undefined,'source-value-actions');actions.append(button('Use current value',()=>{before=null;snapshots.delete(field.key);state.dimensions=state.dimensions.filter(d=>d.key!==field.key);state.editorOpen=null;editor.hidden=true;summary();workbenchChanged(state);},'quiet'),button('Cancel',cancelValues,'quiet'),button('Done',()=>{before=null;snapshots.delete(field.key);state.editorOpen=null;editor.hidden=true;summary();workbenchChanged(state);},'secondary'));editor.append(actions);summary();
  }
  toggle.onclick=()=>{
   if(editor.hidden){const keys=priceKeys(field.key)||[field.key];before={dimension:dimension()?structuredClone(dimension()):null,config:Object.fromEntries(keys.map(key=>[key,state.config[key]]))};snapshots.set(field.key,before);}
   if(!dimension()){if(state.dimensions.length>=6){notice.textContent='Use at most six changing settings in one test batch.';return;}state.dimensions.push({key:field.key,values:['enum','date'].includes(candidate.type)?[setupFieldValue(state,field)]:String(setupFieldValue(state,field)),editorMode:'values'});}
   const open=editor.hidden;for(const n of content.querySelectorAll('.source-values-editor'))n.hidden=true;state.editorOpen=open?field.key:null;editor.hidden=!open;draw();summary();workbenchChanged(state);
  };state.countUpdates.push(summary);draw();summary();return holder;
 }

 function sourceField(state,key,{text='',radios=false,showLabel=false,variation=true}={}){
  const field=state.fields.get(key);if(!field)return el('span','Setting unavailable','mini');const value=state.config[key],wrap=el('div',undefined,'source-field');wrap.dataset.sourceField=key;wrap.hidden=!setupFieldActive(state,field);if(field.activeWhen?.length)state.conditionals.push({field,wrap});
  const caption=field.label.replace(/^Use /,'');if(showLabel&&field.type!=='boolean')wrap.append(el('span',caption,'source-control-label'));
  const line=el('div',undefined,'source-control-line');wrap.append(line);
  if(radios){
   const options=el('div',undefined,'source-radios');for(const option of field.options||[]){const n=input(option.value,'radio');n.name='setup-'+key;n.checked=String(value)===String(option.value);n.disabled=state.connecting||!!field.disabled||!!option.disabled||!setupEnabled(state,field.enabledBy);n.dataset.setupField=key;n.setAttribute('aria-label',caption+' · '+option.label);n.onchange=()=>{if(n.checked){state.config[key]=n.value;workbenchChanged(state);}};state.controls.push({field,control:n});options.append(label(option.label,n));}line.append(options);
  }else{
   let control,combo,unavailable=false,symbolChosen=false;
   const stateChoice=field.type==='boolean'&&!field.disabled;
   const variableState=stateChoice&&variation&&state.catalog.some(f=>f.key===key&&f.type==='boolean');
   const selectedState=()=>state.dimensions.some(d=>d.key===key&&Array.isArray(d.values)&&d.values.includes(true)&&d.values.includes(false))?'both':String(!!state.config[key]);
   if(stateChoice){
    control=select([['false','Off'],['true','On'],...(variableState?[['both','Test both']]:[])]);control.classList.add('source-state-select');control.value=selectedState();control.dataset.mode=control.value;control.hidden=true;control.tabIndex=-1;
    const check=input('','checkbox'),checkLabel=label(text||caption,check);checkLabel.prepend(check);checkLabel.className='research-check';check.dataset.enableField=key;check.setAttribute('aria-label','Enable '+caption);
    const set=mode=>{control.value=mode;control.dispatchEvent(new Event('change',{bubbles:true}));};
    check.addEventListener('change',()=>{if(key==='momentum.market-filter')state.filterOpen=check.checked;set(String(check.checked));if(key==='momentum.market-filter'&&check.checked)state.openMarketFilter?.();});line.append(checkLabel);
    let both;if(variableState){both=button('Test on & off',()=>set(selectedState()==='both'?String(!!state.config[key]):'both'),'research-test-both');both.setAttribute('aria-label','Test on and off for '+caption);wrap.append(both);}
    const syncCheck=()=>{const mode=selectedState();check.checked=mode==='true'||mode==='both';check.indeterminate=mode==='both';check.disabled=control.disabled;check.setAttribute('aria-checked',mode==='both'?'mixed':String(check.checked));wrap.dataset.enabled=mode;if(both){both.textContent=mode==='both'?'On + Off':'Test on & off';both.setAttribute('aria-pressed',String(mode==='both'));both.disabled=control.disabled;}};state.countUpdates.push(syncCheck);queueMicrotask(syncCheck);
   }
   else if(field.type==='boolean'){control=input('','checkbox');control.checked=!!value;}
   else if(field.type==='select'){
    const options=field.options||[];control=select(options.map(o=>[String(o.value),(o.label||String(o.value))+(field.rule&&o.disabled?' · unavailable':'')]));options.forEach((o,i)=>{control.options[i].disabled=!!o.disabled;if(o.reason)control.options[i].title=o.reason;else if(field.rule&&o.disabled)control.options[i].title='This choice is unavailable in the current source results.';});
    if(field.nativeType==='text'&&options.length&&!options.some(o=>o.value==='')){const placeholder=el('option','Select a rule');placeholder.value='';placeholder.disabled=true;control.prepend(placeholder);}
    if(!options.length){const empty=el('option',field.searchable||field.symbol?(field.searchQuery?'No matching choices':'Search RZone to load choices'):'No choices available');empty.value='';empty.disabled=true;control.append(empty);}
    if(!options.some(o=>String(o.value)===String(value))&&String(value??'')){const missing=el('option',String(value)+' · unavailable');missing.value=String(value);missing.disabled=true;control.append(missing);unavailable=true;}else if(field.rule&&options.some(o=>String(o.value)===String(value)&&o.disabled))unavailable=true;control.value=String(value??'');
   }else if(field.type==='combobox'){
    const choiceName=field.symbol?'symbol':'group',draftKey=field.key+'|'+state.config[field.marketKey];control=input(value??'');combo=el('div',undefined,'source-combobox');const menu=el('div',undefined,'source-choice-menu'),status=el('span','','source-choice-status'),options=field.options||[];let shown=[],active=-1;
    if(field.symbol&&extension){control.dataset.symbolSearch=field.key;control.placeholder='Search symbols';}
    menu.id='source-choices-'+key.replaceAll('.','-');menu.setAttribute('role','listbox');menu.setAttribute('aria-label',caption+' choices');menu.hidden=true;status.id=menu.id+'-status';status.setAttribute('role','status');status.hidden=true;
    control.setAttribute('role','combobox');control.setAttribute('aria-autocomplete','list');control.setAttribute('aria-controls',menu.id);control.setAttribute('aria-expanded','false');control.setAttribute('aria-describedby',status.id);control.autocomplete='off';control.maxLength=200;
    const validity=()=>{const selected=field.symbol?String(state.config[key]??''):control.value,missing=!!selected&&!options.some(o=>String(o.value)===selected&&!o.disabled),query=state.ruleSearchDrafts.get(draftKey)?.trim(),result=field.symbol&&state.symbolSearchResults?.get(draftKey),currentResult=result&&result.query===query;control.setAttribute('aria-invalid',String(missing));wrap.classList.toggle('setup-unavailable',missing);status.textContent=missing?'Choose an available '+choiceName+'.':currentResult?result.count+' '+(result.count===1?'match':'matches')+' for “'+result.query+'”'+(result.preloaded?' · preloaded':result.cached?' · cached today':'')+(result.truncated?' · Search to retrieve other saved matches':''):!options.length?(field.symbol?'Search RZone to load symbols.':'No groups available in RZone.'):'';status.hidden=!status.textContent;};
    const close=()=>{menu.hidden=true;control.setAttribute('aria-expanded','false');control.removeAttribute('aria-activedescendant');active=-1;};
    const highlight=()=>{const nodes=[...menu.querySelectorAll('[role=option]')];nodes.forEach((n,i)=>n.classList.toggle('is-active',i===active));if(active<0)control.removeAttribute('aria-activedescendant');else{control.setAttribute('aria-activedescendant',nodes[active].id);nodes[active].scrollIntoView?.({block:'nearest'});}};
    const choose=option=>{if(control.disabled||option.disabled)return;if(field.symbol)state.ruleSearchDrafts.delete(draftKey);control.value=String(option.value);symbolChosen=true;control.dispatchEvent(new Event('change',{bubbles:true}));symbolChosen=false;validity();close();};
    const open=(filter=false)=>{if(control.disabled)return;const text=control.value.trim(),query=filter?text.toLocaleLowerCase():'',result=field.symbol&&filter&&state.symbolSearchResults?.get(draftKey),exact=result?.query===text;shown=exact?result.labels.map(name=>options.find(option=>option.label===name)).filter(Boolean):options.filter(o=>!query||String(o.label||o.value).toLocaleLowerCase().includes(query));active=-1;menu.replaceChildren();shown.forEach((option,i)=>{const n=el('div',option.label||String(option.value),'source-choice-option');n.id=menu.id+'-'+i;n.setAttribute('role','option');n.setAttribute('aria-selected',String(String(option.value)===(field.symbol?String(state.config[key]??''):control.value)));n.setAttribute('aria-disabled',String(!!option.disabled));n.onpointerdown=event=>event.preventDefault();n.onmousedown=event=>event.preventDefault();n.onclick=()=>choose(option);menu.append(n);});if(!shown.length)menu.append(el('div',exact?'No matching symbols':field.symbol&&extension?'Search RZone for more matches':options.length?'No matching '+choiceName+'s':'No groups available','source-choice-empty'));menu.hidden=false;control.setAttribute('aria-expanded','true');highlight();validity();};
    const search=()=>{if(field.symbol&&extension&&!state.ruleLookup&&!control.disabled)void action(()=>searchSetupSymbol(state,field,state.ruleSearchDrafts.get(draftKey)??control.value,{localOnly:localSetup}));};
    control.addEventListener('focus',()=>{if(field.symbol&&state.ruleSearchDrafts.has(draftKey))control.value=state.ruleSearchDrafts.get(draftKey);open(field.symbol&&state.ruleSearchDrafts.has(draftKey));});control.addEventListener('click',()=>{if(menu.hidden)open(field.symbol&&state.ruleSearchDrafts.has(draftKey));});control.addEventListener('input',()=>{if(field.symbol)state.ruleSearchDrafts.set(draftKey,control.value);validity();open(true);});control.addEventListener('change',validity);control.addEventListener('blur',()=>{close();if(field.symbol){control.value=String(state.config[key]??'');validity();}});
    control.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();if(field.symbol){state.ruleSearchDrafts.delete(draftKey);control.value=String(state.config[key]??'');validity();}}else if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(menu.hidden)open(field.symbol&&state.ruleSearchDrafts.has(draftKey));const direction=event.key==='ArrowDown'?1:-1;let next=active<0?(direction>0?0:shown.length-1):active+direction;while(next>=0&&next<shown.length&&shown[next].disabled)next+=direction;if(next>=0&&next<shown.length)active=next;highlight();}else if(event.key==='Enter'&&(!menu.hidden||field.symbol)){event.preventDefault();event.stopPropagation();if(active>=0&&!menu.hidden)choose(shown[active]);else if(field.symbol&&extension){const local=shown.findIndex(o=>!o.disabled);if(local<0)search();else if(shown.filter(o=>!o.disabled).length===1)choose(shown[local]);else{active=local;highlight();}}else close();}});
    combo.append(control,menu,status);validity();
   }else{control=input(value??'',field.type==='number'?'number':field.type==='date'?'date':'text');if(field.min!==undefined)control.min=field.min;if(field.max!==undefined)control.max=field.max;if(field.type==='number')control.step=field.integer?'1':'any';}
   control.dataset.setupField=key;control.setAttribute('aria-label',caption);control.title=field.reason||field.help||(variableState?caption+': On uses it, Off skips it, Test both compares separate On and Off runs.':caption);if(key==='momentum.group')control.placeholder='Search Group';control.required=!field.disabled&&field.type!=='boolean';const inspectChart=key.endsWith('.chart')&&field.options?.length>1;control.disabled=state.connecting||!!(field.disabled&&!inspectChart)||!setupEnabled(state,field.enabledBy)||!setupFieldActive(state,field);
   if(field.type==='boolean'&&!stateChoice){const l=label(text||caption,control);l.className='source-check';line.append(l);}else line.append(combo||control);
   if(unavailable){wrap.classList.add('setup-unavailable');control.setAttribute('aria-invalid','true');line.title='This choice is no longer available. Select another option.';if(field.rule&&!field.options?.length)wrap.append(button('Clear unavailable choice',()=>{state.config[key]='';if(field.enabledBy)state.config[field.enabledBy]=false;state.dimensions=state.dimensions.filter(d=>d.key!==key&&d.key!==field.enabledBy);setupPage();},'quiet'));}
   const update=()=>{
    if(stateChoice){
     if(control.value==='both'){
      if(!variableState)return;
      if(!state.dimensions.some(d=>d.key===key)){if(state.dimensions.length>=6){notice.textContent='Use at most six changing settings in one test batch.';control.value=selectedState();return;}state.dimensions.push({key,values:[true,false]});}
      else state.dimensions.find(d=>d.key===key).values=[true,false];
     }else{state.config[key]=control.value==='true';state.dimensions=state.dimensions.filter(d=>d.key!==key);}
     control.dataset.mode=control.value;
    }else state.config[key]=control.type==='checkbox'?control.checked:control.value;
    workbenchChanged(state);
   };
   if(!field.cachedCategories&&!field.chartContext&&!field.symbol)control.addEventListener('input',update);
   control.addEventListener('change',()=>{
    if(field.symbol&&!symbolChosen)return;
    if(field.chartContext&&!field.disabled){void action(()=>switchSetupChart(state,field,control.value));return;}
    if(field.cachedCategories?.includes(control.value)){
     if(!switchRuleCategory(state,field,control.value))control.value=state.config[key];return;
    }
    if(field.cachedCategories)rememberRuleCategory(state,field);
    update();if(localSetup){if(field.refreshOnChange||field.needsDiscovery)setupPage();return;}if(field.needsDiscovery&&extension&&setupEnabled(state,field.key)){void action(()=>refreshSetupChoices(undefined,{loadFilter:field.key==='momentum.rs'?'relativeStrength':'marketFilter'}));return;}if(field.refreshOnChange&&extension)void action(()=>refreshSetupChoices({[field.stage]:{[field.sourceIndex??field.index]:control.value}}));
   });state.controls.push({field,control});
   if(field.symbol&&extension){const market=state.config[field.marketKey],draftKey=field.key+'|'+market,pending=state.ruleLookup?.fieldKey===field.key&&state.ruleLookup.market===market,search=el('div',undefined,'source-rule-search'),find=button(pending?'Searching…':'Search RZone',()=>action(()=>searchSetupSymbol(state,field,state.ruleSearchDrafts.get(draftKey)??control.value)),'quiet');find.setAttribute('aria-label','Search RZone for '+caption+' in '+market);find.disabled=!!state.ruleLookup||state.connecting||!setupEnabled(state,field.enabledBy)||!setupFieldActive(state,field);state.controls.push({field,control:find,auxiliary:true,lookupButton:true});search.append(find);
    if(key==='momentum.rs.benchmark'&&market==='NSE'&&(state.nseBenchmarkSeeded??0)<S.nseBenchmarkQueries.length){
     const preload=button('Load NSE benchmark list',()=>action(()=>preloadNseBenchmarks(state,field)),'quiet');
     state.controls.push({field,control:preload,auxiliary:true,lookupButton:true});search.append(preload);
    }
    (combo||wrap).append(search);}
  }
  if(!field.symbol&&field.searchable&&extension){
   const draftKey=field.key+'|'+field.categoryKey,search=el('div',undefined,'source-rule-search'),query=input(state.ruleSearchDrafts.get(draftKey)??field.searchQuery??''),pending=state.ruleLookup?.fieldKey===field.key&&state.ruleLookup.category===field.categoryKey,status=el('span','','source-choice-status');
   status.id='rule-search-status-'+field.key.replaceAll('.','-');status.dataset.ruleSearchStatus=field.key;status.setAttribute('role','status');const feedback=()=>{const result=state.ruleSearchFeedback?.get(draftKey),current=result?.query===query.value.trim();status.textContent=pending?'Searching RZone for “'+state.ruleLookup.query+'”…':current?result.error??result.count+' '+(result.count===1?'match':'matches')+' for “'+result.query+'”':'';status.hidden=!status.textContent;};
   query.placeholder='Search rules';query.maxLength=200;query.setAttribute('aria-label','Search '+caption+' in '+field.categoryKey);query.setAttribute('aria-describedby',status.id);query.dataset.ruleSearch=field.key;query.addEventListener('input',()=>{state.ruleSearchDrafts.set(draftKey,query.value);feedback();});line.querySelector('[data-setup-field]')?.setAttribute('aria-describedby',status.id);
   const find=button(pending?'Searching…':'Search',()=>action(()=>searchSetupRule(state,field,query.value)),'quiet');find.setAttribute('aria-label','Search RZone for '+caption+' in '+field.categoryKey);find.disabled=!!state.ruleLookup||state.connecting;query.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();if(!find.disabled)find.click();}});search.append(query,find);wrap.append(search,status);feedback();
  }
  if(field.disabled)wrap.classList.add('source-fixed');if(variation){const editor=variationEditor(state,field);if(editor)wrap.append(editor);}return wrap;
 }

 function chartLookup(state,stage,row){
  const pending=state.pendingSourceSearch;
  if(!pending?.changes[stage])return;
  const side=stage==='execution'?'exit':'entry',key=stage+'.chart',current=state.config[key];
  const requested=pending.chartSwitch.key===key?pending.chartSwitch.value:current+' '+pending.chartSwitch.value;
  const hint=el('p',state.connectionError||'Vault needs '+requested+' '+side+' choices. Current '+side+': '+current+'.','source-availability');
  hint.id=side+'-chart-lookup';hint.setAttribute('role',state.connectionError?'alert':'status');
  row.querySelector('[data-setup-field="'+key+'"]').setAttribute('aria-describedby',hint.id);
  const controls=el('div',undefined,'setup-actions');
  const read=button(state.connecting?'Loading '+side+' choices…':'Search RZone for '+requested+' '+side+' choices',()=>action(async()=>{
   selectedSource(state);await refreshSetupChoices(pending.changes,{chartSwitch:pending.chartSwitch});
  }),'secondary');
  const keep=button('Keep '+current+' '+side,()=>{state.pendingSourceSearch=null;state.connectionError='';notice.textContent='';setupPage();},'quiet');
  read.disabled=keep.disabled=state.connecting||!!state.ruleLookup;controls.append(read,keep);row.after(hint,controls);
 }

 function buildWorkbench(shell,state){
  const groups=S.fieldsForUI(state.template,state.config);state.fields=new Map(groups.flatMap(g=>g.fields).map(f=>[f.key,f]));state.catalog=E.catalogFromSetup?E.catalogFromSetup(state.template,state.config):[];state.controls=[];state.conditionals=[];state.countUpdates=[];
  shell.classList.add('research-workbench');
  const form=el('form',undefined,'setup-form source-main-form');form.onsubmit=event=>{event.preventDefault();openBacktest(state);};shell.append(form);
  const field=(key,opts={})=>sourceField(state,key,{showLabel:true,...opts});
  const group=(title,nodes,cls='')=>{const box=el('div',undefined,'research-group '+cls);if(title)box.append(el('h4',title));box.append(...nodes.filter(Boolean));return box;};
  const section=(id,title,subtitle,kind='')=>{const box=el('section',undefined,'research-section '+kind);box.dataset.setupSection=id;box.setAttribute('aria-label',title);const head=el('div',undefined,'research-section-head'),body=el('div',undefined,'research-section-body');head.append(el('h3',title),el('span',subtitle,'research-section-caption'));box.append(head,body);form.append(box);return {box,head,body};};
  const enabledValue=(gate,value,title)=>group(title,[field(gate,{showLabel:false}),field(value,{showLabel:false})],'research-enabled-value');
  const rule=(prefix)=>{const row=el('div',undefined,'research-rule');row.append(field(prefix+'.enabled',{showLabel:false}),field(prefix+'.source',{variation:false,showLabel:false}),field(prefix+'.rule',{showLabel:false}));const source=state.controls.find(c=>c.field.key===prefix+'.source')?.control;if(source)source.title='Choose a source, then use Test values to compare its rules.';return row;};
  const setup=section('setup','Test setup','Universe & dates');setup.body.classList.add('research-identity');
  const name=input(state.name);name.required=true;name.maxLength=120;name.setAttribute('aria-label','Study name');name.addEventListener('input',()=>{state.name=name.value;workbenchChanged(state);});setup.body.append(label('Study name',name),group('Universe',[field('momentum.market',{variation:false,showLabel:false}),field('momentum.group',{showLabel:false})],'research-universe'),group('Test period',[dateRangeField(state)]));
  const portfolio=section('portfolio','Portfolio','Capital, allocation & limits');portfolio.body.classList.add('research-portfolio');portfolio.body.append(field('portfolio.capital'),field('portfolio.max-open'),field('execution.rank'),field('portfolio.allocation'),enabledValue('portfolio.daily-limit.enabled','portfolio.daily-limit','New stocks per day'));
  const portfolioNote=el('div',undefined,'research-portfolio-note');portfolioNote.append(field('portfolio.enabled',{showLabel:false,text:'Portfolio report',variation:false}));for(const g of groups.filter(g=>g.stage==='portfolio'))if(g.note)portfolioNote.append(el('span',g.note));portfolio.body.append(portfolioNote);
  const entry=section('entry','Entry conditions','Chart and rules for opening a position','research-entry');
  const charts=el('div',undefined,'research-chart-row');charts.append(field('momentum.chart',{variation:false}),field('momentum.timeframe'));charts.querySelector('[data-source-field="momentum.chart"] .source-control-label').textContent='Entry Chart Type';charts.querySelector('[data-setup-field="momentum.chart"]')?.setAttribute('aria-label','Entry Chart Type');if(state.fields.has('momentum.signal-mode'))charts.append(field('momentum.signal-mode'));const construction=chartSettingsFields(state,'momentum');if(construction)charts.append(construction);entry.body.append(charts);
  chartLookup(state,'momentum',charts);
  const strategies=el('div',undefined,'research-entries');entry.body.append(strategies);
  for(let i=1;i<=3;i++){const prefix='momentum.strategy.'+i,numeric=state.fields.has(prefix+'.input'),column=el('section',undefined,'research-entry-rule');column.setAttribute('aria-label','Strategy '+i);column.append(el('h4','Strategy '+i),field(prefix+(numeric?'.input':'.timeframe')),rule(prefix));strategies.append(column);}
  const exit=section('exit','Exit conditions','Chart and rules for closing a position','research-exit'),exitChart=el('div',undefined,'research-chart-row');exitChart.append(field('execution.chart',{variation:false}),field('execution.selection'));exitChart.querySelector('[data-source-field="execution.chart"] .source-control-label').textContent='Exit Chart Type';exitChart.querySelector('[data-setup-field="execution.chart"]')?.setAttribute('aria-label','Exit Chart Type');const exitConstruction=chartSettingsFields(state,'execution');if(exitConstruction)exitChart.append(exitConstruction);exit.body.append(exitChart);
  chartLookup(state,'execution',exitChart);
  const exits=el('div',undefined,'research-exit-grid');exits.append(group('Exit Condition',[rule('execution.exit')]),enabledValue('execution.stop.enabled','execution.stop','Stop loss (%)'),enabledValue('execution.target.enabled','execution.target','Profit target (%)'));exit.body.append(exits);
  const capability=S.executionCapability?.(state.template);if(!store.demo&&capability&&!capability.available)exit.body.append(el('p',capability.reason,'source-availability source-execution-limit'));
  const main=section('main','Strategy details','Main settings','research-main');main.head.querySelector('.research-section-caption').remove();
  const filterLaunch=el('div',undefined,'research-market-launch');filterLaunch.append(field('momentum.market-filter',{showLabel:false}));main.head.append(filterLaunch);
  const grid=el('div',undefined,'research-strategy-grid');main.body.append(grid);
  const periods=el('div',undefined,'research-quad'),weights=el('div',undefined,'research-quad'),emas=el('div',undefined,'research-triple');
  for(let i=1;i<=4;i++){periods.append(enabledValue('momentum.period.'+i+'.enabled','momentum.period.'+i,'Period '+i));weights.append(field('momentum.period.'+i+'.weight',{showLabel:false}));}
  for(let i=1;i<=3;i++)emas.append(enabledValue('momentum.ema.'+i+'.enabled','momentum.ema.'+i,'EMA '+i));
  grid.append(group('Lookback periods',[periods]),group('Retracement',[field('momentum.retracement.mode',{showLabel:false}),enabledValue('momentum.retracement.enabled','momentum.retracement','Amount (%)')],'research-retracement'),field('momentum.retracement.reference'),group('Period weights',[weights]),field('momentum.volume'),field('momentum.volume.reference'),group('Exponential moving averages',[emas]),group('TMA Trend',[field('momentum.tma',{showLabel:false})]),enabledValue('momentum.trend-quality.enabled','momentum.trend-quality','Trend Quality (%)'));
  const filters=el('div',undefined,'research-inline-filters'),radar=group('Radar Fundamentals',[rule('momentum.radar')]),relative=group('Relative Strength',[field('momentum.rs',{showLabel:false})]),builder=group('Relative Strength System Builder',[]);relative.dataset.filterSettings='momentum.rs';builder.dataset.filterSettings='momentum.rs';
  for(const f of [...state.fields.values()].filter(f=>f.key.startsWith('momentum.rs.')))(['momentum.rs.source','momentum.rs.rule'].includes(f.key)?builder:relative).append(field(f.key,{variation:f.key!=='momentum.rs.source',showLabel:false}));
  const ruleWrap=builder.querySelector('[data-source-field="momentum.rs.rule"]'),ruleControl=ruleWrap?.querySelector('[data-setup-field]');
  const ruleNotice=el('span','','source-choice-status');ruleNotice.id='relative-strength-rule-warning';ruleNotice.setAttribute('role','status');
  (ruleWrap||builder).append(ruleNotice);
  if(ruleControl){const description=ruleControl.getAttribute('aria-describedby');ruleControl.setAttribute('aria-describedby',[description,ruleNotice.id].filter(Boolean).join(' '));}
  const updateRuleNotice=()=>{
   const issue=relativeStrengthRuleIssue(state);
   if(ruleNotice.textContent!==issue)ruleNotice.textContent=issue;
   ruleNotice.hidden=!issue;
   ruleControl?.setAttribute('aria-invalid',String(!!issue));
   return issue;
  };
  const rsGate=state.fields.get('momentum.rs'),rsEnabled=setupEnabled(state,'momentum.rs');
  if(!rsEnabled&&!builder.querySelector('.source-field'))builder.append(el('p',rsGate?.disabled?rsGate.reason:'Enable Relative Strength to choose a benchmark and rule.','source-availability'));
  let loadRelative;
  if(rsGate?.needsDiscovery&&rsEnabled){
   const waiting=state.choiceCheckStatus==='Loading Relative Strength settings…';
   loadRelative=button(waiting?'Loading choices…':localSetup?'Load Relative Strength choices':'Load settings',()=>action(()=>refreshSetupChoices(undefined,{loadFilter:'relativeStrength'})),'secondary research-rs-load');
   loadRelative.disabled=state.connecting;
   relative.append(loadRelative);
   if(waiting||state.connectionError){
    const feedback=el('p',waiting?'Reading benchmark and rule choices from RZone…':state.connectionError,'source-choice-status research-rs-feedback');
    feedback.setAttribute('role',waiting?'status':'alert');relative.append(feedback);
   }
  }
  filters.append(radar,relative,builder);main.body.append(filters);
  buildMarketFilterDialog(form,state,filterLaunch);
  const bar=el('div',undefined,'source-count-bar'),count=el('div',undefined,'source-combination-count'),backtest=button('Review tests',()=>openBacktest(state),'primary');bar.append(count,backtest);shell.append(bar);
  builder.tabIndex=-1;
  const fixRule=button('Go to Relative Strength',()=>{
   const target=loadRelative&&!loadRelative.disabled?loadRelative:ruleControl&&!ruleControl.disabled?ruleControl:builder;
   target.scrollIntoView?.({block:'center'});
   target.focus({preventScroll:true});
  },'quiet');
  const fixMarket=button('Open Market Trend Filter',()=>{state.filterOpen=true;state.openMarketFilter?.();},'quiet');
  const update=()=>{const issue=updateRuleNotice(),missingMarket=marketTrendChoicesMissing(state),exitIssue=marketTrendExitIssue(state),marketPending=state.pendingSourceSearch?.changes.marketFilter;if(issue||missingMarket||exitIssue||state.pendingSourceSearch){backtest.textContent='Review tests';count.replaceChildren(el('strong','Review unavailable'),el('span',issue||exitIssue||(missingMarket?'Load Market Trend choices to set a period.':'Resolve the pending chart change to review.')));if(issue)count.append(fixRule);else if(missingMarket||exitIssue||marketPending)count.append(fixMarket);backtest.disabled=true;return;}try{const active=setupDimensions(state);if(active.length>6)throw Error('Restored test values exceed six changing settings. Remove a test range to continue.');const dimensions=active.map(d=>{const field=state.catalog.find(f=>f.key===d.key);if(!field)throw Error('A changing setting is unavailable. Review its test values.');return {...field,values:E.values(d.values,field)};}),combinations=E.combos(dimensions).length,planned=state.mode==='grid'?combinations:Math.min(combinations,state.budget),unit=planned===1?'test':'tests';backtest.textContent='Review '+planned+' '+unit;count.replaceChildren(el('strong',planned+' '+unit+' planned'),el('span',dimensions.length?(dimensions.length===1?dimensions[0].label+' varies.':dimensions.length+' settings vary.')+' Other settings stay fixed.':'Current settings · saved together in one study'));if(state.mode!=='grid')count.append(el('span',combinations+' possible combinations','source-both-note'));if(dimensions.some(d=>d.type==='boolean'&&d.values.length===2))count.append(el('span','Test both compares separate On and Off runs.','source-both-note'));}catch(error){backtest.textContent='Review tests';count.replaceChildren(el('strong','Review test values'),el('span',error.message));}backtest.disabled=state.connecting||!!state.ruleLookup;};state.countUpdates.push(update);update();
  if(state.reviewOpen)openBacktest(state);
 }

 // The filter window edits the same configuration as the page. Opening it
 // only reveals controls; discovery remains owned by the existing adapter.
 function buildMarketFilterDialog(form,state,launch){
  const dialog=el('dialog',undefined,'research-filter-dialog');dialog.dataset.filterSettings='momentum.market-filter';dialog.setAttribute('aria-label','Market Trend Filter settings');dialog.setAttribute('aria-modal','true');form.append(dialog);
  const head=el('div',undefined,'source-dialog-heading'),body=el('div',undefined,'research-filter-body'),foot=el('div',undefined,'research-filter-footer');head.append(el('h3','Market Trend Filter'),button('Close',()=>close(),'quiet'));dialog.append(head,body,foot);
  const opener=button('Market Trend Filter',()=>{state.filterOpen=true;open();},'research-filter-button');launch.append(opener);const receipt=el('span','','research-filter-summary');launch.append(receipt);
  const blocks=new Map();
  for(const [id,caption] of [['chart','Chart settings'],['type','Filter type'],['benchmarks','Filter symbols'],['method','Trend method and period'],['action','Filter action'],['exit','Alternate exit']]){
   const section=el('section',undefined,'research-filter-block'),fields=el('div',undefined,'research-filter-fields');
   section.dataset.filterBlock=id;section.setAttribute('aria-label',caption);section.append(fields);body.append(section);blocks.set(id,{section,fields});
   if(id==='exit')section.prepend(el('h4',caption));
  }
  const descriptors=[...state.fields.values()].filter(f=>f.key.startsWith('marketFilter.'));
  for(const field of descriptors){
   if(field.key.endsWith('.price.high-low'))continue;
   const tail=field.key.slice('marketFilter.'.length);
   const kind=/^(exit|target|stop)(\.|$)/.test(tail)?'exit'
    : /^(index|numerator|denominator)\./.test(tail)?'benchmarks'
    : ['method','ema','dsmart','mast','ktqp'].includes(tail)?'method'
    : tail==='mode'?'type':tail==='action'?'action':'chart';
   const node=field.key.endsWith('.price.close-only')?priceModeField(state,field.key.slice(0,-'.price.close-only'.length),kind==='exit'?'Exit price mode':'Filter price mode'):sourceField(state,field.key,{showLabel:true});
   blocks.get(kind).fields.append(node);
  }
  const exitNotice=el('p','','notice error');exitNotice.setAttribute('role','alert');blocks.get('exit').section.append(exitNotice);
  const status=el('p','','source-availability');status.setAttribute('role','status');body.append(status);foot.append(button('Done',()=>close(),'primary'));
  const missing=state.fields.get('momentum.market-filter')?.needsDiscovery;
  const pending=state.pendingSourceSearch?.changes.marketFilter&&state.pendingSourceSearch;
  if((missing||pending)&&setupEnabled(state,'momentum.market-filter')){
   const load=button(state.connecting?'Loading choices…':localSetup?'Load Market Trend choices':'Load settings',()=>action(()=>pending?refreshSetupChoices(pending.changes,{chartSwitch:pending.chartSwitch}):refreshSetupChoices(undefined,{loadFilter:'marketFilter'})),'secondary');
   load.disabled=state.connecting;body.append(load);
  }
  function close(){state.filterOpen=false;if(dialog.open&&typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');opener.setAttribute('aria-expanded','false');opener.focus();}
  function open(){
   if(!setupEnabled(state,'momentum.market-filter'))return;
   if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
   opener.setAttribute('aria-expanded','true');
   if(localSetup&&missing&&!state.connecting&&state.marketFilterAutoDay!==localChoiceDay()){
    state.marketFilterAutoDay=localChoiceDay();
    queueMicrotask(()=>{if(alive()&&wizard===state&&state.filterOpen&&!state.connecting)void action(()=>refreshSetupChoices(undefined,{loadFilter:'marketFilter',automaticMarketFilter:true}));});
   }
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});dialog.addEventListener('close',()=>{state.filterOpen=false;});Object.defineProperty(state,'openMarketFilter',{value:open,configurable:true,enumerable:false});
  const sync=()=>{const gate=state.fields.get('momentum.market-filter'),enabled=setupEnabled(state,'momentum.market-filter');opener.disabled=state.connecting||!!gate?.disabled||!enabled;opener.setAttribute('aria-expanded',String(dialog.open));receipt.textContent=enabled?(descriptors.length?[state.config['marketFilter.mode'],state.config['marketFilter.chart'],state.config['marketFilter.method']].filter(Boolean).join(' · '):state.loadingFilter?'Loading choices…':'Choices not loaded'):'';status.textContent=state.connectionError||(!descriptors.length?(state.connecting?'Loading choices…':gate?.reason||'Load choices to edit the trend method and period.'):'');status.hidden=!status.textContent;exitNotice.textContent=marketTrendExitIssue(state);exitNotice.hidden=!exitNotice.textContent;for(const {section,fields}of blocks.values())section.hidden=![...fields.children].some(n=>!n.hidden);};state.countUpdates.push(sync);sync();if(state.filterOpen)open();
 }

 function priceModeField(state,prefix,caption){
  const close=prefix+'.price.close-only',highLow=prefix+'.price.high-low',descriptor=state.fields.get(close),key=prefix+'.price-mode',ambiguous=!!state.config[close]===!!state.config[highLow],wrap=el('div',undefined,'source-field'),control=select([['close-only','Close Only'],['high-low','High & Low']]);wrap.dataset.sourceField=key;
  if(ambiguous){const option=el('option','Review price mode');option.value='';option.disabled=true;control.prepend(option);wrap.classList.add('setup-unavailable');}control.value=ambiguous?'':state.config[close]?'close-only':'high-low';control.required=true;control.disabled=state.connecting||!!descriptor?.disabled||!setupEnabled(state,descriptor?.enabledBy)||!setupFieldActive(state,descriptor||{});control.dataset.setupField=key;control.setAttribute('aria-label',caption);control.setAttribute('aria-invalid',String(ambiguous));const warning=el('span','RZone has conflicting price choices. Choose one.','source-price-warning');warning.hidden=!ambiguous;control.onchange=()=>{if(!['close-only','high-low'].includes(control.value))return;state.config[close]=control.value==='close-only';state.config[highLow]=control.value==='high-low';control.setAttribute('aria-invalid','false');wrap.classList.remove('setup-unavailable');warning.hidden=true;workbenchChanged(state);};const field={...descriptor,key,label:caption,type:'select',options:[{value:'close-only',label:'Close Only'},{value:'high-low',label:'High & Low'}]};state.controls.push({field,control});wrap.hidden=!setupFieldActive(state,field);if(field.activeWhen?.length)state.conditionals.push({field,wrap});const line=el('div',undefined,'source-control-line');line.append(control);wrap.append(el('span',caption,'source-control-label'),line,warning);const variation=variationEditor(state,field);if(variation)wrap.append(variation);state.countUpdates.push(()=>{const invalid=!!state.config[close]===!!state.config[highLow];control.setAttribute('aria-invalid',String(invalid));wrap.classList.toggle('setup-unavailable',invalid);warning.hidden=!invalid;});return wrap;
 }

 function chartSettingsFields(state,stage){
  const descriptors=[...state.fields.values()].filter(f=>f.stage===stage&&/\.(?:box\.|brick\.|price\.)/.test(f.key));if(!descriptors.length)return null;
  const section=el('section',undefined,'source-chart-settings');section.dataset.chartSettings=stage;section.setAttribute('aria-label',(stage==='momentum'?'Momentum':'Execution')+' '+state.config[stage+'.chart']+' settings');
  for(const field of descriptors.filter(f=>!f.key.includes('.price.')))section.append(sourceField(state,field.key,{showLabel:true}));
  const close=stage+'.price.close-only',highLow=stage+'.price.high-low',key=stage+'.price-mode',ambiguous=!!state.config[close]===!!state.config[highLow],wrap=el('div',undefined,'source-field'),control=select([['close-only','Close Only'],['high-low','High & Low']]);wrap.dataset.sourceField=key;
  if(ambiguous){const option=el('option','Review price mode');option.value='';option.disabled=true;control.prepend(option);wrap.classList.add('setup-unavailable');}
  control.value=ambiguous?'':state.config[close]?'close-only':'high-low';control.required=true;control.disabled=state.connecting;control.dataset.setupField=key;control.setAttribute('aria-label',(stage==='momentum'?'Momentum':'Backtest')+' price mode');control.setAttribute('aria-invalid',String(ambiguous));const warning=el('span','RZone has conflicting price choices. Choose one.','source-price-warning');warning.hidden=!ambiguous;
  control.onchange=()=>{if(!['close-only','high-low'].includes(control.value))return;state.config[close]=control.value==='close-only';state.config[highLow]=control.value==='high-low';control.setAttribute('aria-invalid','false');wrap.classList.remove('setup-unavailable');warning.hidden=true;workbenchChanged(state);};state.controls.push({field:{key},control});wrap.append(el('span','Price mode','source-control-label'),control,warning);section.append(wrap);return section;
 }

 function dateRangeField(state){
  const key='execution.period',holder=el('div',undefined,'source-date-control');holder.dataset.variationFor=key;holder.setAttribute('role','group');holder.setAttribute('aria-label','Date ranges to test');
  const list=el('div',undefined,'source-date-ranges');holder.append(list);let owned=[],adding=null;
  const dimension=()=>state.dimensions.find(d=>d.key===key),ranges=()=>dimension()?.values||[state.config['execution.from']+'/'+state.config['execution.to']];
  const forget=()=>{for(const api of owned){api.destroy();const index=calendars.indexOf(api);if(index>=0)calendars.splice(index,1);}owned=[];};
  const sync=()=>{for(const n of holder.querySelectorAll('input'))n.disabled=state.connecting||!!state.ruleLookup||!!state.fields.get('execution.'+n.dataset.datePart)?.disabled;for(const api of owned)api.refresh();if(adding){const full=ranges().length>=100||!dimension()&&state.dimensions.length>=6;adding.button.disabled=state.connecting||!!state.ruleLookup||full;adding.button.title=full?'Use at most six changing settings and 100 date ranges.':'';}for(const n of list.querySelectorAll('.source-date-remove'))n.disabled=state.connecting||!!state.ruleLookup;};
  function save(next,focusIndex=0){
   next=[...new Set(next)];if(!next.length||next.some(value=>!E.dateRange(value)))return;
   if(next.length>1&&!dimension()&&state.dimensions.length>=6){notice.textContent='Use at most six changing settings in one test batch.';return;}
   const first=E.dateRange(next[0]);state.config['execution.from']=first.from;state.config['execution.to']=first.to;
   state.dimensions=state.dimensions.filter(d=>![key,'execution.from','execution.to'].includes(d.key));if(next.length>1)state.dimensions.push({key,values:next});
   draw();workbenchChanged(state);list.querySelectorAll('.source-date-entry .vault-date-range-trigger')[Math.min(focusIndex,next.length-1)]?.focus();
  }
  function backing(container,range,index){
   const pair=el('div',undefined,'source-date-pair');pair.hidden=true;container.append(pair);const controls=[];
   for(const part of ['from','to']){const n=input(range?.[part]||'','date');n.setAttribute('aria-label',part==='from'?'From date':'To date');n.dataset.datePart=part;if(index===0)n.dataset.setupField='execution.'+part;const field=state.fields.get('execution.'+part);if(field?.min!==undefined)n.min=field.min;if(field?.max!==undefined)n.max=field.max;n.disabled=state.connecting;state.controls.push({field:field||{key:'execution.'+part},control:n});pair.append(n);controls.push(n);}
   return controls;
  }
  function draw(){
   forget();list.replaceChildren();holder.querySelector('.source-date-add')?.remove();const current=[...ranges()];
   current.forEach((value,index)=>{const row=el('div',undefined,'source-date-entry'),range=E.dateRange(value),[from,to]=backing(row,range,index);list.append(row);
    // Backing controls keep the same source keys; the only visible editor is
    // the range picker, which commits both endpoints as one value.
    if(index===0)for(const n of [from,to])n.addEventListener('change',()=>{state.config['execution.from']=from.value;state.config['execution.to']=to.value;});
    const api=attachCalendar(row,from,to,{onApply:period=>{const next=[...current];next[index]=period.from+'/'+period.to;save(next,index);}});if(api)owned.push(api);
    if(current.length>1){const remove=button('×',()=>save(current.filter((_,i)=>i!==index),Math.max(0,index-1)),'quiet source-date-remove');remove.setAttribute('aria-label','Remove date range '+(index+1));row.append(remove);}
   });
   const add=el('div',undefined,'source-date-add'),[from,to]=backing(add,null,-1);holder.append(add);adding=attachCalendar(add,from,to,{triggerLabel:'Test values',triggerAriaLabel:'Test values for date range',onApply:period=>save([...ranges(),period.from+'/'+period.to],ranges().length)});if(adding)owned.push(adding);sync();
  }
  state.countUpdates.push(sync);draw();return holder;
 }

 function openBacktest(state){
  if(wizard!==state||state.connecting||state.ruleLookup||relativeStrengthRuleIssue(state)||marketTrendChoicesMissing(state)||marketTrendExitIssue(state)||!setupSourceValid())return;
  if(state.pendingSourceSearch){notice.textContent='Load the selected chart’s choices or select a chart already saved in Vault.';return;}
  const previous=content.querySelector('.setup-backtest-dialog');if(previous?.open)return;previous?.remove();state.reviewOpen=true;
  const dialog=el('dialog',undefined,'setup-backtest-dialog');dialog.setAttribute('aria-label','Review backtest');dialog.setAttribute('aria-modal','true');const title=el('div',undefined,'source-dialog-heading');title.append(el('h3','Review backtest'),button('Close',()=>closeDialog(),'quiet'));dialog.append(title);
  const form=el('form',undefined,'setup-form source-review-form');dialog.append(form);content.append(dialog);
  function closeDialog(){if(state.submitting)return;state.reviewOpen=false;if(typeof dialog.close==='function')dialog.close();dialog.remove();state.controls=state.controls.filter(c=>c.control.isConnected);state.countUpdates=state.countUpdates.filter(fn=>fn!==update);content.querySelector('.source-count-bar .primary')?.focus();}
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog();});dialog.addEventListener('close',()=>{state.reviewOpen=false;});
  const body=el('div',undefined,'source-dialog-body'),scope=el('dl',undefined,'source-review-scope');form.append(body);body.append(scope);
  const reviewDimensions=setupDimensions(state),varying=key=>reviewDimensions.some(d=>d.key===key);
  if(localSetup){
   const rs=state.config['momentum.rs'],benchmark=varying('momentum.rs.benchmark')?'Multiple benchmarks':state.config['momentum.rs.benchmark'],rule=varying('momentum.rs.rule')?'Multiple rules':state.config['momentum.rs.rule'];
   for(const [title,value] of [['Entry chart',state.config['momentum.chart']],['Exit chart',state.config['execution.chart']],['Relative Strength',varying('momentum.rs')?'Testing on and off':rs?[benchmark,rule].filter(Boolean).join(' · '):'Off']]){
    const item=el('div');item.append(el('dt',title),el('dd',String(value??'')));scope.append(item);
   }
   if(setupEnabled(state,'momentum.market-filter')){
    const method=state.config['marketFilter.method'],periodKey='marketFilter.'+method?.toLowerCase().replace(' ','');
    const value=reviewDimensions.some(d=>d.key.startsWith('marketFilter.')||d.key==='momentum.market-filter')?'Multiple test values':method+' · '+state.config[periodKey]+' periods';
    const item=el('div');item.append(el('dt','Market Trend Filter'),el('dd',value));scope.append(item);
   }
  }
  for(const [title,value] of [['Universe',varying('momentum.group')?'Multiple universes · see test values below':state.config['momentum.group']],['Timeframe',varying('momentum.timeframe')?'Multiple timeframes · see test values below':state.config['momentum.timeframe']],['Test period',varying('execution.period')?state.dimensions.find(d=>d.key==='execution.period').values.length+' date ranges':varying('execution.from')||varying('execution.to')?'Multiple periods · see test values below':dateRangeText(state.config['execution.from']+'/'+state.config['execution.to'])],['Initial capital',varying('portfolio.capital')?'Multiple amounts · see test values below':fmt(Number(state.config['portfolio.capital']))]]){const item=el('div');item.append(el('dt',title),el('dd',String(value??'')));scope.append(item);}
  if(localSetup&&tabs.filter(t=>t.capable??t.ready).length>1){const picker=select([['','Choose RZone tab'],...tabs.filter(t=>t.capable??t.ready).map(t=>[String(t.id),'RZone · tab '+t.id])]);picker.required=true;picker.value=state.sourceId;picker.onchange=()=>{state.sourceId=picker.value;};body.append(label('Run in',picker));}
  if(reviewDimensions.length){const variations=el('dl',undefined,'source-review-variations');variations.setAttribute('aria-label','Test values');for(const dimension of reviewDimensions){const field=state.catalog.find(f=>f.key===dimension.key),row=el('div');let values;try{values=E.values(dimension.values,field).map(value=>settingDisplay(field,value)).join(' · ');}catch{values='Review test values';}row.append(el('dt',field?.label||dimension.key),el('dd',values));variations.append(row);}body.append(variations);}
  const name=input(state.name);name.required=true;name.maxLength=120;name.oninput=()=>{state.name=name.value;workbenchChanged(state);};body.append(label('Test name',name));
  const rules=el('div',undefined,'experiment-form-grid');for(const [key,title,choices] of [['objective','Rank by',[['returns','Return · higher is better'],['calmar','Calmar · higher is better'],['drawdown','Drawdown · lower is better']]],['mode','Search',[['grid','All combinations'],['sample','Budgeted sample'],['adaptive','Adaptive · bounded neighborhood']]]]){const n=select(choices);n.value=state[key];n.onchange=()=>{state[key]=n.value;workbenchChanged(state);};rules.append(label(title,n));}
  for(const [key,title,min,max] of [['budget','Maximum runs',1,500],['ceiling','Max drawdown (%)',0,100],['minTrades','Minimum reported trades',0,1000000],['seed','Sample seed',0,4294967295],['timeout','Timeout per trial (minutes)',1,120]]){const n=input(state[key],'number');n.min=min;n.max=max;n.step='1';n.oninput=()=>{state[key]=+n.value;workbenchChanged(state);};rules.append(label(title,n));}body.append(disclosure('Decision rules & advanced',rules));
  const footer=el('div',undefined,'source-dialog-footer'),preview=el('div',undefined,'experiment-preview'),status=el('p','','notice'),actions=el('div',undefined,'source-dialog-actions'),run=button('Run test',()=>{},'primary');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;
  const open=button('Open RZone',()=>void openRunSource(),'quiet');open.hidden=true;
  const showStatus=(message,failed=false)=>{
   if(status.nextElementSibling?.matches('.vault-recovery'))status.nextElementSibling.remove();
   status.textContent=message;status.className=failed?'notice error':'notice';status.hidden=!message;
   if(failed)status.after(recoveryCard('resume',message));
  };
  async function openRunSource(){
   open.disabled=true;
   try{await command('open-source');}
   catch(error){showStatus(error.message,true);}
   finally{open.disabled=false;}
  }
  run.type='submit';actions.append(button('Edit settings',()=>closeDialog(),'quiet'),open,run);footer.append(preview,status,actions);form.append(footer);
  function update(){if(!dialog.isConnected)return;try{const e=E.create(setupPlan(state)),capability=store.demo?null:S.executionCapability?.(state.template);preview.replaceChildren(el('strong',e.trials.length+' planned '+(e.trials.length===1?'test':'tests')),el('span',capability&&!capability.available?capability.reason:store.demo?'Fictional sample results. RZone will not run.':localSetup?'RZone opens when you run. Vault verifies the settings before submitting each test.':'Apply settings in RZone, run each test, and save completed reports.'));run.textContent=store.demo?'Generate '+e.trials.length+' sample '+(e.trials.length===1?'result':'results'):'Run '+e.trials.length+' '+(e.trials.length===1?'test':'tests');run.disabled=!!capability&&!capability.available;}catch(error){preview.replaceChildren(el('span',error.message));run.disabled=true;}}
  state.countUpdates.push(update);
  form.onsubmit=async event=>{
   event.preventDefault();
   if(state.submitting||!form.reportValidity()||!setupSourceValid()||wizard!==state)return;
   state.submitting=true;run.disabled=true;open.hidden=true;
   showStatus(store.demo?'Preparing sample results…':'Connecting to RZone…');
   let created,checkingSource=false;
   try{
    const capability=store.demo?null:S.executionCapability?.(state.template);if(capability&&!capability.available)throw Error(capability.reason);
    const p=setupPlan(state),planned=E.create(p);if(!store.demo)await window.VaultAccountUI?.start(planned.trials.length);
    if(wizard!==state)return;
    setupDrafts.delete(store);
    if(store.demo){created=E.create({...p,id:crypto.randomUUID()});await store.putExperiment(created);await load();if(alive()&&wizard===state){wizard=null;detail(created.id);void simulate(created.id);}}
    else{
     created=(await command('create',{plan:p,reuse:!!state.reuseRun,draftId:state.draftId})).experiment;
     state.draftId=created.id;
     checkingSource=true;
     const started=await command('start',{id:created.id,tabId:localSetup&&!state.sourceId?undefined:Number(state.sourceId),autoSelect:localSetup});
     sourceChoices.set(created.id,String(started.tabId??state.sourceId));
     checkingSource=false;
     showStatus('Trial queued. Opening progress…');
     await load();if(alive()&&wizard===state){wizard=null;detail(created.id);}
    }
   }catch(error){
    if(alive()&&wizard===state){showStatus(error.message,true);open.hidden=!checkingSource;}
   }finally{state.submitting=false;if(wizard===state&&run.isConnected)update();}
  };update();if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 }

 function builder(initial=baselineRun){
  if(extension||store.demo){
   if(initial)return newTest(initial);
   keepSetup();clearCalendars();selected=null;wizard=null;panel.classList.remove('is-setup','has-workbench');content.replaceChildren(heading('Use a saved run',true),journey('setup'));
   const shell=el('div',undefined,'experiment-builder'),usable=runs.filter(r=>{try{S.savedRunContext(r);return (r.demo===true)===(store.demo===true);}catch{return false;}});content.append(shell);
   if(!usable.length){shell.append(el('p','No saved run has a complete supported setup yet.'),button('New test',()=>action(()=>newTest()),'primary'));return;}
   shell.classList.add('saved-run-picker');
   const options=usable.map(run=>{
    const c=I.inspect(run).controls,period=c.From&&c.To?dateRangeText(c.From+'/'+c.To):'';
    const trial=experiments.find(e=>e.id===run.experiment?.id)?.trials.find(t=>t.id===run.experiment?.trialId);
    return [run.id,[run.name||run.id,trial?'Trial '+trial.ordinal:'',c['Momentum chart'],c.Universe,period,new Date(run.savedAt).toLocaleDateString('en-IN')].filter(Boolean).join(' · ')];
   });
   const query=input('','search'),picker=select(options),use=button('Use these settings',()=>action(()=>newTest(usable.find(r=>r.id===picker.value))),'primary');
   const status=el('p',undefined,'muted');status.setAttribute('role','status');
   query.oninput=()=>{
    const prior=picker.value,term=query.value.trim().toLocaleLowerCase(),matches=options.filter(([,description])=>description.toLocaleLowerCase().includes(term));
    picker.replaceChildren(...select(matches).children);if(matches.some(([id])=>id===prior))picker.value=prior;
    picker.disabled=use.disabled=!matches.length;
    status.textContent=matches.length===1?'1 saved run matches':matches.length?matches.length+' saved runs match':'No saved runs match your search.';
   };
   shell.append(label('Find a saved run',query),label('Saved run',picker),status,use);return;
  }
  keepSetup();clearCalendars();motion?.enter(content,'builder');

  selected=null;wizard=null;environment.hidden=extension;panel.classList.remove('is-setup','has-workbench');content.replaceChildren(heading('Test variations from a saved run',true),journey('setup'));const form=el('form',undefined,'experiment-builder');content.append(form);

  const usable=runs.filter(r=>{try{E.baseline(r);return (r.demo===true)===(store.demo===true);}catch{return false;}});

  if(!usable.length){form.append(el('p','Save a run with both submissions and a supported setting layout to use it as a baseline.'));return;}

  const baseline=select(usable.map(r=>[r.id,r.name||r.id]));if(initial&&usable.some(r=>r.id===initial.id))baseline.value=initial.id;

  const name=input(store.demo?'Sample momentum study':'Momentum study'),mode=select([['grid','All combinations'],['sample','Budgeted sample'],['adaptive','Adaptive · bounded neighborhood']]);

  const fieldsBox=el('div',undefined,'experiment-fields'),scope=el('p',undefined,'muted'),dimensions=[];

  const objective=select([['calmar','Calmar · higher is better'],['returns','Return · higher is better'],['drawdown','Drawdown · lower is better']]);

  const budget=input(30,'number'),ceiling=input(25,'number'),minTrades=input(store.demo?10:30,'number'),seed=input(42,'number'),timeout=input(20,'number');

  for(const [n,min,max] of [[budget,1,500],[ceiling,0,100],[minTrades,0,1000000],[seed,0,4294967295],[timeout,1,120]]){n.min=min;n.max=max;}

  const top=el('div',undefined,'experiment-form-grid');top.append(label('Experiment name',name),label('Baseline run',baseline));form.append(top,scope,el('h3','Settings to explore'),fieldsBox);

  let b;

  function addDimension(key){const available=E.catalog(b);const line=el('div',undefined,'experiment-dimension');const field=select(available.map(f=>[f.key,f.label]));if(key)field.value=key;else{const next=available.find(f=>!dimensions.some(d=>d.field.value===f.key));if(next)field.value=next.key;}

   const entry=input('');entry.placeholder='126, 180, 252';const update=()=>{const f=available.find(f=>f.key===field.value);entry.value=f.type==='boolean'?'Off, On':String(f.value);updatePreview();};

   const d={line,field,entry};dimensions.push(d);line.append(label('Setting',field),label('Values',entry),button('Remove',()=>{dimensions.splice(dimensions.indexOf(d),1);line.remove();updatePreview();},'quiet'));fieldsBox.append(line);field.onchange=update;entry.oninput=updatePreview;update();

  }

  form.append(button('Add setting',()=>{if(dimensions.length<6)addDimension();else notice.textContent='Use at most six settings in one experiment.';},'quiet'));

  const syntax=el('p','Separate values with commas, or use start:end:step (for example 100:200:25).','mini');form.append(syntax);

  const rules=el('div',undefined,'experiment-form-grid');rules.append(label('Search',mode),label('Maximum runs',budget),label('Rank by',objective),label('Max drawdown (%)',ceiling),label('Minimum reported trades',minTrades));form.append(el('h3','Decision rules'),rules);

  const advanced=el('div',undefined,'experiment-form-grid');advanced.append(label('Sample seed',seed),label('Timeout per trial (minutes)',timeout));form.append(disclosure('Advanced',advanced));

  const preview=el('div',undefined,'experiment-preview'),save=button('Save plan',()=>{},'primary');save.type='submit';form.append(preview,save);

  function plan(){return {id:'preview',name:name.value,baseline:b,dimensions:dimensions.map(d=>({key:d.field.value,values:d.entry.value})),mode:mode.value,budget:+budget.value,objective:objective.value,ceiling:+ceiling.value,minTrades:+minTrades.value,seed:+seed.value,timeoutMinutes:+timeout.value};}

  function updatePreview(){if(!b)return;try{const e=E.create(plan());preview.replaceChildren(el('strong',e.trials.length+' planned '+(e.trials.length===1?'run':'runs')),el('span',e.combinationCount+(e.combinationCount===1?' combination':' combinations')+' · '+e.mode+' · '+(store.demo?'sample data only':extension?'local RZone execution':'plan only · run from installed Vault')));save.disabled=false;}catch(error){preview.replaceChildren(el('span',error.message));save.disabled=true;}}

  function setBaseline(){b=E.baseline(usable.find(r=>r.id===baseline.value));dimensions.length=0;fieldsBox.replaceChildren();scope.textContent=E.fields(b,'momentum')[0].value+' · '+E.fields(b,'momentum')[1].value+' · '+E.fields(b,'execution')[1].value+' — '+E.fields(b,'execution')[2].value+' · Dates, universe, capital, allocation and other controls locked.';addDimension('momentum.period.1');}

  baseline.onchange=setBaseline;for(const n of [name,mode,budget,objective,ceiling,minTrades,seed,timeout])n.addEventListener('input',updatePreview);

  form.onsubmit=event=>{event.preventDefault();void action(async()=>{const p=plan();let e;if(extension)e=(await command('create',{plan:p})).experiment;else{e=E.create({...p,id:crypto.randomUUID()});await store.putExperiment(e);}await load();detail(e.id);});};setBaseline();

 }

 async function simulate(id){

  if(!store.demo||simulation)return;simulation=true;

  try{let e=experiments.find(e=>e.id===id);e.status='running';await store.putExperiment(e);detail(id);

   while(alive()){

    e=(await store.allExperiments()).find(e=>e.id===id);if(e.status!=='running')break;

    const t=E.nextTrial(e,await store.all());if(!t){e.status='complete';await store.putExperiment(e);break;}

    for(const state of ['applying','strategy-submitting','strategy-complete','portfolio-submitting','capturing'])E.transition(e,t,state);

    await store.putExperiment(e);await new Promise(resolve=>setTimeout(resolve,450));
    if(!(await store.allExperiments()).some(x=>x.id===id))break;
    if(!alive()){t.status='queued';e.status='paused';E.journal(e,'Simulation paused on navigation');await store.putExperiment(e);break;}
    const run=root.VaultDemo.createTrial(e,t);await store.put(run);E.transition(e,t,'saved');

    const latest=(await store.allExperiments()).find(x=>x.id===id);e.status=latest.status==='pausing'?'paused':e.trials.some(t=>t.status==='queued')?'running':'complete';await store.putExperiment(e);await load();if(selected===id)detail(id);

   }

  }finally{simulation=false;await load();if(alive()&&selected===id)detail(id);}

 }

 function showExecutionEvidence(e,t,run){
   const receipt=run?.experiment?.evidence;let verified=false,reason='Source timing was not recorded for this result.';
   if(run&&typeof E.verifyEvidence==='function'){try{if(run.experiment?.id!==e.id||run.experiment?.trialId!==t.id||run.experiment?.phase!==t.phase)throw Error('Result does not belong to this experiment trial.');E.verifyEvidence(e,t,run);verified=true;}catch(error){reason=error.message;}}
   const dialog=el('dialog',undefined,'study-evidence-dialog'),title='Trial '+t.ordinal+' execution evidence';
   dialog.setAttribute('aria-label',title);
   const head=el('div',undefined,'study-evidence-heading'),section=el('div',undefined,'study-evidence-body');
   head.append(el('h3',title),button('Close',()=>{if(typeof dialog.close==='function')dialog.close();else dialog.remove();},'quiet'));dialog.append(head,section);content.append(dialog);
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   section.append(el('p',stateName(t.status),'muted'));
   if(verified&&receipt){
    const duration=elapsed(receipt.strategySubmittedAt,receipt.capturedAt);section.append(el('p',(receipt.kind==='manual-link'?'Manual report linked by matching settings and submission time':'RZone source lifecycle recorded')+(duration?' · '+duration+' from submission to capture':''),'mini'));
    const cells=el('dl',undefined,'map-settings');
    for(const [title,key] of [['Strategy submitted','strategySubmittedAt'],['Running observed','strategyStartedAt'],['Strategy completed','strategyCompletedAt'],['Portfolio submitted','portfolioSubmittedAt'],['New report observed','reportOpenedAt'],['Report captured','capturedAt']]){
     const cell=el('div'),time=el('time');time.dateTime=receipt[key];time.textContent=new Date(receipt[key]).toLocaleString();cell.append(el('dt',title),el('dd'));cell.lastChild.append(time);cells.append(cell);
    }
    section.append(cells);
    const technical=el('div');technical.append(el('p','Strategy submission ID '+receipt.strategySubmissionId,'mini evidence-reference'),el('p','Portfolio submission ID '+receipt.portfolioSubmissionId,'mini evidence-reference'));
    if(t.captureTiming){
     const phases=[['Quick Stats','Quick Stats'],['Statistics','Statistics'],['Charts','Charts'],['Trade Details','Trade Details'],['Read charts and trade pages','details'],['Waiting to save','checkpoint'],['Write report','write'],['Close RZone dialogs','close'],['Verify saved report','confirm']];
     const timings=el('dl',undefined,'map-settings');
     for(const [title,key] of phases){const ms=t.captureTiming[key];if(!Number.isSafeInteger(ms)||ms<0)continue;const cell=el('div');cell.append(el('dt',title),el('dd',ms<100?(ms+' ms'):((ms/1000).toFixed(1)+' s')));timings.append(cell);}
     if(timings.childElementCount)section.append(timings);
     const background=[['ack','Capture acknowledgement'],['queue','Worker queue'],['prepare','Load and check study'],['journal','Write capture checkpoint']];
     const parts=background.filter(([key])=>Number.isSafeInteger(t.captureTiming[key])&&t.captureTiming[key]>=0).map(([key,title])=>title+' '+(t.captureTiming[key]/1000).toFixed(2)+' s');
     if(parts.length)technical.append(el('p',parts.join(' · '),'mini'));
    }
    section.append(disclosure('Submission IDs and background timing',technical));
   }else if(run)section.append(el('p',reason,'mini'));
   if(t.error)section.append(el('p',t.error,'mini'));
   const events=el('ol',undefined,'experiment-timeline');
   for(const event of t.events){const row=el('li'),time=el('time');if(Number.isFinite(Date.parse(event.at))){time.dateTime=event.at;time.textContent=new Date(event.at).toLocaleTimeString();}else time.textContent='Time unavailable';row.append(el('span',stateName(event.status)),time);events.append(row);}
   if(t.events.length){const timeline=el('div');timeline.append(events);section.append(disclosure('Trial timeline',timeline));}
   if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 }

 function trialControl(e,t){
  const stopping=t.status==='strategy-submitting'&&t.execution?.deferRequested;
  const kind=t.status==='deferred'?'enqueue':t.status==='queued'?'defer':t.status==='strategy-submitting'?'stop-for-later':null;
  if(!kind||!['draft','paused','running','pausing'].includes(e.status))return null;
  const title=(stopping?'Waiting for RZone to stop':kind==='defer'?'Do later':kind==='enqueue'?'Add to end of queue':'Skip for now')+' · Trial '+t.ordinal;
  const control=button('',async()=>{
   if(kind==='stop-for-later'){
    const dialog=el('dialog',undefined,'study-delete-dialog'),actions=el('div',undefined,'study-delete-actions');
    const heading='Skip Trial '+t.ordinal+' for now?';
    dialog.setAttribute('aria-label',heading);
    actions.append(button('Keep running',()=>dialog.close(),'secondary'),button('Stop and defer',()=>{dialog.close();void change();},'primary'));
    dialog.append(el('h3',heading),el('p','Stopping in RZone loses partial progress. You can run this trial from the beginning later. Vault will wait for RZone to stop before moving on.'),actions);
    dialog.onclose=()=>dialog.remove();panel.append(dialog);dialog.showModal();return;
   }
   await change();
  },'trial-control '+kind);
  async function change(){
   control.disabled=true;
   await action(async()=>{
    await command(kind,{id:e.id,trialId:t.id,claimedAt:t.execution?.claimedAt});
    await load();if(selected===e.id){detail(e.id);content.querySelector('[data-trial-control="'+t.ordinal+'"]')?.focus({preventScroll:true});}
   });
   if(control.isConnected)control.disabled=false;
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',stopping?'M5 5h14v14H5z':kind==='defer'?'M6 5h4v14H6zM14 5h4v14h-4z':kind==='enqueue'?'M7 4v16l13-8z':'M5 4v16l12-8zM18 4h2v16h-2z');
  svg.append(path);control.append(svg);control.disabled=!!stopping;
  control.title=title;control.setAttribute('aria-label',title);control.dataset.trialControl=t.ordinal;
  return control;
 }
 function trialResults(e,decisions,group,sample){
  const results=new Map([...decisions.items,...['validation','holdout'].flatMap(phase=>e.trials.some(t=>t.phase===phase&&t.status==='saved')?E.decisions(e,runs,phase).items:[])].map(item=>[item.trial.id,item]));
  const eligible=group?.eligible||(!decisions.grouped?decisions.eligible:[]);
  const ranks=new Map(eligible.map(item=>[item.trial.id,eligible.findIndex(peer=>Math.abs(peer.value-item.value)<1e-9)+1]));
  const shown=group?e.trials.filter(t=>results.get(t.id)?.groupKey===group.key&&t.phase==='discovery'):e.trials;
  const ordered=group?[...shown].sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity)||a.ordinal-b.ordinal):shown;
  const wrap=el('div',undefined,'table-wrap study-results-table'),resultTable=el('table'),head=el('thead'),header=el('tr'),body=el('tbody'),runsById=new Map(runs.map(run=>[run.id,run]));
  wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Trial results table');
  resultTable.setAttribute('aria-label','Experiment trials');
  const sortable=[],entries=[];
  const dimensions=[...e.dimensions].sort((a,b)=>Number(b.key==='momentum.group')-Number(a.key==='momentum.group'));
  const valueHeading=dimensions.length===1?trialNames[dimensions[0].key]||dimensions[0].label:'Test values';
  for(const name of ['Trial','Stage',valueHeading,'Status',metricName(e.objective),'Actions']){
   const column=el('th',name);column.scope='col';header.append(column);
   if(name==='Trial'||name===metricName(e.objective)){
    column.setAttribute('aria-sort','none');sortable.push(column);
    column.replaceChildren(button(name,()=>{
     const direction=column.getAttribute('aria-sort')==='ascending'?'descending':'ascending';
     for(const heading of sortable)heading.setAttribute('aria-sort',heading===column?direction:'none');
     const value=name==='Trial'?entry=>entry.ordinal:entry=>entry.value;
     body.append(...[...entries].sort((a,b)=>P.compareValues(value(a),value(b),direction)).map(entry=>entry.row));
    },'table-sort'));
   }
  }
  head.append(header);resultTable.append(head,body);wrap.append(resultTable);
  for(const trial of ordered){
   const result=results.get(trial.id),run=trial.status==='saved'&&runsById.get(trial.runId),row=el('tr'),trialLabel='Trial '+trial.ordinal;
   const number=el('th',trialLabel);number.scope='row';
   if(extension&&!sample){
    const control=trialControl(e,trial);
    if(control)number.prepend(control);
    else if(trial.status==='saved'){const mark=el('span','✓','trial-saved-mark');mark.setAttribute('aria-hidden','true');number.prepend(mark);}
    if(trial.status==='strategy-submitting'||trial.status==='deferred')row.dataset.playback=trial.status;
   }
   if(ranks.has(trial.id)&&(!group||eligible.length>1))number.append(el('small','Rank '+ranks.get(trial.id),'cell-detail'));
   const stage=el('td',trial.phase),settings=el('td'),status=el('td',sample&&trial.status==='saved'?'Sample generated':stateName(trial.status));
   if(trial.status==='strategy-submitting'&&trial.execution?.deferRequested)status.textContent='Stopping in RZone…';
   if(trial.status==='queued'&&trial.queueTail)status.textContent='Added back';
   if(trial.period)stage.append(el('small',trial.period.from+' — '+trial.period.to,'cell-detail'));
   settings.append(trialValues(e,trial,dimensions));
   if(result?.reasons.length)status.append(el('small',result.reasons.join(' · '),'cell-detail'));
   const actions=el('td'),links=el('div',undefined,'study-result-actions');
   function add(title,description,fn){const control=button(title,fn,'quiet');control.setAttribute('aria-label',description+' '+trialLabel);links.append(control);}
   if(run){
    motion?.savedRow(row,e,trial);
    add('Open report','Open report for',()=>onOpen(run));
    if(extension||store.demo)add('Use settings','Use settings from',()=>action(()=>newTest(run)));
   }
   if(!sample&&(trial.events.length||trial.execution||run))add('Evidence','Execution evidence for',()=>showExecutionEvidence(e,trial,run));
   actions.append(links);
   row.append(number,stage,settings,status,el('td',Number.isFinite(result?.value)?fmt(result.value,e.objective!=='calmar'):'—','numeric'),actions);
   entries.push({row,ordinal:trial.ordinal,value:result?.value??null});body.append(row);
  }
  return wrap;
 }

 function detail(id){
  clearCalendars();motion?.enter(content,'study:'+id);

  keepSetup();selected=id;wizard=null;environment.hidden=extension;panel.classList.remove('is-setup','has-workbench');const e=experiments.find(e=>e.id===id);if(!e){list();return;}const saved=e.trials.filter(t=>t.status==='saved').length,allDecisions=E.decisions(e,runs),groups=allDecisions.groups||[],group=allDecisions.grouped?groups.find(g=>g.key===decisionGroups.get(id)):null,d=allDecisions.grouped?(group||{...allDecisions,eligible:[]}):allDecisions,hero=el('section',undefined,'experiment-hero');

  renderedDetail=stamp(e);const sample=store.demo||e.demo===true,active=e.trials.find(t=>E.active.includes(t.status));
  const allSkipped=e.trials.length>0&&e.trials.every(t=>t.status==='skipped');
  hero.dataset.live=String(['running','pausing'].includes(e.status));
  const heldOnly=['paused','draft'].includes(e.status)&&e.trials.some(t=>t.status==='deferred')&&!e.trials.some(t=>t.status==='queued');
  const headline=heldOnly?'Choose a trial to add back':allSkipped?'No results saved':sample?(e.status==='complete'?'Sample results ready':e.status==='running'?'Generating sample results':e.status==='pausing'?'Finishing current sample':e.status==='paused'?'Sample generation paused':'Preview the experiment workflow'):active?'Trial '+active.ordinal+' of '+e.trials.length+' · '+stateName(active.status):e.status==='running'?'Starting next trial':e.status==='needs-review'?'Review interrupted trial':allDecisions.headline;
  const complete=e.status==='complete'&&e.trials.every(t=>['saved','skipped'].includes(t.status));
  content.replaceChildren(heading(e.name,true),journey(complete||allSkipped?'review':'run'));hero.classList.toggle('is-sample',sample);hero.append(el('p',(sample?'SAMPLE DATA · ':'')+(allSkipped?'ALL TRIALS SKIPPED':stateName(e.status).toUpperCase()),'eyebrow'),el('h3',headline));
  const held=e.trials.filter(t=>t.status==='deferred').length;
  if(held)hero.append(el('p',held+' for later · Press play to add a trial to the end of the queue.'+(e.status==='paused'?' Then select Resume tests.':''),'mini'));
  if(allSkipped)hero.append(el('p','Every trial in this study was skipped.','muted'));
  if(sample)hero.append(el('p','Illustrative returns generated here in seconds. No RZone backtests were submitted.','experiment-sample-note'));

  hero.append(el('p',metricName(e.objective)+' · drawdown ≤ '+e.ceiling+'% · trades ≥ '+e.minTrades,'mini'));
  if(motion){const copy=el('div',undefined,'experiment-hero-copy');copy.append(...hero.childNodes);hero.append(copy,motion.progress(e,sample));hero.classList.add('has-progress');}
  else{const progress=el('progress');progress.max=e.trials.length;progress.value=saved;progress.setAttribute('aria-label',sample?'Generated sample results':'Saved experiment trials');hero.append(progress,el('p',saved+' / '+e.trials.length+(sample?' sample results':' saved'),'mini'));}content.append(hero);

  const actions=el('div',undefined,'experiment-actions');
  const lastEvent=e.events.at(-1)?.action;
  const cleanup=e.status==='paused'&&e.trials.find(t=>t.status==='saved'&&(t.id===e.sourceCleanup?.trialId||
   lastEvent==='Recovered saved result for trial '+t.ordinal&&e.events.some(event=>event.action==='Trial '+t.ordinal+': Source dialog did not close.')));
  if(cleanup)content.append(recoveryCard('saved'));

  if(['draft','paused'].includes(e.status)&&e.trials.some(t=>t.status==='queued')){

   if(store.demo)actions.append(button(simulation?'Generating samples…':'Generate sample results',()=>action(()=>simulate(id)),'primary'));

   else if(sample)actions.append(el('p','Imported sample experiment. Open the demo to explore its workflow.','muted'));

   else if(extension){
    if(localSetup&&E.editableDraft(e))actions.append(button('Edit setup',()=>action(()=>newTest(null,false,e)),'secondary'));
    if(e.sourceCleanup&&!sourceChoices.has(id)&&tabs.some(t=>t.id===e.sourceCleanup.tabId))sourceChoices.set(id,String(e.sourceCleanup.tabId));
    actions.append(...sourceControls(id,e.status,cleanup));
   }

   else actions.append(el('p','Run this plan from the installed extension. This browser viewer stores plans separately.','muted'));

  }

  if(['running','pausing'].includes(e.status)&&(store.demo||extension&&!sample))actions.append(button(e.status==='pausing'?'Stopping after current…':sample?'Stop sample generation':'Stop after current',()=>action(async()=>{if(store.demo){const latest=(await store.allExperiments()).find(x=>x.id===id);latest.status='pausing';await store.putExperiment(latest);}else await command('pause',{id});await load();detail(id);}),'secondary'));

  if(allSkipped)actions.prepend(button('Back to My studies',list,'primary'));
  else if(complete)actions.prepend(button('View results',()=>{const section=content.querySelector('.experiment-evidence');section?.focus({preventScroll:true});section?.scrollIntoView?.({block:'start'});},'primary'));
  if(root.VaultResearchSession)actions.append(button('Research tools',()=>action(()=>root.VaultResearchSession.tools(e.id)),'secondary'));
  actions.append(button('Export study',()=>download('experiment-'+id+'.json',JSON.stringify({format:'definedge-backtest-vault',version:2,exportedAt:new Date().toISOString(),experiments:[e],runs:runs.filter(r=>r.id===e.baseline.id||e.trials.some(t=>t.runId===r.id))},null,2)),'quiet'),deleteControl(e));content.append(actions);

  const uncertainty=e.trials.filter(t=>t.status==='uncertain');
  for(const t of uncertainty){
   const n=el('div',undefined,'experiment-review'),error=el('p','','notice error');
   n.append(el('strong','Trial '+t.ordinal+' needs review'),el('p',t.error));
   if(extension&&!sample){
    error.setAttribute('role','alert');
    const beforeSubmission=E.canRetryUnsubmitted(t);
    const matches=beforeSubmission||runs.some(r=>r.id===t.runId)?[]:runs.filter(r=>{try{return !!E.manualMatch(e,t,r);}catch{return false;}});
    const manual=matches.length===1?matches[0]:null;
    const recoverLabel=beforeSubmission?'Return trial to queue':manual?'Link saved report':'Recover this trial';
    const recover=button(recoverLabel,async()=>{
     recover.disabled=skip.disabled=true;recover.textContent=beforeSubmission?'Checking trial progress…':'Checking original result…';error.textContent='';
     try{await command('recover',{id,trialId:t.id,...(manual?{manualRunId:manual.id,savedAt:manual.savedAt,strategyId:manual.parameters.strategy.id,portfolioId:manual.parameters.id}:{})});await load();detail(id);}
     catch(failure){error.textContent=failure.message;}
     finally{recover.disabled=skip.disabled=false;recover.textContent=recoverLabel;}
    },'primary');
    const skip=button('Skip this trial',()=>action(async()=>{await command('skip',{id,trialId:t.id});await load();detail(id);}), 'quiet');
    const invalidExit=beforeSubmission&&localSetup&&e.baseline.origin==='vault-setup'&&S.marketTrendExitIssue({...e.baseline.setup.config,...t.patch});
    if(invalidExit)n.append(el('p',invalidExit,'muted'),button('Copy and fix setup',()=>action(()=>newTest(null,false,e,true)),'primary'));
    else if(manual)n.append(el('p','Found a manual save with matching settings and submission time · '+manual.trades.rows.length.toLocaleString()+' trades · '+manual.charts.length+' charts · '+new Date(manual.savedAt).toLocaleString()+'. Link it without running this trial again. The study will stay paused until you resume.'),recover);
    else if(matches.length>1)n.append(el('p','Multiple saved reports match. Review their submission times before continuing. No report was linked.'));
    else n.append(recoveryCard(beforeSubmission?'setup':'submitted',t.error),recover);
    n.append(skip,error);
   }
   content.append(n);
  }
  const evidence=el('section',undefined,'experiment-evidence');evidence.tabIndex=-1;evidence.append(el('h3',sample?'Sample ranking':'Results'));
  if(e.trials.some(t=>t.phase!=='discovery'))evidence.append(el('p','The candidate is frozen. Review validation and holdout separately from the discovery ranking.','muted'));
  else if(!allDecisions.grouped||group)evidence.append(el('p',d.next,'muted'));
  if(allDecisions.grouped){
   evidence.append(el('p','Ranked within matching universes, timeframes, dates and portfolio settings.','experiment-condition-summary'));
   if(groups.length){
    const groupLabel=(g,i)=>{const c=g.controls||{},count={type:'number',integer:true};return 'Group '+(i+1)+' · '+[c.Universe,c.Timeframe].filter(Boolean).join(' · ')+' · '+c.From+' — '+c.To+' · '+settingDisplay({type:'number'},c['Initial capital'])+' · '+c.Allocation+' · '+settingDisplay(count,c['Maximum open trades'])+' open · daily '+(c['Daily stock limit']==='Off'?'Off':settingDisplay(count,c['Daily stock limit']));};
    const picker=select([['','All trials'],...groups.map((g,i)=>[g.key,groupLabel(g,i)])]),row=el('div',undefined,'experiment-condition-picker');
    picker.setAttribute('aria-label','Compare matching conditions');picker.value=group?.key||'';
    picker.onchange=()=>{decisionGroups.set(id,picker.value);detail(id);content.querySelector('[aria-label="Compare matching conditions"]')?.focus({preventScroll:true});};
    row.append(label('Compare within',picker));evidence.append(row);
   }
  }

  evidence.append(trialResults(e,allDecisions,group,sample));

  if(d.leader){const baseline=runs.find(r=>r.id===e.baseline.id),b=baseline?I.inspect(baseline):null,metrics=el('dl',undefined,'map-metrics'),comparison=el('div');const add=(label,value)=>{const cell=el('div');cell.append(el('dt',label),el('dd',value));metrics.append(cell);};

   if(e.baseline.origin!=='vault-setup')add('Return vs baseline',b?fmt(d.leader.item.metrics.returns-b.metrics.returns,false,true)+' pp':'Baseline report unavailable');add('Max drawdown',fmt(d.leader.item.metrics.drawdown,true));if(e.baseline.origin!=='vault-setup'||e.trials.filter(t=>t.phase==='discovery').length>1)add('Neighbor checks',d.neighbors.filter(x=>x.eligible).length+' / '+d.neighbors.length+' meet rules');comparison.append(metrics);

   if(d.neighbors.length){const vals=d.neighbors.filter(x=>x.eligible).map(x=>x.value);comparison.append(el('p',vals.length?'Nearby eligible '+metricName(e.objective)+': '+fmt(Math.min(...vals))+' to '+fmt(Math.max(...vals))+'. Descriptive sensitivity; no confidence score.':'Nearby results fail the rules. Review sensitivity before proceeding.','mini'));}

   const reference=(store.demo?root.VaultDemo.benchmarks():[]);void store.allBenchmarks().then(bs=>{if(!comparison.isConnected)return;const benchmark=I.benchmarkFor(d.leader.item,bs[0]||reference[0]);const node=el('div',undefined,'experiment-reference');node.append(el('strong','Index reference'),el('p',benchmark.available?benchmark.benchmark.name+' · '+fmt(benchmark.returns,true,true)+' buy & hold · '+benchmark.from+' — '+benchmark.to:benchmark.reason,'mini'));if(benchmark.available){node.append(el('p',benchmark.benchmark.kind+' · '+benchmark.benchmark.source,'mini'),el('p',benchmark.cautions.join(' '),'mini'));}comparison.append(node);}).catch(()=>{});
   evidence.append(disclosure('Comparison details',comparison));

  }

  content.append(evidence);

  const fixed=el('div');for(const s of P.settings(e.baseline)){const dl=el('dl',undefined,'map-settings');for(const g of s.groups)for(const r of g.rows){const n=el('div');n.append(el('dt',s.title+' · '+r.label),el('dd',P.settingText(r)));dl.append(n);}fixed.append(dl);}content.append(disclosure(e.baseline.origin==='vault-setup'?'Test settings':'Baseline & locked context',fixed));

  if(e.trials.every(t=>['saved','skipped'].includes(t.status))){const phase=e.trials.some(t=>t.phase==='validation')?'holdout':'validation';if(!e.trials.some(t=>t.phase===phase)){const sourcePhase=phase==='validation'?'discovery':'validation',sourceDecision=sourcePhase==='discovery'?d:E.decisions(e,runs,sourcePhase),available=sourceDecision.grouped?(sourceDecision.groups?.[0]?.eligible||[]):sourceDecision.eligible;const section=el('section',undefined,'experiment-validation');section.append(el('h3',phase==='validation'?'Test on another period':'Final holdout'));

   if(available.length){const candidate=select(available.map(x=>[x.trial.id,'Trial '+x.trial.ordinal])),from=input('','date'),to=input('','date'),grid=el('div',undefined,'experiment-form-grid');const nextDay=value=>I.date(value)?new Date(Date.parse(value+'T00:00:00Z')+86400000).toISOString().slice(0,10):'';from.min=nextDay(E.researchEnd?.(e,phase)||'');to.min=from.min;from.required=true;to.required=true;const dateControl=el('div',undefined,'validation-date-control'),backing=el('div');backing.hidden=true;backing.append(label('From',from),label('To',to));dateControl.append(backing);grid.append(label('Candidate',candidate),dateControl);attachCalendar(dateControl,from,to);section.append(grid,button('Prepare '+phase+' test',()=>action(async()=>{const period={from:from.value,to:to.value};if(store.demo||!extension){E.validation(e,candidate.value,period,phase);await store.putExperiment(e);}else await command('validate',{id,trialId:candidate.value,period,phase});await load();detail(id);}),'primary'),el('p','Keep the chosen settings fixed and test a later, unseen period. Review the plan before running.','mini'));}

   else section.append(el('p',allDecisions.grouped&&!group&&sourcePhase==='discovery'?'Select a group in Results to choose a candidate.':'No candidate meets the frozen rules. Review the evidence before planning another stage.'));content.append(section);}}


 }

 await load();if(!alive())return;if(startNew)await action(()=>newTest());else if(baselineRun){try{await builder(baselineRun);}catch(error){list();throw error;}}else if(studyId)detail(studyId);else list();syncTimeoutPrompt();

 async function refresh(){
  if(!alive()){dispose();return;}
  if(extension&&document.visibilityState==='hidden'||refreshing||deletionDialog||calendarOpen())return;
  refreshing=true;
  try{
   await load();
   if(!alive()||deletionDialog||calendarOpen())return;
   syncTimeoutPrompt();
   if(wizard&&!wizard.connecting)setupSourceValid();
   if(content.querySelector('[data-rzone]'))refreshSource();
   const focused=content.contains(document.activeElement),current=experiments.find(e=>e.id===selected);
   if(selected&&!wizard&&renderedDetail!==stamp(current)){
    // A focused results table or group picker must not freeze the live
    // trial count. Keep the focus guard for editable forms and dialogs.
    const live=content.querySelector('.experiment-hero')?.dataset.live==='true';
    if(focused&&(!live||!document.activeElement.closest('.study-results-table, .experiment-evidence, [aria-label="Compare matching conditions"]')))return;
    const summaries=()=>[...content.querySelectorAll('.trial-values summary')];
    const expanded=new Set(summaries().filter(n=>n.parentElement.open).map(n=>n.getAttribute('aria-label')));
    const label=focused&&document.activeElement.getAttribute('aria-label');
    detail(selected);
    for(const node of summaries())if(expanded.has(node.getAttribute('aria-label')))node.parentElement.open=true;
    if(label)[...content.querySelectorAll('[aria-label]')].find(n=>n.getAttribute('aria-label')===label)?.focus({preventScroll:true});
   }else if(!focused&&!selected&&!wizard&&renderedList!==listStamp())list();
  }catch(error){notice.textContent=error.message;}finally{refreshing=false;}
 }
 timer=setInterval(refresh,3000);
 if(extension)document.addEventListener('visibilitychange',refresh);

}

root.VaultExperimentsUI={render,dispose:()=>cleanup(),resetDraft:store=>setupDrafts.delete(store)};

})(window);
