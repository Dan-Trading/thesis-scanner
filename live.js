/* Thesis Scanner — LIVE fetch engine.
   Static site, no backend, no API keys. Browser fetches free, CORS-friendly
   public endpoints on demand when you click "Run scan".

   Sources (all CORS-enabled, key-less, no proxy needed):
   - SEC EDGAR submissions (data.sec.gov) — recent filings per tracked ticker
   - Hacker News Algolia (hn.algolia.com) — fresh community/tech signals per theme keyword
   - Google News RSS via free CORS proxy (best-effort, skipped on failure)
*/
(function(){
  // Hardcoded ticker -> SEC CIK map (curated popular US-listed filers).
  // Avoids the non-CORS www.sec.gov/files/company_tickers.json endpoint.
  const TICKER_CIK = {
    "NVDA":1045810,"AAPL":320193,"GOOGL":1652044,"MSFT":789019,"AMZN":1018724,
    "AVGO":1730168,"META":1326801,"TSLA":1318605,"JPM":19617,"WMT":104169,
    "AMD":2488,"V":1403161,"XOM":2115436,"JNJ":200406,"INTC":50863,"BAC":70858,
    "CSCO":858877,"PLTR":1321655,"ORCL":1341439,"KO":21344,"AMAT":6951,"UNH":731766,
    "PG":80424,"NFLX":1065280,"PANW":1327567,"ARM":1973239,"TXN":97476,"IBM":51143,
    "PEP":77476,"CRWD":1535527,"SHOP":1594805,"DIS":1744489,"QCOM":804328,
    "PLD":1045609,"SNOW":1640147,"ADBE":796343,"EQIX":1101239,"NET":1477333,
    "VRT":1674101,"AMT":1053507,"DDOG":1561550,"DLR":1297996,"COIN":1679788,
    "MDB":1441816,"SMCI":1375365,"CRM":1108524,"MU":723125,"HD":354950,"CRM":1108524
  };

  const LS = {
    cfg: {
      proxies: [
        "https://api.allorigins.win/raw?url=",
        "https://api.codetabs.com/v1/proxy/?quest=",
        "https://corsproxy.io/?url="
      ],
      retries: 1,
      newsKeywords: 3,
      newsBatch: 9,
      maxFilingsPerTicker: 6,
      lookbackDays: 45
    },
    get tickers(){ const v=localStorage.getItem('ts_tickers'); return v? JSON.parse(v) : ['NVDA','AVGO','EQIX','TBRG']; },
    set tickers(v){ localStorage.setItem('ts_tickers', JSON.stringify(v)); },
    get results(){ const v=localStorage.getItem('ts_last_scan'); return v? JSON.parse(v) : null; },
    set results(v){ localStorage.setItem('ts_last_scan', JSON.stringify(v)); }
  };
  window.LS = LS;

  const dayMs = 86400000;
  const cutoff = ()=> Date.now() - LS.cfg.lookbackDays*dayMs;
  function fmt(d){ return new Date(d).toISOString().slice(0,10); }
  function uid(s){ return 'live-'+String(s).replace(/[^a-z0-9]/gi,'').slice(0,18); }

  async function j(url, opts={}){ const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),10000); try{ const r=await fetch(url,{...opts,signal:ctrl.signal}); if(!r.ok) throw new Error(r.status+' '+url); return await r.json(); }finally{clearTimeout(t);} }
  async function proxied(target){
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

  // SEC filings for a ticker -> signals
  async function scanTicker(tkr){
    const cik=TICKER_CIK[tkr];
    if(!cik) return [{id:uid(tkr+'-nf'), date:fmt(Date.now()), family:'filing', type:'live',
      source:'SEC EDGAR', url:'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK='+tkr,
      text:`${tkr} is not in the built-in CIK map (sample/unmapped ticker, or not a US-listed filer). Use a tracked ticker like NVDA, AVGO, EQIX, etc.`, confidence:'low', companies:[], themes:[], ticker:tkr}];
    const padded=String(cik).padStart(10,'0');
    let sub;
    try{ sub=await j(`https://data.sec.gov/submissions/CIK${padded}.json`,{headers:{'User-Agent':'ThesisScanner research dan@example.com'}}); }
    catch(e){ return [{id:uid(tkr+'-err'), date:fmt(Date.now()), family:'filing', type:'live', source:'SEC EDGAR', url:`https://data.sec.gov/submissions/CIK${padded}.json`, text:`${tkr}: SEC EDGAR fetch failed (${e.message}).`, confidence:'low', companies:[], themes:[], ticker:tkr}]; }
    const recent=sub.filings?.recent;
    if(!recent || !recent.filingDate) return [];
    const out=[]; const types={'10-K':'Annual report','10-Q':'Quarterly results','8-K':'Current report / event','DEF 14A':'Proxy','S-3':'Shelf reg','424B':'Prospectus'};
    const dates=recent.filingDate||[];
    for(let i=0;i<dates.length && out.length<LS.cfg.maxFilingsPerTicker;i++){
      const dt=dates[i];
      if(new Date(dt).getTime()<cutoff()) break;
      const form=recent.form[i]||'?';
      const acc=(recent.accessionNumber[i]||'').replace(/-/g,'');
      const url=`https://www.sec.gov/Archives/edgar/data/${cik}/${acc}/${recent.primaryDocument[i]||'index.html'}`;
      out.push({id:uid(tkr+form+dt), date:dt, family:'filing', type:'live', source:'SEC EDGAR', url,
        text:`${tkr} filed ${form} — ${types[form]||form}. View primary document.`, confidence: form.startsWith('8-K')?'medium':'high', companies:[], themes:[], ticker:tkr, form});
    }
    return out;
  }

  // Hacker News Algolia — reliable, CORS-enabled community/tech signals
  async function scanHN(kw){
    let data;
    try{ data=await j(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(kw)}&tags=story&hitsPerPage=4`); }
    catch(e){ return []; }
    const hits=data.hits||[];
    return hits.filter(h=>h.title).map(h=>{
      const d=h.created_at? new Date(h.created_at).toISOString().slice(0,10):fmt(Date.now());
      return {id:uid('hn'+kw+(h.objectID||'')), date:d, family:'community', type:'live', source:'Hacker News', url:h.url||`https://news.ycombinator.com/item?id=${h.objectID}`,
        text:`"${kw}" on HN — ${h.title} (${h.points||0} pts, ${h.num_comments||0} comments)`, confidence:'low', companies:[], themes:[], keyword:kw};
    });
  }

  // Google News via CORS proxy — best-effort, skipped on failure
  async function scanNews(kw){
    const target=`https://news.google.com/rss/search?q=${encodeURIComponent(kw)}+when:3d&hl=en-GB&gl=GB&ceid=GB:en`;
    let xml='';
    try{ xml=await proxied(target); }catch(e){ return []; }
    const items=[...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0,3).map(m=>{
      const g=(re)=>{const x=m[1].match(re); return x?x[1].trim():'';};
      return {title:g(/<title>([\s\S]*?)<\/title>/), link:g(/<link>([\s\S]*?)<\/link>/), pub:g(/<pubDate>([\s\S]*?)<\/pubDate>/)};
    }).filter(x=>x.title);
    return items.map(it=>{
      const d=it.pub? new Date(it.pub).toISOString().slice(0,10):fmt(Date.now());
      return {id:uid('nw'+kw+d+it.title.slice(0,8)), date:d, family:'news', type:'live', source:'Google News', url:it.link||target,
        text:`"${kw}" — ${decodeHtml(it.title)}`, confidence:'low', companies:[], themes:[], keyword:kw};
    });
  }
  function decodeHtml(s){ return s.replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>'); }

  function themeKeywords(theme){
    const base=[theme.name.split(' ').slice(0,3).join(' ')];
    (theme.drivers||[]).slice(0,LS.cfg.newsKeywords).forEach(d=>base.push(d));
    return [...new Set(base)].slice(0,LS.cfg.newsKeywords);
  }

  async function runScan(onProgress){
    const t0=Date.now(); const sigs=[];
    const addAll=a=>a.forEach(s=>sigs.push(s));
    const commit=()=>{ LS.results={runAt:new Date().toISOString(),count:sigs.length,elapsedMs:Date.now()-t0,signals:[...sigs]}; };
    const note=(m)=>onProgress&&onProgress(m, sigs.length);

    // SEC filings — reliable, CORS-direct
    note(`Scanning ${LS.tickers.length} tracked ticker(s) on SEC EDGAR…`);
    for(let i=0;i<LS.tickers.length;i+=5){
      const batch=LS.tickers.slice(i,i+5);
      const res=await Promise.all(batch.map(t=>scanTicker(t).catch(()=>[])));
      res.forEach(addAll);
      onProgress&&onProgress(`Filings: ${batch.join(', ')}`, sigs.length);
    }
    commit();
    note(`SEC done: ${sigs.length} filing signals — fetching theme signals…`);

    // theme signals: HN (reliable) + Google News (best-effort)
    const themes=(window.SEED?.themes||[]);
    const kws=themes.flatMap(themeKeywords);
    note(`Scanning ${kws.length} theme keywords across HN + Google News…`);
    const B=LS.cfg.newsBatch;
    for(let i=0;i<kws.length;i+=B){
      const batch=kws.slice(i,i+B);
      const [hn, nw]=await Promise.all([
        Promise.all(batch.map(scanHN)).then(a=>a.flat()),
        Promise.all(batch.map(scanNews)).then(a=>a.flat())
      ]);
      addAll(hn); addAll(nw);
      commit();
      onProgress&&onProgress(`Theme signals: ${batch.join(' | ')}`, sigs.length);
    }

    sigs.sort((a,b)=> new Date(b.date)-new Date(a.date));
    commit();
    return {runAt:new Date().toISOString(),count:sigs.length,elapsedMs:Date.now()-t0,signals:sigs};
  }

  window.TS_SCAN={runScan, LS, themeKeywords, TICKER_CIK};
})();
