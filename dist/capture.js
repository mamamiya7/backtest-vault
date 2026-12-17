(() => {
  'use strict';
  const V = window.Vault;
  const visible = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const text = e => V.clean(e?.textContent);
  const caption = p => text(p?.querySelector('.caption'));
  const popup = title => [...document.querySelectorAll('.popupContent')].find(p => visible(p) && caption(p) === title);
  const main = () => [...document.querySelectorAll('.account-right')].find(p => visible(p) && p.textContent.includes('Retracement') && p.textContent.includes('Period'));
  const onMomentum = () => !!main() && document.body.innerText.includes('Momentum Trading BackTesting');
  let manualStrategy = null, strategy = null, portfolio = null, busy = false, sawRunning = false, sawCleared = false, lastReport = null, pendingRun = null;
  let reportsAtSubmit = new Set(), portfolioLinked = false, marketTrendReceipt = null;
  let savedReports=new WeakMap(), reportGeneration=0, pendingReport=null, openingVault=false, capturingReport=null;
  const reportLinks = new WeakMap();
  const forgetSavedReports=()=>{savedReports=new WeakMap();reportGeneration++;};
  const reports = () => [...document.querySelectorAll('.popupContent')].filter(p=>caption(p)==='Portfolio Backtesting Report');
  const running = () => [...(main()?.querySelectorAll('button') || [])].some(b=>visible(b)&&/Cancel BackTest/i.test(text(b)));
  const completed = () => !!main()?.innerText.includes('BackTest Completed.');
  const now = () => new Date().toISOString();
  function fields(container) {
    if (!container) return [];
    return [...container.querySelectorAll('input,select,textarea')].filter(e => visible(e) && !['password','hidden','submit','button'].includes(e.type) && !e.closest('[role="tab"]')).map((e, i) => {
      const contexts = [];
      for (let p = e.parentElement; p && p !== container.parentElement; p = p.parentElement) {
        if (p.tagName !== 'TR') continue;
        const labels = [...p.children].map(cell => {
          const copy = cell.cloneNode(true);
          copy.querySelectorAll('table,input,select,textarea,button,svg').forEach(x => x.remove());
          return text(copy);
        }).filter(Boolean).join(' / ');
        if (labels) contexts.push(labels);
        if (contexts.length >= 2) break;
      }
      return {index:i, label:contexts.reverse().join(' → ') || e.getAttribute('aria-label') || e.placeholder || `Field ${i + 1}`, type:e.type || e.tagName.toLowerCase(), value:e.tagName === 'SELECT' ? [...e.selectedOptions].map(o=>text(o)).join('; ') : e.value, checked:['checkbox','radio'].includes(e.type) ? e.checked : null, disabled:e.disabled};
    });
  }
  function snapshot(container) {return {at:now(), fields:fields(container)};}
  // Keep only the latest manual draft per live form, in this tab. Never
  // substitute a draft for a closed dialog or a missing submission.
  let drafts=new WeakMap();
  const manualForms=new Map([['Market Trend Filter','filter'],['Momentum Trading BackTest','execution'],['Portfolio Backtesting','portfolio']]);
  function watchEdit(event){
    if(!event.isTrusted||busy||pendingRun||window.VaultRunner?.active||host.hidden)return;
    const target=event.target;
    const choice=event.type==='click'&&target.closest?.('.ind-list li');
    if(!choice&&!target.matches?.('input:not([type=password]):not([type=hidden]),select,textarea'))return;
    if(event.type==='click'&&!choice)return;
    const root=main();
    if(!root||popup('Portfolio Backtesting Report'))return;
    const form=choice?[...manualForms.keys()].map(popup).find(Boolean)||root:target.closest('.popupContent')||root;
    const stage=form===root?'strategy':manualForms.get(caption(form));
    if(!stage||(!choice&&!form.contains(target)))return;
    const draft=drafts.get(form)||{};
    drafts.set(form,draft);
    clearTimeout(draft.timer);
    draft.timer=setTimeout(()=>{
      if(drafts.get(form)!==draft||!form.isConnected||!visible(form)||main()!==root||busy||pendingRun||window.VaultRunner?.active||popup('Error')||running())return;
      draft.snapshot=snapshot(form);
      if(stage==='filter'){
        try{window.VaultSourceLayouts.stage('marketFilter',draft.snapshot.fields);}
        catch{status('Waiting for the full Market Trend Filter controls before recording.');return;}
        status('Recording filter edits. Click Save in RZone to confirm them.');
      }else if(stage==='strategy'&&filterButton(root)?.disabled===false&&!currentMarketTrend()){
        status('Recording manual strategy edits. BackTest will open the Market Trend Filter for confirmation.');
      }else status('Recording manual '+stage+' edits. '+draft.snapshot.fields.length+' fields detected. BackTest will confirm the final values.');
    },180);
  }
  function submittedSnapshot(form){
    const draft=drafts.get(form);
    if(!draft)return snapshot(form);
    clearTimeout(draft.timer);
    drafts.delete(form);
    // RZone can update dependent fields silently after a selection.
    return Object.assign(draft.snapshot||{},snapshot(form));
  }
  for(const type of ['input','change','click'])document.addEventListener(type,watchEdit,true);
  const filterButton = root => [...(root?.querySelectorAll('button')||[])].find(b=>visible(b)&&/^Market Trend Filter$/i.test(text(b)));
  let filterReview = null;
  function recordMarketTrend(container) {
    const observed=submittedSnapshot(container).fields;
    if(!window.VaultSourceLayouts)throw Error('Source layouts are unavailable.');
    window.VaultSourceLayouts.stage('marketFilter',observed);
    // The filter is a separate dialog. Changing the group or entry rules
    // afterwards does not change what RZone saved in that dialog.
    const root=main();
    marketTrendReceipt={at:now(),fields:observed,root,button:filterButton(root),chart:root?.querySelector('select')?.value};
  }
  function currentMarketTrend() {
    if(!marketTrendReceipt||popup('Market Trend Filter'))return null;
    const root=main(),button=filterButton(root);
    if(popup('Error')||!button||button.disabled||root!==marketTrendReceipt.root||button!==marketTrendReceipt.button||root.querySelector('select')?.value!==marketTrendReceipt.chart){
      marketTrendReceipt=null;
      return null;
    }
    return {at:marketTrendReceipt.at,fields:structuredClone(marketTrendReceipt.fields)};
  }
  function reviewBeforeSetup(event,button) {
    const root=main(),filter=filterButton(root);
    if(!root.contains(button)||!filter||filter.disabled||currentMarketTrend()||running()||popup('Error'))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    filterReview={root,button,filter,dialog:null,until:Date.now()+10000};
    status('Check the Market Trend Filter and click Save. Vault will then open BackTest settings.');
    filter.click();
    checkFilterReview();
  }
  function checkFilterReview() {
    const review=filterReview;
    if(!review)return;
    const dialog=popup('Market Trend Filter');
    if(popup('Error')||main()!==review.root||review.filter.disabled||window.VaultRunner?.active){
      filterReview=null;
      status('BackTest setup paused. Check the filter and click BackTest again.');
    }else if(dialog){
      review.dialog=dialog;
    }else if(review.dialog){
      filterReview=null;
      // Only resume the setup dialog. The user still submits the test.
      if(review.saved&&review.saved===marketTrendReceipt&&currentMarketTrend()&&review.root.contains(review.button)&&
          !review.button.disabled&&/^backtest$/i.test(text(review.button))&&![...document.querySelectorAll('.popupContent')].some(visible)){
        status('Market Trend Filter recorded. Review your BackTest settings.');
        review.button.click();
      }else status('BackTest setup paused. Save the Market Trend Filter and click BackTest again.');
    }else if(Date.now()>review.until){
      filterReview=null;
      status('Could not open the Market Trend Filter. Open it and click Save before BackTest.');
    }
  }
  function status(message,stage) {
    statusEl.textContent=message;
    const guide=stage&&V.recoveryGuide(pendingRun?'pending':stage,message);
    guidance.hidden=!guide;
    guidance.replaceChildren();
    if(!guide)return;
    const next=document.createElement('p'),more=document.createElement('details'),summary=document.createElement('summary'),steps=document.createElement('ol');
    next.textContent=guide.next;
    summary.textContent='How to recover';
    for(const step of guide.steps){
      const li=document.createElement('li');li.textContent=step;steps.append(li);
    }
    more.append(summary,steps);guidance.append(next,more);
  }
  function manualChime(kind){
    try{
      if(chrome.runtime?.id)void chrome.runtime.sendMessage({type:'vault-manual-chime',kind}).catch(()=>{});
    }catch{/* A disconnected tab can still offer a recovery backup. */}
  }
  const host = document.createElement('div'); host.id = 'definedge-backtest-vault';
  host.dataset.version = '0.19.0';
  host.style.cssText = 'position:fixed;right:16px;bottom:14px;z-index:2147483646;';
  const shadow = host.attachShadow({mode:'closed'});
  shadow.innerHTML = `<style>:host{font:14px system-ui;color:#f3f8fc}.bar{background:#112639;border:1px solid #34536e;border-radius:12px;padding:10px;box-shadow:0 6px 26px #0007;max-width:390px}button{font:600 14px system-ui;border:0;border-radius:7px;padding:9px 12px;cursor:pointer;background:#52d8ca;color:#072923;margin-right:6px}button.secondary{background:#2b455b;color:white}button:disabled{opacity:.5;cursor:wait}p{margin:8px 2px 0;line-height:1.35;font-size:13px}</style><div class="bar"><button id="save">Save backtest</button><button class="secondary" id="open">Open vault</button><p id="status" role="status">Recording settings when you run a backtest.</p></div>`;
  const statusEl = shadow.querySelector('#status');
  const guidance=document.createElement('section'),recoveryStyle=document.createElement('style');
  guidance.id='recovery-guide';guidance.hidden=true;guidance.setAttribute('aria-label','Recovery help');
  recoveryStyle.textContent=`
   #recovery-guide{background:#20394b;border:1px solid #527086;border-radius:12px;padding:9px 12px;margin-top:9px;max-height:40vh;overflow:auto;color:#eff9ff}
   #recovery-guide p{margin:0 0 5px;font-weight:600}
   #recovery-guide summary{cursor:pointer;color:#87ede1;font:600 13px system-ui;padding:3px 0}
   #recovery-guide ol{margin:4px 0 0;padding-left:19px;font:13px/1.45 system-ui}
   #recovery-guide li+li{margin-top:6px}
   @media(prefers-reduced-motion:no-preference){#recovery-guide:not([hidden]){animation:appear .2s ease-out}}
   @keyframes appear{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`;
  shadow.append(recoveryStyle);statusEl.after(guidance);
  const estimate=document.createElement('p');
  estimate.id='batch-progress';
  estimate.hidden=true;
  estimate.style.cssText='color:#85eee2;font-variant-numeric:tabular-nums';
  statusEl.after(estimate);
  let batch=null;
  function duration(seconds){
    const s=Math.ceil(seconds),minutes=Math.floor(s/60);
    if(minutes>=60)return Math.floor(minutes/60)+'h '+minutes%60+'m';
    return minutes?minutes+'m '+s%60+'s':s+'s';
  }
  function batchProgress(active){
    if(!active){
      batch=null;
      estimate.hidden=true;
      return;
    }
    const time=Date.now(),id=strategy?.id;
    if(batch&&batch.id===id&&time-batch.read<900)return;
    const match=main()?.innerText.match(/\bProcessing\s+([\d,]+)\s*\/\s*([\d,]+)/i);
    if(!match){estimate.hidden=true;return;}
    const [done,total]=match.slice(1).map(s=>Number(s.replaceAll(',','')));
    if(!total||!Number.isFinite(done)||done>total){estimate.hidden=true;return;}
    if(!batch||batch.id!==id||batch.total!==total||done<batch.done){
      // A tab attached midway can measure only progress observed since attachment.
      const observedStart=(!batch||batch.id!==id)&&strategy?.startedAt&&!strategy.completed;
      const start=observedStart?Date.parse(strategy.startedAt):time;
      batch={id,total,done,base:observedStart?0:done,start,changed:time};
    }
    if(batch.done!==done){batch.done=done;batch.changed=time;}
    batch.read=time;
    const elapsed=(time-batch.start)/1000,count=done-batch.base;
    let remaining='Estimating time…';
    if(done===total)remaining='Finishing calculation…';
    else if(time-batch.changed>=30000)remaining='Waiting for RZone to update…';
    else if(elapsed>=5&&count>=2){
      const seconds=elapsed*(total-done)/count;
      remaining='About '+duration(seconds)+' left';
    }
    estimate.textContent=done+' / '+total+' stocks · '+duration(elapsed)+' elapsed · '+remaining;
    estimate.hidden=false;
  }
  status('Ready to record manual edits and verify saved settings.');
  const saveButton = shadow.querySelector('#save');
  const openButton = shadow.querySelector('#open');
  const recoveryButton = document.createElement('button');
  recoveryButton.id='recovery'; recoveryButton.className='secondary'; recoveryButton.textContent='Download recovery backup'; recoveryButton.hidden=true;
  statusEl.before(recoveryButton);
  const disconnected = 'Vault is disconnected from this tab. Preserve any open report before refreshing.';
  const recoveryAdvice = () => pendingRun ? ' The captured run is held in this tab. Download recovery backup before refreshing, then use Import runs in Vault.' : '';
  function storageFailure(error) {
    const message=String(error?.message || error);
    return error?.code==='VAULT_DISCONNECTED' || /extension context invalidated/i.test(message) ? disconnected : 'Vault storage could not save this run: '+message;
  }
  async function verifyManualSettings(local,run){
    if(!run.parameters?.strategy||run.parameters.strategy.auxiliarySettingsUncaptured||typeof local.get!=='function')return '';
    const key='run:'+run.id;
    const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
      ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    try{
      const stored=(await local.get(key))[key];
      if(stored?.id!==run.id||canonical(stored.parameters)!==canonical(run.parameters))return ' Saved settings differ. Keep this report open and review the settings in Vault.';
      const {main,execution,marketTrend}=stored.parameters.strategy;
      const counts=[main,execution,stored.parameters.settings,marketTrend].filter(Boolean).map(stage=>stage.fields.length);
      if(!run.experiment)manualChime('complete');
      return ' Verified '+counts.reduce((a,b)=>a+b,0)+' saved fields across strategy, execution and portfolio'+(marketTrend?' including '+marketTrend.fields.length+' Market Trend Filter fields':'')+'.';
    }catch{return ' Could not verify the written settings. Review them in Vault.';}
  }
  async function persistPending(strict=false) {
    const run=pendingRun;
    try {
      const local=typeof chrome==='undefined'?null:chrome.storage?.local;
      if(typeof local?.set!=='function') {const error=new Error(disconnected);error.code='VAULT_DISCONNECTED';throw error;}
      status('Writing report to Vault…');
      await local.set({['run:'+run.id]:run});
      const verified=strict?'':await verifyManualSettings(local,run);
      if(pendingReport?.generation===reportGeneration)savedReports.set(pendingReport.report,{id:run.id,proof:pendingReport.proof});
      pendingReport=null;
      pendingRun=null; recoveryButton.hidden=true; saveButton.textContent='Save backtest';
      const note=run.parameters?.strategy?.auxiliarySettingsUncaptured?' · Market Trend Filter unverified':run.provenance==='unverified'?' · settings unverified':'';
      status(`Saved ${run.trades.rows.length} trades and ${run.charts.length} charts${note}.${verified||' Open vault to review and back up.'}`);
      return run;
    } catch(error) {
      recoveryButton.hidden=false; saveButton.textContent='Retry captured run';
      status('Not saved to Vault. '+storageFailure(error)+recoveryAdvice(),'pending');
      if(strict)throw error;
    }
  }
  recoveryButton.onclick = () => {
    if(!pendingRun) return;
    try {
      const data={format:'definedge-backtest-vault',version:1,exportedAt:now(),runs:[pendingRun]};
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const anchor=document.createElement('a');anchor.href=url;anchor.download='backtest-vault-recovery-'+pendingRun.id+'.json';
      shadow.append(anchor);
      try {anchor.click();} finally {anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
      status('Recovery download requested. Check that the JSON file finished downloading before refreshing. Import it into Vault to finish saving. This capture remains in the tab until you leave or retry successfully.');
    } catch(error) {status('Recovery download could not start: '+error.message+'. Keep this tab open and retry.');}
  };
  openButton.onclick = async () => {
    if(openingVault){status('Preparing this report for Vault. Please wait.');return;}
    openingVault=true;openButton.disabled=true;
    try {
      if(typeof chrome==='undefined'||typeof chrome.runtime?.sendMessage!=='function')throw new Error(disconnected);
      const report=popup('Portfolio Backtesting Report');
      let runId;
      if(report){
        if(busy){status('This report is being saved. Wait for it to finish, then open Vault.');return;}
        const proof=()=>{try{return JSON.stringify(readReport(report));}catch{return null;}},saved=savedReports.get(report);
        if(saved&&!pendingRun&&proof()===saved.proof)runId=saved.id;
        else{
          if(window.VaultRunner?.active){status('An experiment is saving this report. Wait for the trial to finish, then open Vault.');return;}
          if(pendingRun&&(!pendingReport||pendingReport.report!==report||pendingReport.generation!==reportGeneration||pendingReport.proof!==proof())){status('An earlier capture is waiting to be saved. Use Retry captured run or Download recovery backup before opening this report in Vault.');return;}
          monitor();
          if(running()||strategy&&!strategy.completed||portfolio&&!portfolioLinked){status('RZone is still preparing the backtest. Wait for its completed portfolio report, then open Vault.');return;}
          const run=await capture();
          if(!run)return; // Capture already explains a failed write and recovery.
          const stored=savedReports.get(report);
          if(popup('Portfolio Backtesting Report')!==report||stored?.id!==run.id||stored.proof!==proof()){status('The captured run was saved, but the displayed report changed. Open the report you want to review and try again.');return;}
          runId=run.id;
        }
      }
      const result=await chrome.runtime.sendMessage({type:'open-vault',...(runId?{runId}:{})});
      if(!result?.ok)throw Error(result?.error||'Vault did not confirm opening.');
    } catch(error) {status((/disconnected|extension context invalidated/i.test(error.message)?disconnected:'Could not open Vault: '+error.message)+recoveryAdvice(),'open');}
    finally{openingVault=false;openButton.disabled=false;}
  };
  document.documentElement.append(host);
  document.addEventListener('click', event => {
    if (!onMomentum() || busy) return;
    const touchedPopup=event.target.closest?.('.popupContent');
    if(['Market Trend Filter','Error'].includes(caption(touchedPopup)))marketTrendReceipt=null;
    const button = event.target.closest?.('button');
    if (!button) return;
    if(/^Market Trend Filter$/i.test(text(button)))marketTrendReceipt=null;
    const p = button.closest('.popupContent');
    if(caption(p)==='Market Trend Filter'&&/^save$/i.test(text(button))){
      try{
        recordMarketTrend(p);
        if(filterReview?.dialog===p)filterReview.saved=marketTrendReceipt;
        if(event.isTrusted&&!filterReview)status('Filter settings recorded. Check for any RZone errors before BackTest.');
      }catch{
        marketTrendReceipt=null;
        status('Vault could not read these Market Trend Filter controls. Check the filter before running.');
      }
      return;
    }
    if(!/^backtest$/i.test(text(button)))return;
    if(!p&&event.isTrusted&&!window.VaultRunner?.active){reviewBeforeSetup(event,button);return;}
    if (caption(p) === 'Momentum Trading BackTest') {
      const extraSettings = filterButton(main())?.disabled===false;
      const marketTrend=extraSettings?currentMarketTrend():null;
      if(event.isTrusted&&extraSettings&&!marketTrend&&!window.VaultRunner?.active){
        event.preventDefault();
        event.stopImmediatePropagation();
        status('Filter settings are missing. Close this dialog and click BackTest to review the Market Trend Filter first.');
        return;
      }
      forgetSavedReports();
      strategy = {id:crypto.randomUUID(), at:now(), main:submittedSnapshot(main()), execution:submittedSnapshot(p), completed:false, auxiliarySettingsUncaptured:extraSettings&&!marketTrend,...(marketTrend?{marketTrend}:{})};
      manualStrategy=event.isTrusted&&!window.VaultRunner?.active?strategy.id:null;
      // An already-running source cannot establish a new submission lifecycle.
      if(running()) strategy = null;
      portfolio = null; sawRunning = false; sawCleared = !completed();
      reportsAtSubmit = new Set(); portfolioLinked = false;
      status('Strategy settings recorded. Waiting for Definedge to start.');
    } else if (caption(p) === 'Portfolio Backtesting') {
      forgetSavedReports();
      reportsAtSubmit = new Set(reports()); portfolioLinked = false;
      portfolio = {id:crypto.randomUUID(), at:now(), settings:submittedSnapshot(p), strategy:strategy?.completed && !running() ? structuredClone(strategy) : null};
      status('Portfolio settings recorded. Save when the report opens.');
    }
  }, true);
  for(const eventName of ['input','change'])document.addEventListener(eventName,event=>{
    if(!marketTrendReceipt)return;
    const root=marketTrendReceipt.root;
    if(caption(event.target.closest?.('.popupContent'))==='Market Trend Filter'||event.target===root.querySelector('select')||
       event.target===root.querySelectorAll('input:not([type=hidden]),select,textarea')[2])marketTrendReceipt=null;
  },true);
  function monitor() {
    const active = onMomentum(); host.hidden = !active;
    if(popup('Error')||marketTrendReceipt?.button?.disabled)marketTrendReceipt=null;
    if(filterReview)checkFilterReview();
    // GWT modal previews reject events whose target is outside the active popup.
    // Keep the host inside it so shadow-button clicks belong to that popup too.
    const activePopup = [...document.querySelectorAll('.popupContent')].filter(visible).at(-1);
    const parent = activePopup || document.body;
    if (host.parentElement !== parent) parent.append(host);
    if (!active) {drafts=new WeakMap();strategy = null; marketTrendReceipt=null; portfolio = null; lastReport = null; reportsAtSubmit.clear(); forgetSavedReports(); return;}
    if (popup('Error') && (portfolio || strategy && !strategy.completed)) {
      const which=portfolio?'portfolio':'strategy';
      strategy = null; portfolio = null; sawRunning = false; sawCleared = false;
      status('Definedge rejected the '+which+' submission. Correct the error shown and submit BackTest again.');
    }
    if (strategy && !strategy.completed) {
      const isRunning=running(), isComplete=completed();
      if (!isComplete) sawCleared = true;
      if (!sawRunning && isRunning) {
        sawRunning = true; strategy.started=true; strategy.startedAt=now(); status('Strategy running. Waiting for completion.');
      }
      if (sawRunning && sawCleared && !isRunning && isComplete) {
        strategy.completed = true; strategy.completedAt=now(); status('Strategy completed. Portfolio settings will be recorded on submission.');
        if(strategy.id===manualStrategy)manualChime('trial');
      }
    }
    const report = popup('Portfolio Backtesting Report');
    if (report && report !== lastReport) {
      // Never relabel a stale/reopened report with a later portfolio submission.
      if(!reportLinks.has(report)) {
        const fresh=portfolio && !portfolioLinked && !reportsAtSubmit.has(report);
        reportLinks.set(report, fresh ? {...structuredClone(portfolio),reportOpenedAt:now()} : null);
        if(fresh){
          portfolioLinked=true;
          if(!window.VaultRunner?.active&&!pendingRun)status(!portfolio.strategy?'Report ready. Vault missed the strategy submission. Only the report and portfolio settings can be verified.':
            portfolio.strategy.auxiliarySettingsUncaptured?'Report ready. Market Trend Filter settings are unverified. Save backtest keeps the report.':
            'Report linked to recorded settings. Click Save backtest or Open vault.');
        }
      }
      lastReport = report;
    }
    if (!report) lastReport = null;
  }
  const timer = setInterval(()=>{monitor();batchProgress(!host.hidden&&running());},700); monitor();
  // Observe real DOM state changes as well as polling; a short source run must
  // not be "proved" by a fixed delay or by the preceding Completed label.
  const observer=new MutationObserver(changes=>{
    if(typeof document!=='undefined'&&document?.body&&changes.some(({target})=>target!==host&&!host.contains(target)&&(!capturingReport||target===capturingReport||!capturingReport.contains(target))))monitor();
  });
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style','class','hidden']});
  window.addEventListener('pagehide',()=>{clearInterval(timer);observer.disconnect();},{once:true});
  const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
  async function waitFor(check, error, timeout=12000) {
    const start = Date.now();
    while (Date.now()-start < timeout) {if(check()) return; await delay(150);}
    throw new Error(error);
  }
  const tabSelected=element=>element.className.includes('selected')||element.getAttribute('aria-selected')==='true';
  async function chooseTab(report, name, ready) {
    const el = [...report.querySelectorAll('[role="tab"]')].find(e=>text(e) === name);
    if (!el) throw new Error(`${name} tab not found. The site layout may have changed.`);
    if (!ready || !tabSelected(el)) el.click();
    await waitFor(()=>{
      if (!report.isConnected) throw new Error('The report was closed during capture.');
      return tabSelected(el)&&(!ready||ready(report.querySelector('[role="tabpanel"]')));
    }, `${name} did not finish loading.`);
    if (!ready) await delay(500);
    if (!report.isConnected) throw new Error('The report was closed during capture.');
  }
  const cells=row=>[...row.cells].map(text);
  function rows(table) {return table ? [...table.rows].map(cells) : [];}
  function drawingClips(chart) {
    const clips = new Map([...chart.querySelectorAll('clipPath[id]')].map(clip=>[clip.id,clip]));
    const plot = chart.querySelector('.highcharts-plot-background');
    const plotWidth = Number(plot?.getAttribute('width'));
    const plotHeight = Number(plot?.getAttribute('height'));
    const drawing = new Map();
    for(const group of chart.querySelectorAll('[clip-path]')){
      const id = group.getAttribute('clip-path').match(/#([^)'"\s]+)['"]?\)$/)?.[1];
      const rect = clips.get(id)?.querySelector('rect');
      if (!rect) continue;
      const width = Number(rect.getAttribute('width'));
      // The ordinary horizontal series reveal starts at x=0 and grows to the
      // full plot width. Older renders can use it without the animation class.
      const standardReveal = plotWidth>0 && plotHeight>0 && Math.abs(Number(rect.getAttribute('height'))-plotHeight)<=2 &&
        rect.hasAttribute('width') && width>=0 && width<plotWidth-2 &&
        Number(rect.getAttribute('x'))===0 && !!group.querySelector('.highcharts-graph[d],.highcharts-area[d]');
      if(standardReveal)drawing.set(id,plotWidth);
      else if(rect.classList.contains('highcharts-animating')&&!drawing.has(id))drawing.set(id,null);
    }
    return drawing;
  }
  function chartReady(chart) {
    const drawing=drawingClips(chart);
    return !drawing.size || (document.hidden&&[...drawing.values()].every(width=>width!==null));
  }
  function readCharts(panel,finishBackground=false) {
    return [...panel.querySelectorAll('svg.highcharts-root')].map((e,i)=>{
      const box=e.closest('.equity-chart,.draw-down-chart,.charts-align');
      const heading=box ? [...box.children].find(x=>!x.querySelector('svg.highcharts-root')) : null;
      let graphic=e;
      if(finishBackground&&document.hidden){
        const drawing=drawingClips(e);
        if(drawing.size){
          // Chrome can pause animation frames in the background. Finish only
          // known reveals on the SVG copy without changing any series data.
          graphic=e.cloneNode(true);
          for(const clip of graphic.querySelectorAll('clipPath[id]')){
            const width=drawing.get(clip.id);
            if(width)clip.querySelector('rect').setAttribute('width',String(width));
          }
        }
      }
      return {title:text(heading) || text(e.querySelector('title')) || `Chart ${i+1}`,svg:V.safeSvg(graphic.outerHTML)};
    });
  }
  function readReport(report) {
    const panel = report.querySelector('[role="tabpanel"]');
    if (!panel) throw new Error('Report content not found.');
    const quickStats = [...panel.querySelectorAll('.stats-card')].map(e=>({label:text(e.querySelector('.status')),value:text(e.querySelector('.amt'))})).filter(x=>x.label);
    const statistics = [...panel.querySelectorAll('.dropdown-table-body')].map(e=>({title:text(e.parentElement?.querySelector('.dropdown-head')) || 'Statistics',rows:rows(e)}));
    const monthly = [...panel.querySelectorAll('table')].filter(t=>!t.querySelector('table') && !t.matches('.dropdown-table-body,.rade-result-detail')).map(rows).filter(r=>r[0]?.length === 14);
    return {quickStats, statistics, monthly, charts:readCharts(panel)};
  }
  const captureSections=[
    ['Quick Stats',panel=>[...(panel?.querySelectorAll('.stats-card')||[])].some(card=>text(card.querySelector('.status')).toLowerCase()==='total no. of trades'&&Number.isInteger(V.number(text(card.querySelector('.amt')))))],
    ['Statistics',panel=>!!panel?.querySelector('.dropdown-table-body tr td')],
    ['Charts',panel=>{
      const charts=[...(panel?.querySelectorAll('svg.highcharts-root')||[])];
      return charts.length===6&&charts.every(chart=>chart.querySelector('path,rect,text')&&chartReady(chart));
    }],
    ['Trade Details',panel=>!!panel?.querySelector('table.rade-result-detail tr')]
  ];
  async function allTrades(report) {
    const table = () => report.querySelector('table.rade-result-detail');
    const page = () => Number(report.querySelector('#curPageTextEle')?.textContent || 1);
    const total = () => Number(report.querySelector('#lastPageTextEle')?.textContent || 1);
    const originalPage = page();
    if (!table()) throw new Error('Trade table not found.');
    if (page() !== 1) {
      const first = report.querySelector('img[src$="/firstPage.png"]');
      if (!first) throw new Error('Cannot navigate to first trade page.');
      first.click(); await waitFor(()=>page()===1, 'First trade page did not load.');
    }
    const count = total();
    if (!Number.isInteger(count) || count<1 || count>2000) throw new Error('Unexpected trade page count.');
    const result = {headers:rows(table())[0] || [], rows:[], pages:count};
    try {
      for (let index=1; index<=count; index++) {
        if (!report.isConnected) throw new Error('Report closed during trade capture.');
        if (page() !== index) throw new Error('Trade pages changed during capture.');
        const r = rows(table());
        // Definedge pads the final page to 50 rows with empty cells.
        // Only omit entirely blank placeholders; keep real zero-quantity trades.
        result.rows.push(...r.slice(1).filter(row=>row.some(cell=>cell!=='')));
        status(`Saving trades: page ${index} of ${count}…`);
        if(index<count) {
          const next = report.querySelector('img[src$="/next.png"]');
          if (!next) throw new Error('Next trade page control not found.');
          const previousFirst = r[1]?.join('|');
          next.click();
          await waitFor(()=>{
            const first=table()?.rows[1];
            return !!first&&page()===index+1&&cells(first).join('|')!==previousFirst;
          },'Next trade page did not load.');
        }
      }
    } finally {
      if (report.isConnected && page() !== originalPage) {
        report.querySelector('img[src$="/firstPage.png"]')?.click();
        await waitFor(()=>page()===1,'Could not restore trade page.');
        for(let i=1;i<originalPage;i++) {report.querySelector('img[src$="/next.png"]')?.click(); await waitFor(()=>page()===i+1,'Could not restore trade page.');}
      }
    }
    return result;
  }
  async function capture(options={}) {
    if(busy) {if(options.strict)throw Error('A capture is already in progress.');return;}
    // A retry writes the same frozen capture and ID, even if the report has changed or closed.
    if(pendingRun) {
      busy=true;saveButton.disabled=true;
      try {if(options.runId&&pendingRun.id!==options.runId)throw Error('Recover the earlier manual capture first.');return await persistPending(options.strict);} finally {busy=false;saveButton.disabled=false;}
    }
    const report = popup('Portfolio Backtesting Report');
    if(!report) {if(options.strict)throw Error('Completed portfolio report is missing.');status('Open a completed Portfolio Backtesting Report, then Save backtest.','missing');return;}
    monitor();
    const linked = reportLinks.get(report);
    const selected = [...report.querySelectorAll('[role="tab"]')].find(tabSelected);
    const previousTab = text(selected) || 'Quick Stats';
    busy=true; saveButton.disabled=true;
    if(options.strict)capturingReport=report;
    let saved=false;
    try {
      let charts;
      for(const [name,ready] of captureSections){
        const started=performance.now();
        status(`Reading ${name}…`);
        await chooseTab(report,name,options.strict?ready:undefined);
        if(name==='Charts'){
          const panel=report.querySelector('[role="tabpanel"]');
          if(!options.strict)await waitFor(()=>{
            if(!report.isConnected||!panel?.isConnected)throw Error('The report was closed during chart capture.');
            return [...panel.querySelectorAll('svg.highcharts-root')].every(chartReady);
          },'Charts are still drawing. Try saving the report again.');
          if(panel)charts=readCharts(panel,true);
        }
        options.measure?.(name,performance.now()-started);
      }
      const detailsStarted=performance.now();
      const extracted = readReport(report);
      const proof=JSON.stringify(extracted);
      if(charts)extracted.charts=charts;
      if(!extracted.quickStats.length || !extracted.statistics.length) throw new Error('Report statistics are missing. Nothing was saved.');
      const trades = await allTrades(report);
      options.measure?.('details',performance.now()-detailsStarted);
      const run = {schemaVersion:1,id:crypto.randomUUID(),name:`Momentum · ${now().slice(0,16).replace('T',' ')}`,savedAt:now(),source:'https://zone.definedgesecurities.com/index.html#research',provenance:linked?.strategy ? 'recorded-at-submit':'unverified',parameters:linked || null,observedMain:linked?.strategy ? null : snapshot(main()),...extracted,trades,warnings:[]};
      if(charts?.length===6)run.chartCaptureVersion=1;
      if(!linked?.strategy) run.warnings.push('This report predates a confirmed strategy submission in this tab. Current visible inputs are reference only; do not treat them as the settings used. Run both backtests with the extension active for linked settings.');
      if(extracted.charts.length<6) run.warnings.push(`Captured ${extracted.charts.length} chart graphics; the inspected portfolio layout contains six. Review chart completeness.`);
      if(linked?.strategy?.auxiliarySettingsUncaptured) run.warnings.push('Market Trend Filter was enabled without a confirmed settings save. Open its settings, save them, then run the backtest again to capture the complete filter.');
      const expected=V.metrics(run).trades;
      if(expected!==null && trades.rows.length!==expected) throw new Error(`Trade capture incomplete: ${trades.rows.length} of ${expected}. Nothing was saved.`);
      if(options.strict){
        const gateStarted=performance.now();
        if(options.beforeSave)await options.beforeSave();
        options.measure?.('checkpoint',performance.now()-gateStarted);
        if(!linked?.strategy||extracted.charts.length!==6)throw Error('Experiments require linked submissions and all six charts.');
        if(!options.submission||linked.id!==options.submission.portfolioId||linked.strategy.id!==options.submission.strategyId||!linked.strategy.startedAt||!linked.strategy.completedAt||!linked.reportOpenedAt)throw Error('The report does not belong to this trial\'s confirmed submissions.');
        options.verify?.(run);
      }
      if(options.runId){run.id=options.runId;run.name=options.name;run.experiment=options.experiment;}
      pendingRun=run;
      pendingReport={report,generation:reportGeneration,proof};
      const writeStarted=performance.now();
      const result=await persistPending(options.strict);
      options.measure?.('write',performance.now()-writeStarted);
      saved=!!result;
      return result;
    } catch(error) {status(`Save failed: ${error.message}`,'report');if(options.strict)throw error;}
    finally {
      capturingReport=null;
      if(report.isConnected&&!(options.strict&&saved)) {try {await chooseTab(report,previousTab);} catch { /* Archive remains valid if tab restoration fails. */ }}
      busy=false; saveButton.disabled=false;
    }
  }
  saveButton.onclick=()=>{if(window.VaultRunner?.active){status('An experiment is using this tab. Stop after current in Vault before saving manually.');return;}return capture();};
  // This facade exists in the extension's isolated world, not the site's page world.
  window.VaultCapture={capture,fields,snapshot,main,popup,visible,monitor,status,host,recordMarketTrend,getMarketTrend:currentMarketTrend,
    clearStoppedStrategy:id=>{
      if(!id||strategy?.id!==id||strategy.completed||completed()||running()||portfolio||pendingRun||popup('Portfolio Backtesting Report'))throw Error('Cannot confirm the original strategy stopped.');
      strategy=null;sawRunning=false;sawCleared=false;manualStrategy=null;
    },
    stockProgress:id=>{
      if(!id||strategy?.id!==id||!strategy.startedAt||strategy.completed||!running())return null;
      batchProgress(true);
      return batch?.id===id&&!estimate.hidden?{done:batch.done,total:batch.total}:null;
    },
    getStrategy:()=>strategy?structuredClone(strategy):null,
    getPortfolio:()=>portfolio?structuredClone(portfolio):null,
    running,
    awaitingResult:()=>!!(strategy&&!strategy.completed||portfolio&&!portfolioLinked),
    pending:()=>!!pendingRun,
    pendingRunId:()=>pendingRun?.id,
    capturedRunId:()=>savedReports.get(popup('Portfolio Backtesting Report'))?.id,
    addControl:button=>statusEl.before(button)};
})();
