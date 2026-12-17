'use strict';
const V=window.Vault, P=window.VaultPresentation, S=window.VaultStore;
const $=id=>document.getElementById(id);
let returnStudyId=null;
const libraryEmpty=$('detail').innerHTML;
function markNavigation(id){for(const key of ['experiments','analyze','new-test']){const node=$(key);if(node){if(key===id)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');}}}
let runs=[], benchmarks=[], selectedId=null, selectedSet=new Set(), activeSection='Statistics', chartUrls=[], isComparing=false;
function el(tag, text, cls) {const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function note(message,error=false){$('notice').textContent=message;$('notice').className='notice'+(error?' error':'');}
function format(n,suffix='',signed=false){return P.cell(n,{kind:suffix==='%'?'percent':'number',signed}).text;}
function download(name,content,type='application/json'){if(S.demo)name='demo-'+name;const url=URL.createObjectURL(new Blob([content],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function filename(run,ext){return `backtest-${run.id.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40)||'run'}.${ext}`;}
function cohort(run){const d=V.details(run);return [d.group,d.segment,d.timeframe,d.from,d.to].join(' | ');}
function table(headers,rows,{className='',name,sortable=false}={}) {
  const wrap=el('div',undefined,'table-wrap'),t=el('table',undefined,className),head=el('thead'),tr=el('tr');
  if(className==='comparison-table')t.style.width=`${220+(headers.length-1)*210}px`;
  if(name){t.setAttribute('aria-label',name);wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',name+' · scrollable table');}
  headers.forEach((h,i)=>{const th=el('th',h);th.scope='col';if(rows.some(r=>r[i]?.numeric))th.className='numeric';tr.append(th);});
  head.append(tr);t.append(head);const body=el('tbody');let order=null;
  const rendered=[];
  if(sortable)headers.forEach((h,i)=>{
    const th=tr.children[i],sort=button(h,()=>{
      order={index:i,direction:order?.index===i&&order.direction==='ascending'?'descending':'ascending'};
      [...tr.children].forEach((header,j)=>header.setAttribute('aria-sort',j===i?order.direction:'none'));
      const value=r=>{const c=r.data[i];return c&&typeof c==='object'?(c.sortValue??(c.numeric?null:c.text)):c;};
      [...rendered].sort((a,b)=>P.compareValues(value(a),value(b),order.direction)).forEach(r=>body.append(r.node));
    },'table-sort');
    sort.setAttribute('aria-label',h);th.replaceChildren(sort);th.setAttribute('aria-sort','none');sort.title=h+' · click to sort ascending or descending';
  });
  rows.forEach(row=>{const r=el('tr');row.forEach(c=>{
    const data=c&&typeof c==='object'?c:{text:c};
    const td=el('td',undefined,[data.numeric?'numeric':'',data.tone||''].filter(Boolean).join(' '));
    if(data.title)td.title=data.title;
    if(data.badge)td.append(el('span',data.text,'state '+data.badge));else td.append(el('span',data.text??'—'));
    if(data.detail)td.append(el('small',data.detail,'cell-detail'));
    r.append(td);
  });rendered.push({data:row,node:r});body.append(r);});t.append(body);wrap.append(t);return wrap;
}
function renderParameters(target,run) {
  target.append(el('h3','Settings captured at submission'));
  if(!run.parameters)target.append(el('p','Submission settings are unavailable. Current inputs below are unverified reference values.','muted'));
  for(const stage of P.settings(run)) {
    const section=el('section',undefined,'parameter-stage');section.append(el('h3',stage.title));
    if(stage.snapshot.at)section.append(el('p','Recorded '+new Date(stage.snapshot.at).toLocaleString(),'meta'));
    const groups=el('div',undefined,'parameter-groups');
    for(const group of stage.groups) {
      const box=el('section',undefined,'parameter-group'+(['Strategies','Captured settings','Chart settings'].includes(group.name)?' wide':''));box.append(el('h4',group.name));
      const weighted=group.rows.some(row=>row.weight!==undefined);
      const data=group.rows.map(row=>{const status=P.state(row);return [row.label,{...P.settingValue(row),detail:row.detail},...(weighted?[P.cell(row.weight)]:[]),{text:status,badge:status==='On'?'on':status==='Off'?'off':'neutral'}];});
      box.append(table(weighted?['Setting','Period','Weight','State']:['Setting','Value','State'],data,{className:'settings-table'+(weighted?' weighted':''),name:stage.title+' · '+group.name}));groups.append(box);
    }
    section.append(groups);
    const raw=el('details',undefined,'source-fields');raw.append(el('summary',`Original captured fields (${stage.snapshot.fields.length})`),el('p','Original labels and values are retained in the JSON archive.','muted'),table(['#','Original context','Value','State'],stage.snapshot.fields.map(f=>[P.cell(f.index+1,{kind:'count'}),f.label,f.value,[f.checked===true?'Checked':f.checked===false?'Unchecked':'',f.disabled?'Disabled':''].filter(Boolean).join(' · ')]),{className:'source-table'}));section.append(raw);target.append(section);
  }
}
function button(label,fn,cls='secondary'){const b=el('button',label,cls);b.onclick=fn;return b;}
function fullExport(list,includeBenchmarks=false,experiments=[],researchPlans=[]){return JSON.stringify({...(researchPlans.length?{researchPlans}:{}),...(experiments.length?{experiments}:{}),format:'definedge-backtest-vault',version:(experiments.length||researchPlans.length)?2:1,exportedAt:new Date().toISOString(),runs:list,...(includeBenchmarks&&benchmarks.length?{benchmarks}: {})},null,2);}
function filtered(){const query=$('search').value.toLowerCase(),c=$('cohort').value,risk=$('risk').value;return runs.filter(r=>(!query||JSON.stringify([r.name,V.details(r),r.parameters,r.observedMain,r.notes]).toLowerCase().includes(query))&&(!c||cohort(r)===c)&&(risk===''||(V.metrics(r).drawdown!==null&&V.metrics(r).drawdown<=Number(risk)))).sort((a,b)=>{const key=$('sort').value;if(key==='savedAt')return String(b.savedAt).localeCompare(String(a.savedAt));const x=V.metrics(a)[key],y=V.metrics(b)[key];if(x===null)return y===null?0:1;if(y===null)return -1;return key==='drawdown'?x-y:y-x;});}
function chartType(run){return run.parameters?.strategy?.main?.fields?.find(f=>f.index===0&&/Chart/i.test(f.label))?.value||'Chart not recorded';}
function openRun(run,focus=false){selectedId=run.id;isComparing=false;renderList();renderRun(run);if(focus){$('detail').focus({preventScroll:true});if(window.matchMedia?.('(max-width:850px)').matches)$('detail').scrollIntoView({block:'start'});}}
function updateSelection(){
 const size=selectedSet.size,visible=new Set(filtered().map(r=>r.id)),hidden=[...selectedSet].filter(id=>!visible.has(id)).length;
 $('compare').disabled=size<2;$('compare').textContent='Compare selected ('+size+')';
 $('clear-selection').disabled=!size;$('summary').textContent=size>=2?'Export selected CSV':'Export library CSV';
 $('backup').disabled=false;$('summary').disabled=!(size>=2||filtered().length);
 $('selection-note').textContent=size?size+' selected'+(hidden?' · '+hidden+' hidden by filters':''):'Select two or more runs.';
}
function renderList(){
 const list=$('list');list.replaceChildren();const displayed=filtered();
 $('count').textContent=runs.length+' saved runs · '+displayed.length+' shown';
 if(!displayed.length){const empty=el('div',undefined,'empty-list');empty.append(el('p',runs.length?'No runs match these filters.':'Your library is ready for its first run.'));if(runs.length)empty.append(button('Clear filters',()=>$('clear-filters').click()));else empty.append(el('p','Choose New test to set up and run your first backtest from Vault.'));list.append(empty);}
 for(const r of displayed){
  const row=el('div',undefined,'run'+(r.id===selectedId&&!isComparing?' selected':''));
  const checkbox=el('input');checkbox.type='checkbox';checkbox.checked=selectedSet.has(r.id);checkbox.setAttribute('aria-label','Select '+r.name+' for comparison');
  checkbox.onchange=()=>{checkbox.checked?selectedSet.add(r.id):selectedSet.delete(r.id);updateSelection();if(isComparing){if(selectedSet.size>=2)compare();else openRun(r);}};
  const body=el('div'),meta=el('div',undefined,'run-meta');meta.append(el('span',chartType(r),'chart-type'));body.append(meta,button(r.name||r.id,()=>openRun(r,true),'open'));
  const d=V.details(r),m=V.metrics(r);body.append(el('p',d.group||'Group not captured'),el('p',(d.from||'?')+' — '+(d.to||'?')));
  const values=el('div',undefined,'run-metrics'),ret=el('strong',format(m.returns,'%',true),m.returns===null?'':m.returns<0?'negative':'positive'),dd=el('span',format(m.drawdown,'%'));ret.append(el('small','Gross return'));dd.append(el('small','Max drawdown'));values.append(ret,dd);body.append(values);
  const issues=V.assessment(r);body.append(el('span',issues.length?'Review capture':r.demo?'Fictional demo':'Settings recorded',issues.length?'tag warn':r.demo?'tag synthetic':'tag'));row.append(checkbox,body);list.append(row);
 }
 updateSelection();
}
function overviewChart(run){
 const c=run.charts.find(c=>/equity|capital/i.test(c.title))||run.charts[0];if(!c)return null;
 try{const url=URL.createObjectURL(new Blob([V.safeSvg(c.svg)],{type:'image/svg+xml'}));chartUrls.push(url);const box=el('section',undefined,'overview-chart'),head=el('div',undefined,'chart-label'),img=el('img');img.src=url;img.alt=c.title||'Archived chart';head.append(el('h3',c.title||'Archived chart'),button('View charts',()=>{activeSection='Charts';renderRun(run);}));box.append(head,el('p',run.demo?'Synthetic data · illustration only':'Original chart snapshot · static'),img);return box;}catch{return el('p','Chart preview unavailable. Open Charts for details.','issues');}
}
function revokeCharts(){chartUrls.forEach(URL.revokeObjectURL);chartUrls=[];}
function renderRun(r){markNavigation(null);window.VaultExperimentsUI?.dispose();document.body.classList.remove('analysis-mode');isComparing=false;revokeCharts();const target=$('detail');target.replaceChildren();const head=el('div',undefined,'detail-head'),title=el('div');title.append(el('p',r.demo?'FICTIONAL DEMO RUN':'SAVED RUN','eyebrow'),el('h2',r.name||r.id));const context=el('div',undefined,'run-context'),d=V.details(r);[chartType(r),d.group,d.timeframe].filter(Boolean).forEach(value=>context.append(el('span',value,'context-chip')));title.append(context,el('p',`${d.from||'?'} — ${d.to||'?'} · Saved ${new Date(r.savedAt).toLocaleDateString()}`,'meta'));const actions=el('div',undefined,'actions');if(returnStudyId)actions.append(button('Back to study',()=>showExperiments(null,false,returnStudyId),'primary'));if(window.VaultExperimentsUI)actions.append(button('Use these settings',()=>showExperiments(r)));actions.append(button('Export run',()=>download(filename(r,'json'),fullExport([r]))),button('Print report',()=>{activeSection='All';renderRun(r);window.print();}));head.append(title,actions);target.append(head);
  const metrics=V.metrics(r),cards=el('div',undefined,'metrics');for(const [key,label,suffix] of [['returns','Gross total return','%'],['drawdown','Max drawdown','%'],['growth',metrics.growthLabel,'%'],['trades','Reported trades','']]){const c=el('div',undefined,'metric'),value=P.metric(label+(suffix?' (%)':''),metrics[key]);c.append(el('strong',value.text,value.tone),el('span',label));if(metrics[key]===null)c.append(el('small',key==='growth'?'Neither value provided by source':'Not provided by source'));cards.append(c);}target.append(cards);
  const issues=V.assessment(r);if(issues.length){const box=el('div',undefined,'issues');issues.forEach(i=>box.append(el('p',i)));target.append(box);}
  const tabs=el('div',undefined,'tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Run sections');
  const names=['Statistics','Parameters','Charts','Trades','Notes','All'];
  for(const name of names){const b=button(name,()=>{activeSection=name;renderRun(r);document.getElementById('tab-'+name).focus({preventScroll:true});},name===activeSection?'active':'');b.id='tab-'+name;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(name===activeSection));b.setAttribute('aria-controls','run-panel');b.tabIndex=name===activeSection?0:-1;b.onkeydown=event=>{const i=names.indexOf(name),next=event.key==='ArrowRight'?(i+1)%names.length:event.key==='ArrowLeft'?(i+names.length-1)%names.length:event.key==='Home'?0:event.key==='End'?names.length-1:null;if(next!==null){event.preventDefault();activeSection=names[next];renderRun(r);$('tab-'+activeSection).focus({preventScroll:true});}};tabs.append(b);}target.append(tabs);
  const panel=el('div');panel.id='run-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','tab-'+activeSection);panel.tabIndex=0;target.append(panel);
  const sections=activeSection==='All'?['Statistics','Parameters','Charts','Trades','Notes']:[activeSection];
  for(const section of sections){const target=panel;if(section==='Statistics'){const grid=el('div',undefined,'overview-grid'),left=el('div'),stats=el('section',undefined,'overview-stats'),chart=overviewChart(r);stats.append(el('h3','Quick stats'),table(['Metric','Value'],r.quickStats.map(x=>[x.label,P.metric(x.label,x.value)]),{className:'metric-table',name:'Quick stats'}));if(chart){left.append(chart);grid.append(left,stats);}else grid.append(stats);target.append(grid);for(const [i,s] of r.statistics.entries()){const detail=el('details');detail.open=activeSection==='All';detail.append(el('summary',s.title==='Statistics'?`Statistics ${i+1}`:s.title),table(['Metric','Value'],s.rows.map(row=>[row[0],P.metric(row[0],row[1])]),{className:'metric-table',name:s.title}));target.append(detail);}if(r.monthly?.length){target.append(el('h3','Monthly returns'));const data=r.monthly.flat();const header=data.find(x=>x[0]==='Year');target.append(table(header||['Year','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Total'],data.filter(x=>x[0]!=='Year').map(row=>row.map((value,i)=>i===0?P.cell(value,{kind:'text'}):P.cell(value,{signed:true}))),{className:'monthly-table',name:'Monthly returns'}));}}
    if(section==='Parameters')renderParameters(target,r);
    if(section==='Charts'){target.append(el('h3','Archived chart graphics'));target.append(el('p','These are snapshots of Definedge’s charts. Hover data and underlying price series are not included.','muted'));if(r.charts.length&&!r.demo&&!r.chartCaptureVersion)target.append(el('p','This report was saved before Vault checked whether chart graphics had finished drawing. Some graphics may be incomplete.','muted'));if(!r.charts.length)target.append(el('p','No chart graphics were captured.'));r.charts.forEach((c,i)=>{try{const svg=V.safeSvg(c.svg),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));chartUrls.push(url);const figure=el('figure',undefined,'chart'),img=el('img');img.src=url;img.alt=c.title||`Chart ${i+1}`;const cap=el('figcaption',img.alt);cap.append(button('Save SVG',()=>download(`backtest-${r.id.slice(0,8)}-chart-${i+1}.svg`,svg,'image/svg+xml')));figure.append(cap,img);target.append(figure);}catch{target.append(el('p',`Chart ${i+1} could not be rendered safely.`,'issues'));}});}
    if(section==='Trades'){target.append(el('h3',`${r.trades.rows.length} archived trades`),button('Export trades CSV',()=>download(filename(r,'trades.csv'),V.csv([r.trades.headers,...r.trades.rows]),'text/csv;charset=utf-8')));const qty=r.trades.headers.findIndex(h=>/^qty$/i.test(h));const zeros=qty<0?0:r.trades.rows.filter(row=>V.number(row[qty])===0).length;if(zeros)target.append(el('p',`${zeros} trades have quantity zero in the website’s report. They are preserved in this archive.`,'issues'));target.append(table(r.trades.headers,r.trades.rows.map(row=>row.map((value,i)=>P.tradeCell(r.trades.headers[i],value))),{className:'trades-table',name:'Archived trades',sortable:true}));}
    if(section==='Notes'){const nameLabel=el('label','Run name'),name=el('input');name.value=r.name||'';nameLabel.append(name);const box=el('div',undefined,'note-box'),label=el('label','Research notes'),area=el('textarea');area.value=r.notes||'';label.append(area);box.append(label);target.append(nameLabel,box,button('Save name & notes',async()=>{try{const updated={...r,name:name.value.trim()||r.id,notes:area.value};await S.put(updated);Object.assign(r,updated);renderList();renderRun(r);note(S.demo?'Demo notes saved temporarily. Reloading resets them.':'Name and notes saved. Export a fresh backup to preserve these changes.');}catch(e){note('Notes could not be saved: '+e.message,true);}}));}
  }
}
function compare(){document.body.classList.remove('analysis-mode');const chosen=runs.filter(r=>selectedSet.has(r.id));if(chosen.length<2)return;isComparing=true;revokeCharts();renderList();const target=$('detail'),head=el('div',undefined,'comparison-intro'),title=el('div');title.append(el('p',S.demo?'FICTIONAL DEMO · SIDE BY SIDE':'SIDE BY SIDE','eyebrow'),el('h2',chosen.length+' backtests compared'));head.append(title,button('Explain comparison',()=>showIntelligence(chosen)),button('Back to run',()=>openRun(runs.find(r=>r.id===selectedId)||chosen[0],true)));target.replaceChildren(head);const chips=el('div',undefined,'selection-chips');chosen.forEach(r=>chips.append(button('Remove '+r.name,()=>{selectedSet.delete(r.id);if(selectedSet.size>=2)compare();else openRun(chosen.find(x=>x.id!==r.id)||r);})));target.append(chips);if(new Set(chosen.map(cohort)).size>1)target.append(el('p','These runs have different periods, universes or timeframes. Use the period & universe filter before interpreting a ranking.','issues'));
  if(chosen.some(r=>V.assessment(r).length))target.append(el('p','Some selected runs have capture warnings. Review each run before treating its settings as verified.','issues'));
  const labels={returns:'Gross return (%)',drawdown:'Max drawdown (%)',growth:'CAGR / annualized return (%)',trades:'Trades',win:'Win ratio (%)',capital:'Initial capital',final:'Final capital'};
  const data=[['Period & universe',...chosen.map(cohort)],...Object.keys(labels).map(k=>[labels[k],...chosen.map(r=>{const m=V.metrics(r),value=P.metric(labels[k],m[k]);return k==='growth'?{...value,detail:m.growth===null?'Not provided by source':m.growthLabel}:value;})])];target.append(el('h3','Reported performance'),table(['Metric',...chosen.map(r=>r.name)],data,{className:'comparison-table',name:'Reported performance'}));
  target.append(el('h3','Maximum drawdown (%)'));const bars=el('div',undefined,'barplot'),max=Math.max(1,...chosen.map(r=>V.metrics(r).drawdown||0));for(const r of chosen){const value=V.metrics(r).drawdown,row=el('div',undefined,'barrow'),track=el('div',undefined,'bartrack'),fill=el('div',undefined,'barfill');fill.style.width=`${Math.max(0,(value||0)/max)*100}%`;track.append(fill);row.append(el('span',r.name),track,el('strong',format(value,'%')));bars.append(row);}target.append(bars);
  const fieldMaps=chosen.map(P.parameterMap);const keys=[...new Set(fieldMaps.flatMap(m=>[...m.keys()]))];const different=keys.filter(k=>new Set(fieldMaps.map(m=>m.get(k)?.signature||'Not captured')).size>1);target.append(el('h3','Different settings'),different.length?table(['Setting',...chosen.map(r=>r.name)],different.map(k=>[fieldMaps.find(m=>m.has(k)).get(k).label,...fieldMaps.map(m=>m.get(k)?.text||'Not captured')]),{className:'comparison-table',name:'Different settings'}):el('p','No differences found in the captured fields.'));
}
async function refresh(){[runs,benchmarks]=await Promise.all([S.all(),S.allBenchmarks?.()||Promise.resolve([])]);const old=$('cohort').value;$('cohort').replaceChildren(new Option('All periods & universes',''));[...new Set(runs.map(cohort))].sort().forEach(c=>$('cohort').add(new Option(c,c)));$('cohort').value=[...$('cohort').options].some(o=>o.value===old)?old:'';renderList();}
for(const id of ['search','cohort','sort','risk'])$(id).addEventListener('input',renderList);
$('compare').onclick=()=>{compare();$('detail').focus({preventScroll:true});if(window.matchMedia?.('(max-width:850px)').matches)$('detail').scrollIntoView({block:'start'});};
$('import-trigger').onclick=()=>$('import').click();
if($('empty-import'))$('empty-import').onclick=()=>$('import').click();
$('help').onclick=()=>$('guide').showModal();
$('close-guide').onclick=()=>$('guide').close();
$('clear-filters').onclick=()=>{for(const id of ['search','cohort','risk'])$(id).value='';$('sort').value='savedAt';renderList();};
$('clear-selection').onclick=()=>{selectedSet.clear();if(isComparing&&runs.length)openRun(runs.find(r=>r.id===selectedId)||runs[0]);else renderList();};
if(S.demo){document.querySelector('.brand').href='?demo=1';$('demo-banner').hidden=false;$('mode-label').textContent='Demo mode';$('mode-label').classList.add('demo');$('demo-link').hidden=false;$('demo-link').href='index.html';$('import-trigger').disabled=true;$('import-trigger').title='Open your local archive to import a backup.';note('');}
$('reset-demo').onclick=async()=>{window.VaultExperimentsUI?.dispose();window.VaultExperimentsUI?.resetDraft?.(S);await S.reset();selectedSet.clear();selectedId=null;activeSection='Statistics';for(const id of ['search','cohort','risk'])$(id).value='';$('sort').value='savedAt';await refresh();const first=filtered()[0];selectedId=first.id;renderList();renderRun(first);note('Demo reset. All records are fictional.');};
$('backup').onclick=async()=>{try{await refresh();const experiments=await S.allExperiments?.()||[];download(`backtest-vault-${new Date().toISOString().slice(0,10)}.json`,fullExport(runs,true,experiments,await window.VaultResearchSession?.research.all()||[]));}catch(e){note('Backup failed: '+e.message,true);}};
$('summary').onclick=()=>{const list=selectedSet.size>=2?runs.filter(r=>selectedSet.has(r.id)):filtered(),maps=list.map(P.parameterMap),keys=[...new Set(maps.flatMap(m=>[...m.keys()]))];const headers=['Run ID','Run name','Saved at','Group','From','To','Timeframe','Gross return (%)','Max drawdown (%)','CAGR / annualized return (%)','Return measure','CAGR (%)','Annualized return (%)','Reported trades','Captured trades','Win ratio (%)','Initial capital','Final capital','Settings provenance','Capture warnings','Notes',...keys.map(k=>maps.find(m=>m.has(k)).get(k).label)];const fixed=n=>n===null?'':n.toFixed(2);const rows=list.map((r,i)=>{const d=V.details(r),m=V.metrics(r);return [r.id,r.name,r.savedAt,d.group,d.from,d.to,d.timeframe,fixed(m.returns),fixed(m.drawdown),fixed(m.growth),m.growth===null?'':m.growthLabel,fixed(m.cagr),fixed(m.annualized),m.trades,r.trades.rows.length,fixed(m.win),fixed(m.capital),fixed(m.final),r.provenance,V.assessment(r).join('; '),r.notes,...keys.map(k=>maps[i].get(k)?.text||'')];});download('backtest-comparison.csv',V.csv([headers,...rows]),'text/csv;charset=utf-8');};
$('import').onchange=async event=>{if(S.demo){note('Open your local archive to import a backup.');event.target.value='';return;}try {const staged=[],stagedBenchmarks=[],stagedExperiments=[],stagedResearch=[];for(const file of event.target.files){if(file.size>100*1024*1024)throw new Error('Import files must be smaller than 100 MB.');const data=JSON.parse(await file.text());if(data.researchPlans!==undefined){if(!Array.isArray(data.researchPlans)||!window.VaultResearchSession)throw Error("Research plan validation is unavailable.");for(const p of data.researchPlans)stagedResearch.push(window.VaultResearch.validateProtocol(p));}if(data.experiments!==undefined){if(!Array.isArray(data.experiments)||!window.VaultExperiments)throw Error('Invalid experiment collection.');for(const e of data.experiments)stagedExperiments.push(window.VaultExperiments.restored(e));}if(data.benchmarks!==undefined){if(!Array.isArray(data.benchmarks))throw new Error('Invalid benchmark collection.');for(const b of data.benchmarks){if(!window.VaultIntelligence)throw new Error('Benchmark validation is unavailable.');window.VaultIntelligence.validateBenchmark(b);stagedBenchmarks.push(b);}}const incoming=Array.isArray(data.runs)?data.runs:[data];for(const r of incoming){V.validate(r);r.charts=r.charts.map(c=>({...c,svg:V.safeSvg(c.svg)}));staged.push(r);}}if(stagedResearch.length)await window.VaultResearchSession.research.importBackup({format:"backtest-vault-research",version:1,protocols:stagedResearch});const ids=new Set(runs.map(r=>r.id));let added=0;for(const r of staged){if(ids.has(r.id))continue;await S.put(r);ids.add(r.id);added++;}const benchmarkIds=new Set(benchmarks.map(b=>b.id));let benchmarkAdded=0;for(const b of stagedBenchmarks){if(benchmarkIds.has(b.id))continue;await S.putBenchmark(b);benchmarkIds.add(b.id);benchmarkAdded++;}const experimentIds=new Set((await S.allExperiments?.()||[]).map(e=>e.id));for(const e of stagedExperiments){if(experimentIds.has(e.id))continue;await S.putExperiment(e);experimentIds.add(e.id);}await refresh();if(added&&!selectedId&&runs.length)openRun(filtered()[0]);note(`Imported ${added} runs and ${benchmarkAdded} benchmarks. Existing IDs were kept unchanged.`);}catch(e){await refresh();note(`Import stopped: ${e.message}`,true);}finally{event.target.value='';}};
window.addEventListener('focus',()=>refresh().catch(e=>note(e.message,true)));
refresh().then(()=>{
 const query=new URLSearchParams(location.search);
 // A capture link identifies its own durable report, never the newest run.
 if(query.has('run')){
  const run=runs.find(r=>r.id===query.get('run'));
  if(run){openRun(run,true);return;}
  note('This saved report was not found in this archive. Choose another run from the library or import its backup.',true);
  $('detail').replaceChildren(el('h2','Saved report unavailable'),el('p','Your other saved runs are still available in the run library.'));
  return;
 }
 const view=query.get('view');if(view==='analysis'){showIntelligence();return;}if(view==='experiments'||view==='studies'||(!view&&!S.demo)){showExperiments();return;}if(view==='setup'){showExperiments(null,true);return;}if(runs.length){const first=filtered()[0];selectedId=first.id;renderList();renderRun(first);}
}).catch(e=>note(`Local storage could not be opened: ${e.message}`,true));
async function showIntelligence(chosen){returnStudyId=null;markNavigation('analyze');window.VaultExperimentsUI?.dispose();try{await refresh();document.body.classList.add('analysis-mode');revokeCharts();isComparing=false;const scope=chosen||runs;window.VaultIntelligenceUI.render({target:$('detail'),runs:scope,benchmarks,store:S,table,preferences:await S.getTablePreferences?.(),onOpen:r=>openRun(r,true),onExit:()=>showLibrary(),onNotice:note,onBenchmarksChanged:refresh,download});$('detail').focus({preventScroll:true});$('detail').scrollIntoView({block:'start'});}catch(e){note('Analysis could not be opened: '+e.message,true);}}
$('analyze').onclick=()=>showIntelligence();

async function showLibrary(){window.VaultExperimentsUI?.dispose();returnStudyId=null;markNavigation(null);await refresh();document.body.classList.remove('analysis-mode');if(runs.length)openRun(runs.find(r=>r.id===selectedId)||runs[0],true);else{$('detail').innerHTML=libraryEmpty;$('empty-new-test').onclick=()=>showExperiments(null,true);$('empty-import').onclick=()=>$('import').click();}window.scrollTo?.({top:0});}
async function showExperiments(baselineRun,startNew=false,studyId=null){
 if(baselineRun?.parameters?.strategy?.auxiliarySettingsUncaptured){
  note('This report is saved, but its Market Trend Filter settings are missing. Choose another report to copy settings or open My studies to resume an existing study.',true);
  $('notice').scrollIntoView({block:'nearest'});return;
 }
 try{
  await refresh();returnStudyId=null;markNavigation(startNew?'new-test':'experiments');document.body.classList.add('analysis-mode');revokeCharts();isComparing=false;
  await window.VaultExperimentsUI.render({target:$('detail'),store:S,runs,onOpen:(r,id)=>{returnStudyId=id;openRun(r,true);},onExit:()=>showLibrary(),onNotice:note,table,download,baselineRun,startNew,studyId});
  if($('notice').classList.contains('error'))note('');
  $('detail').focus({preventScroll:true});$('detail').scrollIntoView({block:'start'});
 }catch(e){note((baselineRun?'Could not copy these settings: ':'Studies could not be opened: ')+e.message,true);}
}
document.querySelector('.brand').onclick=event=>{event.preventDefault();void showExperiments();};
if($('experiments'))$('experiments').onclick=()=>showExperiments();
if($('new-test'))$('new-test').onclick=()=>showExperiments(null,true);
if($('empty-new-test'))$('empty-new-test').onclick=()=>showExperiments(null,true);

if(window.VaultResearchUI)window.VaultResearchSession=window.VaultResearchUI.init({store:S,onStudy:id=>showExperiments(null,false,id),onRun:r=>openRun(r,true),onNotice:note});
