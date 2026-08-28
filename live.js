/* Thesis Scanner — LIVE fetch engine.
   Static site, no backend, no API keys. Browser fetches free, CORS-friendly
   public endpoints on demand when you click "Run scan".

   Sources:
   - SEC EDGAR company tickers map + submissions (data.sec.gov) — CORS-enabled, key-less
   - News RSS via a free CORS proxy (allorigins) — swappable

   Output: fresh Signal objects fed into the Signals Ledger.
*/
(function(){
  const LS = {
    // user-configurable proxy + watchlist (browser-local)
    cfg: {
      proxies: [
        "https://api.allorigins.win/raw?url=",
        "https://api.codetabs.com/v1/proxy/?quest=",
        "https://corsproxy.io/?url="
      ],
      retries: 1,
      newsKeywords: 3,        // top keywords per theme for news search
      newsBatch: 9,           // parallel news fetches
      maxFilingsPerTicker: 6,
      lookbackDays: 45
    },
    get tickers(){ const v=localStorage.getItem('ts_tickers'); return v? JSON.parse(v) : ['NVDA','AVGO','EQIX','TBRG']; },
    set tickers(v){ localStorage.setItem('ts_tickers', JSON.stringify(v)); },
    get results(){ const v=localStorage.getItem('ts_last_scan'); return v? JSON.parse(v) : null; },
    set results(v){ localStorage.setItem('ts_last_scan', JSON.stringify(v)); }
  };
  window.LS = LS;

  const TYPE = "live";
  const dayMs = 86400000;
  const cutoff = ()=> Date.now() - LS.cfg.lookbackDays*dayMs;

  function fmt(d){ return new Date(d).toISOString().slice(0,10); }
  function uid(s){ return 'live-'+s.replace(/[^a-z0-9]/gi,'').slice(0,18); }

  async function j(url, opts={}){ const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),10000); try{ const r=await fetch(url,{...opts,signal:ctrl.signal}); if(!r.ok) throw new Error(r.status+' '+url); return await r.json(); }finally{clearTimeout(t);} }
  async function txt(url){ const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),10000); try{ const r=await fetch(url,{signal:ctrl.signal}); if(!r.ok) throw new Error(r.status); return await r.text(); }finally{clearTimeout(t);} }
  async function proxied(target){ // try each proxy, fail fast on timeout
    const proxies=LS.cfg.proxies;
    for(let attempt=0; attempt<=LS.cfg.retries; attempt++){
      for(const p of proxies){
        const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),6000);
        try{ const r=await fetch(p+encodeURIComponent(target),{signal:ctrl.signal}); if(r.ok){ const t2=await r.text(); if(t2 && t2.length>20) return t2; } }
        catch(e){}
        finally{clearTimeout(t);}
      }
      if(attempt<LS.cfg.retries) await new Promise(res=>setTimeout(res,300*(attempt+1)));
    }
    throw new Error('proxy-failed');
  }

  // SEC ticker -> CIK map (cached 24h)
  let tickerMap=null, tickerMapAt=0;
  async function getTickerMap(){
    if(tickerMap && Date.now()-tickerMapAt < dayMs) return tickerMap;
    const d=await j('https://www.sec.gov/files/company_tickers.json');
    const m={}; Object.values(d).forEach(x=>m[x.ticker.toUpperCase()]={cik:x.cik_str, name:x.title});
    tickerMap=m; tickerMapAt=Date.now(); return m;
  }

  // SEC filings for a ticker -> signals
  async function scanTicker(tkr, map){
    const entry=map[tkr];
    if(!entry) return [{id:uid(tkr+'-nf'), date:fmt(Date.now()), family:'filing', type:TYPE,
      source:'SEC EDGAR', url:'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK='+tkr+'&type=&dateb=&owner=include&count=10',
      text:`Ticker ${tkr} not found in SEC EDGAR map — not a US-listed filer (sample/unmapped). Add manually.`, confidence:'low', companies:[], themes:[]}];
    const cik=String(entry.cik).padStart(10,'0');
    const sub=await j(`https://data.sec.gov/submissions/CIK${cik}.json`, {headers:{'User-Agent':'ThesisScanner research dan@example.com'}});
    const recent=sub.filings?.recent;
    if(!recent) return [];
    const out=[];
    const types={'10-K':'Annual report','10-Q':'Quarterly results','8-K':'Current report / event','DEF 14A':'Proxy','S-3':'Shelf reg','424B':'Prospectus'};
    const dates=recent.filingDate||[];
    for(let i=0;i<dates.length && out.length<LS.cfg.maxFilingsPerTicker;i++){
      const dt=dates[i];
      if(new Date(dt).getTime()<cutoff()) break;
      const form=recent.form[i];
      const acc=recent.accessionNumber[i].replace(/-/g,'');
      const url=`https://www.sec.gov/Archives/edgar/data/${entry.cik}/${acc}/${recent.primaryDocument[i]||'index.html'}`;
      out.push({id:uid(tkr+form+dt), date:dt, family:'filing', type:TYPE, source:'SEC EDGAR', url,
        text:`${tkr} (${entry.name}) filed ${form} — ${types[form]||form}. Primary doc: ${recent.primaryDocument[i]||'n/a'}.`,
        confidence: form.startsWith('8-K')?'medium':'high', companies:[], themes:[], ticker:tkr, form});
    }
    return out;
  }

  // News via RSS+proxy for a keyword
  async function scanKeyword(kw){
    const target=`https://news.google.com/rss/search?q=${encodeURIComponent(kw)}+when:1d&hl=en-GB&gl=GB&ceid=GB:en`;
    let xml='';
    try{ xml=await proxied(target); }catch(e){ return [{id:uid('kw'+kw), date:fmt(Date.now()), family:'news', type:TYPE,
      source:'Google News RSS', url:target, text:`News fetch failed for "${kw}" (proxy unavailable). Try again or swap proxy in Workspace.`,
      confidence:'low', companies:[], themes:[], keyword:kw}]; }
    const items=[...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0,4).map(m=>{
      const g=(re)=>{const x=m[1].match(re); return x?x[1].trim():'';};
      return {title:g(/<title>([\s\S]*?)<\/title>/), link:g(/<link>([\s\S]*?)<\/link>/), pub:g(/<pubDate>([\s\S]*?)<\/pubDate>/)};
    }).filter(x=>x.title);
    return items.map(it=>{
      const d=it.pub? new Date(it.pub).toISOString().slice(0,10):fmt(Date.now());
      return {id:uid(kw+d+it.title.slice(0,8)), date:d, family:'news', type:TYPE, source:'Google News', url:it.link||target,
        text:`"${kw}" — ${decodeHtml(it.title)}`, confidence:'low', companies:[], themes:[], keyword:kw};
    });
  }
  function decodeHtml(s){ return s.replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>'); }

  // theme keywords from seed theme
  function themeKeywords(theme){
    const base=[theme.name.split(' ').slice(0,3).join(' ')];
    (theme.drivers||[]).slice(0,LS.cfg.newsKeywords).forEach(d=>base.push(d));
    return [...new Set(base)].slice(0,LS.cfg.newsKeywords);
  }

  // main entry
  async function runScan(onProgress){
    const t0=Date.now(); const sigs=[];
    const addAll=a=>a.forEach(s=>sigs.push(s));
    const commit=()=>{ LS.results={runAt:new Date().toISOString(),count:sigs.length,elapsedMs:Date.now()-t0,signals:[...sigs]}; };
    const note=(m)=>onProgress&&onProgress(m, sigs.length);

    note('Resolving SEC ticker map…');
    const map=await getTickerMap().catch(e=>{note('SEC map fetch failed');return{};});

    // tickers in parallel (batches of 5 to be gentle) — reliable, fast
    note(`Scanning ${LS.tickers.length} tracked ticker(s) on SEC EDGAR…`);
    for(let i=0;i<LS.tickers.length;i+=5){
      const batch=LS.tickers.slice(i,i+5);
      const res=await Promise.all(batch.map(t=>scanTicker(t,map).catch(()=>[])));
      res.forEach(addAll);
      onProgress&&onProgress(`Filings: ${batch.join(', ')}`, sigs.length);
    }
    // commit SEC results immediately so they're visible in the ledger
    commit();
    note(`SEC done: ${sigs.length} filing signals — fetching theme news…`);

    // theme keyword news (parallel batches)
    const themes=(window.SEED?.themes||[]);
    const kws=themes.flatMap(themeKeywords);
    note(`Running news search across ${themes.length} theme(s)…`);
    const B=LS.cfg.newsBatch;
    for(let i=0;i<kws.length;i+=B){
      const batch=kws.slice(i,i+B);
      const res=await Promise.all(batch.map(scanKeyword));
      res.forEach(addAll);
      commit();
      onProgress&&onProgress(`News: ${batch.join(' | ')}`, sigs.length);
    }

    // sort newest first + final commit
    sigs.sort((a,b)=> new Date(b.date)-new Date(a.date));
    commit();
    return {runAt:new Date().toISOString(),count:sigs.length,elapsedMs:Date.now()-t0,signals:sigs};
  }

  window.TS_SCAN={runScan, LS, themeKeywords, getTickerMap};
})();
