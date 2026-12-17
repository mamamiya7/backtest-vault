/* Full DOM → submission → pagination → durable save → next-trial integration. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const E=require('../dist/experiments.js'),S=require('../dist/setup.js'),D=require('../dist/demo.js'),{createCoordinator}=require('../dist/experiment-coordinator.js');
const base=path.resolve(__dirname,'../dist'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fixtureTime=false;
async function withFixtureTime(work){
 // These discovery fixtures check source events and the real runner deadlines.
 // Use one deterministic clock for source callbacks and settling: synchronous
 // JSDOM capture cost must not consume a simulated RZone network deadline.
 const {mock}=require('node:test'),{setImmediate:turn}=require('node:timers');
 mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:Date.now()});fixtureTime=true;
 let settled=false,value,error;
 Promise.resolve().then(work).then(result=>{value=result;settled=true;},failure=>{error=failure;settled=true;});
 try{for(let elapsed=0;!settled&&elapsed<1200000;elapsed+=25){await new Promise(turn);mock.timers.tick(25);}assert.ok(settled,'The fixture must settle within its simulated time budget.');if(error)throw error;return value;}
 finally{fixtureTime=false;mock.timers.reset();}
}
function installFixtureTime(w){if(fixtureTime){w.Date=Date;w.setTimeout=setTimeout;w.clearTimeout=clearTimeout;w.setInterval=setInterval;w.clearInterval=clearInterval;}}
const requestedCatalogue=process.argv.find(argument=>argument.startsWith('--catalogue-case='))?.slice('--catalogue-case='.length);
const requestedChart=process.argv.find(argument=>argument.startsWith('--chart-case='))?.slice('--chart-case='.length);
const requestedFilter=process.argv.find(argument=>argument.startsWith('--filter-case='))?.slice('--filter-case='.length);
const fromCase=Number(process.argv.find(argument=>argument.startsWith('--from-case='))?.slice('--from-case='.length)||1);
const toCaseArgument=process.argv.find(argument=>argument.startsWith('--to-case='))?.slice('--to-case='.length),toCase=toCaseArgument===undefined?Infinity:Number(toCaseArgument);
if(!Number.isInteger(fromCase)||fromCase<1)throw Error('Runner starting case must be a positive integer.');
if(toCase!==Infinity&&(!Number.isInteger(toCase)||toCase<fromCase))throw Error('Runner ending case must be an integer at least equal to the starting case.');
const exitCases=['exit-search-complete','exit-search-original-public','exit-search-execute','exit-search-no-menu','exit-search-ambiguous','exit-search-unfinished','exit-search-saved-baseline','exit-search-delayed-gate','exit-search-deadline'];
const searchCases=['search-complete','search-original-public','search-execute','search-no-menu','search-ambiguous','search-unfinished','search-cross-row',...exitCases];
if(requestedCatalogue&&!['complete','delayed','empty','radar-empty','rejected','radar-rejected','execute',...searchCases].includes(requestedCatalogue))throw Error('Unknown runner catalogue case: '+requestedCatalogue);
const reordered=x=>Array.isArray(x)?x.map(reordered):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,reordered(x[k])])):x;
async function scenario(options={}){
 const {missingStart=false,extendTimeout=false,declineTimeout=false,manualChangeWhileWaiting=false,recoveryMode=''}=options;
 let groupRestored=false;
 const timedTrial=extendTimeout||declineTimeout||manualChangeWhileWaiting;
 const {changeLocked=false,overlap=false,staleCompletion=false,rejected=false,reuseReport=false,noRunning=false,preexistingReport=false,vaultSetup=false,missingGroup=false,changedGroupIdentity=false,changedOptions=false,driftDuringRun=false,refreshParents=false,noOptionRefresh=false,emptyOptions=false,variableSet='',bridge=false,closeAfterWake=false,closeStuckAfterWake=false,closeSlowAnimation=false,closeBlockedByChild=false,groupCatalogue='',ruleCatalogue=''}=options;
 const dom=new JSDOM('<body><h1 class="header-text">Momentum Trading BackTesting<div class="tooltip">i</div></h1><div class="account-right"></div></body>',{runScripts:'outside-only',url:'https://zone.definedgesecurities.com/index.html#research'}),w=dom.window,d=w.document;
 let sourceCloseClicks=0;
 const fixture=D.create()[0],sourceExecutionFields=E.clone(E.fields(fixture,'execution'));fixture.demo=false;w.structuredClone=structuredClone;
 Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
 w.Element.prototype.getClientRects=function(){return this.isConnected&&!this.closest('[hidden]')&&!this.closest('[style*="display: none"]')?[{width:100,height:20}]:[];};
 const nativeTimeout=w.setTimeout.bind(w),nativeInterval=w.setInterval.bind(w);w.setTimeout=(fn,ms)=>nativeTimeout(fn,Math.min(ms,20));w.setInterval=(fn,ms)=>nativeInterval(fn,Math.min(ms,30));
 let timeOffset=0,timeoutControls,firstDeadline;
 if(timedTrial){
  w.Date.now=()=>Date.now()+timeOffset;
  const attach=w.Element.prototype.attachShadow;
  w.Element.prototype.attachShadow=function(options){const shadow=attach.call(this,options);if(this.id==='definedge-backtest-vault')timeoutControls=shadow;return shadow;};
 }
 const main=d.querySelector('.account-right'),categoryLoads=[],searchMode=searchCases.includes(ruleCatalogue),exitMode=exitCases.includes(ruleCatalogue),crossRows=['search-cross-row','exit-search-execute'].includes(ruleCatalogue),ruleMenus=new Set(),ruleQueries=[],ruleSelections=[];let initialOptionsReady=false,initialSnapshot,duplicateDuringExecution=false;
 function form(container,fields){const table=d.createElement('table');for(const f of fields){const tr=d.createElement('tr'),td=d.createElement('td'),cell=d.createElement('td');td.textContent=f.label;let n;if(f.type==='select-one'){n=d.createElement('select');const choices=[f.value,...(/Allocation/.test(f.label)?['Fixed','Reinvestment']:/Rank Criteria/.test(f.label)?['Fictional alternate rank']:/Timeframe|Str \d/.test(f.label)&&f.value==='Daily'?['Weekly']:f.value==='Pre'?['My']:f.value.startsWith('Demo ')?[f.value.replace(/^Demo /,'Alternate ')]:[])];for(const value of new Set(choices)){const o=d.createElement('option');o.textContent=value;o.value='source:'+value;n.append(o);}n.value='source:'+f.value;}else {n=d.createElement('input');n.type=f.type;n.value=f.value;if(f.checked!==null)n.checked=f.checked;if(f.type==='radio')n.name=/52 Week/.test(f.label)?'reference':'volume';}n.disabled=f.disabled;cell.append(n);tr.append(td,cell);table.append(tr);}container.append(table);
  if(vaultSetup){const nodes=[...table.querySelectorAll('input,select')],stage=fields.length===52?'momentum':fields.length===12?'execution':'portfolio';const gates=stage==='momentum'?[[4,5,6,7,8,9,10],[11,12],[13,14],[15,16],[17,18],[26,27],[28,29],[30,31],[34,35,36],[37,38],[42,39,40,41],[46,43,44,45],[50,47,48,49]]:stage==='execution'?[[5,6,7],[8,9],[10,11]]:[[4,5]];for(const [gate,...children]of gates){const update=()=>{const change=()=>children.forEach(i=>nodes[i].disabled=!nodes[gate].checked);if(ruleCatalogue==='exit-search-delayed-gate'&&stage==='execution'&&gate===5&&nodes[gate].checked)nativeTimeout(change,900);else change();};nodes[gate].addEventListener('change',update);update();}
   if(crossRows&&stage==='momentum'){
    // The observed source nests STR3 under the STR2 TR, so STR2's category
    // contributes an ancestor label to all four STR3 fields in capture.js.
    const rows=nodes.slice(43,51).map(n=>n.closest('tr')),outer=d.createElement('tr'),outerLabel=d.createElement('td'),outerCell=d.createElement('td'),nested=d.createElement('table'),inner=d.createElement('tr'),innerLabel=d.createElement('td'),innerCell=d.createElement('td');
    outerLabel.textContent='Str 2 :';innerLabel.textContent='Str 3 :';outerCell.append(...nodes.slice(43,47));innerCell.append(...nodes.slice(47,51));inner.append(innerLabel,innerCell);nested.append(inner);outerCell.append(nested);outer.append(outerLabel,outerCell);rows[0].before(outer);for(const row of rows)row.remove();
   }
   for(const index of stage==='momentum'?[35,39,43,47]:stage==='execution'?[6]:[]){
    let target=nodes[index+1];const strategy=stage==='momentum'&&[35,39,43,47].includes(index),number=strategy?(index-35)/4:null,exitSearch=exitMode&&stage==='execution',label=exitSearch?'Exit strategy':number?'Strategy '+number:'Radar';
    const predefined=[...target.options].map(o=>({label:o.textContent,value:o.value}));
    // Live Radar offers Pre/My. The delayed variant additionally models extra
    // categories offered by a future source, with Popular explicitly disabled.
    for(const category of ruleCatalogue&&(number||exitSearch||['delayed','radar-empty'].includes(ruleCatalogue))?['Public','Popular']:[])if(![...nodes[index].options].some(o=>o.textContent===category)){const option=d.createElement('option');option.textContent=category;option.value='source:'+category;option.disabled=index===35&&category==='Popular';nodes[index].append(option);}
    const available=category=>{
     if(emptyOptions&&category==='My'||ruleCatalogue==='empty'&&strategy&&['My','Public'].includes(category)||ruleCatalogue==='radar-empty'&&index===35&&['My','Public'].includes(category))return [];
     if(ruleCatalogue&&(strategy||exitSearch))return ['first','second'].map(word=>({label:label+' '+category+' '+word,value:'rule:'+(exitSearch?'exit':number)+':'+category+':'+word}));
     if(category==='Pre')return groupCatalogue==='initial-options'&&initialOptionsReady&&stage==='momentum'&&index===39?[...predefined,{label:'Loaded initial rule',value:'initial:rule'}]:predefined;
     return [category+' trend rule',category+' alternate rule'].map(label=>({label,value:'custom:'+label}));
    };
    const populate=category=>{
     if(searchMode&&(number||exitSearch))for(const at of exitSearch?[index,index+1,5]:[index,index+1,index+2,index+3]){const cell=nodes[at].closest('tr').firstElementChild;cell.querySelector('.source-category')?.remove();const badge=d.createElement('span');badge.className='source-category';badge.textContent=' / '+category+'i';cell.append(badge);if(!cell.querySelector('svg')){const icon=d.createElementNS('http://www.w3.org/2000/svg','svg');icon.textContent='Excluded SVG caption';cell.append(icon);}}
     const search=searchMode&&(number||exitSearch)&&['My','Public'].includes(category),kind=search?'INPUT':'SELECT';
     if(target.tagName!==kind){const next=d.createElement(kind);next.disabled=target.disabled;target.parentElement.querySelector('input[type="hidden"]')?.remove();target.replaceWith(next);target=next;nodes[index+1]=target;
      if(search){target.type='text';target.placeholder='Search System Builder';const hidden=d.createElement('input');hidden.type='hidden';hidden.value='position:'+index;target.after(hidden);
       const searchTarget=target;target.addEventListener('keyup',event=>{
        const query=searchTarget.value,activeCategory=searchTarget.dataset.category;ruleQueries.push({index,category:activeCategory,query,keyCode:event.keyCode});
        if(!query||ruleCatalogue==='search-no-menu'||ruleCatalogue==='exit-search-no-menu'&&exitSearch)return;
        nativeTimeout(()=>{for(const menu of ruleMenus)menu.remove();const menu=d.createElement('div');menu.className='popupContent';ruleMenus.add(menu);d.body.append(menu);
         const choices=activeCategory==='My'?[]:[...available(activeCategory),{label:'Shared public rule',value:'duplicate:1'},{label:'Shared public rule',value:'duplicate:2'}].filter(o=>o.label.toLowerCase().includes(query.toLowerCase()));
         if(duplicateDuringExecution&&choices.length===1&&(!exitMode||exitSearch))choices.push({...choices[0],value:'new-duplicate'});
         const hiddenChoice=()=>{const list=d.createElement('ul');list.className='ind-list';list.hidden=true;const row=d.createElement('li');row.setAttribute('sbid','hidden-only');row.textContent=query;list.append(row);menu.append(list);};
         if(!choices.length){menu.innerHTML='<div class="gwt-HTML">No matching system builder found</div>';hiddenChoice();return;}
         const list=d.createElement('ul');list.className='ind-list';menu.append(list);for(const choice of choices){const li=d.createElement('li');li.setAttribute('sbid',choice.value);li.textContent=choice.label;li.onclick=()=>{searchTarget.value=choice.label;searchTarget.dataset.selectedRule=choice.value;ruleSelections.push({index,category:activeCategory,label:choice.label,id:choice.value});menu.remove();};list.append(li);}
         hiddenChoice();
        },180);
       });
      }
     }
     if(search){target.value='';target.dataset.selectedRule='';target.dataset.category=category;return;}
     target.replaceChildren();for(const choice of available(category)){const option=d.createElement('option');option.textContent=choice.label;option.value=choice.value;target.append(option);}
    };
    if(ruleCatalogue&&(strategy||exitSearch)){
     const category=number===1&&['search-original-public','search-unfinished'].includes(ruleCatalogue)||exitSearch&&['exit-search-original-public','exit-search-unfinished','exit-search-delayed-gate'].includes(ruleCatalogue)?'Public':number===1?'Popular':'Pre';nodes[index].value='source:'+category;populate(category);if(target.tagName==='SELECT')target.selectedIndex=target.options.length-1;else if(['search-unfinished','exit-search-unfinished'].includes(ruleCatalogue))target.value='Unfinished query';
     if(number)nodes[index+2].value=number===1?'source:Weekly':'source:Daily';const gate=exitSearch?5:number?index+3:34;nodes[gate].checked=number===1||exitSearch&&category==='Public'&&ruleCatalogue!=='exit-search-delayed-gate';nodes[gate].dispatchEvent(new w.Event('change',{bubbles:true}));
    }
    nodes[index].addEventListener('change',()=>{
     const category=nodes[index].selectedOptions[0]?.textContent;categoryLoads.push({stage,index,category,enabled:!nodes[index].disabled});
     if(noOptionRefresh||ruleCatalogue==='rejected'&&index===43&&category==='Public'||ruleCatalogue==='radar-rejected'&&index===35&&category==='My')return;
     nativeTimeout(()=>populate(category),ruleCatalogue==='delayed'&&strategy&&category==='Public'?1100:300);
    });
   }
   if(stage==='execution'){nodes[3].closest('tr').firstElementChild.addEventListener('click',()=>{for(const menu of ruleMenus)menu.remove();});if(exitMode)container.originalFields=JSON.stringify(w.VaultCapture.fields(container));}
  }
 }
 function button(p,label,fn){const n=d.createElement('button');n.textContent=label;n.onclick=fn;p.append(n);return n;}
 function popup(title){const p=d.createElement('div');p.className='popupContent';const h=d.createElement('div');h.className='custom-dialog-header';const caption=d.createElement('div');caption.className='caption';caption.textContent=title;const close=d.createElement('a');close.className='close-buton';close.onclick=()=>{
  if(title==='Momentum Trading BackTest')sourceCloseClicks++;
  if(p.originalFields)assert.equal(JSON.stringify(w.VaultCapture.fields(p)),p.originalFields,'Discovery/search must restore every execution field before closing its owned dialog.');
  if(title==='Momentum Trading BackTest'&&closeSlowAnimation){
   const shell=p.closest('.custom-dialog'),now=w.Date.now.bind(w.Date);shell.style.overflow='hidden';shell.style.clip='rect(0px, 460px, 512px, 0px)';nativeTimeout(()=>{w.Date.now=()=>now()+6000;},5);nativeTimeout(()=>shell.remove(),130);
  }else if(title==='Momentum Trading BackTest'&&(closeAfterWake||closeStuckAfterWake)){
   // Model a hidden page waking after the deadline: the close animation may
   // already have removed the owned node before the next poll can run.
   const now=w.Date.now.bind(w.Date);nativeTimeout(()=>{if(closeAfterWake)p.remove();w.Date.now=()=>now()+6000;},5);
  }else p.remove();
 };h.append(caption,close);p.append(h);d.body.append(p);if(title==='Momentum Trading BackTest'&&closeSlowAnimation){const shell=d.createElement('div');shell.className='custom-dialog';p.replaceWith(shell);shell.append(p);}return p;}
 form(main,E.fields(fixture,'momentum'));let submissions=0,portfolios=0,priorReport=null,groupCommits=0,settingsReads=0;const guardedStates=[],savedBeforeNext=[],strategyNativeSubmissions=[],submittedStageFields={execution:[],portfolio:[]},contextVariations=['execution-context','portfolio-sizing'].includes(variableSet);
 const groupSearches=[],groupRows=['Demo universe 40','Nifty 50 Index','Nifty 500 Index','Other index'],scopeSubmissions=[];let groupMenuReads=0,groupChanges=0,lastGroupQuery,headingClicks=0,openedBeforeInitial=false,groupIdentityChanged=false;
 if(vaultSetup){
  const group=main.querySelectorAll('input,select')[1];group.placeholder='Search Group';
  if(groupCatalogue==='blank')group.value='';
  if(['delayed','late-restore'].includes(groupCatalogue))group.value='Nifty';
  let menu=null,pending=[];
  const cancelSearches=()=>{pending.forEach(w.clearTimeout);pending=[];};
  const render=(names,query)=>{
   if(groupCatalogue==='missing')return;
   if(missingGroup&&query&&!groupRestored)names=[];
   if(!menu?.isConnected){menu=d.createElement('div');menu.className='popupContent';menu.innerHTML='<div class="abcd-1"><ul class="ind-list"></ul></div>';d.body.append(menu);}
   const list=menu.querySelector('.ind-list');list.replaceChildren();
   for(const [i,name]of names.entries()){
    const li=d.createElement('li');li.setAttribute('grpid',(groupIdentityChanged?'changed-group:':'group:')+(groupRows.includes(name)?groupRows.indexOf(name):i));li.textContent=name;
    li.onclick=()=>{group.value=name;group.dataset.selectedGroup=li.getAttribute('grpid');groupCommits++;cancelSearches();menu.remove();};list.append(li);
   }
   groupMenuReads++;lastGroupQuery=query;
  };
  const names=query=>groupCatalogue==='duplicate'&&!query?['Same group','Same group']:groupCatalogue==='overflow'&&!query?Array.from({length:3001},(_,i)=>'Group '+i):groupRows.filter(name=>!query||name.toLowerCase().includes(query.toLowerCase()));
  group.addEventListener('change',()=>groupChanges++);
  group.addEventListener('click',()=>{
   groupSearches.push(['open',group.value]);render(names(group.value),group.value);
   if(groupCatalogue==='initial-options'&&!initialOptionsReady)openedBeforeInitial=true;
   if(['field-drift','label-drift'].includes(groupCatalogue))nativeTimeout(()=>{
    const field=main.querySelectorAll('input,select')[12];
    if(groupCatalogue==='field-drift')field.value='987654321';
    else field.closest('tr').firstElementChild.textContent='Period 1 changed label';
   },100);
  });
  group.addEventListener('keyup',()=>{
   cancelSearches();const query=group.value;groupSearches.push(['search',query]);
   if(groupCatalogue==='delayed'&&!query){render(groupRows.filter(name=>name.startsWith('Nifty')),query);pending.push(nativeTimeout(()=>render(names(query),query),1200));}
   else pending.push(nativeTimeout(()=>render(names(query),query),groupCatalogue==='late-restore'&&query?1800:180));
  });
  const outside=main.querySelector('select').closest('tr').firstElementChild;
  assert.equal(outside.textContent,'Chart Type :');assert.equal(outside.childElementCount,0);
  outside.addEventListener('click',()=>{cancelSearches();menu?.remove();for(const ruleMenu of ruleMenus)ruleMenu.remove();});
  // The real source heading opens an empty help tooltip, so it is not a safe
  // outside-click target even though it dismisses the autocomplete list.
  d.querySelector('h1').addEventListener('click',()=>{
   headingClicks++;cancelSearches();menu?.remove();const help=d.createElement('div');help.className='tool-popup tool-tip';
   help.innerHTML='<div class="popupContent"><div class="gwt-HTML"></div></div>';d.body.append(help);
  });
 }
 const oldHiddenReport=preexistingReport?popup('Portfolio Backtesting Report'):null;if(oldHiddenReport)oldHiddenReport.hidden=true;
 // Observed RZone lifecycle: one main button becomes Cancel, the setup remains
 // open during Processing, and completion removes that setup automatically.
 const done=d.createElement('span');done.textContent='BackTest Completed.';main.append(done);let cancel;
 cancel=button(main,'BackTest',()=>{settingsReads++;const p=popup('Momentum Trading BackTest');if(closeBlockedByChild)popup('Unexpected source notice');form(p,sourceExecutionFields);button(p,'Backtest',()=>{
  if(variableSet==='universe-timeframe'){const controls=[...main.querySelectorAll('input,select')],group=controls[1].value,timeframe=controls[33].selectedOptions[0].textContent;assert.equal(controls[1].dataset.selectedGroup,'group:'+groupRows.indexOf(group),'Commit the exact observed native Group ID before each submission.');assert.equal(controls[33].value,'source:'+timeframe,'Apply the native timeframe option, not display text as its DOM value.');scopeSubmissions.push({group,timeframe});}
  if(contextVariations){submittedStageFields.execution.push(JSON.parse(JSON.stringify(w.VaultCapture.fields(p))));assert.equal(p.querySelector('select').value,'source:'+submittedStageFields.execution.at(-1)[0].value,'Rank criteria must select the exact native option, not assign display text as its value.');}
  if(['execute','search-execute','search-ambiguous','search-cross-row','exit-search-execute','exit-search-ambiguous'].includes(ruleCatalogue)){const controls=[...main.querySelectorAll('input,select')].filter(n=>n.type!=='hidden');strategyNativeSubmissions.push([35,39,43,47].map(index=>({category:controls[index].value,rule:controls[index+1].value,enabled:controls[index===35?34:index+3].checked})));for(const index of [40,44,48])if(controls[index].type==='text'&&controls[index+2].checked)assert.ok(controls[index].dataset.selectedRule,'Typing a rule without clicking its exact suggestion must never submit.');if(exitMode){const exitControls=[...p.querySelectorAll('input,select')].filter(n=>n.type!=='hidden');assert.equal(exitControls[7].dataset.selectedRule,'rule:exit:Public:first','Execution exit selection requires an exact native menu commitment.');}}
  if(submissions&&plan)savedBeforeNext.push(!!memory['run:'+plan.trials[submissions-1].runId]);submissions++;if(rejected){popup('Error');return;}
  if(missingStart){
   p.remove();
   const now=w.Date.now.bind(w.Date);
   nativeTimeout(()=>{w.Date.now=()=>now()+61000;},80);
   return;
  }
  if(driftDuringRun)nativeTimeout(()=>{main.querySelectorAll('input,select')[1].value='Manual drift';},100);
  if(!overlap&&!staleCompletion&&!noRunning)done.textContent='Processing';
  if(!noRunning)cancel.textContent='Cancel BackTest';
  if(options.stopLater&&submissions===1){
   p.remove();
   cancel.addEventListener('click',event=>{
    event.stopImmediatePropagation();
    if(options.stopLater!=='ignored'){cancel.textContent='BackTest';done.textContent='Cancelled';}
   },{capture:true,once:true});
   return;
  }
  if(timedTrial||recoveryMode==='strategy'&&submissions===1)return;
  if(overlap||staleCompletion||noRunning)nativeTimeout(()=>{
   guardedStates.push({stage:'old-completion',completed:w.VaultCapture.getStrategy()?.completed,portfolios});
   if(overlap)done.textContent='Processing';
  },60);
  nativeTimeout(()=>{cancel.textContent='BackTest';done.textContent='BackTest Completed.';p.remove();},160);
  if(staleCompletion||noRunning)nativeTimeout(()=>{guardedStates.push({stage:'unconfirmed-finish',completed:w.VaultCapture.getStrategy()?.completed,portfolios});popup('Error');},240);
 });});
 let releaseReport;
 button(main,'Portfolio Testing',()=>{const p=popup('Portfolio Backtesting');form(p,E.fields(fixture,'portfolio'));button(p,'Backtest',()=>{portfolios++;
 if(contextVariations){submittedStageFields.portfolio.push(JSON.parse(JSON.stringify(w.VaultCapture.fields(p))));assert.equal(p.querySelector('select').value,'source:'+submittedStageFields.portfolio.at(-1)[1].value,'Allocation must select the native Fixed/Reinvestment option.');}
 if(reuseReport&&priorReport){d.body.append(priorReport);return;}
 const openReport=()=>{
 const report=oldHiddenReport||popup('Portfolio Backtesting Report');report.hidden=false;priorReport=report;const tabs=d.createElement('div');for(const name of ['Quick Stats','Statistics','Charts','Trade Details']){const tab=d.createElement('div');tab.setAttribute('role','tab');tab.textContent=name;tab.onclick=()=>{for(const t of tabs.children)t.className='';tab.className='selected';};tabs.append(tab);}report.append(tabs);
 const panel=d.createElement('div');panel.setAttribute('role','tabpanel');panel.innerHTML='<div class="stats-card"><div class="status">Total no. of Trades</div><div class="amt">4</div></div><div class="stats-card"><div class="status">Gross Total Returns( % )</div><div class="amt">10%</div></div><table class="dropdown-table-body"><tr><td>Group</td><td>Demo universe 40</td></tr></table>'+Array.from({length:6},(_,i)=>'<svg class="highcharts-root" xmlns="http://www.w3.org/2000/svg"><title>Chart '+i+'</title><path d="M0 0 L20 10"/></svg>').join('')+'<table class="rade-result-detail"></table><span id="curPageTextEle">1</span><span id="lastPageTextEle">2</span><img src="/firstPage.png"><img src="/next.png">';report.append(panel);
 if(variableSet==='universe-timeframe'){const table=panel.querySelector('.dropdown-table-body'),scope=scopeSubmissions.at(-1);table.rows[0].cells[1].textContent=scope.group;const row=table.insertRow();row.insertCell().textContent='Timeframe';row.insertCell().textContent=scope.timeframe;}
 function page(n){panel.querySelector('#curPageTextEle').textContent=n;panel.querySelector('table.rade-result-detail').innerHTML='<tr><th>Sr #</th><th>Symbol</th><th>Qty</th></tr>'+[n*2-1,n*2].map(i=>'<tr><td>'+i+'</td><td>TEST'+i+'</td><td>'+ (i===2?0:10)+'</td></tr>').join('');}panel.querySelector('img[src$="firstPage.png"]').onclick=()=>page(1);panel.querySelector('img[src$="next.png"]').onclick=()=>page(2);page(1);
 };
 if(recoveryMode==='portfolio'&&portfolios===1)releaseReport=openReport;else openReport();
 });});
 const memory={},runtime={id:'test-ext',getURL:p=>'chrome-extension://test-ext/'+p},source={id:'test-ext',url:w.location.href,tab:{id:9}},dashboard={id:'test-ext',url:runtime.getURL('index.html')};let uid=0;
 const listeners=[],workerListeners=[],sourceMessages=[],sourceSuccessDialogs=[];let bridgeConfigRequests=0;
 const probe=()=>{let status;for(const fn of listeners)fn({type:'vault-runner-status'},{id:runtime.id},r=>status=r);return status;};
 let wrongRecoverySession=false;
 const storage={get:async key=>reordered(key?{[key]:E.clone(memory[key]??null)}:E.clone(memory)),set:async data=>Object.assign(memory,E.clone(data))};
 const coordinator=createCoordinator({storage,runtime,clock:()=>Date.now()+timeOffset,uuid:()=> 'test-id-'+(++uid),probe:recoveryMode?async()=>wrongRecoverySession?{...probe(),session:'reloaded-document'}:probe():undefined});
 if(bridge){
  // Exercise the actual worker -> coordinator -> content-script boundary. A
  // delayed reply is valid only when its listener retained the message port.
  const deliver=(handlers,message,sender)=>new Promise((resolve,reject)=>{
   let replied=false,open=false,listening=true;
   const reply=response=>{if(replied)return;if(!listening&&!open){reject(Error('Asynchronous response port was not retained.'));return;}replied=true;resolve(E.clone(response));};
   try{for(const fn of handlers)if(fn(E.clone(message),sender,reply)===true)open=true;listening=false;if(!replied&&!open)resolve(undefined);}catch(error){reject(error);}
  });
  let activeTab=10;const focusEvents=[];
  const vm=require('node:vm'),workerChrome={storage:{local:storage},runtime:{...runtime,onMessage:{addListener:fn=>workerListeners.push(fn)}},action:{onClicked:{addListener:()=>{}}},tabs:{
   sendMessage:(id,message,options)=>{assert.equal(id,9);assert.equal(options.frameId,0);if(message.type==='vault-runner-config'){bridgeConfigRequests++;assert.equal(activeTab,9,'RZone must be active before its settings are read.');focusEvents.push('read');}return deliver(listeners,message,{id:runtime.id,url:runtime.getURL('background.js')});},
   get:async id=>({id,windowId:1,url:id===9?w.location.href:runtime.getURL('index.html')}),
   query:async query=>{assert.deepEqual({...query},{active:true,windowId:1});return [{id:activeTab,windowId:1,url:activeTab===9?w.location.href:runtime.getURL('index.html')}];},
   update:async(id,update)=>{assert.equal(update.active,true);activeTab=id;focusEvents.push('active:'+id);return {id};},create:async ()=>({id:10})
  }};
  const context=vm.createContext({chrome:workerChrome,URL,crypto:require('node:crypto').webcrypto,structuredClone,setTimeout,clearTimeout});
  context.importScripts=(...files)=>files.forEach(file=>{
   // This bridge exercises the local preview. Account authorization has its own integration suite.
   if(file==='commercial-config.js')context.VaultCommercialConfig=Object.freeze({mode:'local',apiOrigin:''});
   else vm.runInContext(fs.readFileSync(path.join(base,file),'utf8'),context,{filename:file});
  });
  vm.runInContext(fs.readFileSync(path.join(base,'background.js'),'utf8'),context,{filename:'background.js'});
  coordinator.handle=async(message,sender)=>{const result=await deliver(workerListeners,{type:'vault-experiment',...message},sender);if(message.action==='configure'&&bridgeConfigRequests){assert.equal(activeTab,10,'Return to the initiating Vault after a read or source rejection.');assert.deepEqual(focusEvents,Array.from({length:bridgeConfigRequests},()=>['active:9','read','active:10']).flat());}return result;};
 }
 const sourceFailures=[];
 w.chrome={storage:{local:storage},runtime:{...runtime,sendMessage:async m=>{try{const r=await coordinator.handle(m,source);if(!r?.ok)sourceFailures.push(r);return r;}catch(error){sourceFailures.push(error.message);throw error;}},onMessage:{addListener:fn=>listeners.push(fn)}}};
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
 for(const file of ['core.js','presentation.js','intelligence.js','source-layouts.js','setup.js','experiments.js','capture.js'])w.eval(fs.readFileSync(path.join(base,file),'utf8'));
 if(vaultSetup){const status=w.VaultCapture.status;w.VaultCapture.status=message=>{sourceMessages.push(message);if(message==='RZone settings read. Return to Vault to finish setup.')sourceSuccessDialogs.push(!!w.VaultCapture.popup('Momentum Trading BackTest'));status(message);};}
 // Build the baseline from the same visible form labels the saver records.
 fixture.parameters.strategy.main.fields=JSON.parse(JSON.stringify(w.VaultCapture.fields(main)));
 const bp=popup('Baseline fixture');form(bp,E.fields(fixture,'execution'));fixture.parameters.strategy.execution.fields=JSON.parse(JSON.stringify(w.VaultCapture.fields(bp)));bp.remove();const pp=popup('Baseline portfolio');form(pp,E.fields(fixture,'portfolio'));fixture.parameters.settings.fields=JSON.parse(JSON.stringify(w.VaultCapture.fields(pp)));pp.remove();
 let plan;
 if(!vaultSetup){plan=E.create({id:'runner-proof',name:'Runner proof',baseline:E.baseline(fixture),dimensions:[{key:'momentum.period.1',values:timedTrial?'126':recoveryMode?'126,180':'126,180,252'}],timeoutMinutes:20,minTrades:0});memory['experiment:'+plan.id]=plan;}
 if(changeLocked)main.querySelectorAll('input')[0].value='Unexpected group';
 const runnerUIListeners=[],nativeAddListener=d.addEventListener.bind(d);d.addEventListener=(type,fn,...args)=>{if(['click','input','change'].includes(type))runnerUIListeners.push({type,fn});return nativeAddListener(type,fn,...args);};
 w.eval(fs.readFileSync(path.join(base,'runner.js'),'utf8'));d.addEventListener=nativeAddListener;
 try{for(let n=0;n<50&&!memory['runner:tab:9'];n++)await sleep(10);
  assert.equal(probe().ready,true,JSON.stringify({status:probe(),sourceFailures}));assert.equal(probe().session,memory['runner:tab:9'].session);
  const blockedDialog=popup('Existing report');assert.equal(probe().ready,false);assert.match(probe().reason,/Close/);blockedDialog.remove();
  cancel.textContent='Cancel BackTest';assert.equal(probe().ready,false);assert.match(probe().reason,/already running/);cancel.textContent='BackTest';
  const pending=popup('Momentum Trading BackTest');button(pending,'Backtest',()=>{}).click();pending.remove();assert.equal(probe().ready,false);assert.match(probe().reason,/earlier source submission/);const rejectedPending=popup('Error');w.VaultCapture.monitor();rejectedPending.remove();assert.equal(probe().ready,true);
  let untrustedReply=false;for(const fn of listeners)fn({type:'vault-runner-status'},{id:'other-extension'},()=>untrustedReply=true);assert.equal(untrustedReply,false);
  if(vaultSetup){
   const requestConfig=changes=>bridge?coordinator.handle({action:'configure',tabId:9,changes},dashboard).then(response=>({...response,config:response.source})):new Promise(resolve=>{for(const fn of listeners)fn({type:'vault-runner-config',changes},{id:runtime.id},resolve);});
   let navigationCount=0,cataloguedResponse;
   if(refreshParents){main.hidden=true;d.querySelector('h1').textContent='Research dashboard';const nav=d.createElement('li');nav.setAttribute('token','bt');nav.textContent='Back Testing';nav.onclick=()=>{navigationCount++;nativeTimeout(()=>{const menu=d.createElement('div');menu.className='tool-popup';menu.innerHTML='<div class="popupContent"><div><ul class="Fav-menu"><li><a href="javascript:;"><span><div><span class="favourite-fill"></span><div class="scanner-name-scroll">Momentum Trading Back Testing</div></div></span></a></li></ul></div></div>';menu.querySelector('a').onclick=()=>{menu.remove();main.hidden=false;d.querySelector('h1').textContent='Momentum Trading BackTesting';};d.body.append(menu);},100);};d.body.append(nav);assert.equal(probe().ready,false);assert.equal(probe().capable,true);}
   const existing=popup('Existing user report'),blocked=await requestConfig();assert.equal(blocked.ok,false);assert.equal(existing.isConnected,true);assert.equal(submissions,0);existing.remove();
   const unsupported=await requestConfig({momentum:{0:'Renko'}});assert.equal(unsupported.ok,false);assert.equal(main.querySelector('select').selectedOptions[0].textContent,'Candle');
   const unsupportedMarket=await requestConfig({momentum:{3:'BSE'}});assert.equal(unsupportedMarket.ok,false);assert.match(unsupportedMarket.error,/supports NSE/);assert.equal(categoryLoads.length,0);assert.equal(groupSearches.length,0);
   if(ruleCatalogue){
    const before=JSON.stringify(w.VaultCapture.fields(main)),nativeBefore=[...main.querySelectorAll('input,select')].map(n=>n.value);
    const existingSettings=popup('Momentum Trading BackTest'),blockedSettings=await requestConfig();assert.equal(blockedSettings.ok,false);assert.equal(existingSettings.isConnected,true);assert.equal(categoryLoads.length,0);assert.equal(groupSearches.length,0);existingSettings.remove();
    const response=await requestConfig();
    assert.equal(JSON.stringify(w.VaultCapture.fields(main)),before,'Restore every main field, including disabled flags, after category discovery.');
    assert.deepEqual([...main.querySelectorAll('input,select')].map(n=>n.value),nativeBefore,'Restore the exact native option IDs and selected values.');
    assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(groupCommits,0);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);
    assert.ok(categoryLoads.every(request=>request.enabled),'Every parent request must occur with its strategy checkbox enabled.');
    if(searchMode){
     if(ruleCatalogue==='search-unfinished'){assert.equal(response.ok,false);assert.match(response.error,/Finish or clear the Strategy 1 rule search/);assert.equal(categoryLoads.length,0);assert.equal(groupSearches.length,0);assert.equal(settingsReads,0);return;}
     if(ruleCatalogue==='exit-search-unfinished'){assert.equal(response.ok,false);assert.match(response.error,/Finish or clear the Exit strategy rule search/);assert.equal(categoryLoads.some(load=>load.stage==='execution'),false);assert.equal(ruleQueries.length,0);assert.equal(settingsReads,1);return;}
     assert.equal(response.ok,true,JSON.stringify(response));assert.equal(ruleQueries.length,0,'Connecting must not invent an empty query catalogue.');
     const momentum=response.config.stages.momentum,execution=response.config.stages.execution;
     assert.deepEqual(Array.from(momentum.supportedMarkets),['NSE']);
     if(crossRows){assert.deepEqual(Array.from(momentum.ruleCatalogues[44].labelDependents),[47,48,49,50]);for(const category of ['Pre','My','Public','Popular'])assert.ok(momentum.ruleCatalogues[48].fieldLabels[category].every(label=>label.startsWith(momentum.fields[43].label+' → ')));}
     if(exitMode){assert.deepEqual({...execution.ruleCatalogues[7].controlTypes},{Pre:'select-one',Popular:'select-one',My:'text',Public:'text'});assert.deepEqual({...execution.ruleCatalogues[7].searchQueries},{});assert.equal(execution.ruleCatalogues[7].categories.My.length,0);assert.equal(execution.ruleCatalogues[7].categories.Public.length,0);}
     for(const child of [40,44,48]){const entry=momentum.ruleCatalogues[child];assert.deepEqual({...entry.controlTypes},{Pre:'select-one',Popular:'select-one',My:'text',Public:'text'});assert.deepEqual({...entry.searchQueries},{});assert.equal(entry.categories.My.length,0);assert.equal(entry.categories.Public.length,0);}
     for(const child of [40,44,48])for(const category of ['Pre','My','Public','Popular']){const labels=momentum.ruleCatalogues[child].fieldLabels[category];assert.equal(labels.length,4);assert.ok(labels.every(label=>label.includes(category+'i')&&!label.includes('Excluded SVG caption')),'Record exact category labels with the same SVG exclusions as the capture.');}
     const lookup=(parentIndex,category,query,sourceSession=probe().session)=>new Promise(resolve=>{for(const fn of listeners)fn({type:'vault-runner-rule-search',...(parentIndex===6?{stage:'execution'}:{}),parentIndex,category,query,session:sourceSession},{id:runtime.id},resolve);});
     const invalid=await lookup(39,'Public',' public ');assert.equal(invalid.ok,false);assert.equal(ruleQueries.length,0);const stale=await lookup(39,'Public','public','another-page');assert.equal(stale.ok,false);assert.equal(ruleQueries.length,0);
     const oldPopup=popup('Existing user report');assert.equal((await lookup(39,'Public','public')).ok,false);assert.equal(oldPopup.isConnected,true);oldPopup.remove();assert.equal(ruleQueries.length,0);
     if(ruleCatalogue==='exit-search-deadline'){
      const now=w.Date.now.bind(w.Date),fields=w.VaultCapture.fields,loads=categoryLoads.length;let elapsed=0,setupReads=0;w.Date.now=()=>now()+elapsed;w.VaultCapture.fields=container=>{const result=fields(container);if(container===w.VaultCapture.popup('Momentum Trading BackTest')&&++setupReads===2)elapsed=46000;return result;};
      try{const expired=await lookup(6,'Public','public');assert.equal(expired.ok,false);assert.match(expired.error,/timed out/);assert.equal(categoryLoads.length,loads,'No source category change may start after the absolute lookup work deadline.');assert.equal(ruleQueries.length,0);assert.equal(JSON.stringify(fields(main)),before);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined,'The owned dialog still closes within the reserved restoration budget.');}finally{w.Date.now=now;w.VaultCapture.fields=fields;}return;
     }
     const indexes=ruleCatalogue==='search-complete'?[39,43,47]:ruleCatalogue==='search-cross-row'?[43,47]:ruleCatalogue==='exit-search-execute'?[43,47,6]:exitMode?[6]:[39];
     for(const parentIndex of indexes){
      const empty=await lookup(parentIndex,'My','missing');if(['search-no-menu','exit-search-no-menu'].includes(ruleCatalogue)){assert.equal(empty.ok,false);assert.match(empty.error,/Strategy 1 \/ My:.*system-builder choices|Exit strategy \/ My:.*system-builder choices/);assert.equal(JSON.stringify(w.VaultCapture.fields(main)),before);assert.equal(ruleSelections.length,0);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);return;}
      assert.equal(empty.ok,true,empty.error);assert.deepEqual(Array.from(empty.result.options),[],'Only an explicit no-match response establishes empty query results.');assert.equal(JSON.stringify(w.VaultCapture.fields(main)),before);
      const result=await lookup(parentIndex,'Public','public');assert.equal(result.ok,true,result.error);assert.equal(result.result.childIndex,parentIndex+1);assert.equal(result.result.controlType,'text');assert.equal(result.result.query,'public');assert.equal(result.result.options.length,3);
      assert.equal(result.result.stage,parentIndex===6?'execution':'momentum');
      const ambiguous=result.result.options.find(o=>o.label==='Shared public rule');assert.equal(ambiguous.disabled,true,'Duplicate labels collapse to one unavailable choice.');assert.equal(ruleSelections.length,0,'Reading choices must never commit a rule.');assert.ok(ruleQueries.every(q=>q.query&&q.keyCode>0),'Every lookup uses the nonempty query and a printable key event.');
      assert.equal(JSON.stringify(w.VaultCapture.fields(main)),before);assert.deepEqual([...main.querySelectorAll('input,select')].map(n=>n.value),nativeBefore);assert.equal([...ruleMenus].some(n=>n.isConnected),false);
      const stage=parentIndex===6?execution:momentum,entry=stage.ruleCatalogues[parentIndex+1];entry.categories.Public=JSON.parse(JSON.stringify(result.result.options));entry.searchQueries.Public='public';entry.categories.My=[];entry.searchQueries.My='missing';
      if(stage.fields[parentIndex].value==='Public')stage.options[parentIndex+1]=entry.categories.Public;
     }
     if(ruleCatalogue==='exit-search-saved-baseline'){
      const source=popup('Momentum Trading BackTest');form(source,sourceExecutionFields);let nodes=[...source.querySelectorAll('input,select')].filter(n=>n.type!=='hidden');nodes[5].click();nodes[6].value='source:Public';nodes[6].dispatchEvent(new w.Event('change',{bubbles:true}));await sleep(400);
      nodes=[...source.querySelectorAll('input,select')].filter(n=>n.type!=='hidden');const search=nodes[7];search.value='Exit strategy Public first';assert.equal(search.dataset.selectedRule,'');
      const saved=()=>({baseline:{parameters:{strategy:{execution:{fields:w.VaultCapture.fields(source)}}}},dimensions:[]});
      await w.VaultRunner.apply(source,saved(),{patch:{}},'execution');assert.equal(search.dataset.selectedRule,'rule:exit:Public:first');assert.equal(ruleSelections.length,1,'A matching but uncommitted saved-baseline text value must still click its unique source result.');
      duplicateDuringExecution=true;search.dataset.selectedRule='';await assert.rejects(w.VaultRunner.apply(source,saved(),{patch:{}},'execution'),/more than one RZone choice/);assert.equal(ruleSelections.length,1);assert.equal(search.dataset.selectedRule,'','Ambiguous native choices cannot be committed from saved text.');
      duplicateDuringExecution=false;search.value='Unavailable saved rule';await assert.rejects(w.VaultRunner.apply(source,saved(),{patch:{}},'execution'),/did not confirm that rule/);assert.equal(ruleSelections.length,1);assert.equal(submissions,0);assert.equal(portfolios,0);source.remove();return;
     }
     if(['search-execute','search-ambiguous','search-cross-row','exit-search-execute','exit-search-ambiguous','exit-search-delayed-gate'].includes(ruleCatalogue)){cataloguedResponse=response;duplicateDuringExecution=['search-ambiguous','exit-search-ambiguous'].includes(ruleCatalogue);}else {S.template(response.config);return;}
    }
    else {
    if(['rejected','radar-rejected'].includes(ruleCatalogue)){
     assert.equal(response.ok,false);assert.match(response.error,/dependent choices|took too long/);assert.equal(settingsReads,0);assert.equal(sourceSuccessDialogs.length,0);
     assert.equal(categoryLoads.some(request=>request.index===(ruleCatalogue==='radar-rejected'?39:47)),false,'Stop the catalogue after a failed row rather than reading later strategies.');
    }else{
     assert.equal(response.ok,true,JSON.stringify({ruleCatalogue,error:response.error,categoryLoads}));assert.equal(settingsReads,1);
     const momentum=response.config.stages.momentum;assert.equal(momentum.fields.length,52);assert.equal(JSON.stringify(momentum.fields),before);
     assert.deepEqual(Object.keys(momentum.ruleCatalogues),['36','40','44','48']);
     for(let number=0;number<=3;number++){
      const parent=35+number*4,child=parent+1,catalogue=momentum.ruleCatalogues[child],offered=number?['My','Popular','Pre','Public']:['delayed','radar-empty'].includes(ruleCatalogue)?['My','Pre','Public']:['My','Pre'],label=number?'Strategy '+number:'Radar';
      assert.equal(catalogue.parentIndex,parent);assert.equal(catalogue.gateIndex,number?parent+3:34);assert.deepEqual(Object.keys(catalogue.categories).sort(),offered);
      for(const category of offered){
       const expected=(ruleCatalogue==='empty'||ruleCatalogue==='radar-empty'&&!number)&&['My','Public'].includes(category)?[]:['first','second'].map(word=>label+' '+category+' '+word);
       assert.deepEqual(Array.from(catalogue.categories[category],option=>option.value),expected,'Keep each strategy and category in its own catalogue.');
      }
      assert.deepEqual(momentum.options[child],catalogue.categories[number===1?'Popular':'Pre'],'The normal child menu remains scoped to its current source category.');
      const requested=categoryLoads.filter(request=>request.index===parent).map(request=>request.category);
      assert.deepEqual([...new Set(requested)].sort(),offered,'Only offered enabled categories are read, including Radar.');
      if(ruleCatalogue==='empty')assert.equal(requested.length,number?5:2,'Confirm consecutive empty categories with just one extra populated-category read per strategy.');
      if(ruleCatalogue==='radar-empty'&&!number)assert.deepEqual(requested,['My','Pre','Public','Pre'],'Consecutive empty Radar menus must still visit a populated anchor for a fresh response.');
     }
    }
    if(ruleCatalogue==='execute')cataloguedResponse=response;else return;
    }
   }
   if(groupCatalogue){
    const before=JSON.stringify(w.VaultCapture.fields(main)),beforeValue=main.querySelectorAll('input,select')[1].value;
    const preexisting=d.createElement('div');preexisting.className='popupContent';preexisting.innerHTML='<div class="abcd-1"><ul class="ind-list"><li grpid="existing">Existing open group</li></ul></div>';d.body.append(preexisting);
    const blockedGroup=await requestConfig();assert.equal(blockedGroup.ok,false);assert.equal(preexisting.isConnected,true);assert.equal(groupSearches.length,0,'An existing group menu must remain untouched.');preexisting.remove();
    if(groupCatalogue==='initial-options')nativeTimeout(()=>{
     const child=main.querySelectorAll('input,select')[40],option=d.createElement('option');
     option.textContent='Loaded initial rule';option.value='initial:rule';child.append(option);child.value=option.value;
     initialOptionsReady=true;initialSnapshot=JSON.stringify(w.VaultCapture.fields(main));
    },1100);
    const response=await requestConfig();
    const expected=JSON.parse(before);
    if(groupCatalogue==='field-drift')expected[12].value='987654321';
    if(groupCatalogue==='label-drift')expected[12].label='Period 1 changed label';
    assert.equal(JSON.stringify(w.VaultCapture.fields(main)),initialSnapshot||JSON.stringify(expected),'Catalogue reading must restore its changes without overwriting genuine source drift.');
    assert.equal(groupCommits,0,'Reading choices must never select any group.');assert.equal(groupChanges,0,'Search text must not commit a group change.');
    assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(d.querySelector('.ind-list'),null);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);
    assert.equal(headingClicks,0,'Dismiss using the inert Chart Type cell, never the tooltip-bearing heading.');assert.equal(d.querySelector('.tool-popup.tool-tip'),null);assert.equal(d.querySelector('.popupContent'),null);
    assert.deepEqual(groupSearches[0],['open',''],'Open only after clearing the original search.');
    assert.deepEqual(groupSearches.at(-1),['search',beforeValue],'Restore the original query before dismissing the owned menu.');
    if(['field-drift','label-drift'].includes(groupCatalogue)){
     assert.equal(response.ok,false);assert.match(response.error,/settings changed while reading group choices/i);assert.match(response.error,/\b13\b/);
     assert.match(response.error,/Period/i);assert.doesNotMatch(response.error,/987654321/,'Diagnostics must not disclose raw field values.');
     assert.equal(settingsReads,0);assert.equal(categoryLoads.length,0);assert.equal(sourceSuccessDialogs.length,0);
    }else if(['duplicate','overflow','missing'].includes(groupCatalogue)){
     assert.equal(response.ok,false);assert.match(response.error,groupCatalogue==='duplicate'?/ambiguous/:groupCatalogue==='overflow'?/3,000/:/finish loading its group choices/);
     assert.equal(sourceSuccessDialogs.length,0);assert.equal(settingsReads,0,'A failed group read must stop before opening execution settings.');
    }else{
     assert.equal(response.ok,true,response.error);assert.equal(response.config.stages.momentum.fields.length,52);assert.equal(settingsReads,1);
     assert.deepEqual(Array.from(response.config.stages.momentum.options[1],o=>({...o})),groupRows.map((label,i)=>({value:label,label,sourceValue:'group:'+i,disabled:false})));
     assert.ok(groupMenuReads>=2,'Read the settled response, not just the initial popup.');
     assert.equal(lastGroupQuery,beforeValue,'Await the restored query response before dismissing, even when it is delayed.');
     if(groupCatalogue==='initial-options'){
      assert.equal(initialOptionsReady,true);assert.equal(openedBeforeInitial,false,'Wait for initial native choices before freezing the Group snapshot.');
      assert.equal(JSON.stringify(response.config.stages.momentum.fields),initialSnapshot);
      assert.equal(response.config.stages.momentum.fields[40].value,'Loaded initial rule');
      assert.ok(response.config.stages.momentum.options[40].some(option=>option.sourceValue==='initial:rule'),'Read the settled native option catalogue.');
     }
    }
    return;
   }
   if(noOptionRefresh){const failed=await requestConfig({momentum:{39:'My'}});assert.equal(failed.ok,false);assert.match(failed.error,/finish loading the dependent choices/);assert.equal(sourceMessages.at(-1),'Could not load settings: '+failed.error);assert.equal(sourceSuccessDialogs.length,0);assert.equal(submissions,0);assert.equal(portfolios,0);return;}
   if(emptyOptions){const refreshed=await requestConfig({momentum:{43:'My'}});assert.equal(refreshed.ok,true,refreshed.error);assert.equal(refreshed.config.stages.momentum.options[44].length,0);assert.equal(refreshed.config.stages.momentum.fields[44].value,'');assert.equal(refreshed.config.stages.momentum.fields[46].checked,false);assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);if(!variableSet)return;}
   if(refreshParents){const refreshed=await requestConfig({momentum:{39:'My'}});assert.equal(refreshed.ok,true,refreshed.error);}
   const response=cataloguedResponse||await requestConfig(refreshParents?{execution:{6:'My'}}:undefined);
   if(closeBlockedByChild){assert.equal(response.ok,false);assert.match(response.error,/open menu above its settings/);assert.ok(w.VaultCapture.popup('Momentum Trading BackTest'));assert.ok(w.VaultCapture.popup('Unexpected source notice'));assert.equal(sourceCloseClicks,0,'Never click the parent close through an unexpected child popup.');assert.equal(submissions,0);assert.equal(portfolios,0);return;}
   if(closeStuckAfterWake){assert.equal(response.ok,false);assert.match(response.error,/Source dialog did not close/);assert.ok(w.VaultCapture.popup('Momentum Trading BackTest'));assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(sourceSuccessDialogs.length,0);return;}
   assert.equal(response.ok,true,response.error);assert.equal(submissions,0,'Loading the setup must never run a backtest.');assert.equal(portfolios,0);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);
   assert.equal(response.config.stages.momentum.fields.length,52);assert.deepEqual(Array.from(response.config.stages.momentum.options[1],o=>o.value),groupRows);
   if(closeAfterWake||closeSlowAnimation){assert.deepEqual(sourceSuccessDialogs,[false]);if(closeSlowAnimation)assert.equal(sourceCloseClicks,1,'A native clipping animation must finish without repeated close clicks.');return;}
   if(bridge){assert.equal(bridgeConfigRequests,3,'Both rejected chart/market changes and the successful connection must cross the real background boundary.');assert.equal(response.config.session,memory['runner:tab:9'].session,'Reading settings must retain the registered document session.');assert.deepEqual(sourceMessages.slice(-4),['Connecting to Vault: opening Momentum settings…','Connecting to Vault: checking current settings…','Connecting to Vault: reading backtest settings…','RZone settings read. Return to Vault to finish setup.']);assert.deepEqual(sourceSuccessDialogs,[false],'Connection success must only appear after closing its own settings dialog.');}
   if(refreshParents)assert.equal(navigationCount,1);
   const template=S.template(response.config),config=S.defaults(template);
   Object.assign(config,{'momentum.group':'Nifty 50 Index','momentum.timeframe':'Weekly','momentum.period.2.enabled':true,'momentum.period.2':90,'momentum.ema.1.enabled':true,'momentum.ema.1':200,'momentum.ema.2':55,'momentum.retracement.enabled':true,'momentum.retracement.reference':'8','momentum.volume.reference':'21','momentum.tma':true,'momentum.trend-quality.enabled':true,'momentum.trend-quality':60,'execution.from':'2023-01-01','execution.to':'2024-12-31','execution.target.enabled':false,'execution.target':7,'execution.stop':12,'portfolio.allocation':'Fixed','portfolio.capital':500000,'portfolio.max-open':8,'portfolio.daily-limit.enabled':true,'portfolio.daily-limit':3});
   if(refreshParents){assert.deepEqual(Array.from(response.config.stages.momentum.options[40],o=>o.value),['My trend rule','My alternate rule']);Object.assign(config,{'momentum.strategy.1.enabled':true,'momentum.strategy.1.rule':'My alternate rule','momentum.strategy.1.timeframe':'Weekly','execution.exit.enabled':true,'execution.exit.rule':'My alternate rule'});}
   if(ruleCatalogue==='execute')for(const [number,category]of ['My','Public','My','Popular'].entries()){const prefix=number?'momentum.strategy.'+number:'momentum.radar',label=number?'Strategy '+number:'Radar';Object.assign(config,{[prefix+'.source']:category,[prefix+'.rule']:label+' '+category+' second',[prefix+'.enabled']:true});}
   if(['search-execute','search-ambiguous'].includes(ruleCatalogue))Object.assign(config,{'momentum.strategy.1.source':'Public','momentum.strategy.1.rule':'Strategy 1 Public first','momentum.strategy.1.enabled':true});
   if(crossRows)for(const number of [2,3])Object.assign(config,{['momentum.strategy.'+number+'.source']:'Public',['momentum.strategy.'+number+'.rule']:'Strategy '+number+' Public first',['momentum.strategy.'+number+'.enabled']:true});
   if(['exit-search-execute','exit-search-ambiguous','exit-search-delayed-gate'].includes(ruleCatalogue))Object.assign(config,{'execution.exit.source':'Public','execution.exit.rule':'Exit strategy Public first','execution.exit.enabled':true});
   const baseline=S.configToBaseline(config,template,{id:'empty-library-setup',name:'Configured in Vault',demo:false});
   const variableDimensions=variableSet==='universe-timeframe'?[['momentum.group',groupRows.slice(1)],['momentum.timeframe',['Daily','Weekly']]]:variableSet==='momentum'?[['momentum.period.2.enabled',[false,true]],['momentum.period.2',[90,180]],['momentum.ema.1.enabled',[false,true]],['momentum.strategy.1.rule',['Demo trend rule','Alternate trend rule']],['momentum.retracement.reference',['7','9']],['momentum.volume.reference',['20','21']]]:variableSet==='rules'?[['momentum.radar.enabled',[false,true]],['momentum.radar.rule',['Demo momentum screen','Alternate momentum screen']],['execution.exit.enabled',[false,true]],['execution.exit.rule',['Demo exit rule','Alternate exit rule']],['execution.target.enabled',[false,true]],['execution.target',[7,9]]]:variableSet==='execution-context'?[['execution.rank',['Return Percent','Fictional alternate rank']],['execution.from',['2021-01-01','2022-01-01']],['execution.to',['2023-12-31','2024-12-31']],['portfolio.allocation',['Fixed','Reinvestment']],['portfolio.capital',[100000,250000]],['portfolio.max-open',[4,9]]]:variableSet==='portfolio-sizing'?[['execution.rank',['Return Percent','Fictional alternate rank']],['portfolio.allocation',['Fixed','Reinvestment']],['portfolio.capital',[100000,250000]],['portfolio.max-open',[4,9]],['portfolio.daily-limit.enabled',[false,true]],['portfolio.daily-limit',[2,5]]]:null;
   plan=E.create({id:'runner-proof',name:'Runner proof',baseline,dimensions:variableDimensions?variableDimensions.map(([key,values])=>({key,values})):[{key:'momentum.period.1',values:'126,180,252'}],...(variableSet==='universe-timeframe'?{mode:'grid',budget:6}:variableSet?{mode:'sample',budget:3,seed:5}:{}),minTrades:0});memory['experiment:'+plan.id]=plan;
   assert.equal(Object.keys(memory).some(k=>k.startsWith('run:')),false,'A new setup must work with an empty archive.');
   if(changedOptions)main.querySelectorAll('input,select')[33].querySelector('option[value="source:Weekly"]').remove();
   if(changedGroupIdentity)groupIdentityChanged=true;
   // Let the source register again after the setup-reading status.
   for(let n=0;n<30&&!memory['runner:tab:9']?.ready;n++)await sleep(10);
  }
  const started=await coordinator.handle({action:'start',id:plan.id,tabId:9},dashboard);
  assert.equal(started?.ok,true,started?.error||'The runner fixture could not start the study.');
  for(const fn of listeners)fn({type:'vault-runner-wake'},{id:runtime.id},()=>{});
  let interruptedStrategyId,interruptedPortfolioId;
  if(options.stopLater){
   const study=()=>memory['experiment:'+plan.id],first=()=>study().trials[0];
   for(let n=0;n<300&&!w.VaultCapture.getStrategy()?.startedAt;n++)await sleep(20);
   assert.equal(first().status,'strategy-submitting');
   const request={action:'stop-for-later',id:plan.id,trialId:first().id,claimedAt:first().execution.claimedAt};
   await assert.rejects(coordinator.handle({...request,claimedAt:'old'},dashboard));
   if(options.stopLater!=='advance')await coordinator.handle({action:'pause',id:plan.id},dashboard);
   await coordinator.handle(request,dashboard);
   for(let n=0;n<1200&&!['paused','needs-review'].includes(study().status);n++)await sleep(20);
   if(options.stopLater==='advance'){
    assert.deepEqual(study().trials.map(t=>t.status),['deferred','saved','saved'],JSON.stringify(study().trials));
    assert.equal(study().status,'paused');assert.equal(portfolios,2);assert.equal(submissions,3);
    await coordinator.handle({action:'enqueue',id:plan.id,trialId:first().id},dashboard);
    for(let n=0;n<200&&!memory['runner:tab:9']?.ready;n++)await sleep(20);
    await coordinator.handle({action:'start',id:plan.id,tabId:9},dashboard);
    for(const fn of listeners)fn({type:'vault-runner-wake'},{id:runtime.id},()=>{});
    for(let n=0;n<500&&!['complete','needs-review'].includes(study().status);n++)await sleep(20);
    assert.equal(study().status,'complete');assert.equal(portfolios,3);assert.equal(submissions,4);
    assert.equal(Object.keys(memory).filter(k=>k.startsWith('run:')).length,3);
    return;
   }
   assert.equal(submissions,1);assert.equal(portfolios,0);assert.equal(memory['run:'+first().id],undefined);
   if(options.stopLater==='confirmed'){
    assert.equal(first().status,'deferred',JSON.stringify(first()));
    assert.equal(study().status,'paused');assert.equal(memory['runner:lease'],null);assert.equal(probe().ready,true);
    await coordinator.handle({action:'enqueue',id:plan.id,trialId:first().id},dashboard);
    assert.equal(first().status,'queued');assert.equal(first().execution,undefined);
   }else{
    assert.equal(study().status,'needs-review');assert.match(first().error,/did not confirm the stop/);
   }
   return;
  }
  if(recoveryMode){
   const first=()=>memory['experiment:'+plan.id].trials[0],portfolio=recoveryMode==='portfolio',stage=portfolio?'portfolio-submitting':'strategy-submitting';
   for(let n=0;n<200&&!(first().status===stage&&(portfolio?releaseReport:w.VaultCapture.getStrategy()?.startedAt));n++)await sleep(20);
   assert.equal(first().status,stage);assert.equal(submissions,1);
   interruptedStrategyId=w.VaultCapture.getStrategy().id;interruptedPortfolioId=w.VaultCapture.getPortfolio()?.id;
   for(const listener of runnerUIListeners.filter(item=>item.type==='click'))listener.fn({isTrusted:true,target:main.querySelector('input')});
   for(let n=0;n<100&&first().status!=='uncertain';n++)await sleep(20);
   assert.equal(first().status,'uncertain');assert.equal(memory['run:'+first().runId],undefined);
   if(portfolio)releaseReport();
   const request={action:'recover',id:plan.id,trialId:first().id};
   wrongRecoverySession=true;
   await assert.rejects(coordinator.handle(request,dashboard),/could not verify the original submission/i);
   assert.equal(first().status,'uncertain');assert.equal(submissions,1);assert.equal(portfolios,portfolio?1:0);
   wrongRecoverySession=false;
   const recovered=await Promise.allSettled([coordinator.handle(request,dashboard),coordinator.handle(request,dashboard)]);
   assert.equal(recovered[0].value?.recovering,true);assert.equal(recovered[1].status,'rejected');
   for(const fn of listeners)fn({type:'vault-runner-wake'},{id:runtime.id},()=>{});
   if(!portfolio){
    await sleep(80);
    cancel.textContent='BackTest';done.textContent='BackTest Completed.';w.VaultCapture.popup('Momentum Trading BackTest').remove();
   }
  }
  if(timedTrial){
   const prompt=()=>[...timeoutControls.querySelectorAll('button')].find(button=>button.textContent===(extendTimeout?'Reset to 20 min':'Keep current timeout')&&!button.closest('[hidden]'));
   for(let n=0;n<200&&!w.VaultCapture.getStrategy()?.startedAt;n++)await sleep(20);
   const strategyId=w.VaultCapture.getStrategy()?.id;
   assert.ok(strategyId&&w.VaultCapture.getStrategy()?.startedAt);
   firstDeadline=E.trialDeadline(plan,memory['experiment:'+plan.id].trials[0]);
   let processed=0;
   const advanceTo=async time=>{
    // Refresh the real lease between clock steps as the open RZone tab would.
    while(w.Date.now()<time){
     if(options.autoProgress)done.textContent='Processing '+(++processed)+' / 1,205';
     timeOffset+=Math.min(60000,time-w.Date.now());
     const sampled=w.Date.now();
     for(let n=0;n<25&&(memory['runner:lease']?.seenAt??0)<sampled;n++)await sleep(15);
     if(w.Date.now()<firstDeadline)assert.ok(memory['runner:lease']?.seenAt>=sampled);
    }
   };
   await advanceTo(firstDeadline-130000);
   assert.equal(prompt(),undefined,'The warning must stay hidden before the last two minutes');
   if(options.autoProgress){
    const study=()=>memory['experiment:'+plan.id];
    const firstReset=study().trials[0].execution.deadlineAt;
    assert.ok(firstReset>firstDeadline,'A progressing stock count extends before the warning');
    await advanceTo(firstReset+3000);
    assert.ok(study().trials[0].execution.deadlineAt>firstReset);
    assert.equal(study().events.filter(e=>e.action.startsWith('Automatically extended')).length,2);
    assert.equal(prompt(),undefined);assert.equal(submissions,1);
    assert.equal(w.VaultCapture.getStrategy().id,strategyId);
    cancel.textContent='BackTest';done.textContent='BackTest Completed.';w.VaultCapture.popup('Momentum Trading BackTest').remove();
   }else{
   await advanceTo(firstDeadline-115000);
   for(let n=0;n<200&&!prompt();n++)await sleep(20);
   const button=prompt();assert.ok(button,'RZone must show the warning before the cutoff');
   const trustedClick=target=>{
    for(const listener of runnerUIListeners.filter(item=>item.type==='click'))listener.fn({isTrusted:true,target});
   };
   const clickedAt=w.Date.now();
   if(extendTimeout){
    const reset=await coordinator.handle({action:'extend-timeout',id:plan.id,trialId:plan.trials[0].id,deadlineAt:firstDeadline},dashboard);
    assert.equal(reset.ok,true);
    trustedClick(d.querySelector('h1'));
   }else if(manualChangeWhileWaiting)trustedClick(main.querySelector('input'));
   else button.click();
   if(extendTimeout){
    for(let n=0;n<50&&!memory['experiment:'+plan.id].trials[0].execution.deadlineAt;n++)await sleep(20);
    const newDeadline=memory['experiment:'+plan.id].trials[0].execution.deadlineAt;
    assert.ok(newDeadline>=clickedAt+1200000&&newDeadline<=w.Date.now()+1200000,'The new deadline must be 20 minutes from the click');
   }else if(declineTimeout)assert.equal(prompt(),undefined,'Dismissal hides the warning for the current deadline');
   if(!manualChangeWhileWaiting)await advanceTo(firstDeadline+3000);
   if(extendTimeout){
    await sleep(120);assert.ok(w.Date.now()>firstDeadline);assert.equal(memory['experiment:'+plan.id].trials[0].status,'strategy-submitting');
    assert.equal(submissions,1);assert.equal(w.VaultCapture.getStrategy()?.id,strategyId);
    cancel.textContent='BackTest';done.textContent='BackTest Completed.';w.VaultCapture.popup('Momentum Trading BackTest').remove();
   }
  }
  }
  for(let n=0;n<(crossRows||exitMode||variableSet==='universe-timeframe'?1200:600)&&!['complete','needs-review'].includes(memory['experiment:'+plan.id].status);n++)await sleep(20);
  const result=memory['experiment:'+plan.id];
  const runs=Object.entries(memory).filter(([k])=>k.startsWith('run:')).map(([,v])=>v);
  if(['search-ambiguous','exit-search-ambiguous'].includes(ruleCatalogue)){assert.equal(result.status,'needs-review',JSON.stringify(result.trials));assert.match(result.trials[0].error,/more than one RZone choice/);assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(runs.length,0);assert.equal(ruleSelections.length,0);}
  else if(missingGroup||changedGroupIdentity||changedOptions||driftDuringRun){
   if(missingGroup){
    assert.equal(submissions,0);
    const trial=result.trials[0];
    assert.equal(trial.status,'uncertain');assert.match(trial.error,/confirm that group/);
    assert.equal((await coordinator.handle({action:'recover',id:plan.id,trialId:trial.id},dashboard)).requeued,true);
    groupRestored=true;
    assert.match(probe().reason,/Close the open report or settings dialog/);
    main.querySelector('select').closest('tr').firstElementChild.click();
    assert.equal(probe().ready,true,probe().reason);
    for(const fn of listeners)fn({type:'vault-runner-wake'},{id:runtime.id},()=>{});
    await sleep(100);
    assert.equal(submissions,0,'Requeue alone cannot submit');
    assert.equal((await coordinator.handle({action:'start',id:plan.id,tabId:9},dashboard)).ok,true);
    for(const fn of listeners)fn({type:'vault-runner-wake'},{id:runtime.id},()=>{});
    for(let n=0;n<900&&memory['experiment:'+plan.id].status==='running';n++)await sleep(20);
    const resumed=memory['experiment:'+plan.id];
    assert.equal(resumed.status,'complete',resumed.trials[0].error);
    assert.equal(submissions,plan.trials.length);assert.equal(portfolios,submissions);
    return;
   }
   assert.equal(result.status,'needs-review',JSON.stringify(result.trials));assert.equal(runs.length,0);assert.equal(submissions,driftDuringRun?1:0);assert.equal(portfolios,0);
   assert.match(result.trials[0].error,missingGroup?/confirm that group/:changedGroupIdentity?/group.*(?:changed|match|identity)|(?:changed|match|identity).*group/i:changedOptions?/dropdown value is unavailable/:/read-back differs/);if(changedGroupIdentity)assert.equal(groupCommits,0,'An identically labelled but different native Group must not be committed or submitted.');
  }
  else if(declineTimeout||manualChangeWhileWaiting){
   assert.equal(result.status,'needs-review');assert.match(result.trials[0].error,manualChangeWhileWaiting?/changed manually/:/timed out/);assert.equal(submissions,1);assert.equal(portfolios,0);assert.equal(runs.length,0);
  }
  else if(missingStart){
   assert.equal(result.status,'needs-review',JSON.stringify(result.trials));
   assert.match(result.trials[0].error,/Definedge did not confirm that the strategy started/);
   assert.equal(submissions,1);
   assert.equal(portfolios,0);
   assert.equal(runs.length,0);
  }
  else if(changeLocked||staleCompletion||rejected||reuseReport||noRunning||preexistingReport){
   assert.equal(result.status,'needs-review',JSON.stringify(result.trials));assert.equal(submissions,changeLocked?0:reuseReport?2:1);assert.equal(runs.length,reuseReport?1:0);assert.equal(portfolios,reuseReport?2:preexistingReport?1:0);
   if(reuseReport)assert.match(result.trials[1].error,/confirmed submissions/);
   if(preexistingReport)assert.match(result.trials[0].error,/linked submissions/);
   if(staleCompletion||noRunning){assert.equal(guardedStates.length,2);assert.ok(guardedStates.every(s=>s.completed===false&&s.portfolios===0),'A stale completion label must never advance to portfolio testing.');}
  }
  else{
   const expectedCount=plan.trials.length;assert.equal(result.status,'complete',JSON.stringify(result.trials.map(t=>({status:t.status,error:t.error}))));assert.equal(submissions,expectedCount);assert.equal(portfolios,expectedCount);assert.equal(runs.length,expectedCount);assert.deepEqual(runs.map(r=>E.fields(r,'momentum')[12].value),extendTimeout?['126']:recoveryMode?['126','180']:variableSet?Array(expectedCount).fill('180'):['126','180','252']);
   if(recoveryMode){
    assert.deepEqual(runs.map(run=>run.id),plan.trials.map(trial=>trial.runId));
    assert.equal(runs[0].experiment.evidence.strategySubmissionId,interruptedStrategyId);
    if(interruptedPortfolioId)assert.equal(runs[0].experiment.evidence.portfolioSubmissionId,interruptedPortfolioId);
    assert.deepEqual(savedBeforeNext,[true]);
    await assert.rejects(coordinator.handle({action:'recover',id:plan.id,trialId:plan.trials[0].id},dashboard),/no longer waiting/);
   }
   if(ruleCatalogue==='execute')assert.deepEqual(strategyNativeSubmissions,Array.from({length:3},()=>['My','Public','My','Popular'].map((category,index)=>({category:'source:'+category,rule:'rule:'+index+':'+category+':second',enabled:true}))),'Apply each cached category before resolving its exact native rule option, on every source submission.');
   if(crossRows){
    assert.ok(runs.every(r=>E.fields(r,'momentum').slice(47,51).every(f=>f.label.startsWith('Str 2 : / Publici → Str 3 : / Publici'))),'Compose both changed source categories in exact captured ancestor/child labels.');assert.equal(ruleSelections.filter(s=>[43,47].includes(s.index)).length,6);
    const nodes=[...main.querySelectorAll('input,select')].filter(n=>n.type!=='hidden'),drift=d.createTextNode(' Unexpected source label'),count=ruleSelections.length;nodes[47].closest('tr').firstElementChild.append(drift);
    await assert.rejects(w.VaultRunner.apply(main,plan,plan.trials.at(-1),'momentum'),/Settings layout changed/);assert.equal(ruleSelections.length,count,'Observed category metadata never authorizes unrelated label changes.');drift.remove();
   }
   if(['exit-search-execute','exit-search-delayed-gate'].includes(ruleCatalogue)){assert.equal(ruleSelections.filter(s=>s.index===6).length,3);assert.ok(runs.every(r=>E.fields(r,'execution')[7].type==='text'&&E.fields(r,'execution')[7].value==='Exit strategy Public first'));}
   if(ruleCatalogue==='search-execute'){
    assert.equal(ruleSelections.length,3);assert.ok(ruleSelections.every(s=>s.category==='Public'&&s.id==='rule:1:Public:first'));assert.ok(runs.every(r=>E.fields(r,'momentum')[40].type==='text'&&E.fields(r,'momentum')[40].value==='Strategy 1 Public first'),'Save actual source input types with exact selected rule labels.');
    await sleep(50);const beforeReconnect=JSON.stringify(w.VaultCapture.fields(main));
    const reconnect=await new Promise(resolve=>{for(const fn of listeners)fn({type:'vault-runner-config'},{id:runtime.id},resolve);});
    assert.equal(reconnect.ok,true,reconnect.error);assert.equal(JSON.stringify(w.VaultCapture.fields(main)),beforeReconnect,'A known exact selection is restored after future connections.');
    assert.equal(ruleSelections.length,4);assert.equal(ruleSelections.at(-1).id,'rule:1:Public:first');assert.equal(reconnect.config.stages.momentum.ruleCatalogues[40].searchQueries.Public,'Strategy 1 Public first');S.template(reconnect.config);
    // Model a genuine source-menu click that changes only the committed ID,
    // while preserving its duplicate display label and emitting no input event.
    const manualMenu=d.createElement('ul');manualMenu.className='ind-list';const manualChoice=d.createElement('li');manualChoice.setAttribute('sbid','manually-selected-duplicate');manualChoice.textContent='Strategy 1 Public first';manualMenu.append(manualChoice);d.body.append(manualMenu);
    for(const listener of runnerUIListeners.filter(item=>item.type==='click'))listener.fn({isTrusted:true,target:manualChoice});manualMenu.remove();
    const loadCount=categoryLoads.length,queryCount=groupSearches.length,afterManual=await new Promise(resolve=>{for(const fn of listeners)fn({type:'vault-runner-config'},{id:runtime.id},resolve);});
    assert.equal(afterManual.ok,false);assert.match(afterManual.error,/Finish or clear the Strategy 1 rule search/);assert.equal(categoryLoads.length,loadCount);assert.equal(groupSearches.length,queryCount,'An unverified manual source selection is rejected before any discovery mutation.');
   }
   if(overlap){assert.equal(guardedStates.length,3);assert.ok(guardedStates.every((s,i)=>s.completed===false&&s.portfolios===i),'Old completion text while Cancel is visible must not complete the trial.');}
   for(const r of runs){assert.equal(r.provenance,'recorded-at-submit');assert.equal(r.charts.length,6);assert.equal(r.trades.rows.length,4);assert.equal(r.trades.rows[1][2],'0');assert.equal(r.experiment.id,plan.id);
    if(vaultSetup){const t=plan.trials.find(t=>t.runId===r.id),expected=E.expected(plan,t);for(const stage of ['momentum','execution','portfolio'])E.verify(E.fields(expected,stage),E.fields(r,stage));assert.equal(E.fields(r,'momentum')[1].value,t.patch['momentum.group']||'Nifty 50 Index');assert.equal(E.fields(r,'execution')[1].value,t.patch['execution.from']||'2023-01-01');assert.equal(E.fields(r,'portfolio')[2].value,String(t.patch['portfolio.capital']||500000));
     if(variableSet==='universe-timeframe'){assert.equal(E.fields(r,'momentum')[33].value,t.patch['momentum.timeframe']);const details=w.Vault.details(r);assert.equal(details.group,t.patch['momentum.group']);assert.equal(details.timeframe,t.patch['momentum.timeframe']);}
     if(contextVariations){
      for(const stage of ['execution','portfolio']){assert.deepEqual(submittedStageFields[stage][t.ordinal-1],JSON.parse(JSON.stringify(E.fields(expected,stage))),'Every submitted '+stage+' control must match that trial, including dates and disabled-state gates.');assert.deepEqual(JSON.parse(JSON.stringify(E.fields(r,stage))),submittedStageFields[stage][t.ordinal-1],'The saved source snapshot must preserve the exact settings used for its own result.');}
      const indexes={'execution.rank':0,'execution.from':1,'execution.to':2,'portfolio.allocation':1,'portfolio.capital':2,'portfolio.max-open':3,'portfolio.daily-limit.enabled':4,'portfolio.daily-limit':5};
      for(const dimension of plan.dimensions){const field=E.fields(r,dimension.stage)[indexes[dimension.key]],value=t.patch[dimension.key];assert.equal(typeof value==='boolean'?field.checked:field.value,typeof value==='boolean'?value:String(value),'The saved '+dimension.key+' must equal the chosen trial value, independently of expected-field generation.');}
     }
    }
    if(variableSet){const m=E.fields(r,'momentum'),x=E.fields(r,'execution'),p=E.fields(r,'portfolio');assert.equal(m.slice(7,11).filter(f=>f.checked).length,1,'Retracement reference stays exclusive.');assert.equal(m.slice(20,22).filter(f=>f.checked).length,1,'Volume reference stays exclusive.');for(const [gate,child]of [[11,12],[13,14],[26,27],[34,36]])assert.equal(m[child].disabled,!m[gate].checked);for(const [gate,child]of [[5,7],[8,9]])assert.equal(x[child].disabled,!x[gate].checked);assert.equal(p[5].disabled,!p[4].checked,'Daily-limit values retain the planned gate state, even when the numeric value changes while Off.');}
    const receipt=r.experiment.evidence;assert.equal(receipt.version,1);assert.equal(receipt.strategySubmissionId,r.parameters.strategy.id);assert.equal(receipt.portfolioSubmissionId,r.parameters.id);assert.equal(receipt.sourceSession,memory['runner:tab:9'].session);assert.equal(receipt.capturedAt,r.savedAt);const times=['strategySubmittedAt','strategyStartedAt','strategyCompletedAt','portfolioSubmittedAt','reportOpenedAt','capturedAt'].map(k=>Date.parse(receipt[k]));assert.ok(times.every((time,i)=>Number.isFinite(time)&&(!i||time>=times[i-1])));
   }assert.equal(new Set(runs.map(r=>r.experiment.evidence.strategySubmissionId)).size,expectedCount);assert.equal(new Set(runs.map(r=>r.experiment.evidence.portfolioSubmissionId)).size,expectedCount);assert.deepEqual(savedBeforeNext,Array(expectedCount-1).fill(true),'Each earlier result is durable before the next source submission.');assert.equal(memory['runner:lease'],null);if(vaultSetup)assert.equal(groupCommits,expectedCount);if(variableSet)for(const dimension of plan.dimensions)assert.equal(new Set(plan.trials.map(t=>t.patch[dimension.key])).size,dimension.values.length,'The trial fixture must exercise every '+dimension.key+' choice.');
   if(variableSet==='universe-timeframe')assert.deepEqual(scopeSubmissions,groupRows.slice(1).flatMap(group=>['Daily','Weekly'].map(timeframe=>({group,timeframe}))),'Execute all three universes × two timeframes in the approved order.');
  }
 }finally{dom.window.close();}
}
// This fixture exercises the production runner/capture/coordinator lifecycle.
// Its reports and source menus are fictional; it does not constitute live RZone acceptance.
async function variantLifecycle({mainChart,exitChart,mainMode='Percent',exitMode='Percent',failure='',groupDelay=0,captureTiming=false,lateClose=false}){
 const L=require('../dist/source-layouts.js'),dom=new JSDOM('<body><h1 class="header-text">Momentum Trading BackTesting</h1><div class="account-right"></div></body>',{runScripts:'outside-only',url:'https://zone.definedgesecurities.com/index.html#research'}),w=dom.window,d=w.document,main=d.querySelector('.account-right');
 installFixtureTime(w);w.structuredClone=structuredClone;
 Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});
 w.Element.prototype.getClientRects=function(){return this.isConnected&&!this.closest('[hidden]')?[{width:100,height:20}]:[];};
 const nodes=p=>[...p.querySelectorAll('input,select')],fields=p=>JSON.parse(JSON.stringify(w.VaultCapture.fields(p))),listeners=[],memory={},submissions=[],portfolioSubmissions=[],durableBeforeNext=[],nativeModes=[];
 let menus=[],oldReport,plan,reportCount=0,groupCommits=0,uid=0;const reportClicks=[],captureAcks=[];
 const button=(p,label,fn)=>{const b=d.createElement('button');b.textContent=label;b.onclick=fn;p.append(b);return b;};
 function popup(title){const p=d.createElement('div');p.className='popupContent';const head=d.createElement('div');head.className='custom-dialog-header';const caption=d.createElement('div');caption.className='caption';caption.textContent=title;const close=d.createElement('a');close.className='close-buton';close.onclick=()=>p.remove();head.append(caption,close);p.append(head);d.body.append(p);return p;}
 function descriptor(stage,chart,mode){if(chart==='Renko'&&!mode)mode='Percent';return S.demoTemplate({momentumChart:chart,executionChart:chart,...(chart==='Renko'&&mode?{momentumBrickMode:mode,executionBrickMode:mode}:{})}).stages[stage];}
 function render(p,stage,chart='Candle',mode){
  const source=descriptor(stage,chart,mode),layout=stage==='portfolio'?null:L.stage(stage,source.fields),table=d.createElement('table');p.querySelector('table')?.remove();
  for(const f of source.fields){const row=d.createElement('tr'),label=d.createElement('td'),cell=d.createElement('td');label.textContent=f.label;let n=d.createElement(f.type==='select-one'?'select':'input');
   if(n.tagName==='SELECT'){for(const choice of source.options[f.index]||[{label:f.value}]){const option=d.createElement('option');option.textContent=choice.label;option.value='native:'+choice.label;n.append(option);}n.value='native:'+f.value;}
   else{n.type=f.type;n.value=f.value;if(f.checked!==null)n.checked=f.checked;if(f.type==='radio')n.name=stage+':'+(layout.priceIndices.includes(f.index)?'price':layout.signalIndices?.includes(f.index)?'signal':f.index>=7&&f.index<=10?'retracement':'volume');}
   n.disabled=f.disabled;cell.append(n);row.append(label,cell);table.append(row);
  }p.prepend(table);const current=nodes(p);
  for(const [gate,...children]of layout?.gates||[[4,5]]){const update=()=>children.forEach(i=>current[i].disabled=!current[gate].checked);current[gate].addEventListener('change',update);update();}
  if(layout){current[layout.chartIndex].addEventListener('change',()=>{const chart=current[layout.chartIndex].selectedOptions[0].textContent;w.setTimeout(()=>render(p,stage,chart),100);});
   if(chart==='Renko')current[layout.modeIndex].addEventListener('change',()=>{const value=current[layout.modeIndex].selectedOptions[0].textContent;nativeModes.push({stage,value});current[layout.sizeIndex].value=['ATR','ATR %'].includes(value)?'14':'1';});
  }
  if(stage==='momentum'){
   const group=current[1];group.placeholder='Search Group';group.addEventListener('keyup',()=>{
    menus.forEach(m=>m.remove());
    const show=()=>{
     const menu=d.createElement('div');menu.className='popupContent';menu.innerHTML='<ul class="ind-list"></ul>';
     const li=d.createElement('li');li.setAttribute('grpid','group:demo-40');li.textContent='Demo universe 40';
     li.onclick=()=>{group.value=li.textContent;group.dataset.groupId=li.getAttribute('grpid');groupCommits++;menu.remove();};
     menu.firstChild.append(li);menus.push(menu);d.body.append(menu);
    };
    if(groupDelay)w.setTimeout(show,groupDelay);else show();
   });
  }
 }
 const runtime={id:'variant-test',getURL:p=>'chrome-extension://variant-test/'+p},source={id:runtime.id,url:w.location.href,tab:{id:9}},dashboard={id:runtime.id,url:runtime.getURL('index.html')},storage={get:async key=>reordered(E.clone(key?{[key]:memory[key]??null}:memory)),set:async value=>Object.assign(memory,E.clone(value))},coordinator=createCoordinator({storage,runtime,uuid:()=> 'variant-id-'+(++uid)});
 const write=storage.set;
 const local={...storage,set:async data=>{
  if(captureTiming)for(const key of Object.keys(data))if(key.startsWith('run:'))assert.ok(captureAcks.includes(key.slice(4)),'Archive write must wait for the capture checkpoint.');
  return write(data);
 }};
 w.chrome={storage:{local},runtime:{...runtime,sendMessage:async message=>{
  const result=await coordinator.handle(message,source);
  if(captureTiming&&message.stage==='capturing'){
   await new Promise(resolve=>w.setTimeout(resolve,2000));
   assert.equal(reportClicks[3*captureAcks.length],'Statistics','Start reading the report while the capture checkpoint is pending.');
   captureAcks.push(message.trialId);
  }
  return result;
 },onMessage:{addListener:fn=>listeners.push(fn)}}};w.URL.createObjectURL=()=> 'blob:variant';w.URL.revokeObjectURL=()=>{};
 for(const file of ['core.js','presentation.js','intelligence.js','source-layouts.js','setup.js','experiments.js','capture.js'])w.eval(fs.readFileSync(path.join(base,file),'utf8'));
 const raw=S.demoTemplate({momentumChart:mainChart,executionChart:exitChart,...(mainChart==='Renko'?{momentumBrickMode:mainMode}:{}),...(exitChart==='Renko'?{executionBrickMode:exitMode}:{})});raw.demo=false;
 // Record the observed DOM's disablement, as a real source read does, before
 // resetting both forms to Candle to exercise chart transitions on every run.
 render(main,'momentum',mainChart,mainMode);raw.stages.momentum.fields=fields(main);raw.stages.momentum.options[1]=[{value:'Demo universe 40',label:'Demo universe 40',sourceValue:'group:demo-40'}];
 for(const stage of ['execution','portfolio']){const p=popup('Fixture settings');render(p,stage,exitChart,exitMode);raw.stages[stage].fields=fields(p);p.remove();}render(main,'momentum','Candle');
 const template=S.template(raw),config=S.defaults(template),mainLayout=L.main(mainChart),exitLayout=L.execution(exitChart),variantStage=mainChart!=='Candle'?'momentum':'execution',variantChart=variantStage==='momentum'?mainChart:exitChart,variantMode=variantStage==='momentum'?mainMode:exitMode,sizeKey=variantStage+(variantChart==='P&F'?'.box.size':'.brick.size'),sizes=variantChart==='P&F'?[0.25,0.5,1]:['ATR','ATR %'].includes(variantMode)?[7,14,21]:[0.5,1,2];
 for(const [stage,chart,layout]of [['momentum',mainChart,mainLayout],['execution',exitChart,exitLayout]])if(chart!=='Candle'){
  config[stage+'.price.close-only']=stage==='execution';config[stage+'.price.high-low']=stage==='momentum';
  if(chart==='P&F')config[stage+'.box.reversal']=stage==='momentum'?'5':'4';
 }
 if(mainChart!=='Candle'){config['momentum.signal-mode']='35';config['momentum.strategy.1.input']=0.75;}
 config['execution.target']=7;config['execution.stop']=4;config['execution.exit.enabled']=true;config['portfolio.capital']=250000;
 plan=E.create({id:'variant-proof',name:'Fictional '+mainChart+' / '+exitChart+' lifecycle',baseline:S.configToBaseline(config,template,{id:'variant-baseline',name:'Variant fixture',demo:false}),dimensions:[{key:sizeKey,values:sizes}],objective:'returns',minTrades:0});memory['experiment:'+plan.id]=plan;
 const done=d.createElement('span');done.textContent='BackTest Completed.';main.append(done);let backtest;
 backtest=button(main,'BackTest',()=>{const p=popup('Momentum Trading BackTest');render(p,'execution','Candle');button(p,'Backtest',()=>{
  const index=submissions.length,trial=plan.trials[index];if(index)durableBeforeNext.push(!!memory['run:'+plan.trials[index-1].runId]);
  assert.equal(nodes(main)[1].dataset.groupId,'group:demo-40','The native universe identity must be committed before submission.');
  submissions.push({momentum:fields(main),execution:fields(p)});E.verify(E.fields(E.expected(plan,trial),'momentum'),submissions[index].momentum);E.verify(E.fields(E.expected(plan,trial),'execution'),submissions[index].execution);
  backtest.textContent='Cancel BackTest';if(failure!=='stale')done.textContent='Processing';
  w.setTimeout(()=>{backtest.textContent='BackTest';done.textContent='BackTest Completed.';p.remove();},400);
  if(failure==='stale')w.setTimeout(()=>popup('Error'),650);
 });});
 button(main,'Portfolio Testing',()=>{const p=popup('Portfolio Backtesting');render(p,'portfolio');button(p,'Backtest',()=>{
  if(failure==='close-saved-report'&&!portfolioSubmissions.length)p.querySelector('.close-buton').onclick=()=>{};
  if(lateClose&&!portfolioSubmissions.length){
   let closing=false;
   p.querySelector('.close-buton').onclick=()=>{
    if(!closing)w.setTimeout(()=>{assert.equal(submissions.length,1);p.remove();},13500);
    closing=true;
   };
  }
  portfolioSubmissions.push(fields(p));if(failure==='duplicate'&&oldReport){d.body.append(oldReport);return;}
  const report=popup('Portfolio Backtesting Report');oldReport=report;reportCount++;const tabs=d.createElement('div');for(const name of ['Quick Stats','Statistics','Charts','Trade Details']){const tab=d.createElement('div');tab.setAttribute('role','tab');tab.textContent=name;if(captureTiming&&name==='Quick Stats')tab.className='selected';tab.onclick=()=>{for(const t of tabs.children)t.className='';tab.className='selected';reportClicks.push(name);if(captureTiming&&name==='Charts')w.setTimeout(()=>panel.append(...graphics),900);};tabs.append(tab);}report.append(tabs);
  const panel=d.createElement('div');panel.setAttribute('role','tabpanel');panel.innerHTML='<div class="stats-card"><div class="status">Total no. of Trades</div><div class="amt">4</div></div><div class="stats-card"><div class="status">Gross Total Returns( % )</div><div class="amt">'+reportCount+'%</div></div><table class="dropdown-table-body"><tr><td>Group</td><td>Demo universe 40</td></tr></table>'+Array.from({length:6},(_,i)=>'<svg class="highcharts-root" xmlns="http://www.w3.org/2000/svg"><title>Chart '+i+'</title><path d="M0 0 L20 10"/></svg>').join('')+'<table class="rade-result-detail"></table><span id="curPageTextEle">1</span><span id="lastPageTextEle">2</span><img src="/firstPage.png"><img src="/next.png">';report.append(panel);
  const graphics=[...panel.querySelectorAll('svg')];if(captureTiming)graphics.forEach(chart=>chart.remove());
  function page(n){panel.querySelector('#curPageTextEle').textContent=n;panel.querySelector('.rade-result-detail').innerHTML='<tr><th>Sr #</th><th>Symbol</th><th>Qty</th></tr>'+[n*2-1,n*2].map(i=>'<tr><td>'+i+'</td><td>FICTIONAL'+i+'</td><td>'+(i===2?0:10)+'</td></tr>').join('');}panel.querySelector('img[src$="firstPage.png"]').onclick=()=>page(1);panel.querySelector('img[src$="next.png"]').onclick=()=>page(2);page(1);
 });});
 w.eval(fs.readFileSync(path.join(base,'runner.js'),'utf8'));
 try{
  for(let n=0;n<30&&!memory['runner:tab:9']?.ready;n++)await sleep(50);
  const started=await coordinator.handle({action:'start',id:plan.id,tabId:9},dashboard);assert.equal(started.ok,true,JSON.stringify(started));for(const fn of listeners)fn({type:'vault-runner-wake'},{id:runtime.id},()=>{});
  if(failure==='close-saved-report'){
   for(let n=0;n<450&&memory['experiment:'+plan.id].status==='running';n++)await sleep(100);
   const paused=memory['experiment:'+plan.id];
   assert.equal(paused.status,'paused');
   assert.deepEqual(paused.trials.map(trial=>trial.status),['saved','queued','queued']);
   assert.deepEqual(paused.sourceCleanup,{trialId:plan.trials[0].id,tabId:9});
   assert.equal(submissions.length,1);assert.equal(portfolioSubmissions.length,1);
   assert.equal(memory['runner:lease'],null);
   const original=JSON.stringify(memory['run:'+plan.trials[0].runId]);assert.ok(original);
   assert.ok(w.VaultCapture.popup('Portfolio Backtesting'),'The owned settings dialog remains open');
   w.VaultCapture.popup('Portfolio Backtesting').remove();
   for(let n=0;n<100&&!memory['runner:tab:9']?.ready;n++)await sleep(100);
   await coordinator.handle({action:'start',id:plan.id,tabId:9},dashboard);
   for(const fn of listeners)fn({type:'vault-runner-wake'},{id:runtime.id},()=>{});
   assert.equal(memory['experiment:'+plan.id].sourceCleanup,undefined);
   assert.equal(JSON.stringify(memory['run:'+plan.trials[0].runId]),original);
  }
  for(let n=0;n<1200&&!['complete','needs-review'].includes(memory['experiment:'+plan.id].status);n++)await sleep(100);
  const result=memory['experiment:'+plan.id],runs=Object.entries(memory).filter(([key])=>key.startsWith('run:')).map(([,run])=>run);
  if(failure&&failure!=='close-saved-report'){assert.equal(result.status,'needs-review',JSON.stringify(result.trials));assert.equal(runs.length,failure==='duplicate'?1:0);assert.equal(submissions.length,failure==='duplicate'?2:1);assert.equal(portfolioSubmissions.length,failure==='duplicate'?2:0);if(failure==='duplicate')assert.match(result.trials[1].error,/confirmed submissions/);return;}
  assert.equal(result.status,'complete',JSON.stringify(result.trials.map(t=>({status:t.status,error:t.error}))));assert.equal(runs.length,3);assert.equal(submissions.length,3);assert.equal(portfolioSubmissions.length,3);assert.equal(groupCommits,3);assert.deepEqual(durableBeforeNext,[true,true]);
  for(const trial of result.trials){const run=memory['run:'+trial.runId],at=trial.ordinal-1;assert.ok(run);E.verifySettings(E.expected(plan,trial),run);for(const stage of ['momentum','execution'])assert.deepEqual(E.fields(run,stage),submissions[at][stage],'Saved '+stage+' controls must equal the actual submission snapshot.');assert.deepEqual(E.fields(run,'portfolio'),portfolioSubmissions[at]);assert.equal(run.provenance,'recorded-at-submit');assert.equal(run.trades.rows.length,4);assert.equal(run.trades.rows[1][2],'0');assert.equal(run.charts.length,6);
   assert.equal(E.fields(run,'momentum')[0].value,mainChart);assert.equal(E.fields(run,'execution')[3].value,exitChart);const sourceFields=E.fields(run,variantStage),sourceLayout=L.stage(variantStage,sourceFields);assert.equal(sourceFields[sourceLayout.sizeIndex].value,String(sizes[at]),'Each trial must apply and capture its requested box/brick size, after any native mode reset.');
   for(const [stage,chart,layout]of [['momentum',mainChart,mainLayout],['execution',exitChart,exitLayout]])if(chart!=='Candle'){const actual=E.fields(run,stage);assert.equal(actual[layout.priceIndices[0]].checked,stage==='execution');assert.equal(actual[layout.priceIndices[1]].checked,stage==='momentum');if(chart==='P&F')assert.equal(actual[layout.modeIndex].value,stage==='momentum'?'5':'4');else assert.equal(actual[layout.modeIndex].value,stage==='momentum'?mainMode:exitMode);}
   if(mainChart!=='Candle'){assert.equal(E.fields(run,'momentum')[35].checked,true);assert.equal(E.fields(run,'momentum')[34].checked,false);assert.equal(E.fields(run,'momentum')[mainLayout.rows[1].valueIndex].value,'0.75');}
   const evidence=run.experiment.evidence;assert.equal(evidence.sourceSession,memory['runner:tab:9'].session);assert.equal(evidence.strategySubmissionId,run.parameters.strategy.id);assert.equal(evidence.portfolioSubmissionId,run.parameters.id);const times=['strategySubmittedAt','strategyStartedAt','strategyCompletedAt','portfolioSubmittedAt','reportOpenedAt','capturedAt'].map(k=>Date.parse(evidence[k]));assert.ok(times.every((t,i)=>Number.isFinite(t)&&(!i||t>=times[i-1])));
  }
  assert.equal(new Set(runs.map(r=>r.experiment.evidence.strategySubmissionId)).size,3);assert.equal(new Set(runs.map(r=>r.experiment.evidence.portfolioSubmissionId)).size,3);assert.equal(memory['runner:lease'],null);
  if(captureTiming){
   assert.deepEqual(reportClicks,Array.from({length:3},()=>['Statistics','Charts','Trade Details']).flat(),'Wait for slow charts and skip both clicks on the initial Quick Stats tab.');
   for(const trial of result.trials)for(const key of ['Quick Stats','Statistics','Charts','Trade Details','details','checkpoint','write','close','confirm','ack','queue','prepare','journal'])assert.ok(Number.isSafeInteger(trial.captureTiming[key])&&trial.captureTiming[key]>=0,key);
   for(const [i,trial] of result.trials.slice(1).entries()){
    const previous=Date.parse(result.trials[i].events.find(event=>event.status==='saved').at);
    const next=Date.parse(trial.events.find(event=>event.status==='applying').at);
    assert.ok(next-previous<250,'The next claim follows the durable save without waiting for the three-second poll.');
   }
  }
  for(const [stage,chart,mode]of [['momentum',mainChart,mainMode],['execution',exitChart,exitMode]])if(chart==='Renko'&&mode!=='Percent')assert.ok(nativeModes.some(item=>item.stage===stage&&item.value===mode),'Exercise native '+stage+' Renko mode reset before size assignment.');
 }finally{dom.window.close();}
}
async function backgroundFocusChecks(){
 const vm=require('node:vm'),dashboardURL='chrome-extension://test-ext/index.html',sourceURL='https://zone.definedgesecurities.com/index.html#research';
 for(const mode of ['return','source-error','user-switch','closed-vault','changed-vault','moved-vault','unrelated-tab','late-read','late-activation','rule-search','symbol-search','filter-load']){
  let active=10,clock=1000,expired,release,reads=0;const actions=[],timers=new Map();let timerId=0;
  const browserTabs=new Map([[9,{id:9,windowId:1,url:sourceURL}],[10,{id:10,windowId:1,url:mode==='unrelated-tab'?'https://example.com/':dashboardURL}],[11,{id:11,windowId:1,url:'https://example.org/'}]]);
  const chrome={storage:{local:{}},runtime:{id:'test-ext',getURL:file=>'chrome-extension://test-ext/'+file,onMessage:{addListener:()=>{}}},action:{onClicked:{addListener:()=>{}}},tabs:{
   get:async id=>{if(!browserTabs.has(id))throw Error('Tab closed');return {...browserTabs.get(id)};},
   query:async query=>{assert.deepEqual({...query},{active:true,windowId:1});return [{...browserTabs.get(active)}];},
   update:async(id,update)=>{assert.equal(update.active,true);actions.push(id);active=id;if(mode==='late-activation'&&id===9)return await new Promise(resolve=>{release=resolve;});return {...browserTabs.get(id)};},
   sendMessage:async(id,message)=>{
    assert.equal(id,9);assert.equal(active,9);assert.equal(message.type,mode==='rule-search'?'vault-runner-rule-search':mode==='symbol-search'?'vault-runner-symbol-search':'vault-runner-config');reads++;
    if(mode==='symbol-search')assert.deepEqual({...message},{type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:53,market:'NSE',query:'Fictional',session:'s'},'Internal routing hints must not leak into the source request.');
    if(mode==='rule-search')assert.deepEqual({...message},{type:'vault-runner-rule-search',stage:'marketFilter',parentIndex:19,category:'Public',query:'Fictional',session:'s'});
    if(mode==='filter-load')assert.deepEqual({...message,changes:{...message.changes}},{type:'vault-runner-config',changes:{},loadFilter:'relativeStrength'});
    if(mode==='user-switch')active=11;
    if(mode==='closed-vault')browserTabs.delete(10);
    if(mode==='changed-vault')browserTabs.get(10).url='https://example.net/';
    if(mode==='moved-vault')browserTabs.get(10).windowId=2;
    if(mode==='source-error')throw Error('Source rejected connection');
    if(mode==='late-read')return await new Promise(resolve=>{release=resolve;});
    return {ok:true,session:'s',config:{session:'s'}};
   },create:async()=>({id:12})
  }};
  class FakeDate extends Date {static now(){return clock;}}
  const context=vm.createContext({chrome,URL,Date:FakeDate,crypto:require('node:crypto').webcrypto,structuredClone,setTimeout:(fn,ms)=>{assert.equal(ms,60000);const id=++timerId;timers.set(id,fn);expired=fn;return id;},clearTimeout:id=>timers.delete(id)});
  context.importScripts=(...files)=>files.forEach(file=>vm.runInContext(fs.readFileSync(path.join(base,file),'utf8'),context,{filename:file}));
  vm.runInContext(fs.readFileSync(path.join(base,'background.js'),'utf8'),context,{filename:'background.js'});
  const lookup=mode==='symbol-search'?{kind:'symbol',stage:'momentum',fieldIndex:53,market:'NSE',query:'Fictional',session:'s'}:mode==='rule-search'?{stage:'marketFilter',parentIndex:19,category:'Public',query:'Fictional',session:'s'}:undefined;
  const result=context.configure(9,{},lookup,mode==='filter-load'?{loadFilter:'relativeStrength'}:{});
  if(mode.startsWith('late-')){
   for(let n=0;n<20&&!release;n++)await Promise.resolve();assert.equal(typeof release,'function');clock+=60001;expired();
   await assert.rejects(result,/did not finish connecting/);release({ok:true,session:'s',config:{session:'s'}});
   for(let n=0;n<20;n++)await Promise.resolve();
   assert.deepEqual(actions,[9],'An expired request must never restore focus when its late operation completes.');assert.equal(reads,mode==='late-read'?1:0,'Expired activation must not start a late configuration read.');
  }else if(mode==='source-error')await assert.rejects(result,/Source rejected connection/);
  else assert.equal((await result).ok,true);
  if(['return','source-error','rule-search','symbol-search','filter-load'].includes(mode))assert.deepEqual(actions,[9,10]);
  if(['user-switch','closed-vault','changed-vault','moved-vault','unrelated-tab'].includes(mode))assert.deepEqual(actions,[9],mode+' must not restore focus to a tab the user did not request.');
  assert.equal(timers.size,0);
 }
 let active=10,listener;
 const tabs=new Map([[9,{id:9,windowId:1,url:sourceURL}],[10,{id:10,windowId:1,url:dashboardURL}],[11,{id:11,windowId:1,url:'https://example.org/'}]]);
 const actions=[];
 const chrome={
  storage:{local:{}},action:{onClicked:{addListener:()=>{}}},
  runtime:{getURL:file=>'chrome-extension://test-ext/'+file,onMessage:{addListener:fn=>{listener=fn;}}},
  tabs:{get:async id=>tabs.get(id),query:async()=>[tabs.get(active)],update:async id=>{active=id;actions.push(id);}}
 };
 const context=vm.createContext({chrome,importScripts:()=>{},VaultAccounts:{create:()=>({})},
  VaultExperimentCoordinator:{createCoordinator:()=>({handle:async message=>message.fixtureResult})}});
 vm.runInContext(fs.readFileSync(path.join(base,'background.js'),'utf8'),context);
 const send=(action,fixtureResult,stage)=>new Promise(resolve=>listener({type:'vault-experiment',action,id:'study',fixtureResult,stage},{tab:tabs.get(9)},resolve));
 await send('claim',{ok:false});
 assert.deepEqual(actions,[],'A rejected claim never activates the source.');
 await send('claim',{ok:true,trial:{}});
 await send('checkpoint',{ok:true,status:'running'},'saved');
 await send('claim',{ok:true,trial:{}});
 assert.deepEqual(actions,[9],'The source stays active between saved trials in a batch.');
 await send('checkpoint',{ok:true,status:'complete'},'saved');
 assert.deepEqual(actions,[9,10],'A finished batch returns to the original Vault tab.');
 await send('claim',{ok:true,trial:{}});
 active=11;
 await send('fail',{ok:true});
 assert.deepEqual(actions,[9,10,9],'A user who switches tabs keeps their chosen tab after a failure.');
 active=10;
 await send('claim',{ok:true,trial:{}});
 await send('fail',{ok:true});
 assert.deepEqual(actions,[9,10,9,9,10],'A failed trial also returns to Vault when RZone is still active.');
}
// Complete fictional native forms exercise independent chart contexts without
// granting the still-closed live execution capability for P&F or Renko.
async function persistedMenus(responses,{reorderStorage=false}={}){
 const read=value=>reorderStorage?reordered(structuredClone(value)):structuredClone(value);
 const memory={},runtime={id:'daily-reader-boundary',getURL:p=>'chrome-extension://daily-reader-boundary/'+p},session=responses[0].session,storage={get:async key=>read(key?{[key]:memory[key]}:memory),set:async values=>Object.assign(memory,structuredClone(values))};let response;
 const coordinator=createCoordinator({storage,runtime,probe:async()=>({session,ready:true,capable:true}),configure:async()=>response}),source={id:runtime.id,url:'https://zone.definedgesecurities.com/index.html#research',tab:{id:12}},dashboard={id:runtime.id,url:runtime.getURL('index.html')};
 await coordinator.handle({action:'hello',session,ready:true,capable:true},source);
 for(response of responses){const saved=await coordinator.handle({action:'configure',tabId:12},dashboard);assert.equal(saved.ok,true,saved.error);}
 const records=(await storage.get('runner:choices:daily'))['runner:choices:daily']?.records;assert.ok(records?.length,'The coordinator must retain the real source reader metadata.');return records.map(record=>{assert.equal(record.payload.daily,true);assert.equal(record.payload.session,undefined);assert.equal(JSON.stringify(record.payload).includes('"fields"'),false,'Daily metadata never contains source field snapshots.');return record.payload;});
}
async function chartScenario(chartCase,dailySeed){
 const L=require('../dist/source-layouts.js'),dom=new JSDOM('<body><h1 class="header-text">Momentum Trading BackTesting</h1><div class="account-right"></div></body>',{runScripts:'outside-only',url:'https://zone.definedgesecurities.com/index.html#research'}),w=dom.window,d=w.document,main=d.querySelector('.account-right'),listeners=[],counts={categories:0,groups:0,submissions:0},menus=new Set();
 installFixtureTime(w);
 w.structuredClone=structuredClone;Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});w.Element.prototype.getClientRects=function(){return this.isConnected&&!this.closest('[hidden]')?[{width:100,height:20}]:[];};
 const slowWarm=chartCase==='warm-slow-renko';
 const initial=chartCase==='Renko'?'Renko':['warm-reversal','exit-context','warm-slow-renko'].includes(chartCase)?'P&F':'Candle',daily=['daily-categories','saved-visited-layout'].includes(chartCase);let executionState=null,privateRadarChoices=chartCase==='cache-reconnect'||daily?['Fictional private radar']:[];const categoryRequests=[],groupRows=['Demo universe 40','Other fictional group'];
 const state=(stage,chart)=>JSON.parse(JSON.stringify(S.demoTemplate({momentumChart:chart,executionChart:chart}).stages[stage]));
 function nodes(p){return [...p.querySelectorAll('input,select')].filter(n=>n.type!=='hidden');}
 function optionsFor(stage,layout,index,field,descriptor){const row=layout.rows.find(row=>row.parentIndex===index);return row?(row.name==='Radar'?['Pre','My']:['Pre','My','Public','Popular']):index===layout.chartIndex?L.charts:descriptor.options[index]?.map(o=>o.label)||[field.value];}
 function render(p,stage,descriptor){
  p.querySelector('table')?.remove();const layout=L.stage(stage,descriptor.fields),table=d.createElement('table');
  for(const field of descriptor.fields){const tr=d.createElement('tr'),label=d.createElement('td'),cell=d.createElement('td');label.textContent=field.label;const node=d.createElement(field.type==='select-one'?'select':'input');if(node.tagName==='SELECT'){for(const value of optionsFor(stage,layout,field.index,field,descriptor)){const o=d.createElement('option');o.value='native:'+value;o.textContent=value;node.append(o);}node.value='native:'+field.value;}else {node.type=field.type;node.value=field.value;if(field.checked!==null)node.checked=field.checked;if(field.type==='radio')node.name=stage+':'+(/52 Week|ATH|ATL/.test(field.label)?'retracement':/Running/.test(field.label)?'signal':/Close Only/.test(field.label)?'price':'volume');}node.disabled=field.disabled;cell.append(node);tr.append(label,cell);table.append(tr);}p.prepend(table);
  const current=nodes(p),sync=()=>{if(stage==='execution')executionState={fields:JSON.parse(JSON.stringify(w.VaultCapture.fields(p))),options:Object.fromEntries(nodes(p).flatMap((n,i)=>n.tagName==='SELECT'?[[i,[...n.options].map(o=>({label:o.textContent,value:o.textContent}))]]:[]))};};
  for(const [gate,...children]of layout.gates){const update=()=>children.forEach(index=>current[index].disabled=!current[gate].checked);current[gate].addEventListener('change',update);update();}
  const dailyLabels=()=>{if(!daily)return;for(const row of layout.rows){const name=row.name==='Radar'?'Radar':stage==='execution'?'Exit strategy':'Str '+row.name.at(-1),own=name+' : '+current[row.parentIndex].selectedOptions[0].textContent,prefix=stage==='momentum'&&row.name==='Strategy 3'?'Str 2 : '+current[layout.rows[2].parentIndex].selectedOptions[0].textContent+' → ':'';for(const index of [row.parentIndex,row.childIndex,row.valueIndex,row.gateIndex].filter(Number.isInteger))current[index].closest('tr').firstElementChild.textContent=prefix+own;}};
  for(const row of layout.rows){
   let child=current[row.childIndex];const populate=()=>{const category=current[row.parentIndex].selectedOptions[0].textContent,search=row.name!=='Radar'&&['My','Public'].includes(category),next=d.createElement(search?'input':'select');next.disabled=!current[row.gateIndex].checked;child.replaceWith(next);child=next;current[row.childIndex]=next;
    if(search){next.type='text';next.placeholder='Search System Builder';next.addEventListener('keyup',()=>{for(const menu of menus)menu.remove();if(!next.value)return;const menu=d.createElement('div');menu.className='popupContent';menus.add(menu);if(category==='My'||chartCase==='exit-context'&&next.value==='missing')menu.innerHTML='<div class="gwt-HTML">No matching system builder found</div>';else{const ul=d.createElement('ul');ul.className='ind-list';const li=d.createElement('li');li.setAttribute('sbid',stage+':'+layout.chart+':public');li.textContent=layout.chart+(chartCase==='exit-context'?' double rule':' public rule');li.onclick=()=>{next.value=li.textContent;menu.remove();};ul.append(li);menu.append(ul);}d.body.append(menu);});}
    else {const values=category==='My'?privateRadarChoices:[descriptor.fields[row.childIndex].type==='select-one'?descriptor.fields[row.childIndex].value:'Demo rule',layout.chart+' '+row.name+' '+category+' rule'];for(const value of [...new Set(values)]){const o=d.createElement('option');o.value='native:'+value;o.textContent=value;next.append(o);}}
    dailyLabels();
   };
   populate();current[row.parentIndex].addEventListener('change',()=>{counts.categories++;categoryRequests.push({stage,row:row.name,category:current[row.parentIndex].selectedOptions[0].textContent});if(chartCase==='dependent-timeout'&&stage==='momentum'&&row.name==='Strategy 1')return;w.setTimeout(populate,150);});
  }
  const chart=current[layout.chartIndex];chart.addEventListener('change',()=>{const target=chart.selectedOptions[0].textContent,group=stage==='momentum'?current[1].value:null;w.setTimeout(()=>{const next=state(stage,target);if(stage==='momentum')next.fields[1].value=group;render(p,stage,next);},slowWarm?1000:100);});
  if(layout.chart==='Renko')current[layout.modeIndex].addEventListener('change',()=>{current[layout.sizeIndex].value=({Absolute:'10',Percent:'1',ATR:'14','ATR %':'14'})[current[layout.modeIndex].selectedOptions[0].textContent];});
  const outside=current[layout.chartIndex].closest('tr').firstElementChild;outside.addEventListener('click',()=>{for(const menu of menus)menu.remove();});
  if(stage==='momentum'){
   const group=current[1];group.placeholder='Search Group';group.addEventListener('keyup',()=>{counts.groups++;for(const menu of menus)menu.remove();const menu=d.createElement('div');menu.className='popupContent';menus.add(menu);const list=d.createElement('ul');list.className='ind-list';for(const value of groupRows){const li=d.createElement('li');li.setAttribute('grpid','group:'+value);li.textContent=value;li.onclick=()=>{group.value=value;menu.remove();};list.append(li);}menu.append(list);d.body.append(menu);});
  }
  return {sync};
 }
 function openExecution(){const p=d.createElement('div');p.className='popupContent';p.innerHTML='<div class="custom-dialog-header"><div class="caption">Momentum Trading BackTest</div><a class="close-buton"></a></div>';d.body.append(p);render(p,'execution',executionState||state('execution',initial));p.querySelector('.close-buton').onclick=()=>{executionState={fields:JSON.parse(JSON.stringify(w.VaultCapture.fields(p))),options:Object.fromEntries(nodes(p).flatMap((n,i)=>n.tagName==='SELECT'?[[i,[...n.options].map(o=>({label:o.textContent,value:o.textContent}))]]:[]))};p.remove();};if(chartCase==='exit-context'){const submit=d.createElement('button');submit.textContent='Backtest';submit.onclick=()=>{counts.submissions++;throw Error('Rule discovery must never submit a backtest.');};p.append(submit);}return p;}
 w.chrome={storage:{local:{get:async()=>({}),set:async()=>{}}},runtime:{id:'chart-fixture',getURL:f=>'chrome-extension://chart-fixture/'+f,sendMessage:async()=>({ok:true}),onMessage:{addListener:fn=>listeners.push(fn)}}};
 w.URL.createObjectURL=()=> 'blob:fictional';w.URL.revokeObjectURL=()=>{};
 for(const file of ['core.js','presentation.js','intelligence.js','source-layouts.js','setup.js','experiments.js','capture.js'])w.eval(fs.readFileSync(path.join(base,file),'utf8'));
 const initialMain=state('momentum',initial);if(chartCase==='exit-context')executionState=state('execution','Candle');if(chartCase==='warm-reversal'||slowWarm){initialMain.fields[55].value='5';executionState=state('execution',initial);executionState.fields[5].value='5';}render(main,'momentum',initialMain);const open=d.createElement('button');open.textContent='BackTest';open.onclick=openExecution;main.append(open);const runnerCode=fs.readFileSync(path.join(base,'runner.js'),'utf8');w.eval(chartCase==='daily-passive-state'?runnerCode.replace('window.VaultRunner={','window.VaultCacheFixture={cachedStage,choiceStageCache};window.VaultRunner={'):slowWarm?runnerCode.replace('window.VaultRunner={','window.VaultTransitionFixture={settledStage};window.VaultRunner={'):runnerCode);
 const request=message=>new Promise(resolve=>{for(const listener of listeners)listener({type:'vault-runner-config',...message},{id:'chart-fixture'},resolve);});
 try{
  if(chartCase==='dependent-timeout'){
   const started=w.Date.now(),parent=L.main('Candle').rows.find(row=>row.name==='Strategy 1').parentIndex,rejected=await request({changes:{momentum:{[parent]:'My'}}}),elapsed=w.Date.now()-started;
   assert.equal(rejected.ok,false,'An unchanged dependent menu must not be accepted by the deterministic clock.');assert.match(rejected.error,/did not finish loading the dependent choices/);assert.ok(elapsed>=10000&&elapsed<16000,'The unchanged 10-second menu deadline still rejects a stalled response.');assert.equal(counts.categories,1);assert.equal(counts.groups,0);assert.equal(counts.submissions,0);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);return;
  }
  if(dailySeed)nodes(main)[12].value='444';
  let exitSeed;
  if(chartCase==='exit-context'){
   // This routing/restoration check uses validated fictional daily menus so
   // it does not repeat unrelated catalogue discovery before the actual test.
   const cacheStage=(p,stage)=>{const fields=w.VaultCapture.fields(p),layout=L.stage(stage,fields),controls=nodes(p),option=value=>({value,label:value,sourceValue:'native:'+value,disabled:false}),nativeOptions=Object.fromEntries(controls.flatMap((node,index)=>node.tagName==='SELECT'?[[index,[...node.options].map(item=>({value:item.textContent,label:item.textContent,sourceValue:item.value,disabled:item.disabled}))]]:[])),ruleCatalogues={};
    for(const row of layout.rows){const categories={},controlTypes={},fieldLabels={},indices=[row.parentIndex,row.childIndex,...(Number.isInteger(row.valueIndex)?[row.valueIndex]:[]),row.gateIndex];for(const category of nativeOptions[row.parentIndex].map(option=>option.label)){const search=row.name!=='Radar'&&['My','Public'].includes(category);controlTypes[category]=search?'text':'select-one';fieldLabels[category]=indices.map(index=>fields[index].label);categories[category]=search||category==='My'?[]:category===fields[row.parentIndex].value?nativeOptions[row.childIndex]:[...new Set([fields[row.childIndex].value,layout.chart+' '+row.name+' '+category+' rule'])].map(option);}ruleCatalogues[row.childIndex]={parentIndex:row.parentIndex,gateIndex:row.gateIndex,categories,controlTypes,fieldLabels,searchQueries:{}};}
    return {context:{chart:layout.chart,...(stage==='momentum'?{market:fields[layout.marketIndex].value,relativeStrength:false}:{selection:fields[layout.selectionIndex].value}),...(Number.isInteger(layout.modeIndex)?{mode:fields[layout.modeIndex].value}:{}),categories:layout.rows.map(row=>[row.parentIndex,fields[row.parentIndex].value])},signature:fields.map(field=>[field.type,field.label]),nativeOptions,ruleCatalogues,...(stage==='momentum'?{groupOptions:groupRows.map(label=>({value:label,label,sourceValue:'group:'+label,disabled:false}))}:{})};};
   const p=openExecution();exitSeed={schemaVersion:2,adapterVersion:L.version,daily:true,stages:{momentum:cacheStage(main,'momentum'),execution:cacheStage(p,'execution')}};p.querySelector('.close-buton').click();
  }
  if(chartCase==='daily-passive-state'){const extra=d.createElement('option');extra.value='native:Monthly';extra.textContent='Monthly';nodes(main)[41].append(extra);}
  const before=JSON.stringify(w.VaultCapture.fields(main)),first=await request(dailySeed?{cachedChoices:dailySeed.records}:exitSeed?{cachedChoices:[exitSeed]}:{});assert.equal(first.ok,true,first.error);assert.equal(JSON.stringify(w.VaultCapture.fields(main)),before);assert.equal(first.choicesFromCache,!!(dailySeed||exitSeed));assert.equal(first.choiceCache.adapterVersion,L.version);assert.equal(first.choiceCache.stages.momentum.context.chart,initial);assert.equal(JSON.stringify(first.choiceCache).includes('capturedAt'),false);assert.equal(Object.hasOwn(first.choiceCache.stages.momentum,'fields'),false);
  if(chartCase==='saved-visited-layout'){
   const tooltip=' / iThis feature can help you to look at combined result of the group of stocks you have backtested. It assumes equal amount of allocation in all stocks and calculates the total performance of the stocks in the group. The average return, hit ratio and risk-reward ratio is calculated on all stocks put together gives idea about the performance of systems tested on group of stocks. For equity curve & drawdown, progressive P&L is calculated on the allocated amount.';
   let records=await persistedMenus([first]);
   const adorn=(on)=>{const f=w.VaultCapture.fields(main),layout=L.stage('momentum',f),controls=nodes(main);for(const field of f){const cell=controls[field.index].closest('tr').firstElementChild;let label=cell.textContent.split(tooltip).join('').replace(/^RS SB : \/ (?:Pre|My|Public|Popular)i → /,'');if(field.index===layout.rsIndex)label=label.replace(/ \/ NSE$/,'');if(on){if(field.index===layout.rsIndex)label+=' / NSE';if(layout.variant&&[layout.sizeIndex,layout.modeIndex].includes(field.index))label='RS SB : / Prei → '+label;if([...Array(8)].some((_,n)=>field.index===layout.rows[2].parentIndex+n))label=label.replace(/(Str 2 : (?:Pre|My|Public|Popular))(?= → |$)/,'$1'+tooltip);}cell.textContent=label;}};
   for(const chart of ['Candle','P&F','Renko']){
    const fresh=chart==='Candle'?first:await request({changes:{momentum:{0:chart}},cachedChoices:records});assert.equal(fresh.ok,true,fresh.error);records=await persistedMenus([first,fresh]);
    adorn(true);const beforeCounts={...counts},beforeFields=JSON.stringify(w.VaultCapture.fields(main)),visited=await request({cachedChoices:records});assert.equal(visited.ok,true,visited.error);assert.equal(visited.choicesFromCache,true);assert.deepEqual(counts,beforeCounts,'Opening hidden RS/help markup must not rediscover menus');assert.equal(JSON.stringify(w.VaultCapture.fields(main)),beforeFields);assert.doesNotThrow(()=>S.template(visited.config));
    const expected=S.defaults(fresh.config);expected['momentum.period.1']=500;expected['portfolio.capital']=450000;const saved=structuredClone(D.create()[0]);saved.demo=false;saved.parameters=S.configToBaseline(expected,fresh.config,{id:'visited-saved',name:'Fictional saved settings',demo:false}).parameters;const immutable=JSON.stringify(saved);assert.deepEqual(S.configFromRun(saved,visited.config),expected,'Saved inputs copy into the visited form exactly');assert.equal(JSON.stringify(saved),immutable);
    const visitedRecords=await persistedMenus([visited]);adorn(false);const restored=await request({cachedChoices:visitedRecords});assert.equal(restored.ok,true,restored.error);assert.equal(restored.choicesFromCache,true);assert.deepEqual(counts,beforeCounts,'Existing decorated cache works on a fresh clean form');assert.doesNotThrow(()=>S.template(restored.config));
    const label=nodes(main)[12].closest('tr').firstElementChild;label.textContent='Period : changed meaning';const rejected=await request({cachedChoices:visitedRecords});assert.equal(rejected.ok,false);assert.match(rejected.error,/layout/);assert.deepEqual(counts,beforeCounts,'A meaningful label change still stops without a rescan');label.textContent='Period :';
    if(chart==='Candle'){
     const row=L.main(chart).rows[2],gate=nodes(main)[row.gateIndex],enabled=gate.checked;if(!enabled)gate.click();const parent=nodes(main)[row.parentIndex];parent.value='native:My';parent.dispatchEvent(new w.Event('change',{bubbles:true}));await sleep(200);adorn(true);const changedCounts={...counts},changed=await request({cachedChoices:visitedRecords});assert.equal(changed.ok,true,changed.error);assert.doesNotThrow(()=>S.template(changed.config));assert.deepEqual(counts,changedCounts,'Category and help-label projection compose without discovery');for(const labels of Object.values(changed.config.stages.momentum.ruleCatalogues[48].fieldLabels))assert.ok(labels.every(value=>value.startsWith('Str 2 : My'+tooltip+' → Str 3 :')),'STR3 keeps the current STR2 category and complete raw help prefix');parent.value='native:Pre';parent.dispatchEvent(new w.Event('change',{bubbles:true}));await sleep(200);if(!enabled)gate.click();adorn(false);
    }
    records=await persistedMenus([first,fresh,restored]);
   }
   const beforeSwitch={...counts},candle=await request({changes:{momentum:{0:'Candle'}},cachedChoices:records});assert.equal(candle.ok,true,candle.error);assert.equal(candle.choicesFromCache,true);assert.deepEqual(counts,beforeSwitch,'Saved-context chart switching reuses the existing Candle choices');assert.equal(counts.submissions,0);return;
  }
  if(chartCase==='daily-passive-state'){
   const F=require('./fixtures/filter-setup.cjs'),indexed=S.template(F({marketChart:'P&F',exitPrices:true})).stages.marketFilter,variantFilter=S.template(F({marketChart:'P&F',exitPrices:false})).stages.marketFilter,cacheFilter=descriptor=>{descriptor=structuredClone(descriptor);descriptor.ruleCatalogues=Object.fromEntries(L.marketFilter(descriptor.fields).rows.map(row=>[row.childIndex,{parentIndex:row.parentIndex,gateIndex:row.gateIndex,categories:{Pre:descriptor.options[row.childIndex]},controlTypes:{Pre:'select-one'},fieldLabels:{Pre:[row.parentIndex,row.childIndex,row.gateIndex].map(index=>descriptor.fields[index].label)}}]));return {schemaVersion:2,adapterVersion:L.version,daily:true,stages:{marketFilter:w.VaultCacheFixture.choiceStageCache('marketFilter',descriptor)}};};
   const rs=structuredClone(indexed),filterLayout=L.marketFilter(rs.fields);rs.fields[filterLayout.indexModeIndex].checked=false;rs.fields[filterLayout.rsModeIndex].checked=true;assert.equal(w.VaultCacheFixture.cachedStage('marketFilter',rs,[cacheFilter(indexed)],false),null,'P&F Index and RS remain independent menu contexts.');
   const matched=w.VaultCacheFixture.cachedStage('marketFilter',indexed,[cacheFilter(indexed),cacheFilter(variantFilter)],false);assert.equal(matched.signature.length,indexed.fields.length,'A newer known MTF layout variant cannot mask the matching saved layout.');
   const records=await persistedMenus([first]),prior={...counts};
   // Native menu ordering is presentation, not a changed set of identities.
   for(const index of [0,40]){const menu=nodes(main)[index],selected=menu.value;for(const option of [...menu.options].reverse())menu.append(option);menu.value=selected;}
   let read=await request({cachedChoices:records});assert.equal(read.ok,true,read.error);assert.equal(read.choicesFromCache,true);assert.deepEqual(counts,prior,'Reordered options reuse today\'s choices without discovery.');
   // An inactive selector can expose only its current option after a fresh
   // render. That must neither reject nor overwrite its complete daily menu.
   const gate=nodes(main)[42];if(gate.checked)gate.click();nodes(main)[41].querySelector('option[value="native:Monthly"]').remove();
   read=await request({cachedChoices:records});assert.equal(read.ok,true,read.error);assert.equal(read.config.stages.momentum.fields[42].checked,false);assert.ok(read.config.stages.momentum.options[41].some(option=>option.label==='Monthly'));assert.deepEqual(counts,prior);
   const retained=await persistedMenus([read]),extra=d.createElement('option');extra.value='native:Monthly';extra.textContent='Monthly';nodes(main)[41].append(extra);gate.click();
   read=await request({cachedChoices:retained});assert.equal(read.ok,true,read.error);assert.equal(read.choicesFromCache,true);assert.deepEqual(counts,prior,'Off → persisted → On must still reuse the complete menu.');
   // Same-context layout variants coexist in storage. A newer incompatible
   // variant cannot mask an older exact match or trigger a scan.
   const variant=structuredClone(retained.find(record=>record.stages.momentum));variant.stages.momentum.signature[12][1]+=' variant';
   read=await request({cachedChoices:[...retained,variant]});assert.equal(read.ok,true,read.error);assert.equal(read.choicesFromCache,true);assert.deepEqual(counts,prior);
   const saved=JSON.stringify(w.VaultCapture.fields(main)),bad=structuredClone(retained);bad.find(record=>record.stages.momentum).stages.momentum.nativeOptions[0][0].sourceValue+=' changed';
   const rejected=await request({cachedChoices:bad});assert.equal(rejected.ok,false,'Changed active native identities remain rejected.');assert.match(rejected.error,/Recheck all choices/);assert.deepEqual(counts,prior);assert.equal(JSON.stringify(w.VaultCapture.fields(main)),saved);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);
   const pnf=await request({changes:{momentum:{0:'P&F'}},cachedChoices:retained});assert.equal(pnf.ok,true,pnf.error);const pnfRecords=await persistedMenus([read,pnf]),reversal=nodes(main)[L.main('P&F').modeIndex];assert.ok([...reversal.options].some(o=>o.textContent==='5'));reversal.value='native:5';const pnfCounts={...counts};
   const changedReversal=await request({cachedChoices:pnfRecords});assert.equal(changedReversal.ok,true,changedReversal.error);assert.equal(changedReversal.choicesFromCache,true);assert.equal(changedReversal.config.stages.momentum.fields[L.main('P&F').modeIndex].value,'5');assert.deepEqual(counts,pnfCounts,'P&F reversal is a setting; it does not require downloading its chart menus again.');return;
  }
  if(chartCase==='exit-context'){
   const mixed=first;assert.equal(counts.categories,0,'The lookup regression must not rescan unrelated rule catalogues.');assert.equal(mixed.config.stages.momentum.fields[0].value,'P&F');assert.equal(mixed.config.stages.execution.fields[3].value,'Candle');
   // RZone rebuilds its settings dialog from the main chart when reopened.
   // Vault's independently staged execution chart must own the lookup route.
   executionState=state('execution','P&F');executionState.fields[1].value='2022-01-01';executionState.fields[5].value='5';const native=openExecution(),sourceBefore=JSON.stringify(w.VaultCapture.fields(native));native.querySelector('.close-buton').click();const mainBefore=JSON.stringify(w.VaultCapture.fields(main)),exit=L.execution('Candle').rows[0];
   for(const query of ['double','missing']){const found=await request({type:'vault-runner-rule-search',stage:'execution',parentIndex:exit.parentIndex,category:'Public',query,session:mixed.session});assert.equal(found.ok,true,found.error);assert.equal(found.result.stage,'execution');assert.equal(found.result.parentIndex,exit.parentIndex);assert.equal(found.result.childIndex,exit.childIndex);if(query==='double'){assert.deepEqual(JSON.parse(JSON.stringify(found.result.options)),[{value:'Candle double rule',label:'Candle double rule',sourceValue:'execution:Candle:public',disabled:false}]);assert.equal(found.result.choiceCache.stages.execution.context.chart,'Candle');}else assert.equal(found.result.options.length,0,'An exact native no-match still returns a successful empty lookup.');assert.equal(JSON.stringify(w.VaultCapture.fields(main)),mainBefore,'Lookup never changes the independent main P&F settings.');assert.equal(JSON.stringify(executionState.fields),sourceBefore,'The original P&F execution chart, dates, reversal and remaining controls are restored.');assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);assert.equal([...menus].filter(menu=>menu.isConnected).length,0);assert.equal(counts.submissions,0);}
   return;
  }
  if(chartCase==='daily-storage-order'){
   // Browser storage/message objects need not retain property insertion order.
   // Exercise real reader metadata through the coordinator, preserving every
   // array, label, native identity and value while sorting object keys only.
   const records=await persistedMenus([first],{reorderStorage:true}),menu=records.find(record=>record.stages.momentum).stages.momentum.nativeOptions[0][0];assert.deepEqual(Object.keys(menu),Object.keys(menu).sort());
   const prior={...counts};nodes(main)[12].value='444';const reused=await request({cachedChoices:records});assert.equal(reused.ok,true,reused.error);assert.equal(reused.choicesFromCache,true);assert.equal(reused.config.stages.momentum.fields[12].value,'444');assert.deepEqual(counts,prior,'Object-key order alone must not rediscover any Group or rule menu');
   const pnf=await request({changes:{momentum:{0:'P&F'}},cachedChoices:records});assert.equal(pnf.ok,true,pnf.error);assert.equal(pnf.config.stages.momentum.fields[0].value,'P&F');assert.equal(pnf.config.stages.execution.fields[3].value,'Candle');assert.equal(counts.groups,prior.groups,'A chart switch reuses the same observed NSE Group menu');
   const combined=await persistedMenus([first,reused,pnf],{reorderStorage:true}),warmBefore={...counts},savedMain=JSON.stringify(w.VaultCapture.fields(main)),savedExecution=JSON.stringify(executionState.fields),warm=await request({warmChart:'Candle',cachedChoices:combined});assert.equal(warm.ok,true,warm.error);assert.equal(warm.choicesFromCache,true);assert.equal(warm.config.stages.momentum.fields[0].value,'Candle');assert.deepEqual(counts,warmBefore,'Warming known Candle choices after P&F does not walk Group or rule categories again');assert.equal(JSON.stringify(w.VaultCapture.fields(main)),savedMain,'Warm inspection restores the selected P&F form');assert.equal(JSON.stringify(executionState.fields),savedExecution,'Warm inspection restores the independent execution form');assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);
   for(const damage of [stage=>{stage.nativeOptions[0][0].sourceValue+=' changed';},stage=>{stage.signature[12][1]+=' changed';}]){
    const bad=structuredClone(combined),stage=bad.find(record=>record.stages.momentum?.context.chart==='P&F').stages.momentum;damage(stage);const scansBefore={...counts},rejected=await request({cachedChoices:bad});assert.equal(rejected.ok,false,'Real identity or label changes must remain rejected');assert.match(rejected.error,/Recheck all choices/);assert.deepEqual(counts,scansBefore,'A real mismatch stops instead of silently rescanning');assert.equal(JSON.stringify(w.VaultCapture.fields(main)),savedMain);assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);
   }
   return;
  }
  if(chartCase==='cache-reconnect'||daily){
   if(!dailySeed){assert.ok(counts.categories>0&&counts.groups>0);const records=await persistedMenus([first]);return await chartScenario(chartCase,{records,session:first.session});}
   assert.notEqual(first.session,dailySeed.session,'A new source document must receive a new runner session.');assert.ok(first.config.stages.momentum.ruleCatalogues[36].categories.My.some(option=>option.label==='Fictional private radar'),'Daily persistence retains native private Radar choices.');assert.equal(first.config.stages.momentum.fields[12].value,'444','Persisted menus must not overwrite fresh form values.');assert.deepEqual(counts,{categories:0,groups:0,submissions:0},'A fresh document reuses all daily dropdown metadata without walking Group or rule categories.');assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);
   if(!daily)return;
   const source=nodes(main);source[46].click();source[43].value='native:My';source[43].dispatchEvent(new w.Event('change',{bubbles:true}));await sleep(200);const changedCounts={...counts},changed=await request({cachedChoices:dailySeed.records});assert.equal(changed.ok,true,changed.error);assert.equal(changed.choicesFromCache,true);assert.deepEqual(counts,changedCounts,'Changing only a native rule category reuses observed menus.');assert.equal(changed.config.stages.momentum.fields[44].type,'text');assert.ok(changed.config.stages.momentum.fields[47].label.startsWith('Str 2 : My → '));for(const labels of Object.values(changed.config.stages.momentum.ruleCatalogues[48].fieldLabels))assert.ok(labels.every(label=>label.startsWith('Str 2 : My → ')),'Every retained STR3 category must follow the current STR2 prefix.');assert.doesNotThrow(()=>S.template(changed.config));assert.equal(nodes(main)[46].checked,true,'Cache reuse keeps the current source gate.');
   const beforeForce={...counts},forced=await request({cachedChoices:dailySeed.records,forceChoices:true});assert.equal(forced.ok,true,forced.error);assert.equal(forced.choicesFromCache,false);assert.ok(counts.groups>beforeForce.groups&&counts.categories>beforeForce.categories,'Manual refresh bypasses full daily metadata.');
   const bad=structuredClone(forced.choiceCache);delete bad.session;bad.daily=true;bad.stages.momentum.signature[12][1]+=' changed';const prior={...counts},rejected=await request({cachedChoices:[bad]});assert.equal(rejected.ok,false);assert.match(rejected.error,/Recheck all choices/);assert.deepEqual(counts,prior,'Contradictory same-day metadata stops without a full automatic scan.');assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);return;
  }
  if(chartCase==='cache'){
   const countsBefore={...counts};nodes(main)[12].value='333';const reused=await request({cachedChoices:[first.choiceCache]});assert.equal(reused.ok,true,reused.error);assert.equal(reused.choicesFromCache,true);assert.equal(reused.config.stages.momentum.fields[12].value,'333','Cached choices never overwrite freshly read source values.');assert.deepEqual(counts,countsBefore,'A cache hit never opens group or dependent-category menus.');
   const forced=await request({cachedChoices:[first.choiceCache],forceChoices:true});assert.equal(forced.ok,true,forced.error);assert.equal(forced.choicesFromCache,false);assert.ok(counts.categories>countsBefore.categories&&counts.groups>countsBefore.groups);
   const mixed=structuredClone(forced.choiceCache);mixed.stages.execution.context.chart='Renko';const mixedCounts={...counts},partial=await request({cachedChoices:[mixed]});assert.equal(partial.ok,true,partial.error);assert.equal(partial.choicesFromCache,false);assert.equal(partial.hasCachedChoices,true,'Mixed stage provenance must remain explicit across a local-date boundary.');assert.equal(counts.groups,mixedCounts.groups);assert.ok(counts.categories>mixedCounts.categories);
   const stale=structuredClone(forced.choiceCache);stale.session='different-document';const oldCounts={...counts},renewed=await request({cachedChoices:[stale]});assert.equal(renewed.ok,true,renewed.error);assert.equal(renewed.choicesFromCache,false);assert.ok(counts.categories>oldCounts.categories);return;
  }
  if(chartCase.startsWith('warm')){
   const warmStarted=w.Date.now(),target=chartCase==='warm-reversal'||slowWarm?'Renko':'P&F',originalExecution=JSON.stringify(executionState.fields),warm=await request({warmChart:target});
   assert.equal(warm.ok,true,warm.error);
   assert.equal(warm.config.stages.momentum.fields[0].value,target);
   assert.equal(warm.config.stages.execution.fields[3].value,target);
   assert.equal(JSON.stringify(w.VaultCapture.fields(main)),before,'A warm chart scan restores every original main value and gate.');
   assert.equal(JSON.stringify(executionState.fields),originalExecution,'The independent original execution chart and controls are restored.');
   if(chartCase==='warm-reversal'||slowWarm){
    assert.equal(nodes(main)[55].selectedOptions[0].textContent,'5');
    assert.equal(executionState.fields[5].value,'5','Nondefault P&F reversal must be restored after warming another chart.');
   }
   if(slowWarm){
    assert.ok(w.Date.now()-warmStarted<60000,'Delayed chart discovery and exact restoration stay inside the worker deadline.');
    assert.equal(counts.submissions,0,'Choice discovery never submits a backtest.');
    const selector=nodes(main)[0],original=selector.value,stalledAt=w.Date.now();
    selector.value='native:Renko';
    await assert.rejects(w.VaultTransitionFixture.settledStage(main,'momentum','Renko'),/did not finish changing its chart settings/);
    assert.ok(w.Date.now()-stalledAt>=8000&&w.Date.now()-stalledAt<8500,'A permanently incompatible layout must still stop at the original eight-second limit.');
    selector.value=original;
    assert.equal(JSON.stringify(w.VaultCapture.fields(main)),before);
   }
   assert.equal(w.VaultCapture.popup('Momentum Trading BackTest'),undefined);return;
  }
  // Follow the coordinator contract: every successive configure receives the
  // current day's persisted menus. A raw second request otherwise rescans the
  // unchanged main form inside the shorter exit-transition deadline.
  const chart=chartCase,firstMenus=await persistedMenus([first]),switched=chart===initial?first:await request({changes:{momentum:{0:chart}},cachedChoices:firstMenus});assert.equal(switched.ok,true,switched.error);assert.equal(switched.config.stages.momentum.fields.length,58);assert.equal(switched.config.stages.execution.fields[3].value,initial,'Main and execution charts are independent.');
  const pairedMenus=await persistedMenus([first,switched]),beforeExit=categoryRequests.length,groupsBeforeExit=counts.groups,paired=await request({changes:{execution:{3:chart}},cachedChoices:pairedMenus});assert.equal(paired.ok,true,paired.error);assert.ok(categoryRequests.slice(beforeExit).every(item=>item.stage==='execution'),'Changing exit chart must not rescan unchanged main categories.');assert.equal(counts.groups,groupsBeforeExit,'Changing exit chart reuses the Group catalogue.');assert.equal(paired.config.stages.execution.fields.length,16);const t=S.template(paired.config),config=S.defaults(t),layout=L.main(chart),exit=L.execution(chart);
  config['momentum.period.1']=444;config[chart==='P&F'?'momentum.box.size':'momentum.brick.size']=chart==='P&F'?1.5:20;config['execution.target']=9;config['momentum.strategy.1.input']=0.75;
  const descriptors=S.fieldsForUI(t).flatMap(g=>g.fields),number=descriptors.find(f=>f.stage==='momentum'&&f.index===layout.rows[1].valueIndex);delete config['momentum.strategy.1.input'];config[number.key]=0.75;
  const b=S.configToBaseline(config,t),experiment={baseline:b,dimensions:[]},trial={patch:{}};await w.VaultRunner.apply(main,experiment,trial,'momentum');assert.equal(nodes(main)[12].value,'444');assert.equal(nodes(main)[layout.rows[1].valueIndex].value,'0.75');assert.equal(nodes(main)[layout.sizeIndex].value,String(chart==='P&F'?1.5:20));const p=openExecution();await w.VaultRunner.apply(p,experiment,trial,'execution');assert.equal(nodes(p)[exit.targetValueIndex].value,'9');p.querySelector('.close-buton').click();assert.equal(S.executionCapability(t).available,true,'The source runner advertises the supported chart execution path.');
  if(chart==='Renko'){const mode=await request({changes:{momentum:{55:'Percent'}},cachedChoices:await persistedMenus([first,switched,paired])});assert.equal(mode.ok,true,mode.error);assert.equal(mode.config.stages.momentum.fields[54].value,'1','The fresh source reset is captured when the Renko brick mode changes.');}
 }finally{assert.equal(counts.submissions,0);dom.window.close();}
}
async function filterScenario(mode,dailySeed){
 const variantRS=mode==='relative-strength-pnf'||mode==='relative-strength-renko',rsChart=mode==='relative-strength-pnf'?'P&F':'Renko';
 const restoreRenko=mode==='market-renko-restore';
 const L=require('../dist/source-layouts.js'),F=require('./fixtures/filter-setup.cjs'),sourceTemplate=F(variantRS?{chart:rsChart}:['market-renko','market-renko-delayed','market-renko-restore'].includes(mode)?{marketChart:'Renko',exitPrices:true,mode:restoreRenko?'RS':'Index'}:{}),dom=new JSDOM('<body><h1 class="header-text">Momentum Trading BackTesting</h1><div class="account-right"></div></body>',{runScripts:'outside-only',url:'https://zone.definedgesecurities.com/index.html#research'}),w=dom.window,d=w.document,main=d.querySelector('.account-right'),listeners=[],memory={},menus=new Set(),commits=[];
 installFixtureTime(w);
 w.structuredClone=structuredClone;Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent;}});w.Element.prototype.getClientRects=function(){return this.isConnected&&!this.closest('[hidden]')&&!this.closest('[style*="display: none"]')?[{width:100,height:20}]:[];};
 const nativeTimeout=w.setTimeout.bind(w),nativeInterval=w.setInterval.bind(w);w.setTimeout=(fn,ms)=>nativeTimeout(fn,fixtureTime?ms:Math.min(ms,20));w.setInterval=(fn,ms)=>nativeInterval(fn,fixtureTime?ms:Math.min(ms,30));
 const scans={groups:0,categories:0,symbols:0},lateSymbolOwners=new Set();let lateSymbolReopens=0,missingSymbols=false,noMatchLists=0;
 let groupCommits=0,orderClicks=0,submissions=0,portfolios=0,filterSaves=0,symbolQueryClears=0,pendingSymbolShells=0,staleSymbolLists=0,changeSymbolIdentity=false,changeSymbolExchange=false,mainState=E.clone(sourceTemplate.stages.momentum.fields),rsState=E.clone(sourceTemplate.stages.momentum.relativeStrength.fields),filterState=E.clone(sourceTemplate.stages.marketFilter.current.fields),filterFull=E.clone(sourceTemplate.stages.marketFilter.fields);
 if(mode==='rs-warm')mainState=E.clone(rsState);
 const symbolRoles=['benchmarkIndex','indexSymbolIndex','numeratorSymbolIndex','denominatorSymbolIndex'],symbolSelections=new Map();for(const [stage,raw]of [['momentum',rsState],['marketFilter',filterFull]]){const layout=L.stage(stage,raw);for(const role of symbolRoles)if(Number.isInteger(layout[role]))symbolSelections.set(stage+':'+role,raw[layout[role]].value+'|'+stage+':'+role);}
 const selectionIDs=()=>JSON.stringify([...symbolSelections].sort(([a],[b])=>a.localeCompare(b))),originalSelectionIDs=selectionIDs(),noSymbolMenus=()=>assert.equal([...d.querySelectorAll('[data-symbol-menu],.tool-popup')].filter(menu=>menu.isConnected).length,0,'No symbol popup may remain after its source operation or parent dialog closes.'),closeSymbolMenu=menu=>(menu.parentElement?.classList.contains('tool-popup')?menu.parentElement:menu).remove();
 const nodes=p=>[...p.querySelectorAll('input,select')].filter(n=>n.type!=='hidden'),clearMenus=()=>{for(const menu of menus)if(!menu.hasAttribute('data-symbol-menu'))menu.remove();},fields=p=>JSON.parse(JSON.stringify(w.VaultCapture.fields(p)));
 const labels=p=>nodes(p).map(n=>n.tagName==='SELECT'?n.selectedOptions[0]?.textContent:n.value),button=(p,text,fn)=>{const b=d.createElement('button');b.textContent=text;b.onclick=fn;p.append(b);return b;};
 const descriptor=(stage,layout)=>stage==='momentum'?(layout.relativeStrength?sourceTemplate.stages.momentum.relativeStrength:sourceTemplate.stages.momentum):sourceTemplate.stages[stage];
 function canonicalMarketIndex(layout,index){const full=L.marketFilter(sourceTemplate.stages.marketFilter.fields);for(const key of ['chartIndex','sizeIndex','modeIndex','indexModeIndex','rsModeIndex','indexMarketIndex','indexSymbolIndex','numeratorMarketIndex','numeratorSymbolIndex','denominatorMarketIndex','denominatorSymbolIndex','actionIndex','targetGateIndex','targetValueIndex','stopGateIndex','stopValueIndex','exitSizeIndex','exitModeIndex'])if(layout[key]===index)return full[key];for(const key of ['priceIndices','methodIndices','methodValueIndices','exitPriceIndices']){const n=layout[key].indexOf(index);if(n!==-1)return full[key][n];}for(const key of ['gateIndex','parentIndex','childIndex'])if(layout.rows[0]?.[key]===index)return full.rows[0][key];throw Error('Unknown fictional market index '+index);}
 function rememberFilter(raw,layout){const full=L.marketFilter(filterFull);for(const field of raw){const index=canonicalMarketIndex(layout,field.index);filterFull[index]={...field,index};}filterFull[full.actionIndex].value=L.marketActions[2];}
 function options(stage,layout,index,field){const row=layout?.rows.find(row=>row.parentIndex===index),base=descriptor(stage,layout);if(row)return row.name==='Radar'?['Pre','My']:['Pre','My','Public','Popular'];if(index===layout?.chartIndex)return [field.value];if(variantRS&&field.value==='Relative Strength popular')return [field.value];const known=base.options?.[stage==='marketFilter'?canonicalMarketIndex(layout,index):index];return known?.map(o=>typeof o==='string'?o:o.label)||[field.value];}
 function popup(title){const p=d.createElement('div');p.className='popupContent';const head=d.createElement('div');head.className='custom-dialog-header';const caption=d.createElement('div');caption.className='caption';caption.textContent=title;caption.onclick=clearMenus;const close=d.createElement('a');close.className='close-buton';close.onclick=()=>p.remove();head.append(caption,close);p.append(head);d.body.append(p);return p;}
 function render(p,stage,snapshot){
  p.querySelector('table')?.remove();const layout=stage==='portfolio'?null:L.stage(stage,snapshot),table=d.createElement('table');
  for(const field of snapshot){const row=d.createElement('tr'),label=d.createElement('td'),cell=d.createElement('td');label.textContent=field.label;const n=d.createElement(field.type==='select-one'?'select':'input');if(n.tagName==='SELECT'){for(const value of new Set(options(stage,layout,field.index,field))){const option=d.createElement('option');option.value='native:'+value;option.textContent=value;n.append(option);}n.value='native:'+field.value;}else{n.type=field.type;n.value=field.value;if(field.checked!==null)n.checked=field.checked;if(field.type==='radio')n.name=stage+':'+(stage==='marketFilter'?(layout.methodIndices.includes(field.index)?'method':layout.priceIndices.includes(field.index)?'top-price':layout.exitPriceIndices.includes(field.index)?'exit-price':'filter-mode'):layout?.priceIndices.includes(field.index)?'price':layout?.signalIndices?.includes(field.index)?'signal':/52 Week/.test(field.label)?'retracement':'volume');}n.disabled=field.disabled;cell.append(n);row.append(label,cell);table.append(row);}p.prepend(table);const current=nodes(p);
  current[layout?.chartIndex??0].closest('tr').firstElementChild.textContent=stage==='marketFilter'?'Chart Type :':snapshot[layout?.chartIndex??0].label;current[layout?.chartIndex??0].closest('tr').firstElementChild.onclick=clearMenus;
  const gates=layout?.gates||[[4,5]];for(const [gate,...children]of gates){const update=()=>children.forEach(i=>{if(current[i])current[i].disabled=!current[gate].checked;});current[gate].addEventListener('change',update);update();}
  for(const row of layout?.rows||[]){let child=current[row.childIndex];const before=variantRS&&row.name==='Relative Strength'?sourceTemplate.stages.momentum.relativeStrength.options[row.childIndex].map(o=>typeof o==='string'?o:o.label):options(stage,layout,row.childIndex,snapshot[row.childIndex]),populate=()=>{const category=current[row.parentIndex].selectedOptions[0].textContent,search=row.name!=='Radar'&&['My','Public'].includes(category),next=d.createElement(search?'input':'select');next.disabled=!current[row.gateIndex].checked;child.replaceWith(next);child=next;current[row.childIndex]=next;if(search){next.type='text';next.placeholder='Search System Builder';next.addEventListener('keyup',()=>{clearMenus();if(!next.value)return;const menu=d.createElement('div');menu.className='popupContent';menu.innerHTML='<div class="gwt-HTML">No matching system builder found</div>';menus.add(menu);d.body.append(menu);});}else{const offered=category==='My'?[]:category==='Pre'?before:[row.name+' popular'];for(const value of offered){const option=d.createElement('option');option.value='native:'+value;option.textContent=value;next.append(option);}}if(variantRS&&row.name==='Relative Strength'){const prefix='RS SB : / '+category+'i';for(const at of [row.parentIndex,row.childIndex])current[at].closest('tr').firstElementChild.textContent=prefix;for(const at of [layout.sizeIndex,layout.modeIndex])current[at].closest('tr').firstElementChild.textContent=prefix+' → '+sourceTemplate.stages.momentum.relativeStrength.fields[at].label;}};current[row.parentIndex].addEventListener('change',()=>{scans.categories++;w.setTimeout(populate,50);});}
  const symbolIndices=layout?['benchmarkIndex','indexSymbolIndex','numeratorSymbolIndex','denominatorSymbolIndex'].filter(key=>Number.isInteger(layout[key])).map(key=>layout[key]):[];
  for(const index of symbolIndices){
   const n=current[index],owner=stage+':'+symbolRoles.find(key=>layout[key]===index);n.placeholder='Search Symbol';if(symbolSelections.get(owner)?.split('|')[0]===n.value)n.dataset.symbol=symbolSelections.get(owner);
   const query=()=>{
    clearMenus();const existing=[...menus].filter(menu=>menu.isConnected&&menu.dataset.symbolMenu===owner);
    if(!n.value){const retained=symbolSelections.get(owner),late=mode==='market-late-symbol'&&existing.length&&!lateSymbolOwners.has(owner)?existing[0]:null;if(late)lateSymbolOwners.add(owner);for(const menu of existing)closeSymbolMenu(menu);if(existing.length)symbolQueryClears++;assert.equal(symbolSelections.get(owner),retained,'Clearing a transient query does not choose or change a source symbol.');
     if(late){const reused=lateSymbolOwners.size%2===1,pending=reused?late:late.cloneNode(true);nativeTimeout(()=>{const wrapper=d.createElement('div');wrapper.className='tool-popup';if(!pending.querySelector(':scope > .abcd-1')){const content=d.createElement('div');content.className='abcd-1';while(pending.firstChild)content.append(pending.firstChild);pending.append(content);}wrapper.append(pending);menus.add(pending);d.body.append(wrapper);lateSymbolReopens++;},200);}return;}

    scans.symbols++;
    if(missingSymbols){const wrapper=d.createElement('div'),menu=d.createElement('div');wrapper.className='tool-popup';menu.className='popupContent';menu.dataset.symbolMenu=owner;menu.innerHTML='<div class="abcd-1"><div><div><div class="gwt-HTML">No matching symbol found</div></div></div></div>';wrapper.append(menu);menus.add(menu);d.body.append(wrapper);noMatchLists++;return;}
    if(mode==='market-unknown-dialog'){popup('Unexpected source notice');return;}
    const menu=existing[0]||d.createElement('div');menu.replaceChildren();menu.className='popupContent';menu.dataset.symbolMenu=owner;const list=d.createElement('ul');list.className='ind-list';menus.add(menu);
    const exchange=changeSymbolExchange?'BSE':current[index-1].selectedOptions[0].textContent==='All'?'NSE':current[index-1].selectedOptions[0].textContent,label=n.value,id=label+'|'+(changeSymbolIdentity?'changed:':'')+owner,li=d.createElement('li');li.setAttribute('name',id);li.setAttribute('exhg',exchange);const select=d.createElement('div');select.className='symbol-search-list';const name=d.createElement('div');name.textContent=label;select.append(name);select.onclick=()=>{n.value=label;n.dataset.symbol=id;symbolSelections.set(owner,id);commits.push({stage,index,label,id,exchange});closeSymbolMenu(menu);};li.append(select);
    for(const side of ['buy','sell']){const trade=button(li,side,()=>{orderClicks++;throw Error('A trading action must never be used for symbol selection.');});trade.className='btn-'+side;}list.append(li);
    if(mode==='symbol-catalogue'&&n.value==='N'){
     list.replaceChildren();for(let at=0;at<200;at++){const label='N catalogue '+String(at).padStart(3,'0'),id=label+'|catalogue:'+at,row=d.createElement('li'),select=d.createElement('div'),name=d.createElement('div');row.setAttribute('name',id);row.setAttribute('exhg','NSE');select.className='symbol-search-list';name.textContent=label;select.append(name);select.onclick=()=>{n.value=label;n.dataset.symbol=id;symbolSelections.set(owner,id);commits.push({stage,index,label,id,exchange:'NSE'});closeSymbolMenu(menu);};row.append(select);list.append(row);}
    }
    if(['market-delayed-symbol','market-symbol-timeout'].includes(mode)){
     const shell=d.createElement('div'),spinner=d.createElement('div');shell.className='abcd-1';spinner.className='loading';menu.append(shell);pendingSymbolShells++;
     if(mode==='market-delayed-symbol'&&pendingSymbolShells%2===0){const stale=list.cloneNode(true);stale.querySelector('li').setAttribute('name',label+'|stale:'+owner);shell.append(stale);staleSymbolLists++;nativeTimeout(()=>{if(menu.isConnected&&n.value===label)shell.replaceChildren(spinner);},180);}else shell.append(spinner);
     if(!menu.isConnected){const wrapper=d.createElement('div');wrapper.className='tool-popup';wrapper.append(menu);d.body.append(wrapper);}if(mode!=='market-symbol-timeout')nativeTimeout(()=>{if(menu.isConnected&&n.value===label)shell.replaceChildren(list);},420);
    }else{menu.append(list);if(!menu.isConnected)d.body.append(menu);}
   };
   n.addEventListener('keyup',()=>w.setTimeout(query,30));current[index-1].addEventListener('change',()=>{n.value='';delete n.dataset.symbol;symbolSelections.delete(owner);});
  }
  if(stage==='momentum'){
   current[1].placeholder='Search Group';current[1].addEventListener('keyup',()=>{scans.groups++;clearMenus();const menu=d.createElement('div');menu.className='popupContent';const list=d.createElement('ul');list.className='ind-list';const offered=['Demo universe 40','Demo universe 20','Demo universe 60'].filter(label=>!current[1].value||label.toLowerCase().includes(current[1].value.toLowerCase()));for(const [index,label]of offered.entries()){const li=d.createElement('li');li.setAttribute('grpid','group:'+label);li.textContent=label;li.onclick=()=>{current[1].value=label;groupCommits++;menu.remove();};list.append(li);}menu.append(list);menus.add(menu);d.body.append(menu);});
   current[layout.mtfIndex].addEventListener('change',()=>{marketButton.disabled=!current[layout.mtfIndex].checked;});
   if(variantRS){const prefix=layout.relativeStrength?'RS SB : / '+current[layout.rows.at(-1).parentIndex].selectedOptions[0].textContent+'i':'RS SB : / Publici';if(layout.relativeStrength)for(const at of [layout.rows.at(-1).parentIndex,layout.rows.at(-1).childIndex])current[at].closest('tr').firstElementChild.textContent=prefix;for(const at of [layout.sizeIndex,layout.modeIndex])current[at].closest('tr').firstElementChild.textContent=prefix+' → '+snapshot[at].label.replace(/^RS SB : \/ (?:Pre|My|Public|Popular)i → /,'');}
   current[layout.rsIndex].addEventListener('change',()=>{const raw=fields(main),on=current[layout.rsIndex].checked;if(on){const next=E.clone(rsState);for(let index=0;index<=layout.rsIndex;index++)next[index]={...raw[index]};if(layout.variant){const expanded=L.main(layout.chart,true);for(const key of ['sizeIndex','modeIndex'])next[expanded[key]]={...raw[layout[key]],index:expanded[key]};layout.priceIndices.forEach((at,n)=>next[expanded.priceIndices[n]]={...raw[at],index:expanded.priceIndices[n]});}render(main,'momentum',next);}else{rsState=raw;const next=raw.slice(0,layout.rsIndex+1);if(layout.variant)for(const at of [layout.sizeIndex,layout.modeIndex,...layout.priceIndices])next.push({...raw[at],index:next.length});render(main,'momentum',next);}marketButton.disabled=!nodes(main)[2].checked;});
  }
  if(stage==='marketFilter'){
   const applyDisabled=()=>{const index=current[layout.indexModeIndex].checked;current[layout.indexSymbolIndex].disabled=!index;current[layout.numeratorSymbolIndex].disabled=index;current[layout.denominatorSymbolIndex].disabled=index;layout.methodValueIndices.forEach((at,n)=>current[at].disabled=!current[layout.methodIndices[n]].checked);};applyDisabled();
   for(const at of layout.methodIndices)current[at].addEventListener('change',applyDisabled);
   const rebuild=event=>{
    const raw=fields(p),action=raw[layout.actionIndex].value,rs=raw[layout.rsModeIndex].checked;
    rememberFilter(raw,layout);
    const next=L.projectMarketFilter(filterFull,{mode:rs?'RS':'Index',action});
    if(restoreRenko&&rs&&event.currentTarget===current[layout.actionIndex]){
     // RZone may show the top price pair again when an action changes in RS mode.
     next.splice(3,0,...filterFull.slice(3,5));
     render(p,'marketFilter',next.map((field,index)=>({...field,index})));return;
    }
    render(p,'marketFilter',next);
   };
   for(const at of [layout.indexModeIndex,layout.rsModeIndex])current[at].addEventListener('change',layout.variant?rebuild:applyDisabled);
   current[layout.actionIndex].addEventListener('change',rebuild);
   if(layout.chart==='Renko')for(const [at,value]of [[layout.modeIndex,layout.sizeIndex],[layout.exitModeIndex,layout.exitSizeIndex]])if(Number.isInteger(at))current[at].addEventListener('change',()=>{const reset=()=>{current[value].value=['ATR','ATR %'].includes(current[at].selectedOptions[0].textContent)?'14':'1';};if(mode==='market-renko-delayed')nativeTimeout(reset,650);else reset();});
  }
 }
 const marketButton=button(main,'Market Trend Filter',()=>{const p=popup('Market Trend Filter');render(p,'marketFilter',filterState);button(p,'Save',()=>{
  filterState=fields(p);filterSaves++;
  if(mode==='market-stuck-save')return;
  if(mode==='market-slow-save'&&filterSaves===1)w.setTimeout(()=>{assert.equal(submissions,0);p.remove();},8500);
  else p.remove();
 });});marketButton.disabled=true;
 render(main,'momentum',mainState);const done=d.createElement('span');done.textContent='BackTest Completed.';main.append(done);let backtest;
 backtest=button(main,'BackTest',()=>{const p=popup('Momentum Trading BackTest');render(p,'execution',sourceTemplate.stages.execution.fields);button(p,'Backtest',()=>{submissions++;backtest.textContent='Cancel BackTest';done.textContent='Processing';nativeTimeout(()=>{backtest.textContent='BackTest';done.textContent='BackTest Completed.';p.remove();},160);});});
 button(main,'Portfolio Testing',()=>{const p=popup('Portfolio Backtesting');render(p,'portfolio',sourceTemplate.stages.portfolio.fields);button(p,'Backtest',()=>{portfolios++;const report=popup('Portfolio Backtesting Report'),tabs=d.createElement('div');for(const name of ['Quick Stats','Statistics','Charts','Trade Details']){const tab=d.createElement('div');tab.setAttribute('role','tab');tab.textContent=name;tab.onclick=()=>{for(const t of tabs.children)t.className='';tab.className='selected';};tabs.append(tab);}report.append(tabs);const panel=d.createElement('div');panel.setAttribute('role','tabpanel');panel.innerHTML='<div class="stats-card"><div class="status">Total no. of Trades</div><div class="amt">1</div></div><div class="stats-card"><div class="status">Gross Total Returns( % )</div><div class="amt">10%</div></div><table class="dropdown-table-body"><tr><td>Group</td><td>Demo universe 40</td></tr></table>'+Array.from({length:6},(_,i)=>'<svg class="highcharts-root" xmlns="http://www.w3.org/2000/svg"><title>Chart '+i+'</title><path d="M0 0 L20 10"/></svg>').join('')+'<table class="rade-result-detail"><tr><th>Sr #</th><th>Symbol</th><th>Qty</th></tr><tr><td>1</td><td>FICTIONAL</td><td>10</td></tr></table><span id="curPageTextEle">1</span><span id="lastPageTextEle">1</span><img src="/firstPage.png"><img src="/next.png">';report.append(panel);});});
 const runtime={id:'filter-test',getURL:path=>'chrome-extension://filter-test/'+path},source={id:runtime.id,url:w.location.href,tab:{id:9}},dashboard={id:runtime.id,url:runtime.getURL('index.html')},storage={get:async key=>E.clone(key?{[key]:memory[key]??null}:memory),set:async value=>Object.assign(memory,E.clone(value))};let uuid=0;
 const coordinator=createCoordinator({storage,runtime,uuid:()=> 'filter-id-'+(++uuid)});w.chrome={storage:{local:storage},runtime:{...runtime,sendMessage:message=>coordinator.handle(message,source),onMessage:{addListener:fn=>listeners.push(fn)}}};w.URL.createObjectURL=()=> 'blob:filter';w.URL.revokeObjectURL=()=>{};
 // JSDOM cannot dispatch trusted clicks. Mark only the simulated user's clicks.
 const manualEvents=new WeakSet(),listen=d.addEventListener.bind(d);
 if(mode==='market-manual')d.addEventListener=(type,fn,options)=>listen(type,['click','change','input'].includes(type)&&options===true?event=>{
  if(!manualEvents.has(event))return fn(event);
  fn({type,target:event.target,isTrusted:true,preventDefault:()=>event.preventDefault(),stopImmediatePropagation:()=>event.stopImmediatePropagation()});
 }:fn,options);
 for(const name of ['core.js','presentation.js','intelligence.js','source-layouts.js','setup.js','experiments.js','capture.js','runner.js'])w.eval(fs.readFileSync(path.join(base,name),'utf8'));
 const request=data=>new Promise(resolve=>{for(const fn of listeners)fn(data,{id:runtime.id},resolve);});
 const statusProbe=d.createElement('span');w.VaultCapture.addControl(statusProbe);const hostStatus=()=>statusProbe.nextElementSibling.textContent;
 try{
  if(variantRS){
   const initial=fields(main),filterTemplate=structuredClone(sourceTemplate);
   delete filterTemplate.stages.momentum.relativeStrength;delete filterTemplate.stages.momentum.withoutRelativeStrength;
   const result=await request({type:'vault-runner-config',loadFilter:'relativeStrength',filterTemplate});
   assert.equal(result.ok,true,result.error);
   assert.equal(S.template(result.config).stages.momentum.relativeStrength.fields[0].value,rsChart);
   assert.deepEqual(fields(main),initial);
   assert.equal(selectionIDs(),originalSelectionIDs);
   assert.equal(submissions,0);assert.equal(filterSaves,0);
  }
  if(mode==='market-manual'){
   const sounds=[],sendMessage=w.chrome.runtime.sendMessage;
   w.chrome.runtime.sendMessage=async message=>message.type==='vault-manual-chime'?sounds.push(message.kind):sendMessage(message);
   const click=target=>{const e=new w.MouseEvent('click',{bubbles:true,cancelable:true});manualEvents.add(e);target.dispatchEvent(e);};
   const edit=async(target,stage)=>{const e=new w.Event('input',{bubbles:true});manualEvents.add(e);target.dispatchEvent(e);await sleep(240);assert.match(hostStatus(),new RegExp('Recording (manual )?'+stage+' edits'));};
   const C=w.VaultCapture,filter=()=>C.popup('Market Trend Filter'),setup=()=>C.popup('Momentum Trading BackTest');
   const gate=nodes(main)[2];gate.checked=true;gate.dispatchEvent(new w.Event('change',{bubbles:true}));
   click(backtest);assert.ok(filter());assert.equal(setup(),undefined);assert.equal(filterSaves,0);
   filter().querySelector('.close-buton').click();C.monitor();assert.equal(setup(),undefined);assert.equal(submissions,0);
   click(backtest);
   filter().querySelector('button').onclick=()=>popup('Error');
   filter().querySelector('button').click();C.monitor();
   C.popup('Error').remove();filter().remove();C.monitor();
   assert.equal(setup(),undefined);assert.equal(C.getMarketTrend(),null);assert.equal(submissions,0);
   click(backtest);await edit(filter().querySelector('select'),'filter');filter().querySelector('button').click();C.monitor();
   assert.ok(setup());assert.equal(filterSaves,1);assert.equal(submissions,0);
   setup().querySelector('.close-buton').click();
   const group=nodes(main)[1];group.value='Demo universe 60';await edit(group,'strategy');
   group.value='Demo universe 20'; // A silent final update must override the earlier draft.
   click(backtest);assert.ok(setup());assert.equal(filter(),undefined);
   await edit(nodes(setup())[0],'execution');
   click(setup().querySelector('button'));C.monitor();await sleep(220);C.monitor();
   assert.equal(submissions,1);assert.equal(C.getStrategy().completed,true);
   gate.click();gate.click();assert.equal(C.getMarketTrend(),null);
   const portfolioButton=[...main.querySelectorAll('button')].find(b=>b.textContent==='Portfolio Testing');
   portfolioButton.click();
   await edit(nodes(C.popup('Portfolio Backtesting'))[0],'portfolio');
   C.popup('Portfolio Backtesting').querySelector('button').click();C.monitor();
   assert.match(hostStatus(),/Report linked to recorded settings/);
   const run=await C.capture();assert.ok(run,hostStatus());
   assert.match(hostStatus(),/Verified \d+ saved fields .*including \d+ Market Trend Filter fields/);
   assert.deepEqual(sounds,['trial','complete'],'One manual strategy tone and one verified report tone');
   assert.deepEqual(memory['run:'+run.id].parameters.strategy.marketTrend.fields,filterState);
   assert.equal(run.parameters.strategy.auxiliarySettingsUncaptured,false);
   assert.deepEqual(JSON.parse(JSON.stringify(run.parameters.strategy.marketTrend.fields)),filterState);
   assert.equal(run.parameters.strategy.main.fields[1].value,'Demo universe 20');
   assert.equal(run.warnings.some(x=>x.includes('Market Trend Filter')),false);
   assert.equal(portfolios,1);assert.equal(filterSaves,1);return;
  }
  if(mode==='market-filter'){
   const priorClears=symbolQueryClears,initial=fields(main),filterTemplate=structuredClone(sourceTemplate);delete filterTemplate.stages.marketFilter;
   const result=await request({type:'vault-runner-config',loadFilter:'marketFilter',filterTemplate});
   assert.equal(result.ok,true,result.error);
   const filter=S.template(result.config).stages.marketFilter;
   assert.ok(filter.fields[L.marketFilter(filter.fields).methodValueIndices[0]]);
   assert.ok(symbolQueryClears>priorClears,'The cold optional lookup closes its native symbol search.');
   assert.deepEqual(fields(main),initial);
   assert.equal(submissions,0);assert.equal(filterSaves,0);
  }
  if(dailySeed){nodes(main)[12].value='444';const at=L.marketFilter(filterState).methodValueIndices[0],fullAt=L.marketFilter(filterFull).methodValueIndices[0];filterState[at].value='27';filterFull[fullAt].value='27';}
  for(let n=0;n<30&&!memory['runner:tab:9'];n++)await sleep(10);const initial=JSON.stringify(fields(main)),loaded=await request({type:'vault-runner-config',...(dailySeed?{cachedChoices:dailySeed.records}:{})});assert.equal(loaded.ok,true,loaded.error);assert.equal(JSON.stringify(fields(main)),initial);assert.equal(submissions,0);let template=loaded.config;const readerResponses=[loaded];
  if(mode==='rs-warm'){const warm=await request({type:'vault-runner-config',warmChart:'Candle',cachedChoices:[loaded.choiceCache]});assert.equal(warm.ok,true,warm.error);readerResponses.push(warm);assert.equal(warm.config.stages.momentum.fields.length,52,'Primary daily coverage uses the RS-off Candle shape.');assert.equal(warm.choiceCache.stages.momentum.context.relativeStrength,false);assert.equal(warm.config.stages.execution.fields[4].value,'Price');assert.equal(JSON.stringify(fields(main)),initial,'Warming the same chart restores the originally enabled Relative Strength fields exactly.');assert.equal(selectionIDs(),originalSelectionIDs);assert.equal(filterSaves,0);assert.equal(submissions,0);}
  for(const loadFilter of variantRS?['relativeStrength']:['relative-strength','symbol-identity','rs-warm','symbol-no-match','symbol-catalogue'].includes(mode)?['relativeStrength']:mode.startsWith('market-')?['marketFilter']:['relativeStrength','marketFilter']){const priorClears=symbolQueryClears,response=await request({type:'vault-runner-config',loadFilter,...(dailySeed?{cachedChoices:dailySeed.records}:{})});if(['market-unknown-dialog','market-symbol-timeout'].includes(mode)){assert.equal(response.ok,false);if(mode==='market-unknown-dialog'){assert.match(response.error,/open menu above its settings/i);assert.ok(w.VaultCapture.popup('Unexpected source notice'),'Unknown dialogs remain visible for the user rather than being treated as a symbol shell.');assert.ok(w.VaultCapture.popup('Market Trend Filter'),'Keep the parent intact when an unrelated child blocks its close.');}else{assert.match(response.error,/did not return confirmed symbols/i);assert.ok(symbolQueryClears>priorClears,'A spinner that never finishes is still dismissed through its native empty query.');noSymbolMenus();}assert.equal(submissions,0);assert.equal(filterSaves,0);assert.equal(commits.length,0);assert.equal(selectionIDs(),originalSelectionIDs);if(mode!=='market-unknown-dialog')assert.equal(JSON.stringify(fields(main)),initial);return;}assert.equal(response.ok,true,response.error);readerResponses.push(response);template=response.config;assert.equal(JSON.stringify(fields(main)),initial,'Optional discovery restores exact main controls.');assert.equal(w.VaultCapture.popup('Market Trend Filter'),undefined);assert.equal(filterSaves,0,'Discovery closes its owned dialog without committing changed settings.');if(!dailySeed&&mode!=='market-filter')assert.ok(symbolQueryClears>priorClears,'Native empty-query dismissal is exercised during filter discovery.');assert.equal(selectionIDs(),originalSelectionIDs,'Discovery preserves every original native symbol identity.');noSymbolMenus();}
  if(restoreRenko){
   assert.equal(template.stages.marketFilter.current.fields[0].value,'Renko');
   assert.equal(filterSaves,0);assert.equal(submissions,0);return;
  }
  if(mode==='symbol-catalogue'){
   const rs=L.main('Candle',true),assertPool=options=>{const native=options.filter(option=>option.label.startsWith('N catalogue '));assert.equal(native.length,200,'All 200 observed native symbols survive cross-role reuse.');assert.ok(native.every(option=>option.market==='NSE'&&!option.disabled&&option.sourceValue===option.label+'|catalogue:'+Number(option.label.slice(-3))),'A BSE duplicate name cannot disable an NSE source identity.');};let records=dailySeed?.records;
   if(!dailySeed){
    const found=await request({type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:rs.benchmarkIndex,market:'NSE',query:'N',session:template.session});assert.equal(found.ok,true,found.error);assert.equal(found.result.options.length,200,'Native search is not restricted to a 50-row preview.');assertPool(found.result.options);
    missingSymbols=true;const empty=await request({type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:rs.benchmarkIndex,market:'NSE',query:'Absent fictional benchmark',session:template.session});missingSymbols=false;assert.equal(empty.ok,true,empty.error);assert.equal(empty.result.options.length,0,'The exact empty query remains empty.');assertPool(empty.result.choiceCache.stages.momentum.symbolOptions[rs.benchmarkIndex]);
    const before=scans.symbols,retained=await request({type:'vault-runner-config',loadFilter:'relativeStrength'});assert.equal(retained.ok,true,retained.error);assert.equal(scans.symbols,before,'The current source seed is already known; no repeated symbol walk is needed.');assertPool(retained.config.stages.momentum.relativeStrength.options[rs.benchmarkIndex]);records=await persistedMenus([loaded,retained],{reorderStorage:true});
   }else{assert.notEqual(loaded.session,dailySeed.session);assertPool(template.stages.momentum.relativeStrength.options[rs.benchmarkIndex]);assert.equal(scans.symbols,0,'A fresh source document reuses the observed daily symbols.');}
   const cachedSymbols=[{value:'N catalogue 001',label:'N catalogue 001',sourceValue:'N catalogue 001|BSE:1',market:'BSE',disabled:false},{value:'Receipt only',label:'Receipt only',sourceValue:'Receipt only|NSE:receipt',market:'NSE',disabled:false}],read=await request({type:'vault-runner-config',loadFilter:'marketFilter',cachedChoices:dailySeed?records:[],cachedSymbols});assert.equal(read.ok,true,read.error);const mtf=L.marketFilter(read.config.stages.marketFilter.fields);
   for(const role of ['indexSymbolIndex','numeratorSymbolIndex','denominatorSymbolIndex']){const options=read.config.stages.marketFilter.options[mtf[role]];assertPool(options);assert.ok(options.some(option=>option.label==='Receipt only'&&option.sourceValue==='Receipt only|NSE:receipt'&&!option.disabled),'The coordinator query receipt is shared with each same-market filter role.');assert.ok(options.every(option=>option.market==='NSE'));}
   assert.equal(JSON.stringify(fields(main)),initial);assert.equal(selectionIDs(),originalSelectionIDs,'Search, empty results, cross-role reads and restored dialog preserve original native selections.');assert.equal(w.VaultCapture.popup('Market Trend Filter'),undefined);noSymbolMenus();assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(filterSaves,0);assert.equal(orderClicks,0);assert.equal(commits.length,0);
   if(!dailySeed)return await filterScenario(mode,{records,session:loaded.session});return;
  }
  if(mode==='symbol-no-match'){
   missingSymbols=true;const layout=L.main('Candle',true),before=JSON.stringify(fields(main)),priorIDs=selectionIDs(),read=await request({type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:layout.benchmarkIndex,market:'NSE',query:'Absent fictional benchmark',session:template.session});assert.equal(read.ok,true,read.error);assert.equal(read.result.options.length,0,'A stable native no-match result is a confirmed empty lookup.');assert.equal(JSON.stringify(fields(main)),before);assert.equal(selectionIDs(),priorIDs);noSymbolMenus();
   const normalized=S.template(template),experiment=E.create({id:'no-symbol-proof',name:'Missing source benchmark',baseline:S.configToBaseline({...S.defaults(normalized),'momentum.rs':true},normalized),dimensions:[],objective:'returns',minTrades:0}),priorCommits=commits.length;await assert.rejects(w.VaultRunner.apply(main,experiment,experiment.trials[0],'momentum'),/benchmark.*unavailable|ambiguous/i);assert.ok(noMatchLists>=2,'Read and choose both exercise the native empty-symbol shell.');assert.equal(nodes(main)[layout.benchmarkIndex].value,'Demo benchmark','Failed selection restores the original displayed source symbol.');assert.equal(selectionIDs(),priorIDs);assert.equal(commits.length,priorCommits);noSymbolMenus();assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(filterSaves,0);assert.equal(orderClicks,0);return;
  }
  if(mode==='rs-warm'){
   const records=await persistedMenus(readerResponses),before={...scans},connected=await request({type:'vault-runner-config',cachedChoices:records});assert.equal(connected.ok,true,connected.error);assert.equal(connected.choicesFromCache,true);assert.deepEqual(scans,before,'Normal RS-on reconnect reuses cached menus and benchmark metadata.');const layout=L.main('Candle',true),benchmark=connected.config.stages.momentum.options[layout.benchmarkIndex];assert.ok(benchmark.some(option=>option.label==='Demo benchmark'&&option.sourceValue==='Demo benchmark|momentum:benchmarkIndex'&&option.market==='NSE'));assert.equal(connected.config.stages.momentum.symbolQueries[layout.benchmarkIndex].query,'Demo benchmark');assert.equal(JSON.stringify(fields(main)),initial);assert.doesNotThrow(()=>S.template(connected.config));
   const NativeDate=w.Date,offset=36*60*60*1000;w.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[NativeDate.now()+offset]));}static now(){return NativeDate.now()+offset;}};const oldCounts={...scans},expired=await request({type:'vault-runner-config',loadFilter:'relativeStrength',cachedChoices:records});assert.equal(expired.ok,false);assert.match(expired.error,/new day has started/i);assert.deepEqual(scans,oldCounts,'Overnight optional reuse must reconnect before opening or walking stale controls.');const found=await request({type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:layout.benchmarkIndex,market:'NSE',query:'Demo benchmark',session:connected.session});assert.equal(found.ok,true,found.error);assert.ok(found.result.options.length);assert.equal(Object.hasOwn(found.result,'choiceCache'),false,'A fresh query cannot renew yesterday’s broader menus.');assert.equal(JSON.stringify(fields(main)),initial);assert.equal(selectionIDs(),originalSelectionIDs);assert.equal(submissions,0);assert.equal(filterSaves,0);return;
  }
  if(mode==='daily-cache'){
   if(!dailySeed){assert.ok(scans.groups>0&&scans.categories>0&&scans.symbols>=4);const records=await persistedMenus(readerResponses);assert.ok(records.some(record=>record.stages.marketFilter?.symbolQueries),'Optional symbol metadata crosses the actual durable boundary.');return await filterScenario(mode,{records,session:loaded.session});}
   assert.notEqual(loaded.session,dailySeed.session);assert.deepEqual(scans,{groups:0,categories:0,symbols:0},'A new document reuses native/private/Group and benchmark menus without rediscovery.');assert.ok(readerResponses.every(response=>response.choicesFromCache));assert.equal(template.stages.momentum.fields[12].value,'444');const layout=L.marketFilter(template.stages.marketFilter.current.fields);assert.equal(template.stages.marketFilter.current.fields[layout.methodValueIndices[0]].value,'27','Current filter inputs must come from the source, never stored menus.');assert.equal(selectionIDs(),originalSelectionIDs);assert.equal(filterSaves,0);assert.equal(submissions,0);
   const before={...scans},forced=await request({type:'vault-runner-config',loadFilter:'marketFilter',cachedChoices:dailySeed.records,forceChoices:true});assert.equal(forced.ok,true,forced.error);assert.equal(forced.choicesFromCache,false);assert.ok(scans.categories>before.categories&&scans.symbols>before.symbols,'Manual refresh bypasses durable and in-memory optional caches.');assert.equal(scans.groups,before.groups,'A filter refresh does not walk unrelated Group choices.');
   const normalized=S.template(template),config={...S.defaults(normalized),'momentum.rs':true},experiment=E.create({id:'daily-symbol-proof',name:'Cached choices require fresh selection',baseline:S.configToBaseline(config,normalized),dimensions:[],objective:'returns',minTrades:0}),priorCommits=commits.length,priorQueries=scans.symbols;changeSymbolIdentity=true;await assert.rejects(w.VaultRunner.apply(main,experiment,experiment.trials[0],'momentum'),/benchmark.*unavailable|ambiguous/i);assert.ok(scans.symbols>priorQueries,'Trial application must still query the real source before committing a cached benchmark.');assert.equal(commits.length,priorCommits);assert.equal(submissions,0);assert.equal(orderClicks,0);return;
  }
  if(mode==='market-late-symbol'){await sleep(350);assert.ok(lateSymbolReopens>=3,'Each benchmark lookup sees its delayed native response reopen after dismissal.');assert.ok(symbolQueryClears>=6,'Late result lists are dismissed through their own native empty query.');noSymbolMenus();assert.equal(JSON.stringify(fields(main)),initial);assert.equal(selectionIDs(),originalSelectionIDs);assert.equal(w.VaultCapture.popup('Market Trend Filter'),undefined);assert.equal(filterSaves,0);assert.equal(submissions,0);assert.equal(portfolios,0);return;}
  if(mode==='market-filter'){const history=[],observer=new w.MutationObserver(()=>history.push(hostStatus()));observer.observe(statusProbe.parentNode,{childList:true,subtree:true,characterData:true});const rejected=await request({type:'vault-runner-config',changes:{marketFilter:{999:'Invalid selector'}}});await sleep(0);observer.disconnect();assert.equal(rejected.ok,false);assert.match(rejected.error,/market trend selector cannot refresh/i);assert.ok(history.some(value=>/^Reading Market Trend Filter settings/.test(value)),'The rejected operation actually entered source filter discovery.');assert.equal(hostStatus(),'Could not load settings: '+rejected.error,'The source host must show the terminal error, not leave a completed request looking active.');assert.doesNotMatch(hostStatus(),/^Reading /);assert.equal(JSON.stringify(fields(main)),initial);assert.equal(w.VaultCapture.popup('Market Trend Filter'),undefined);assert.equal(filterSaves,0);assert.equal(submissions,0);}
  if(mode==='symbol-identity'){const layout=L.main('Candle',true),response=await request({type:'vault-runner-config',changes:{momentum:{[layout.benchmarkMarketIndex]:'All'}}});assert.equal(response.ok,true,response.error);template=response.config;const search=await request({type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:layout.benchmarkIndex,market:'All',query:'Demo benchmark',session:template.session});assert.equal(search.ok,true,search.error);template.stages.momentum.relativeStrength.options[layout.benchmarkIndex]=search.result.options;}
  if(['market-renko','market-renko-delayed'].includes(mode)){for(const key of ['modeIndex','exitModeIndex']){const layout=L.marketFilter(template.stages.marketFilter.fields),response=await request({type:'vault-runner-config',changes:{marketFilter:{[layout[key]]:'ATR'}}});assert.equal(response.ok,true,response.error);template=response.config;const updated=L.marketFilter(template.stages.marketFilter.fields);assert.equal(template.stages.marketFilter.fields[updated.modeIndex].value,'ATR','The second context refresh must retain the first chosen ATR mode.');if(key==='exitModeIndex')assert.equal(template.stages.marketFilter.fields[updated.exitModeIndex].value,'ATR');assert.equal(JSON.stringify(fields(main)),initial);assert.equal(filterSaves,0);}}
  if(mode==='market-context'){
   const layout=L.marketFilter(template.stages.marketFilter.fields),before=JSON.stringify(filterState);assert.equal(L.marketFilter(filterState).hasExit,false);
   const response=await request({type:'vault-runner-config',changes:{marketFilter:{[layout.rows[0].parentIndex]:'Popular'}}});assert.equal(response.ok,true,response.error);const changed=response.config.stages.marketFilter,expanded=L.marketFilter(changed.fields);assert.equal(changed.fields[expanded.rows[0].parentIndex].value,'Popular');assert.ok(changed.options[expanded.rows[0].childIndex].some(option=>option.label===expanded.rows[0].name+' popular'));assert.equal(JSON.stringify(filterState),before,'Reading an exit category from an Exit-only source must not save changed source settings.');assert.equal(JSON.stringify(fields(main)),initial);assert.equal(filterSaves,0);assert.equal(submissions,0);assert.equal(w.VaultCapture.popup('Market Trend Filter'),undefined);return;
  }
  if(mode==='market-retained'){
   const layout=L.marketFilter(template.stages.marketFilter.fields);for(const key of ['indexSymbolIndex','numeratorSymbolIndex','denominatorSymbolIndex']){const index=layout[key],query='Changed '+template.stages.marketFilter.fields[index].value,priorIDs=selectionIDs(),priorClears=symbolQueryClears,response=await request({type:'vault-runner-symbol-search',stage:'marketFilter',fieldIndex:index,market:'NSE',query,session:template.session});assert.equal(response.ok,true,response.error);template.stages.marketFilter.options[index].push(...response.result.options);assert.equal(JSON.stringify(fields(main)),initial);assert.equal(selectionIDs(),priorIDs,'Reading pending benchmark alternatives preserves original native identities.');assert.ok(symbolQueryClears>priorClears);noSymbolMenus();}
  }
  const normalized=S.template(template),config=S.defaults(normalized);assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(orderClicks,0);
  if(variantRS){
   const beforeCombined={...scans},combined=await request({
    type:'vault-runner-config',changes:{momentum:{0:rsChart}},includeRelativeStrength:true,
    cachedChoices:readerResponses.map(response=>response.choiceCache)
   });
   assert.equal(combined.ok,true,combined.error);
   assert.equal(combined.config.stages.momentum.relativeStrength.fields[0].value,rsChart);
   assert.equal(combined.relativeChoiceCache.stages.momentum.context.relativeStrength,true);
   assert.deepEqual(scans,beforeCombined,'A combined check uses both of today’s cached layouts.');
   assert.equal(JSON.stringify(fields(main)),initial);
   const benchmarkIndex=L.main(rsChart,true).benchmarkIndex;
   const seeded=await request({type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:benchmarkIndex,market:'NSE',query:'A',seedQueries:['A','B'],session:template.session});
   assert.equal(seeded.ok,true,seeded.error);
   assert.deepEqual(Array.from(seeded.result.seeded,entry=>[entry.query,entry.options[0].label]),[['A','A'],['B','B']]);
   assert.equal(JSON.stringify(fields(main)),initial);assert.equal(selectionIDs(),originalSelectionIDs);noSymbolMenus();
   let selectedTemplate=normalized;const saved=[];
   for(const [index,[on,category]]of [[true,'Pre'],[false,'Pre'],[true,'Popular']].entries()){
    if(category==='Popular'){const refreshed=await request({type:'vault-runner-config',changes:{momentum:{60:'Popular'}}});assert.equal(refreshed.ok,true,refreshed.error);selectedTemplate=S.template(refreshed.config);}
    const settings={...S.defaults(selectedTemplate),'momentum.rs':on,'momentum.rs.source':category,'momentum.rs.rule':category==='Popular'?'Relative Strength popular':'Demo relative rule'},study=E.create({id:'variant-rs-'+index,name:rsChart+' RS transition '+index,baseline:S.configToBaseline(settings,selectedTemplate,{id:'variant-rs-base-'+index,name:'RS controls',demo:false}),dimensions:[],objective:'returns',minTrades:0});memory['experiment:'+study.id]=study;
    await request({type:'vault-runner-wake'});await sleep(100);await coordinator.handle({action:'start',id:study.id,tabId:9},dashboard);await request({type:'vault-runner-wake'});
    for(let n=0;n<1200&&!['complete','needs-review'].includes(memory['experiment:'+study.id].status);n++)await sleep(100);
    const result=memory['experiment:'+study.id];assert.equal(result.status,'complete',JSON.stringify(result.trials.map(t=>({status:t.status,error:t.error}))));const trial=result.trials[0],run=memory['run:'+trial.runId];assert.ok(run);E.verifySettings(E.expected(study,trial),run);const actual=E.fields(run,'momentum'),shape=L.stage('momentum',actual);assert.equal(shape.relativeStrength,on);assert.equal(actual.length,on?62:58);for(const at of [shape.sizeIndex,shape.modeIndex])assert.ok(actual[at].label.startsWith('RS SB : / '+(on?category:'Public')+'i → '),'Preserve the actual source construction heading while comparing its semantic setting.');assert.equal(run.provenance,'recorded-at-submit');assert.equal(run.trades.rows.length,1);assert.equal(run.charts.length,6);assert.ok(run.experiment.evidence.strategySubmissionId);assert.ok(run.experiment.evidence.portfolioSubmissionId);saved.push(run);
   }
   assert.equal(submissions,3);assert.equal(portfolios,3);assert.equal(filterSaves,0);assert.equal(orderClicks,0);assert.equal(new Set(saved.map(r=>r.experiment.evidence.strategySubmissionId)).size,3);assert.equal(new Set(saved.map(r=>r.experiment.evidence.portfolioSubmissionId)).size,3);assert.equal(memory['runner:lease'],null);return;
  }
  if(mode==='market-delayed-symbol'){assert.ok(pendingSymbolShells>=3,'Every benchmark lookup exercised native transient loading.');assert.ok(staleSymbolLists>0,'A cached list was replaced by a spinner before fresh results.');assert.ok(Object.values(template.stages.marketFilter.options).flat().every(option=>!option.sourceValue?.includes('|stale:')),'Only the completed fresh list can supply symbol identities.');}
  if(mode==='relative-strength'){
   const layout=L.main('Candle',true),snapshot=JSON.stringify(fields(main)),priorIDs=selectionIDs(),priorClears=symbolQueryClears,result=await request({type:'vault-runner-symbol-search',stage:'momentum',fieldIndex:layout.benchmarkIndex,market:'All',query:'Demo benchmark',session:template.session});assert.equal(result.ok,true,result.error);assert.equal(result.result.options[0].market,'NSE');assert.equal(JSON.stringify(fields(main)),snapshot,'Symbol lookup restores off-state and retained settings.');assert.equal(selectionIDs(),priorIDs,'Searching another market restores the original committed symbol identity.');assert.ok(symbolQueryClears>priorClears);noSymbolMenus();
   const experiment=E.create({id:'filter-rs',name:'Relative Strength apply',baseline:S.configToBaseline(config,normalized,{id:'filter-base',name:'Filters'}),dimensions:[{key:'momentum.rs',values:[true,false]}],objective:'returns',minTrades:0});for(const trial of experiment.trials){await w.VaultRunner.apply(main,experiment,trial,'momentum');E.verify(E.fields(E.expected(experiment,trial),'momentum'),fields(main));}assert.ok(commits.some(commit=>commit.stage==='momentum'&&commit.index===layout.benchmarkIndex));assert.equal(fields(main).length,52);assert.equal(orderClicks,0);return;
  }
  if(mode==='symbol-identity'){
   const experiment=E.create({id:'filter-proof',name:'Changed benchmark proof',baseline:S.configToBaseline({...config,'momentum.rs':true,'momentum.rs.market':'All','momentum.rs.benchmark':'Demo benchmark'},normalized),dimensions:[],objective:'returns',minTrades:0}),priorCommits=commits.length;changeSymbolIdentity=true;await assert.rejects(w.VaultRunner.apply(main,experiment,experiment.trials[0],'momentum'),/benchmark.*unavailable|ambiguous/i);assert.equal(commits.length,priorCommits);changeSymbolIdentity=false;changeSymbolExchange=true;await assert.rejects(w.VaultRunner.apply(main,experiment,experiment.trials[0],'momentum'),/benchmark.*unavailable|ambiguous/i,'All-market lookup must still commit the saved exchange, even if source identity and caption are unchanged.');assert.equal(commits.length,priorCommits);assert.equal(submissions,0);assert.equal(orderClicks,0);return;
  }
  const alternateExit=L.marketActions.slice(2).includes(config['marketFilter.action'])?{'marketFilter.stop.enabled':true}:{};
 const finalConfig={...config,'momentum.market-filter':true,...alternateExit,...(mode==='combined'?{'momentum.rs':true}:{}),...(mode==='market-retained'?{'marketFilter.method':'D Smart','marketFilter.ema':37,'marketFilter.dsmart':41,'marketFilter.mast':53,'marketFilter.ktqp':67,'marketFilter.index.symbol':'Changed Demo index','marketFilter.numerator.symbol':'Changed Demo numerator','marketFilter.denominator.symbol':'Changed Demo denominator'}:{}),...(['market-renko','market-renko-delayed'].includes(mode)?{'marketFilter.brick.size':17,'marketFilter.exit.brick.size':21}:{})},plan=E.create({id:'filter-proof',name:'Verified filter submissions',baseline:S.configToBaseline(finalConfig,normalized,{id:'filter-baseline',name:'Filters',demo:false}),dimensions:[{key:'marketFilter.mode',values:['Index','RS']}],objective:'returns',minTrades:0});memory['experiment:'+plan.id]=plan;
  if(['market-renko','market-renko-delayed'].includes(mode)){filterState=L.projectMarketFilter(sourceTemplate.stages.marketFilter.fields,{mode:'Index',action:L.marketActions[2]});const layout=L.marketFilter(filterState);for(const index of [layout.modeIndex,layout.exitModeIndex])filterState[index].value='Percent';for(const index of [layout.sizeIndex,layout.exitSizeIndex])filterState[index].value='1';}
  for(let n=0;n<30&&!memory['runner:tab:9']?.ready;n++)await sleep(10);if(['market-slow-save','market-stuck-save','market-renko-delayed'].includes(mode)){await request({type:'vault-runner-wake'});await sleep(100);}await coordinator.handle({action:'start',id:plan.id,tabId:9},dashboard);await request({type:'vault-runner-wake'});for(let n=0;n<(mode==='market-stuck-save'?4000:1600)&&!['complete','needs-review'].includes(memory['experiment:'+plan.id].status);n++)await sleep(20);const result=memory['experiment:'+plan.id];
  if(mode==='market-stuck-save'){
   assert.equal(result.status,'needs-review');assert.match(result.trials[0].error,/could not confirm the Market Trend Filter save/);
   assert.equal(submissions,0);assert.equal(portfolios,0);assert.equal(filterSaves,1);assert.ok(E.canRetryUnsubmitted(result.trials[0]));return;
  }
  assert.equal(result.status,'complete',JSON.stringify(result.trials.map(t=>({status:t.status,error:t.error}))));assert.equal(submissions,2);assert.equal(portfolios,2);assert.equal(filterSaves,2);assert.equal(orderClicks,0);
  for(const trial of plan.trials){const run=memory['run:'+trial.runId];assert.ok(run);E.verifySettings(E.expected(plan,trial),run);assert.equal(run.parameters.strategy.auxiliarySettingsUncaptured,false);assert.ok(run.parameters.strategy.marketTrend.at);const layout=L.marketFilter(E.fields(run,'marketFilter'));assert.equal(E.fields(run,'marketFilter')[layout.rsModeIndex].checked,trial.patch['marketFilter.mode']==='RS');assert.ok(run.experiment.evidence.strategySubmissionId);}
  if(mode==='market-filter'){assert.ok(w.VaultCapture.getMarketTrend(),'The successful source Save has a current receipt.');const error=popup('Error');assert.equal(w.VaultCapture.getMarketTrend(),null,'A source error immediately makes the receipt unusable.');error.querySelector('.close-buton').click();assert.equal(w.VaultCapture.getMarketTrend(),null,'Dismissing a source error must not resurrect its earlier Save receipt.');for(const trial of plan.trials)E.verifySettings(E.expected(plan,trial),memory['run:'+trial.runId]);}
 }finally{try{noSymbolMenus();}finally{dom.window.close();}}
}
(async()=>{
 const readinessCases=['initial-options','field-drift','label-drift'];
 const cases=[
  ...['complete','delayed','empty','radar-empty','rejected','radar-rejected','execute',...searchCases].map(ruleCatalogue=>({vaultSetup:true,ruleCatalogue})),
  ...['blank','nonblank','delayed','late-restore','duplicate','overflow','missing',...readinessCases].map(groupCatalogue=>({vaultSetup:true,groupCatalogue})),
  {},{overlap:true},{changeLocked:true},{staleCompletion:true},{noRunning:true},{rejected:true},{reuseReport:true},{preexistingReport:true},
  {vaultSetup:true,bridge:true},{vaultSetup:true,closeAfterWake:true},{vaultSetup:true,closeStuckAfterWake:true},{vaultSetup:true,refreshParents:true},{vaultSetup:true,noOptionRefresh:true},
  {vaultSetup:true,emptyOptions:true,variableSet:'momentum'},{vaultSetup:true,missingGroup:true},{vaultSetup:true,changedOptions:true},{vaultSetup:true,driftDuringRun:true},{vaultSetup:true,variableSet:'momentum'},{vaultSetup:true,variableSet:'rules'},
  {vaultSetup:true,variableSet:'execution-context'},{vaultSetup:true,variableSet:'portfolio-sizing'},
  ...['P&F','Renko','cache','warm','warm-reversal','cache-reconnect'].map(chartCase=>({chartCase})),
  {vaultSetup:true,bridge:true,variableSet:'universe-timeframe'},{vaultSetup:true,bridge:true,changedGroupIdentity:true},
  ...['relative-strength','market-filter','market-manual','combined','symbol-identity','market-retained','market-context','market-renko','market-delayed-symbol','market-unknown-dialog','market-symbol-timeout'].map(filterCase=>({filterCase})),
  {chartCase:'daily-categories'},{filterCase:'daily-cache'},{vaultSetup:true,closeSlowAnimation:true},{vaultSetup:true,closeBlockedByChild:true},{filterCase:'market-late-symbol'},{filterCase:'rs-warm'},{filterCase:'symbol-no-match'},{chartCase:'daily-storage-order'},{filterCase:'symbol-catalogue'},{chartCase:'exit-context'},{chartCase:'dependent-timeout'},{chartCase:'daily-passive-state'},{chartCase:'saved-visited-layout'},
  ...['Candle','P&F','Renko'].flatMap(mainChart=>['Candle','P&F','Renko'].filter(exitChart=>mainChart!=='Candle'||exitChart!=='Candle').map(exitChart=>({variantLifecycle:{mainChart,exitChart}}))),
  ...['Absolute','ATR','ATR %'].map(mode=>({variantLifecycle:{mainChart:'Renko',exitChart:'Renko',mainMode:mode,exitMode:mode}})),
  {variantLifecycle:{mainChart:'P&F',exitChart:'Renko',failure:'stale'}},{variantLifecycle:{mainChart:'Renko',exitChart:'P&F',failure:'duplicate'}},{filterCase:'market-renko-delayed'},{filterCase:'relative-strength-pnf'},{filterCase:'relative-strength-renko'},{chartCase:'warm-slow-renko'}, {missingStart:true},
  {variantLifecycle:{mainChart:'Candle',exitChart:'P&F',groupDelay:6500,captureTiming:true}},{extendTimeout:true},{declineTimeout:true},{manualChangeWhileWaiting:true},
  {recoveryMode:'strategy'},{recoveryMode:'portfolio'},{variantLifecycle:{mainChart:'P&F',exitChart:'P&F',failure:'close-saved-report'}},{filterCase:'market-renko-restore'},{filterCase:'market-slow-save'},{filterCase:'market-stuck-save'},
  {variantLifecycle:{mainChart:'P&F',exitChart:'P&F',lateClose:true}},{extendTimeout:true,autoProgress:true},
  {stopLater:'confirmed'},{stopLater:'ignored'},{stopLater:'advance'}
 ];
 if(fromCase===1&&!requestedChart&&!requestedFilter&&!requestedCatalogue&&!process.argv.includes('--variations')&&!process.argv.includes('--readiness')){await backgroundFocusChecks();console.log('PASS: background focus, rule/symbol/filter routing and deadline checks (12 cases).');}
 const selected=cases.filter(o=>(!requestedChart||o.chartCase===requestedChart)&&(!requestedFilter||o.filterCase===requestedFilter)&&(!requestedCatalogue||o.ruleCatalogue===requestedCatalogue)&&(!process.argv.includes('--readiness')||readinessCases.includes(o.groupCatalogue))&&(!process.argv.includes('--catalogues')||o.ruleCatalogue)&&(!process.argv.includes('--groups')||o.groupCatalogue)&&(!process.argv.includes('--setup')||o.vaultSetup)&&(!process.argv.includes('--variations')||o.variableSet)&&(!process.argv.includes('--bridge')||o.bridge)&&(!process.argv.includes('--close')||o.closeAfterWake||o.closeStuckAfterWake||o.closeSlowAnimation||o.closeBlockedByChild));
 if(fromCase>selected.length)throw Error('Runner starting case exceeds the selected scenarios.');
 if(toCase!==Infinity&&toCase>selected.length)throw Error('Runner ending case exceeds the selected scenarios.');
 const lastCase=Math.min(toCase,selected.length);
 for(const [index,options]of selected.slice(fromCase-1,lastCase).entries()){
  const run=()=>options.variantLifecycle?variantLifecycle(options.variantLifecycle):options.filterCase?filterScenario(options.filterCase):options.chartCase?chartScenario(options.chartCase):scenario(options);
  if(options.chartCase==='warm-slow-renko'||options.variantLifecycle||['P&F','Renko','dependent-timeout','daily-passive-state','saved-visited-layout'].includes(options.chartCase)||['rs-warm','market-slow-save','market-stuck-save','market-renko-delayed','relative-strength-pnf','relative-strength-renko'].includes(options.filterCase))await withFixtureTime(run);else await run();console.log('PASS: runner '+(index+fromCase)+'/'+selected.length+' '+(Object.keys(options).length?JSON.stringify(options):'baseline sequence'));
 }
 console.log('PASS: '+(lastCase-fromCase+1)+' runner scenarios, including source receipts, empty-library setup, dependent rule refresh, group resolution, control read-back and rejection guards. Live GWT/extension acceptance remains separate.');
})().catch(e=>{console.error(e);process.exitCode=1;});
