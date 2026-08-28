/* Thesis Scanner — client-side app logic.
   Static, browser-only. Personal workspace = localStorage. No backend, no uploads. */
(function(){
  const $ = (s,r=document)=>r.querySelector(s);
  const el = (t,cls,html)=>{const e=document.createElement(t); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e};
  const root = $('#view-root');
  const DATA = window.SEED || {themes:[],companies:[],picks:[],signals:[],catalysts:[]};

  /* ---------- lookups ---------- */
  const T = id => DATA.themes.find(x=>x.id===id);
  const C = id => DATA.companies.find(x=>x.id===id);
  const P = id => DATA.picks.find(x=>x.id===id);
  const S = id => DATA.signals.find(x=>x.id===id);
  const K = id => DATA.catalysts.find(x=>x.id===id);
  const byTheme = (arr, key) => arr.filter(x=>(x[key]||[]).length);

  /* ---------- workspace (private, browser-only) ---------- */
  const WS = {
    get notes(){ return JSON.parse(localStorage.getItem('ts_notes')||'{}') },
    set notes(v){ localStorage.setItem('ts_notes', JSON.stringify(v)) },
    get watch(){ return JSON.parse(localStorage.getItem('ts_watch')||'[]') },
    set watch(v){ localStorage.setItem('ts_watch', JSON.stringify(v)) },
    get obs(){ return JSON.parse(localStorage.getItem('ts_obs')||'[]') },
    set obs(v){ localStorage.setItem('ts_obs', JSON.stringify(v)) }
  };

  /* ---------- routing ---------- */
  let state = {view:'home', id:null, sel:new Set()};
  function go(view,id){ state={...state,view,id}; render(); window.scrollTo(0,0) }
  document.querySelectorAll('.nav-btn').forEach(b=>b.onclick=()=>go(b.dataset.view));

  function badge(type){ return `<span class="badge ${type}">${type.toUpperCase()}</span>` }
  function scoreBar(v){ return `<div class="score"><span class="score-num">${v}</span><div class="bar"><span style="width:${v}%"></span></div></div>` }
  function dateStr(d){ return d? new Date(d).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'' }
  const ROLE_LABEL={primary:'Primary',quality:'Quality',second_order:'2nd-order',loser:'Loser'};

  /* ================= VIEWS ================= */
  function render(){
    // active nav
    document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.view===state.view));
    const v=state.view, id=state.id;
    if(v==='home') return home();
    if(v==='themes') return id? themeDetail(id): themeList();
    if(v==='signals') return id? signalDetail(id): signalList();
    if(v==='companies') return id? companyDetail(id): companyList();
    if(v==='picks') return id? pickDetail(id): pickList();
    if(v==='catalysts') return catalystList();
    if(v==='brief') return briefBuilder();
    if(v==='workspace') return workspace();
    home();
  }

  /* ---------- HOME ---------- */
  function home(){
    const strong=[...DATA.themes].sort((a,b)=>b.conviction-a.conviction).slice(0,3);
    const recent=[...DATA.signals].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,5);
    const upcoming=[...DATA.catalysts].sort((a,b)=>new Date(a.date)-new Date(b.date)).slice(0,5);
    const qs = (WS.watch.length? WS.watch.map(T).filter(Boolean).length:0);
    const last = window.LS?.results;
    root.innerHTML = `
      <div class="section">
        <h2>Command Centre</h2>
        <p class="muted">Daily starting point: strongest movements, freshest signals, upcoming catalysts.</p>
        <div class="card mt12">
          <div class="row between">
            <div><h3>Live scan</h3><div class="meta-line">Click Run to fetch fresh SEC filings + theme news now. No backend, no keys — your browser pulls directly from free public sources.</div></div>
            <div class="btn-row">
              <button class="act primary" id="run-scan">▶ Run scan</button>
              <button class="act" id="cfg-scan">Tracked tickers</button>
            </div>
          </div>
          <div id="scan-status" class="mt12"></div>
        </div>
        <div class="grid cols-3 mt16">
          <div class="card"><div class="kpi-l">Active themes</div><div class="kpi">${DATA.themes.length}</div></div>
          <div class="card"><div class="kpi-l">Open signals</div><div class="kpi">${DATA.signals.length}</div></div>
          <div class="card"><div class="kpi-l">Tracked picks</div><div class="kpi">${DATA.picks.length}</div></div>
          <div class="card"><div class="kpi-l">Upcoming catalysts</div><div class="kpi">${upcoming.length}</div></div>
          <div class="card"><div class="kpi-l">Companies in scope</div><div class="kpi">${DATA.companies.length}</div></div>
          <div class="card"><div class="kpi-l">Watchlist items</div><div class="kpi">${qs}</div></div>
          ${last?`<div class="card"><div class="kpi-l">Last live scan</div><div class="kpi">${last.count}</div><div class="meta-line">${new Date(last.runAt).toLocaleString()} · ${(last.elapsedMs/1000).toFixed(1)}s</div></div>`:''}
        </div>
      </div>
      <div class="grid cols-2">
        <div class="card">
          <h3>Strongest movements</h3>
          ${strong.map(t=>`
            <div class="card clickable" style="margin-top:8px" onclick="go('themes','${t.id}')">
              <div class="row between"><b>${t.name}</b>${badge(t.type)}</div>
              <div class="meta-line mt8">${t.stage} · ${t.sectors.join(', ')}</div>
              ${scoreBar(t.conviction)}
            </div>`).join('')}
        </div>
        <div class="card">
          <h3>Latest signals</h3>
          ${recent.map(s=>`
            <div class="evidence-item" onclick="go('signals','${s.id}')" style="cursor:pointer">
              <div class="row between"><b>${s.family}</b><span class="when">${dateStr(s.date)}</span></div>
              <div class="meta-line">${s.text.slice(0,90)}…</div>
            </div>`).join('') || '<div class="empty">No signals</div>'}
        </div>
      </div>
      <div class="card mt16">
        <h3>Upcoming catalysts</h3>
        <table><thead><tr><th>Date</th><th>Event</th><th>Impact</th></tr></thead><tbody>
        ${upcoming.map(k=>`<tr style="cursor:pointer" onclick="go('catalysts','${k.id}')">
          <td>${dateStr(k.date)}</td><td>${k.title}</td><td class="muted">${k.impact}</td></tr>`).join('')}
        </tbody></table>
      </div>`;
    wireScan();
  }

  /* ---------- live scan wiring ---------- */
  function liveSignals(){ return (window.LS?.results?.signals)||[]; }
  function wireScan(){
    const btn=$('#run-scan'); if(!btn)return;
    btn.onclick=async()=>{
      const st=$('#scan-status'); btn.disabled=true;
      st.innerHTML='<div class="well">Running live scan…</div>';
      try{
        const r=await window.TS_SCAN.runScan((msg,n)=>{ st.innerHTML=`<div class="well">${msg} <span class="muted">(${n} signals so far)</span></div>`; });
        st.innerHTML=`<div class="well ok">Scan complete: <b>${r.count}</b> fresh signals in ${(r.elapsedMs/1000).toFixed(1)}s. <span class="link" onclick="go('signals')">View in Signals Ledger →</span></div>`;
        if(state.view==='home') home();
      }catch(e){ st.innerHTML=`<div class="well no">Scan failed: ${e.message}</div>`; }
      btn.disabled=false;
    };
    const cfg=$('#cfg-scan'); if(cfg) cfg.onclick=()=>{
      const cur=(window.LS.tickers||[]).join(', ');
      const v=prompt('Tracked tickers (comma-separated) for SEC EDGAR filing scan:', cur);
      if(v!=null){ window.LS.tickers=v.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean); alert('Saved '+window.LS.tickers.length+' ticker(s).'); }
    };
  }

  /* ---------- THEMES ---------- */
  let themeFilter={type:'all',sector:'all',stage:'all',q:''};
  function themeList(){
    const sectors=[...new Set(DATA.themes.flatMap(t=>t.sectors))];
    root.innerHTML=`
      <h2>Movement Map</h2>
      <p class="muted">Start from a real-world behavioural change, not a ticker. Filter by type, sector, stage.</p>
      <div class="filters">
        <select id="f-type" onchange="themeFilter.type=this.value;render()"><option value="all">All types</option>
          ${['b2c','b2b','cross','macro','policy'].map(x=>`<option value="${x}" ${themeFilter.type===x?'selected':''}>${x.toUpperCase()}</option>`).join('')}</select>
        <select id="f-sector" onchange="themeFilter.sector=this.value;render()"><option value="all">All sectors</option>
          ${sectors.map(x=>`<option value="${x}" ${themeFilter.sector===x?'selected':''}>${x}</option>`).join('')}</select>
        <select id="f-stage" onchange="themeFilter.stage=this.value;render()"><option value="all">All stages</option>
          ${['emerging','validating','scaling','consensus','mature','weakening'].map(x=>`<option value="${x}" ${themeFilter.stage===x?'selected':''}>${x}</option>`).join('')}</select>
        <input id="f-q" placeholder="Search themes…" value="${themeFilter.q}" oninput="themeFilter.q=this.value;render()">
      </div>
      <div class="grid cols-2">
        ${DATA.themes.filter(t=>{
          if(themeFilter.type!=='all'&&t.type!==themeFilter.type)return false;
          if(themeFilter.sector!=='all'&&!t.sectors.includes(themeFilter.sector))return false;
          if(themeFilter.stage!=='all'&&t.stage!==themeFilter.stage)return false;
          if(themeFilter.q&&!t.name.toLowerCase().includes(themeFilter.q.toLowerCase()))return false;
          return true;
        }).map(t=>`
          <div class="card clickable" onclick="go('themes','${t.id}')">
            <div class="row between">${badge(t.type)}<span class="stage">${t.stage}</span></div>
            <h3 class="mt8">${t.name}</h3>
            <p class="muted">${t.thesis.slice(0,120)}…</p>
            <div class="row between mt8"><span class="meta-line">${t.sectors.join(', ')} · ${t.geography}</span></div>
            ${scoreBar(t.conviction)}
          </div>`).join('') || '<div class="empty">No themes match</div>'}
      </div>`;
  }

  function themeDetail(id){
    const t=T(id); if(!t)return root.innerHTML='<div class="empty">Theme not found</div>';
    const evs=(t.evidence||[]).map(S).filter(Boolean).sort((a,b)=>new Date(b.date)-new Date(a.date));
    const picks=(t.beneficiaries||[]).map(cid=>DATA.picks.find(p=>p.companyId===cid)).filter(Boolean);
    const cats=(t.catalysts||[]).map(K).filter(Boolean).sort((a,b)=>new Date(a.date)-new Date(b.date));
    const wl = WS.watch.includes(id);
    root.innerHTML=`
      <span class="back-link" onclick="go('themes')">← Movement Map</span>
      <div class="detail-head">
        <div class="row between"><div><h2>${t.name}</h2><div class="meta-line">${t.geography} · ${t.sectors.join(', ')}</div></div>
        <div class="row">${badge(t.type)}<span class="stage">${t.stage}</span></div></div>
      </div>
      <div class="grid cols-3 mb">
        <div class="card"><div class="kpi-l">Conviction</div>${scoreBar(t.conviction)}</div>
        <div class="card"><div class="kpi-l">Evidence</div>${scoreBar(t.evidenceScore)}</div>
        <div class="card"><div class="kpi-l">Market awareness</div>${scoreBar(t.marketAwareness)}</div>
      </div>
      <div class="grid cols-2">
        <div class="card"><h4>Thesis</h4><p>${t.thesis}</p>
          <div class="mt12"><h4>Drivers</h4>${(t.drivers||[]).map(d=>`<span class="tag">${d}</span>`).join('')}</div>
          <div class="mt12"><h4>Counter-evidence</h4>${(t.counter||[]).map(d=>`<div class="meta-line">• ${d}</div>`).join('')}</div>
        </div>
        <div class="card"><h4>Scenarios</h4>
          <div class="well mt8"><b>Base:</b> ${t.baseCase}</div>
          <div class="well mt8" style="border-left:3px solid var(--accent2)"><b>Bull:</b> ${t.bullCase}</div>
          <div class="well mt8" style="border-left:3px solid var(--danger)"><b>Bear:</b> ${t.bearCase}</div>
          <div class="mt12"><h4>Invalidation</h4><p class="maybe">${t.invalidation}</p></div>
        </div>
      </div>
      <div class="grid cols-2 mt16">
        <div class="card">
          <div class="row between"><h3>Evidence timeline</h3>
          <button class="act" onclick="selectForBrief(['theme','${t.id}'])">Add to brief</button></div>
          <div class="timeline">${evs.map(s=>`
            <div class="ev" onclick="go('signals','${s.id}')" style="cursor:pointer">
              <div class="when">${dateStr(s.date)} · ${s.family} · ${s.confidence}</div>
              <div>${s.text}</div>
              <a class="src" href="${s.url}" target="_blank" onclick="event.stopPropagation()">${s.source}</a>
            </div>`).join('')||'<div class="empty">No evidence yet</div>'}</div>
        </div>
        <div class="card">
          <h3>Beneficiaries &amp; losers</h3>
          <h4 class="mt8">Beneficiaries</h4>
          ${(t.beneficiaries||[]).map(cid=>companyChip(cid)).join('')}
          <h4 class="mt12">Potential losers</h4>
          ${(t.losers||[]).map(cid=>companyChip(cid)).join('')||'<span class="muted">None flagged</span>'}
        </div>
      </div>
      <div class="card mt16">
        <div class="row between"><h3>Stock expressions</h3>
          <button class="act" onclick="selectForBrief(['theme','${t.id}'])">Add theme to brief</button></div>
        <table><thead><tr><th>Role</th><th>Company</th><th>Score</th><th>Status</th><th>Thesis</th></tr></thead><tbody>
        ${picks.map(p=>`<tr style="cursor:pointer" onclick="go('picks','${p.id}')">
          <td><span class="chip">${ROLE_LABEL[p.role]}</span></td>
          <td>${C(p.companyId)?.name||'—'}</td><td>${p.score}</td><td>${p.status}</td>
          <td class="muted">${p.thesis.slice(0,70)}…</td></tr>`).join('')||'<tr><td class="empty">No picks</td></tr>'}
        </tbody></table>
      </div>
      ${cats.length?`<div class="card mt16"><h3>Linked catalysts</h3>
        ${cats.map(k=>`<div class="evidence-item" onclick="go('catalysts','${k.id}')" style="cursor:pointer">
          <b>${dateStr(k.date)}</b> — ${k.title}<div class="meta-line">${k.impact}</div></div>`).join('')}</div>`:''}
      <div class="card mt16">
        <h3>Private workspace</h3>
        <textarea id="note-${t.id}" placeholder="Your notes for this theme (saved only in this browser)…">${WS.notes[t.id]||''}</textarea>
        <div class="btn-row mt8">
          <button class="act primary" onclick="saveNote('${t.id}')">Save note</button>
          <button class="act ${wl?'':''}" onclick="toggleWatch('${t.id}')">${wl?'Remove from watchlist':'Add to watchlist'}</button>
        </div>
      </div>`;
  }

  function companyChip(cid){const c=C(cid);return c?`<span class="tag link" onclick="go('companies','${c.id}')">${c.ticker} · ${c.name}</span>`:''}

  /* ---------- SIGNALS ---------- */
  function signalList(){
    root.innerHTML=`<h2>Signals Ledger</h2>
      <p class="muted">Observations from buying, channel, adoption, hiring, partner, supply-chain, capacity, pricing, policy, community — plus <b>live</b> SEC filings &amp; theme news fetched on Run scan.</p>
      <div class="filters">
        <select id="sfam" onchange="filterSignals($('#sq').value)"><option value="all">All families</option></select>
        <input id="sq" placeholder="Search signals…" oninput="filterSignals(this.value)">
      </div>
      <div id="sig-table"></div>`;
    // populate family filter from combined sources
    const fams=[...new Set([...DATA.signals,...liveSignals()].map(s=>s.family))].sort();
    const sel=$('#sfam'); sel.innerHTML='<option value="all">All families</option>'+fams.map(f=>`<option value="${f}">${f}</option>`).join('');
    sel.onchange=()=>filterSignals($('#sq').value);
    window.filterSignals=q=>renderSignalTable(q);
    renderSignalTable('');
  }
  function renderSignalTable(q){
    const fam=$('#sfam')?.value||'all';
    const live=liveSignals().map(s=>({...s,_live:true}));
    const all=[...live, ...DATA.signals];
    const rows=all.filter(s=>(!q||s.text.toLowerCase().includes(q.toLowerCase())||s.family.toLowerCase().includes(q.toLowerCase()))&&(fam==='all'||s.family===fam));
    $('#sig-table').innerHTML=`${live.length?`<div class="well mb12"><b>${live.length}</b> live signals from last scan — <span class="link" onclick="$('#run-scan')?go('home'):null">run again from Command Centre</span></div>`:''}
      <table><thead><tr><th>Date</th><th>Family</th><th>Type</th><th>Conf.</th><th>Observation</th><th>Source</th></tr></thead><tbody>
      ${rows.map(s=>`<tr style="cursor:pointer" onclick="go('signals','${s.id}')">
        <td>${dateStr(s.date)}</td><td>${s.family}${s._live?' <span class="chip" style="font-size:9px;padding:1px 5px">LIVE</span>':''}</td>
        <td>${s.type==='live'?'<span class="chip">live</span>':badge(s.type)}</td>
        <td class="${s.confidence==='high'?'ok':s.confidence==='low'?'no':'maybe'}">${s.confidence}</td>
        <td>${s.text.slice(0,90)}…</td><td class="muted">${s.source}</td></tr>`).join('')}
      </tbody></table>`;
  }
  function signalDetail(id){
    const s=S(id)||liveSignals().find(x=>x.id===id); if(!s)return root.innerHTML='<div class="empty">Signal not found</div>';
    const isLive=s.type==='live';
    root.innerHTML=`<span class="back-link" onclick="go('signals')">← Signals Ledger</span>
      <div class="card">
        <div class="row between"><div><h2>${s.family} signal</h2><div class="meta-line">${dateStr(s.date)} · ${s.confidence} confidence${isLive?' · LIVE':''}</div></div>${isLive?'<span class="chip">live</span>':badge(s.type)}</div>
        <p class="mt12">${s.text}</p>
        <p><a class="src" href="${s.url}" target="_blank">View source: ${s.source}</a></p>
        ${s.keyword?`<div class="mt8"><span class="tag">keyword: ${s.keyword}</span></div>`:''}
        <div class="mt12"><h4>Linked themes</h4>${(s.themes&&s.themes.length)?s.themes.map(tid=>`<span class="tag link" onclick="go('themes','${tid}')">${T(tid)?.name}</span>`).join(''):'<span class="muted">Live signal — link to a theme via Workspace notes</span>'}</div>
        <div class="mt12"><h4>Linked companies</h4>${(s.companies&&s.companies.length)?s.companies.map(cid=>companyChip(cid)).join(''):`<span class="muted">${s.ticker?'Ticker: '+s.ticker:'Not yet linked'}</span>`}</div>
      </div>`;
  }

  /* ---------- COMPANIES ---------- */
  function companyList(){
    root.innerHTML=`<h2>Companies</h2><p class="muted">Start from a company, move outward to every theme, signal, and catalyst.</p>
      <div class="filters"><input id="cq" placeholder="Search by name or ticker…" oninput="filterCompanies(this.value)"></div>
      <div class="grid cols-3" id="cgrid"></div>`;
    window.filterCompanies=q=>{
      $('#cgrid').innerHTML=DATA.companies.filter(c=>!q||c.name.toLowerCase().includes(q.toLowerCase())||c.ticker.toLowerCase().includes(q.toLowerCase()))
        .map(c=>`<div class="card clickable" onclick="go('companies','${c.id}')">
          <div class="row between"><b>${c.ticker}</b><span class="chip">${c.sector}</span></div>
          <div class="meta-line">${c.name}</div><div class="muted mt8">${c.segments.join(', ')}</div></div>`).join('');
    };
    filterCompanies('');
  }
  function companyDetail(id){
    const c=C(id); if(!c)return root.innerHTML='<div class="empty">Company not found</div>';
    const themes=(c.themes||[]).map(T).filter(Boolean);
    const picks=DATA.picks.filter(p=>p.companyId===id);
    const cats=(c.catalysts||[]).map(K).filter(Boolean);
    root.innerHTML=`<span class="back-link" onclick="go('companies')">← Companies</span>
      <div class="card">
        <div class="row between"><div><h2>${c.name}</h2><div class="meta-line">${c.ticker} · ${c.exchange} · ${c.sector}</div></div>
        <span class="chip">${c.segments.join(' / ')}</span></div>
        <p class="mt12">${c.notes}</p>
      </div>
      <div class="grid cols-2 mt16">
        <div class="card"><h3>Linked themes</h3>${themes.map(t=>`<div class="card clickable mt8" onclick="go('themes','${t.id}')">
          <div class="row between">${badge(t.type)}<span class="stage">${t.stage}</span></div>
          <b class="mt8">${t.name}</b>${scoreBar(t.conviction)}</div>`).join('')||'<div class="empty">None</div>'}</div>
        <div class="card"><h3>Stock expressions</h3>${picks.map(p=>`<div class="card clickable mt8" onclick="go('picks','${p.id}')">
          <div class="row between"><span class="chip">${ROLE_LABEL[p.role]}</span><b>${p.score}</b></div>
          <div class="mt8">${p.thesis}</div></div>`).join('')||'<div class="empty">None</div>'}</div>
      </div>
      ${cats.length?`<div class="card mt16"><h3>Catalysts</h3>${cats.map(k=>`<div class="evidence-item"><b>${dateStr(k.date)}</b> — ${k.title}<div class="meta-line">${k.impact}</div></div>`).join('')}</div>`:''}`;
  }

  /* ---------- PICKS ---------- */
  function pickList(){
    root.innerHTML=`<h2>Stock Expressions</h2><p class="muted">A few reasoned picks per theme — direct, quality, second-order, and (where relevant) contrarian.</p>
      <table><thead><tr><th>Role</th><th>Company</th><th>Theme</th><th>Score</th><th>Status</th><th>Thesis</th></tr></thead><tbody>
      ${[...DATA.picks].sort((a,b)=>b.score-a.score).map(p=>`<tr style="cursor:pointer" onclick="go('picks','${p.id}')">
        <td><span class="chip">${ROLE_LABEL[p.role]}</span></td>
        <td>${C(p.companyId)?.ticker||'—'}</td><td class="muted">${T(p.themeId)?.name?.slice(0,30)||''}</td>
        <td>${p.score}</td><td>${p.status}</td><td class="muted">${p.thesis.slice(0,60)}…</td></tr>`).join('')}
      </tbody></table>`;
  }
  function pickDetail(id){
    const p=P(id); if(!p)return root.innerHTML='<div class="empty">Pick not found</div>';
    const c=C(p.companyId), t=T(p.themeId);
    const evFor=(p.evidenceFor||[]).map(S), evAg=(p.evidenceAgainst||[]).map(S);
    root.innerHTML=`<span class="back-link" onclick="go('picks')">← Stock Expressions</span>
      <div class="card">
        <div class="row between"><div><h2>${c?.name} (${c?.ticker})</h2><div class="meta-line">${ROLE_LABEL[p.role]} · ${t?.name}</div></div>
        <div class="text-right"><div class="kpi">${p.score}</div><div class="kpi-l">composite</div></div></div>
        <p class="mt12"><b>Why this stock:</b> ${p.thesis}</p>
        <div class="grid cols-2 mt12">
          <div><h4>Exposure</h4><div class="well">${p.exposure}</div></div>
          <div><h4>Segment</h4><div class="well">${p.segment}</div></div>
        </div>
        <div class="mt12"><h4>Financial materiality</h4><p>${p.financialMateriality}</p></div>
        <div class="mt12"><h4>Market awareness</h4><p>${p.awareness}</p></div>
        <div class="grid cols-2 mt12">
          <div><h4>Key risk</h4><div class="well" style="border-left:3px solid var(--warn)">${p.risk}</div></div>
          <div><h4>Disconfirmation</h4><div class="well" style="border-left:3px solid var(--danger)">${p.disconfirm}</div></div>
        </div>
        <div class="mt12"><h4>Status</h4><span class="chip">${p.status}</span></div>
      </div>
      <div class="grid cols-2 mt16">
        <div class="card"><h3>Evidence for</h3>${evFor.map(s=>`<div class="evidence-item" onclick="go('signals','${s.id}')" style="cursor:pointer"><div class="when">${dateStr(s.date)}</div>${s.text.slice(0,90)}…</div>`).join('')||'<div class="empty">None</div>'}</div>
        <div class="card"><h3>Evidence against</h3>${evAg.map(s=>`<div class="evidence-item" onclick="go('signals','${s.id}')" style="cursor:pointer"><div class="when">${dateStr(s.date)}</div>${s.text.slice(0,90)}…</div>`).join('')||'<div class="empty">None</div>'}</div>
      </div>
      <div class="card mt16">
        <div class="row between"><h3>Navigation</h3><button class="act" onclick="selectForBrief(['pick','${p.id}'])">Add to brief</button></div>
        <div class="mt8">${companyChip(p.companyId)} <span class="tag link" onclick="go('themes','${p.themeId}')">${t?.name}</span></div>
      </div>`;
  }

  /* ---------- CATALYSTS ---------- */
  function catalystList(){
    const rows=[...DATA.catalysts].sort((a,b)=>new Date(a.date)-new Date(b.date));
    root.innerHTML=`<h2>Catalyst Calendar</h2><p class="muted">When the market may be forced to update expectations.</p>
      <table><thead><tr><th>Date</th><th>Type</th><th>Event</th><th>Companies</th><th>Impact</th></tr></thead><tbody>
      ${rows.map(k=>`<tr style="cursor:pointer" onclick="go('catalysts','${k.id}')">
        <td>${dateStr(k.date)}</td><td><span class="chip">${k.type}</span></td><td>${k.title}</td>
        <td class="muted">${(k.companyIds||[]).map(cid=>C(cid)?.ticker).join(', ')}</td><td>${k.impact}</td></tr>`).join('')}
      </tbody></table>`;
    // clickable rows handled by inline onclick via go('catalysts',id) — add detail
  }
  // catalyst detail (shared handler)
  function catalystDetail(id){
    const k=K(id); if(!k)return catalystList();
    root.innerHTML=`<span class="back-link" onclick="go('catalysts')">← Catalyst Calendar</span>
      <div class="card"><div class="row between"><div><h2>${k.title}</h2><div class="meta-line">${dateStr(k.date)} · ${k.type}</div></div></div>
      <p class="mt12">${k.impact}</p>
      <div class="mt12"><h4>Exposed companies</h4>${(k.companyIds||[]).map(companyChip).join('')||'<span class="muted">None</span>'}</div>
      <div class="mt12"><h4>Themes</h4>${(k.themes||[]).map(tid=>`<span class="tag link" onclick="go('themes','${tid}')">${T(tid)?.name}</span>`).join('')}</div></div>`;
  }
  // route catalysts with id to detail
  const _go=go; go=(v,id)=>{ if(v==='catalysts'&&id){state={...state,view:'catalysts',id};render();window.scrollTo(0,0);return;} _go(v,id); };

  /* ---------- AI BRIEF BUILDER ---------- */
  function selectForBrief([kind,val]){ state.sel=state.sel||new Set(); state.sel.add(`${kind}:${val}`); go('brief'); }
  function briefBuilder(){
    const sel=state.sel||new Set();
    const items=[...sel].map(s=>{const[k,v]=s.split(':');return{k,v};});
    root.innerHTML=`
      <h2>AI Brief Builder</h2>
      <p class="muted">Export a clean, source-linked research brief to paste into another AI for a different analysis.</p>
      <div class="card">
        <h4>Selected items</h4>
        ${items.length?`<div class="mt8">${items.map(i=>`<span class="tag">${i.k}: ${i.v}</span>`).join('')}</div>`:'<div class="empty">Nothing selected yet. Open a theme or pick and click "Add to brief".</div>'}
        <div class="btn-row mt12">
          <button class="act primary" onclick="generateBrief()" ${items.length?'':'disabled'}>Generate Markdown brief</button>
          <button class="act" onclick="generateJSON()" ${items.length?'':'disabled'}>Export JSON</button>
          <button class="act" onclick="state.sel=new Set();render()">Clear</button>
        </div>
      </div>
      <div class="card mt16"><textarea id="brief-out" placeholder="Brief will appear here…"></textarea>
        <div class="btn-row mt8"><button class="act primary" onclick="copyBrief()">Copy to clipboard</button>
        <button class="act" onclick="downloadBrief()">Download .md</button></div></div>
      <div class="card mt16"><h4>Suggested prompts</h4>
        <ul class="checklist">
          <li>Stress-test the financial materiality of this theme.</li>
          <li>Identify the best public-market expression, including second-order beneficiaries.</li>
          <li>List hidden assumptions and evidence that would disprove this thesis.</li>
          <li>Compare these companies as expressions of the same theme.</li>
          <li>Assess whether the trend is already reflected in earnings expectations.</li>
        </ul></div>`;
  }
  function briefObj(){
    const out={themes:[],picks:[],generatedAt:new Date().toISOString()};
    (state.sel||new Set()).forEach(s=>{const[k,v]=s.split(':'); if(k==='theme')out.themes.push(T(v)); if(k==='pick')out.picks.push(P(v));});
    out.themes.forEach(t=>{t.evidenceItems=(t.evidence||[]).map(S); t.pickItems=(t.beneficiaries||[]).map(cid=>DATA.picks.find(p=>p.companyId===cid)).filter(Boolean)});
    out.picks.forEach(p=>{p.company=C(p.companyId); p.theme=T(p.themeId); p.evidenceForItems=(p.evidenceFor||[]).map(S); p.evidenceAgainstItems=(p.evidenceAgainst||[]).map(S)});
    return out;
  }
  function mdBrief(){
    const o=briefObj(); let m=`# Research Brief\n_Generated ${new Date().toLocaleString()}_\n\n`;
    o.themes.forEach(t=>{m+=`## Theme: ${t.name}\n**Type:** ${t.type} · **Stage:** ${t.stage} · **Conviction:** ${t.conviction}/100\n\n**Thesis:** ${t.thesis}\n\n**Drivers:** ${t.drivers.join('; ')}\n**Counter:** ${t.counter.join('; ')}\n\n**Scenarios**\n- Base: ${t.baseCase}\n- Bull: ${t.bullCase}\n- Bear: ${t.bearCase}\n- Invalidation: ${t.invalidation}\n\n### Evidence\n`;
    (t.evidenceItems||[]).forEach(s=>{m+=`- [${s.date}] ${s.family} (${s.confidence}): ${s.text} — ${s.url}\n`});
    m+=`\n### Stock expressions\n`; (t.pickItems||[]).forEach(p=>{m+=`- ${ROLE_LABEL[p.role]} — ${p.company?.ticker}: ${p.thesis} (score ${p.status})\n`}); m+=`\n`;
    });
    o.picks.forEach(p=>{if(!o.themes.find(t=>t.id===p.themeId)){m+=`## Pick: ${p.company?.name} (${p.company?.ticker})\n**Role:** ${ROLE_LABEL[p.role]} · **Score:** ${p.score}\n**Why:** ${p.thesis}\n**Exposure:** ${p.exposure} · **Segment:** ${p.segment}\n**Financial materiality:** ${p.financialMateriality}\n**Risk:** ${p.risk} · **Disconfirmation:** ${p.disconfirm}\n\n### Evidence for\n`; (p.evidenceForItems||[]).forEach(s=>{m+=`- [${s.date}] ${s.text} — ${s.url}\n`}); m+=`\n### Evidence against\n`; (p.evidenceAgainstItems||[]).forEach(s=>{m+=`- [${s.date}] ${s.text} — ${s.url}\n`}); m+=`\n`;}});
    m+=`\n---\n_Suggested: paste into an AI and ask it to stress-test financial materiality, find hidden assumptions, and compare expressions of the same theme._`;
    return m;
  }
  window.generateBrief=()=>{ $('#brief-out').value=mdBrief(); };
  window.generateJSON=()=>{ $('#brief-out').value=JSON.stringify(briefObj(),null,2); };
  window.copyBrief=()=>{const ta=$('#brief-out'); ta.select(); document.execCommand('copy'); };
  window.downloadBrief=()=>{const b=new Blob([$('#brief-out').value],{type:'text/markdown'});const a=el('a');a.href=URL.createObjectURL(b);a.download='thesis-brief.md';a.click();};

  /* ---------- WORKSPACE ---------- */
  function workspace(){
    const notes=WS.notes, watch=WS.watch.map(T).filter(Boolean), obs=WS.obs;
    root.innerHTML=`<h2>Private Workspace</h2>
      <p class="muted"><span class="privacy-flag">🔒</span> Everything here is stored only in this browser (localStorage). It is never uploaded to GitHub.</p>
      <div class="grid cols-2">
        <div class="card"><h3>Watchlist (${watch.length})</h3>
          ${watch.length?watch.map(t=>`<div class="evidence-item"><b>${t.name}</b><div class="meta-line">${t.type} · ${t.stage}</div>
          <button class="act mt8" onclick="toggleWatch('${t.id}')">Remove</button></div>`).join(''):'<div class="empty">Empty</div>'}</div>
        <div class="card"><h3>Your observations (${obs.length})</h3>
          <textarea id="obs-text" placeholder="Add a manual observation (date, source, what you saw)…" style="min-height:80px"></textarea>
          <button class="act primary mt8" onclick="addObs()">Add observation</button>
          ${obs.length?obs.map((o,i)=>`<div class="evidence-item mt8"><div class="when">${dateStr(o.date)}</div>${o.text}<button class="act mt8" onclick="delObs(${i})">Delete</button></div>`).join(''):''}</div>
      </div>
      <div class="card mt16"><h3>Theme notes</h3>
        ${DATA.themes.map(t=>`<div class="mt8"><b>${t.name}</b><textarea id="wn-${t.id}" placeholder="Notes…">${notes[t.id]||''}</textarea></div>`).join('')}</div>
      <div class="card mt16"><h3>Backup &amp; privacy</h3>
        <div class="btn-row"><button class="act" onclick="exportWS()">Export workspace (JSON)</button>
        <button class="act" onclick="importWS()">Import workspace</button>
        <button class="act" onclick="clearWS()">Clear all workspace data</button></div>
        <input type="file" id="ws-import" accept="application/json" style="display:none" onchange="readWS(this)"></div>`;
  }
  window.saveNote=id=>{const n=WS.notes;n[id]=$(`#note-${id}`).value;WS.notes=n;alert('Note saved (browser-only).');};
  window.toggleWatch=id=>{const w=WS.watch;const i=w.indexOf(id);if(i>=0)w.splice(i,1);else w.push(id);WS.watch=w;render();};
  window.addObs=()=>{const ta=$('#obs-text');if(!ta.value.trim())return;const o=WS.obs;o.push({date:new Date().toISOString().slice(0,10),text:ta.value.trim()});WS.obs=o;ta.value='';render();};
  window.delObs=i=>{const o=WS.obs;o.splice(i,1);WS.obs=o;render();};
  window.exportWS=()=>{const b=new Blob([JSON.stringify({notes:WS.notes,watch:WS.watch,obs:WS.obs},null,2)],{type:'application/json'});const a=el('a');a.href=URL.createObjectURL(b);a.download='thesis-workspace.json';a.click();};
  window.importWS=()=>$('#ws-import').click();
  window.readWS=input=>{const f=input.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(d.notes)WS.notes=d.notes;if(d.watch)WS.watch=d.watch;if(d.obs)WS.obs=d.obs;render();}catch(e){alert('Invalid file');}};r.readAsText(f);};
  window.clearWS=()=>{if(confirm('Delete all workspace data from this browser?')){['ts_notes','ts_watch','ts_obs'].forEach(k=>localStorage.removeItem(k));render();}};

  /* expose go for inline handlers */
  window.go=go; window.state=state; window.selectForBrief=selectForBrief;
  Object.defineProperty(window,'state',{get:()=>state,set:v=>state=v});

  render();
})();
