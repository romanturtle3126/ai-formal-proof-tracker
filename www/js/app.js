"use strict";
const D=window.TRACKER_DATA, CFG=window.TRACKER_CONFIG||{nodeStyle:"A"};
const $=s=>document.querySelector(s), esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* Inline Material Symbols (js/icons.js): never a system-font glyph. */
const ic=(name,cls="")=>`<svg class="ic-svg ${cls}" viewBox="0 -960 960 960" aria-hidden="true" focusable="false"><path d="${(window.ICON_PATHS||{})[name]||""}"/></svg>`;
const CHEV=`<span class="chev">${ic("chevron-right")}</span>`, EXT=ic("open-in-new","inl"), WARN=ic("warning","inl warn");

/* ---------- Native bridge (Capacitor) ----------
   Plugins are reached through window.Capacitor, so the web build needs no
   bundler and simply skips them. Every call is guarded: a missing plugin is
   never an error. */
const CAP=window.Capacitor, NATIVE=!!(CAP&&CAP.isNativePlatform&&CAP.isNativePlatform());
const plugin=n=>NATIVE?((CAP.Plugins&&CAP.Plugins[n])||(CAP.registerPlugin&&CAP.registerPlugin(n))||null):null;
const safe=p=>{try{return Promise.resolve(p).catch(()=>{})}catch(e){return Promise.resolve()}};
function hap(){const h=plugin("Haptics");if(h)safe(h.impact({style:"LIGHT"}))}

/* ---------- Saved state ----------
   localStorage is read synchronously at start; on Android it is mirrored to
   @capacitor/preferences, which survives WebView storage clean-ups. */
const STORE_KEY="tracker.v2";
let SAVED={};try{SAVED=JSON.parse(localStorage.getItem(STORE_KEY)||"{}")||{}}catch(e){SAVED={}}
function save(patch){Object.assign(SAVED,patch);const s=JSON.stringify(SAVED);
 try{localStorage.setItem(STORE_KEY,s)}catch(e){}
 const p=plugin("Preferences");if(p)safe(p.set({key:STORE_KEY,value:s}))}
const byId=(a,id)=>a.find(x=>x.id===id), claim=id=>byId(D.claims,id), actor=id=>byId(D.actors,id), source=id=>byId(D.sources,id);
const ART={"openai-extended-riemann-2026":{img:"assets/erh-manuscript.png",ms:1,glyph:"\\zeta",alt:"Real manuscript first page with abstract",cap:"Manuscript · Apache-2.0"},
"openai-abc-2026":{img:"assets/abc-manuscript.png",ms:1,glyph:"a{+}b{=}c",alt:"Real manuscript first page with abstract",cap:"Manuscript · Apache-2.0"},
"openai-schanuel-2026":{img:"assets/schanuel-manuscript.png",ms:1,glyph:"e^{z}",alt:"Real manuscript first page with abstract",cap:"Manuscript · Apache-2.0"},
"equational-theories-2025":{img:"assets/etp-graph.png",glyph:"\\diamond",alt:"Computed schematic of an implication graph",cap:"Computed schematic · static · not project data"}};
const art=c=>ART[c.id]||{img:"assets/zeta-3d.png",glyph:"\\vdash",alt:"Computed mathematical diagram",cap:"Computed 3D · static"};
function math(tex){try{return katex.renderToString(tex,{throwOnError:false})}catch(e){return esc(tex)}}
function prose(s){return String(s??"").split(/(\$[^$]+\$)/g).map(p=>p.startsWith("$")&&p.endsWith("$")&&p.length>2?math(p.slice(1,-1)):esc(p)).join("")}
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmt(iso,year){if(!iso)return"—";const d=new Date(iso.length===10?iso+"T12:00:00Z":iso);return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${year?", "+d.getUTCFullYear():""}`}
const LATEST=new Date(D.meta.data_date+"T23:59:00Z").getTime();
const SNAPS=[...new Set(D.events.map(e=>e.event_at))].sort().map(t=>new Date(t).getTime()).concat(LATEST);
let view={name:"map"}, tab="map", layers={research:true,competition:false,open:true}, snap=SNAPS.length-1, mapT=null, humanInfo=false;
const eventsFor=(id,until=LATEST)=>D.events.filter(e=>e.claim_id===id&&new Date(e.event_at)<=until).sort((a,b)=>new Date(a.event_at)-new Date(b.event_at));
function stateAt(c,until=LATEST){const st={formal_check:"unverified",statement_match:"unverified",peer_review:"unverified"};let released=null,lastChange=null,changes={};
 for(const e of eventsFor(c.id,until)){if(e.kind==="claim_released")released=e;for(const t of e.track_changes||[]){st[t.track]=t.to;changes[t.track]={...t,event:e};lastChange=e}}
 return{...st,released,lastChange,changes,until}}
const STAGES=[["released","Released"],["formal_check","Formal"],["statement_match","Statement"],["peer_review","Peer review"]];
const WORD={passed:"Passed",partial:"Partial",unverified:"Waiting",failed:"Failed",disputed:"Disputed",released:"Released"};
function stageState(st,k){return k==="released"?(st.released?"released":"unverified"):st[k]}
function waitingOn(st){const p=STAGES.slice(1).filter(([k])=>st[k]==="partial").map(([,n])=>n.toLowerCase());
 if(p.length)return p.join(" + ")+(p.includes("statement")?" review":"");
 const w=STAGES.slice(1).find(([k])=>st[k]!=="passed");return w?w[1].toLowerCase():"nothing recorded"}
function daysAt(st){const t=st.lastChange||st.released;if(!t)return 0;return Math.max(0,Math.floor((st.until-new Date(t.event_at))/864e5))}
function bar(c,st,labels=true,clickable=false){return `<div class="bar" role="group" aria-label="Milestone stages">${STAGES.map(([k,n])=>{const s=stageState(st,k);
 const cur=s==="partial"||(s==="unverified"&&!STAGES.some(([x])=>stageState(st,x)==="partial"))?"cur":"";
 const inner=`<div class="track">${s==="unverified"?"":`<div class="fill ${s}"></div>`}</div>${labels?`<div class="lab"><b>${n}</b>${k==="released"&&st.released?fmt(st.released.event_at):WORD[s]}</div>`:""}`;
 return clickable?`<button class="seg ${cur}" data-stage="${k}" data-claim="${c.id}" aria-label="${n}: ${WORD[s]}. Show evidence">${inner}</button>`:`<div class="seg ${cur}">${inner}</div>`}).join("")}</div>`}
const ROLE={classical_automation:"Classical automation",ai_formalized_human_proof:"AI formalized a human proof",ai_discovered_proof:"AI-discovered proof",human_ai_collaboration:"Human–AI collaboration"};
function humanLane(c,compact){return `<button class="row" data-human="${c.id}" style="width:100%">
 <span style="width:38px;height:38px;border-radius:13px;background:linear-gradient(135deg,var(--human-a),var(--human-b));display:grid;place-items:center;flex:none;color:#fff">${ic("edit-note","sm")}</span>
 <span style="flex:1"><b>Human-readable proof</b><div class="small">${c.human_proof?esc(c.human_proof.label):"None found · checked "+fmt(D.meta.data_date)}</div>
 ${compact?"":`<div class="track" style="margin-top:10px"></div>`}</span><span class="chip">Parallel</span>${CHEV}</button>`}
function claimCard(c,until=LATEST){const st=stateAt(c,until);return `<div class="card">
 <button data-claim-open="${c.id}" style="display:block;width:100%"><span class="hero ${art(c).ms?"ms":""}" style="display:block;${art(c).ms?"":"height:132px"}"><img src="${art(c).img}" alt="${esc(art(c).alt)}"></span>
 <span style="display:block;padding:15px 17px 6px"><span class="title">${prose(c.title)}</span>
 <span class="small" style="display:block;margin:5px 0 12px">${esc(c.lab)} · ${ROLE[c.ai_role.primary]||""} · ${esc(c.proof_assistant)} · waiting on ${waitingOn(st)} · ${daysAt(st)} day${daysAt(st)===1?"":"s"} at this stage</span></span></button>
 <div style="padding:0 17px 14px">${bar(c,st,true,true)}</div></div>`}

/* ---------- Catalogue (graph C) ----------
   Graph C layout only: 2D clustered discipline hubs with counts by
   default, 3D one tap away, search and formal filters. The catalogue is a
   dated snapshot, never timeline-scrubbed: most families have no established
   public release date, so scrubbing them would invent history. Promoted
   claims keep their own sourced event chronology on their claim pages. */
const CAT=D.catalogue||{meta:{},openai:{families:[],manuscripts:[],challenges_pool_all_known:[],releases_history:[]},alpoge_collection:{},graph:{nodes:[],edges:[]}};
const OA=CAT.openai||{}, FAMS=OA.families||[];
/* Manuscripts and the challenge pool arrive later in data-detail.js (fast
   start). Until then screens use the counts precomputed at build time from
   the same arrays, and lists that need the records show a loading line. */
let MSS=OA.manuscripts||[], CHS=OA.challenges_pool_all_known||[], DETAIL=!!OA.manuscripts;
const DC=OA.detail_counts||{};
const N_MSS=()=>DETAIL?MSS.length:(DC.manuscripts??0), N_CHS=()=>DETAIL?CHS.length:(DC.challenges??0);
const CAT_DATE=CAT.meta?.as_of||D.meta.data_date;
const CAT_COMMIT=CAT.meta?.openai_commit||"";
let MS_BY_FAM={}, CH_BY_FAM={};const FAM_BY_ID={};
FAMS.forEach(f=>FAM_BY_ID[f.id]=f);
let MAPPED_CH=DC.challenges_mapped??0;
function indexDetail(){MS_BY_FAM={};CH_BY_FAM={};
 MSS.forEach(m=>{(MS_BY_FAM[m.family_id]??=[]).push(m)});
 CHS.forEach(c=>{if(c.family_id_mapped)(CH_BY_FAM[c.family_id_mapped]??=[]).push(c)});
 if(DETAIL)MAPPED_CH=CHS.filter(c=>c.family_id_mapped).length}
indexDetail();
/* Family manuscript counts are known before the detail file: each family
   lists its manuscript ids. */
const famMsCount=f=>DETAIL?(MS_BY_FAM[f.id]||[]).length:(f.manuscript_ids||f.manuscripts||[]).length;
const LEAN_FAMS=FAMS.filter(f=>f.formal_artifact_doc_exists).length;
const WAIT_FAMS=FAMS.length-LEAN_FAMS;
const SUTH_FAMS=FAMS.filter(f=>(f.checker_progress?.sutherland_pages||[]).length);
const SUTH_CH=OA.checker_counts?.sutherland_openai_challenges??30;
/* Promoted claims sit INSIDE catalogue families; they are never extra nodes
   and never added to the family count. Beal/FLT exist only as family 385. */
const PROMOTED_IN=Object.fromEntries((CAT.promoted_overlays||[]).map(o=>[o.family_number,o.claim_id]));
const FAMILY_OF_CLAIM=Object.fromEntries(Object.entries(PROMOTED_IN).map(([n,id])=>[id,n]));
const DISCIPLINES=[...new Set(FAMS.map(f=>f.discipline))];
const DISC_SHORT={"Number theory":"Number theory","Algebraic and complex geometry":"Alg. geom.","Algebra":"Algebra","Group theory":"Groups","Combinatorics":"Combinatorics","Convex and metric geometry":"Convex","Real and complex analysis":"Analysis","Functional analysis":"Functional","Partial differential equations":"PDE","Dynamical systems and ergodic theory":"Dynamics","Probability and statistical mechanics":"Probability","Differential geometry":"Diff. geom.","Topology":"Topology","Operator algebras":"Operator alg.","Mathematical physics":"Math physics","Mathematical logic":"Logic","Theoretical computer science":"Theory CS"};
const DISC_COL={},DISC_COL_LIGHT={};DISCIPLINES.forEach((d,i)=>{const h=(i*137.5+210)%360;DISC_COL[d]=`hsl(${h} 32% 68%)`;DISC_COL_LIGHT[d]=`hsl(${h} 40% 44%)`});
/* Canvas colours per theme (the canvas cannot read CSS variables directly). */
function canvasPalette(){const light=document.documentElement.dataset.theme==="light";
 return light?{light,disc:DISC_COL_LIGHT,edge:"rgba(60,75,110,.17)",edgeDim:"rgba(60,75,110,.04)",hubFill:"#FFFFFF",hubTxt:"#1A1C22",hubLab:"#2F3A4F",hubLabBack:"#7A8293",
   halo:"rgba(255,255,255,.95)",lab:"#3A4150",labMajor:"#0D1020",prom:"#1A1C22",ring:"#A07F2E",glyph:"rgba(255,255,255,.92)",sel:"#3D5A8C"}
  :{light,disc:DISC_COL,edge:"rgba(150,165,195,.13)",edgeDim:"rgba(150,165,195,.04)",hubFill:"#1C2331",hubTxt:"#E6E9F0",hubLab:"#C3CBDB",hubLabBack:"#7D8798",
   halo:"rgba(13,16,26,.95)",lab:"#C9CEDA",labMajor:"#FFFFFF",prom:"#E8E9EC",ring:"#C9B078",glyph:"rgba(13,16,26,.85)",sel:"#E8E9EC"}}
const checkedCount=f=>(f.checker_progress?.challenges_with_independent_records||[]).length;
const plural=(n,w,pl)=>`${n} ${n===1?w:(pl||w+"s")}`;

/* LaTeX from overview.tex: math through bundled KaTeX, TeX accents and
   dashes in the surrounding words set as ordinary text. */
const TEX_ACCENT={'"a':"ä",'"o':"ö",'"u':"ü",'"A':"Ä",'"O':"Ö",'"U':"Ü","'e":"é","'a":"á","'o":"ó","'E":"É","`e":"è","'i":"í","'u":"ú"};
function texWords(s){
 s=String(s??"").replace(/\\href\{([^}]+)\}\{([^}]+)\}/g,(m,u,t)=>"\u0001"+u+"\u0002"+t+"\u0003")
  .replace(/\\H\{o\}/g,"ő").replace(/\{\\l\}/g,"ł").replace(/\{\\o\}|\\o\s/g,"ø")
  .replace(/\\textquotesingle\s?/g,"'").replace(/\\(["'`][A-Za-z])/g,(m,k)=>TEX_ACCENT[k]||k[1])
  .replace(/---/g,"—").replace(/--/g,"–").replace(/\\%/g,"%").replace(/\\&/g,"&").replace(/~/g," ");
 return esc(s).replace(/\u0001([^\u0002]+)\u0002([^\u0003]+)\u0003/g,(m,u,t)=>`<a href="${u}" target="_blank" rel="noopener">${t}${EXT}</a>`)}
function safeMath(tex){try{return katex.renderToString(String(tex).replace(/\\gt\b/g,">").replace(/\\lt\b/g,"<"),{throwOnError:true})}
 catch(e){return `<code class="texfallback">${esc(tex)}</code>`}}
function texProse(s){return String(s??"").split(/(\$[^$]+\$)/g).map(p=>
 p.startsWith("$")&&p.endsWith("$")&&p.length>2?safeMath(p.slice(1,-1)):texWords(p)).join("")}
/* Plain text for canvas labels and aria: notation read, not raw delimiters. */
function plainTex(s){return String(s??"")
 .replace(/\$([^$]+)\$/g,(m,t)=>t.replace(/\\mathbb\s*\{?([A-Za-z])\}?/g,"$1").replace(/\\(log|exp|sin|cos|lim|max|min)\b/g," $1 ")
  .replace(/\\[a-zA-Z]+/g," ").replace(/[{}\\^_]/g," ").replace(/\s+/g," ").trim())
 .replace(/\\H\{o\}/g,"ő").replace(/\{\\l\}/g,"ł").replace(/\{\\o\}|\\o\s/g,"ø")
 .replace(/\\textquotesingle\s?/g,"'").replace(/\\(["'`][A-Za-z])/g,(m,k)=>TEX_ACCENT[k]||k[1])
 .replace(/--/g,"–").replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim()}
/* CONTENTS abstracts: GitHub math ($`...`$) through KaTeX where it parses,
   only <i>/<sub>/<sup> kept, everything else escaped text. A formula that
   will not parse shows its LaTeX source, never a blank. */
function abstractHTML(s){
 const doc=new DOMParser().parseFromString(String(s??""),"text/html");
 const text=t=>String(t).split(/(\$`[^`]+`\$|\$[^$]+\$)/g).map(p=>{
   let m=p.match(/^\$`([^`]+)`\$$/)||p.match(/^\$([^$]+)\$$/);
   return m?safeMath(m[1]):esc(p)}).join("");
 const walk=n=>[...n.childNodes].map(c=>{
   if(c.nodeType===3)return text(c.textContent);
   if(c.nodeType!==1)return "";
   const tag=c.tagName.toLowerCase(), inner=walk(c);
   return tag==="i"||tag==="em"?`<em>${inner}</em>`:tag==="sub"?`<sub>${inner}</sub>`:tag==="sup"?`<sup>${inner}</sup>`:inner}).join("");
 return walk(doc.body)}
const stripMD=s=>String(s??"").replace(/\[([^\]]+)\]\([^)]+\)/g,"$1").replace(/\*\*/g,"").replace(/^\s*[-*]\s+/gm,"• ");

const LOADING=`<p class="small loading" data-testid="detail-loading">Loading the full records…</p>`;
const SNAPSHOT_LINE=`Catalogue snapshot · ${fmt(CAT_DATE,true)} · not timeline-scrubbed`;
const UNKNOWN_LINE=`Exact formalized-manuscript count unknown: a Lean doc listed for a family is never an independent pass, and does not say every manuscript in it is formalized.`;

function familyChips(f,original){const ch=checkedCount(f),p=PROMOTED_IN[f.family_number];
 return `<span class="chip">${f.formal_artifact_doc_exists?`<span class="legdot"></span>${original?"Lean doc listed":"Has Lean code"}`:`<span class="legdot ring"></span>${original?"No Lean doc listed":"No Lean code listed"}`}</span>`+
 (ch?`<span class="chip chk">${plural(ch,"challenge")} with checker records</span>`:"")+
 (p?`<span class="chip prom">Promoted claim inside</span>`:"")+
 `<span class="chip">Peer review unverified</span>`}
function familyRow(f){return `<button class="row famrow" data-family="${f.id}" data-testid="family-row-${f.family_number}">
 <span class="famnum">${f.family_number}</span><span style="flex:1;min-width:0">
 <b style="font-size:14.5px;line-height:1.35">${texProse(f.title_tex_verbatim_overview)}</b>
 <span class="small" style="display:block;margin:3px 0 7px">${esc(f.discipline)} · ${plural(famMsCount(f),"manuscript")}</span>
 <span class="chips">${familyChips(f)}</span></span>${CHEV}</button>`}
const prominence=(a,b)=>(checkedCount(b)>0)-(checkedCount(a)>0)||
 (!!b.formal_artifact_doc_exists)-(!!a.formal_artifact_doc_exists)||a.family_number.localeCompare(b.family_number);

/* Search index, built once: families, their manuscripts and exact-mapped
   challenges, plus the collection, ETP and promoted claims. Unmapped
   Comparator configs are reported as pool, never guessed onto a family. */
let SEARCH_INDEX=null;
function searchIndex(){if(SEARCH_INDEX)return SEARCH_INDEX;
 SEARCH_INDEX=FAMS.map(f=>({kind:"family",id:f.id,f,
  hay:(f.family_number+" "+f.title_verbatim_contents+" "+plainTex(f.title_tex_verbatim_overview)+" "+f.discipline+" "+
   (MS_BY_FAM[f.id]||[]).map(m=>m.title_verbatim_contents+" "+m.abstract_verbatim_contents).join(" ")+" "+
   (CH_BY_FAM[f.id]||[]).map(c=>c.name+" "+(c.yaml_declarations||[]).map(d=>d.declaration).join(" ")).join(" ")).toLowerCase()}));
 D.claims.forEach(c=>SEARCH_INDEX.push({kind:"claim",id:c.id,c,hay:(plainTex(c.title)+" "+c.lab+" promoted claim "+(FAMILY_OF_CLAIM[c.id]?"family "+FAMILY_OF_CLAIM[c.id]:"")).toLowerCase()}));
 (D.collections||[]).forEach(x=>SEARCH_INDEX.push({kind:"collection",id:x.id,x,hay:(x.title+" collection 41 statements levent").toLowerCase()}));
 return SEARCH_INDEX}
function runSearch(q){q=q.trim().toLowerCase();if(!q)return{items:[],pool:[]};
 const terms=q.split(/\s+/);
 const items=searchIndex().filter(e=>terms.every(t=>e.hay.includes(t)))
  .sort((a,b)=>(a.kind==="family")-(b.kind==="family")||(a.f&&b.f?prominence(a.f,b.f):0));
 const pool=CHS.filter(c=>!c.family_id_mapped&&terms.every(t=>(c.name+" "+(c.yaml_declarations||[]).map(d=>d.declaration).join(" ")).toLowerCase().includes(t)));
 return{items,pool}}
function searchResultsHTML(q){const{items,pool}=runSearch(q);
 if(!q.trim())return "";
 const rows=items.slice(0,14).map(e=>e.kind==="family"?familyRow(e.f):
  e.kind==="claim"?`<button class="row" data-claim-open="${e.id}"><span class="famnum">${ic("star","sm")}</span><span style="flex:1"><b>${prose(e.c.title)}</b>
   <span class="small" style="display:block">Promoted claim${FAMILY_OF_CLAIM[e.id]?` · inside OpenAI family ${FAMILY_OF_CLAIM[e.id]}, not an extra family`:" · classical automation, formal partial"}</span></span>${CHEV}</button>`
  :`<button class="row" data-collection="${e.id}"><span class="famnum">41</span><span style="flex:1"><b>${esc(e.x.title)}</b>
   <span class="small" style="display:block">One collection · not an Anthropic entry</span></span>${CHEV}</button>`).join("");
 return `<div class="searchhead">${items.length?`${plural(items.length,"result")}${items.length>14?" · first 14 shown":""}`:"No family, claim or collection matches."}</div>${rows}
 ${pool.length?`<div class="small" style="padding:10px 18px">Also in the unmapped Comparator pool: ${pool.slice(0,6).map(c=>esc(c.name)).join(", ")}${pool.length>6?"…":""} — no family is guessed for ${pool.length===1?"it":"them"}.</div>`:""}`}


/* Graph nodes: 380 OpenAI families + the Alpöge collection + ETP = 382,
   around 17 source-discipline hubs. Deterministic layout (discipline grid,
   golden-angle cluster order, jitter hashed from the stable id), so the
   world never rearranges itself between visits or filters. Edges are
   discipline membership from the source catalogue only — no similarity,
   no inferred relationships, no lines to a lab. */
function hash01(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return((h>>>0)%10000)/10000}
const HUBS={},GNODES=[];let G_COLS=4,G_WORLD={w:1200,h:1500};
(function buildGraph(){
 DISCIPLINES.forEach((d,i)=>{
  const t=Math.acos(1-2*(i+.5)/DISCIPLINES.length),p=i*2.39996;
  HUBS[d]={d,x:0,y:0,x3:Math.sin(t)*Math.cos(p)*430,y3:Math.cos(t)*430,z3:Math.sin(t)*Math.sin(p)*430}});
 /* Content nodes come from catalogue.graph itself (382): families carry
    lean_doc, the collection and ETP carry lean_doc:null with
    formal_waiting:false and their own formal_evidence — no Lean doc is
    invented for them. Filters read formal_waiting. */
 (CAT.graph?.nodes||[]).filter(n=>n.kind!=="discipline_hub").forEach(g=>{
  const f=FAM_BY_ID[g.id];
  GNODES.push({id:g.id,kind:g.kind==="catalogue_family"?"family":g.kind==="collection"?"collection":"claim",
   f,num:g.family_number||(g.kind==="collection"?"41":"ETP"),d:g.discipline,
   title:plainTex(g.label_tex||g.label||g.id),leanDoc:g.lean_doc,waiting:!!g.formal_waiting,
   lean:!g.formal_waiting,formalEvidence:g.formal_evidence||(g.lean_doc?"lean_doc_listed":null),
   checked:f?checkedCount(f):(g.checked_challenges||[]).length,
   promoted:(g.promoted_claim_ids||[])[0]||null,major:!!g.prominent})});
 if(!GNODES.length)FAMS.forEach(f=>GNODES.push({id:f.id,kind:"family",f,num:f.family_number,d:f.discipline,
  title:plainTex(f.title_tex_verbatim_overview),leanDoc:!!f.formal_artifact_doc_exists,
  waiting:!f.formal_artifact_doc_exists,lean:!!f.formal_artifact_doc_exists,
  checked:checkedCount(f),promoted:PROMOTED_IN[f.family_number]||null}));
 GNODES.forEach(n=>n.major=n.major||n.checked>0||!!n.promoted);
 layoutGraph(4);
})();
/* Same deterministic clusters in a 4-column phone grid or a 6-column
   wide grid; cluster order and jitter never change with data or filters. */
function layoutGraph(cols){G_COLS=cols;
 const rows=Math.ceil(DISCIPLINES.length/cols);
 DISCIPLINES.forEach((d,i)=>{const row=(i/cols)|0,inRow=Math.min(cols,DISCIPLINES.length-row*cols);
  HUBS[d].x=(cols-inRow)*150+((i%cols)+.5)*300;HUBS[d].y=(row+.5)*300});
 G_WORLD={w:cols*300,h:rows*300};
 const byD={};GNODES.forEach(n=>{(byD[n.d]??=[]).push(n)});
 Object.values(byD).forEach(a=>a.forEach((n,i)=>{const h=HUBS[n.d];if(!h)return;
  const ang=i*2.39996+(hash01(n.id)-.5)*.55, r=44+Math.sqrt(i+.6)*16.5+(hash01(n.id+"r")-.5)*12;
  n.x=h.x+Math.cos(ang)*r*1.06;n.y=h.y+Math.sin(ang)*r*.94;
  const rr=20+Math.sqrt(i+.6)*20;
  n.x3=h.x3+Math.cos(ang)*rr;n.y3=h.y3+Math.sin(ang)*rr*.8;n.z3=h.z3+(hash01(n.id+"z")-.5)*130}))}
const G={mode:"2d",filter:"all",query:"",scale:1,fit:1,ox:0,oy:0,ry:.6,rx:-.25,z3:1,fitted:false,sel:null,drawn:0,labels:0};
const gVisible=n=>G.filter==="all"||(G.filter==="lean")===n.lean;
let _qCache=["",null];
const gQueryIds=()=>{if(_qCache[0]!==G.query)_qCache=[G.query,G.query.trim()?new Set(runSearch(G.query).items.map(e=>e.id)):null];return _qCache[1]};

const modeLabel=()=>G.mode==="3d"?`${ic("grid-on","sm")}2D`:`${ic("view-in-ar","sm")}3D`;
const settingsBtn=()=>`<button class="iconbtn" data-go="settings" aria-label="Settings" data-testid="open-settings">${ic("settings")}</button>`;
const headGear=()=>`<div class="headgear">${settingsBtn()}</div>`;
const detOpen=k=>(SAVED.details||{})[k]?" open":"";
function mapScreen(){
 return `<div id="mapwrap" data-testid="graph">
 <div class="maphead"><div><h1>AI Formal Proof Tracker</h1>
  <div class="small tagline" data-testid="tagline">New maths results from AI and automation, and how far each has been checked.</div></div>
  ${settingsBtn()}</div>
 <div class="graphbar" role="group" aria-label="Graph filters and search">
  ${[["all",`All ${GNODES.length}`],["lean","Lean/formal"],["waiting","Waiting"]].map(([k,n])=>
   `<button class="gchip ${G.filter===k?"on":""}" data-gfilter="${k}" data-testid="filter-${k}" aria-pressed="${G.filter===k}">${n}</button>`).join("")}
  <label class="searchwrap">${ic("search")}<input id="gq" data-testid="graph-search" type="search" placeholder="Search" aria-label="Search families, manuscripts, challenges and claims" value="${esc(G.query)}" autocomplete="off"></label>
  <button class="gchip" id="gmode" data-testid="toggle-3d" aria-pressed="${G.mode==="3d"}">${modeLabel()}</button></div>
 <div id="gcanvaswrap"><canvas id="gcanvas" data-testid="graph-canvas" role="img"
   aria-label="Clustered graph of ${GNODES.length} nodes around ${DISCIPLINES.length} discipline hubs. The Claims tab has the same catalogue as a list."></canvas>
  <div class="zoom"><button id="zin" data-testid="zoom-in" aria-label="Zoom in">${ic("add")}</button><button id="zout" data-testid="zoom-out" aria-label="Zoom out">${ic("remove")}</button><button id="zreset" data-testid="zoom-reset" aria-label="Reset graph">${ic("fit-screen")}</button></div>
  <div id="glegend"><span class="legdot"></span>Lean / formal&nbsp; <span class="legdot ring"></span>waiting&nbsp; <span class="ringkey"></span> checked / major</div>
  <div id="gresults" data-testid="search-results" hidden></div>
  <div id="gpreview" data-testid="node-preview" role="dialog" aria-label="Selected node" hidden></div></div>
 <div class="sheet graphsheet">
  <div class="small starthead">Start here</div>
  <div class="startrow" data-testid="start-here">
   <button class="startchip" data-go="primer">${ic("school","sm")}How proofs get checked</button>
   ${D.claims.map(c=>`<button class="startchip" data-claim-open="${c.id}">${prose(c.title)}</button>`).join("")}
   ${(D.collections||[]).map(x=>`<button class="startchip" data-collection="${x.id}">${esc(x.title)}</button>`).join("")}</div>
  <details class="sheetdetails" data-testid="snapshot-details" data-persist="map-snapshot"${detOpen("map-snapshot")}><summary>About this map</summary>
   <div class="small" style="margin-top:4px" data-testid="snapshot-label">Catalogue · ${fmt(CAT_DATE,true)} · snapshot, not timeline-scrubbed.</div>
   <div class="small" style="margin-top:4px" data-testid="graph-counts">${FAMS.length} OpenAI families · ${N_MSS()} manuscripts · ${DISCIPLINES.length} disciplines · Alpöge–Anonymous–Claude · ETP</div>
   <div class="small" style="margin-top:4px" data-testid="snapshot-note">${LEAN_FAMS} families with a Lean doc listed · ${WAIT_FAMS} without · exact formalized-manuscript count unknown. A Lean doc listed is never an independent pass.</div>
   <div class="small" style="margin-top:4px">Lean/formal is those ${LEAN_FAMS} plus Alpöge and ETP, which have formal evidence but no Lean doc in the catalogue. The catalogue is a dated snapshot of the primary sources; promoted claims keep their own sourced event chronology. Tap a node for a preview; tap a hub to zoom in.</div></details>
 </div></div>`}

/* Small claim-specific drawings inside major nodes (never flattened
   notation): critical line, three powers, exponential curve, sphere,
   implication diamond, statement cluster. */
function glyphDrawing(ctx,n,x,y,r,P){if(r<5.5)return;ctx.save();ctx.strokeStyle=P.glyph;
 ctx.fillStyle=P.glyph;ctx.lineWidth=1.3;const u=r*.55;
 const line=(a,b,c,d)=>{ctx.beginPath();ctx.moveTo(x+a,y+b);ctx.lineTo(x+c,y+d);ctx.stroke()};
 const dot=(a,b,s=1.4)=>{ctx.beginPath();ctx.arc(x+a,y+b,s,0,7);ctx.fill()};
 if(n.num==="384"){line(0,-u,0,u);[-.6,0,.6].forEach(k=>dot(0,k*u))}
 else if(n.num==="383"||n.num==="385"){[-.65,0,.65].forEach((k,i)=>line(k*u,u,k*u,u-(i+1)*u*.55))}
 else if(n.num==="382"){ctx.beginPath();for(let i=0;i<=10;i++){const t=i/10,px=x-u+2*u*t,py=y+u-2*u*Math.pow(t,2.4);i?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.stroke()}
 else if(n.num==="381"){ctx.beginPath();ctx.arc(x,y,u,0,7);ctx.stroke();ctx.beginPath();ctx.ellipse(x,y,u,u*.38,0,0,7);ctx.stroke()}
 else if(n.kind==="claim"){line(0,-u,u,0);line(u,0,0,u);line(0,u,-u,0);line(-u,0,0,-u);dot(0,-u);dot(u,0);dot(0,u);dot(-u,0)}
 else if(n.kind==="collection"){[[-.6,-.5],[.1,-.7],[.65,-.2],[-.3,.15],[.4,.35],[-.55,.65],[.15,.75]].forEach(([a,b])=>dot(a*u,b*u,1.5))}
 ctx.restore()}

function initMap(){const cv=$("#gcanvas");if(!cv)return;G.sel=null;const ctx=cv.getContext("2d");
 let W=0,H=0;
 const fit=()=>{G.fit=Math.min(W/(G_WORLD.w+90),(H-38)/(G_WORLD.h+60));G.scale=G.fit;G.ox=W/2-G_WORLD.w/2*G.scale;G.oy=(H-38)/2-G_WORLD.h/2*G.scale;G.z3=1;G.ry=.6;G.rx=-.25;G.fitted=true};
 const size=()=>{const r=cv.parentElement.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);
  W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  const cols=W>H*1.15?6:4;
  if(cols!==G_COLS){layoutGraph(cols);G.fitted=false}
  if(!G.fitted)fit();else G.fit=Math.min(W/(G_WORLD.w+90),(H-38)/(G_WORLD.h+60))};
 const proj3=o=>{let x=o.x3,y=o.y3,z=o.z3,a=x*Math.cos(G.ry)+z*Math.sin(G.ry);z=-x*Math.sin(G.ry)+z*Math.cos(G.ry);x=a;
  a=y*Math.cos(G.rx)-z*Math.sin(G.rx);z=y*Math.sin(G.rx)+z*Math.cos(G.rx);y=a;
  const k=Math.min(W,H*1.15)/1240*G.z3*1150/(1150+z);return{x:W/2+x*k,y:H/2+y*k,s:1150/(1150+z),z}};
 const proj=n=>G.mode==="3d"?proj3(n):{x:n.x*G.scale+G.ox,y:n.y*G.scale+G.oy,s:1,z:0};
 const hubP=d=>G.mode==="3d"?proj3(HUBS[d]):{x:HUBS[d].x*G.scale+G.ox,y:HUBS[d].y*G.scale+G.oy,s:1,z:0};
 const zoomF=()=>G.mode==="3d"?G.z3:G.scale/G.fit;
 function draw(){if(!W)size();ctx.clearRect(0,0,W,H);const P=canvasPalette();
  const qids=gQueryIds(), zf=zoomF();
  const items=GNODES.filter(gVisible).map(n=>({n,p:proj(n)})).sort((a,b)=>b.p.z-a.p.z);
  G.drawn=items.length;G.labels=0;
  ctx.lineWidth=.6;
  items.forEach(({n,p})=>{const h=hubP(n.d);
   ctx.strokeStyle=qids&&!qids.has(n.id)?P.edgeDim:P.edge;
   ctx.beginPath();ctx.moveTo(h.x,h.y);ctx.lineTo(p.x,p.y);ctx.stroke()});
  const grow=Math.pow(Math.min(3.2,Math.max(1,zf)),.55);
  items.forEach(({n,p})=>{const depth=G.mode==="3d"?Math.max(.25,Math.min(1,p.s*.95)):1;
   let r=(n.major?7:n.lean?3.5:2.9)*(G.mode==="3d"?p.s*Math.pow(Math.min(2.4,Math.max(1,G.z3)),.5):grow);
   if(n.major)r=Math.min(r,G.mode==="3d"?10:12.5);
   ctx.globalAlpha=depth*(qids&&!qids.has(n.id)?.16:n.lean?1:.85);
   ctx.beginPath();ctx.arc(p.x,p.y,r,0,7);
   if(n.lean){ctx.fillStyle=P.disc[n.d];ctx.fill()}else{ctx.strokeStyle=P.disc[n.d];ctx.lineWidth=1.2;ctx.stroke()}
   if(n.checked||n.promoted||n.kind!=="family"){ctx.strokeStyle=n.promoted?P.prom:P.ring;ctx.lineWidth=n.promoted?1.8:1.3;
    ctx.beginPath();ctx.arc(p.x,p.y,r+2.6,0,7);ctx.stroke()}
   if(n.major)glyphDrawing(ctx,n,p.x,p.y,r,P);
   if(G.sel===n.id){ctx.globalAlpha=1;ctx.strokeStyle=P.sel;ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(p.x,p.y,r+6,0,7);ctx.stroke()}
   n._p=p;n._r=r});
  ctx.globalAlpha=1;ctx.textAlign="center";
  /* Node labels by zoom, majors first, colliding labels yield. */
  const taken=[],hubTaken=[];
  const tryLabel=(text,x,y,font,color,list=taken)=>{ctx.font=font;const w=ctx.measureText(text).width;
   const box={x:x-w/2-3,y:y-11,w:w+6,h:15};
   if(box.x<2||box.x+box.w>W-2||box.y<2||box.y+box.h>H-44)return false;
   if(list.some(b=>box.x<b.x+b.w&&b.x<box.x+box.w&&box.y<b.y+b.h&&b.y<box.y+box.h))return false;
   list.push(box);if(list!==taken)taken.push(box);
   ctx.strokeStyle=P.halo;ctx.lineWidth=4;ctx.strokeText(text,x,y);
   ctx.fillStyle=color;ctx.fillText(text,x,y);G.labels++;return true};
  const visByD={};items.forEach(({n})=>visByD[n.d]=(visByD[n.d]||0)+1);
  DISCIPLINES.forEach(d=>{const h=hubP(d);
   if(G.mode==="3d"&&h.z>220){HUBS[d]._p=null;return}
   HUBS[d]._p=h;HUBS[d]._r=G.mode==="3d"?Math.min(12.5,9*h.s):11.5*Math.min(1.5,Math.max(1,zf*.75));
   taken.push({x:h.x-HUBS[d]._r,y:h.y-HUBS[d]._r,w:2*HUBS[d]._r,h:2*HUBS[d]._r});
   hubTaken.push({x:h.x-HUBS[d]._r,y:h.y-HUBS[d]._r,w:2*HUBS[d]._r,h:2*HUBS[d]._r})});
  /* Major circles reserve their space before NODE labels are placed, so a
     node label is never drawn across a major node (B4). Hub labels use
     hubTaken instead and paint over plain dots with a dark stroke. */
  items.forEach(({n,p})=>{if(n.major)taken.push({x:p.x-(n._r||4)-2,y:p.y-(n._r||4)-2,w:2*(n._r||4)+4,h:2*(n._r||4)+4})});
  DISCIPLINES.forEach(d=>{const h=HUBS[d]._p;if(!h)return;
   const hr=HUBS[d]._r;
   ctx.beginPath();ctx.arc(h.x,h.y,hr,0,7);ctx.fillStyle=P.hubFill;ctx.fill();
   ctx.strokeStyle=P.disc[d];ctx.lineWidth=1.4;ctx.stroke();
   ctx.fillStyle=P.hubTxt;ctx.font="600 10.5px Roboto,sans-serif";
   ctx.fillText(String(visByD[d]||0),h.x,h.y+3.5);HUBS[d]._p=h;HUBS[d]._r=hr;
   if(!(G.mode==="3d"&&h.z>120)){
    const lab=DISC_SHORT[d]||d,lf=`600 ${W<500?8.5:10}px Roboto,sans-serif`,
     lc=G.mode==="3d"&&h.z>0?P.hubLabBack:P.hubLab;
    /* Hub labels collide only against hub circles and other hub labels
       (hubTaken): they are painted after the nodes with a dark stroke, so
       they stay readable over plain dots, and all 17 survive the phone
       default view. Node labels below still yield to major circles.
       Below the hub first, then above, then a second row below. */
    if(!tryLabel(lab,h.x,h.y+hr+13,lf,lc,hubTaken)&&!tryLabel(lab,h.x,h.y-hr-4,lf,lc,hubTaken))
     tryLabel(lab,h.x,h.y+hr+27,lf,lc,hubTaken)}});
  if(zf>1.35||qids){const order=[...items].sort((a,b)=>(b.n.major-a.n.major)||(b.n.checked-a.n.checked));
   order.forEach(({n,p})=>{if(qids?!qids.has(n.id):(zf<2.3&&!n.major))return;
    if(G.mode==="3d"&&p.z>160)return;
    const t=(n.kind==="family"?n.num+" · ":"")+(n.title.length>38?n.title.slice(0,37)+"…":n.title);
    tryLabel(t,p.x,p.y-(n._r||4)-6,(n.major?"600 ":"")+"10.5px Roboto,sans-serif",n.major?P.labMajor:P.lab)})}
  window.__TRACKER_GRAPH_DRAW__=draw}
 size();draw();
 /* Controls stay local: typing or filtering never rebuilds the screen. */
 const results=$("#gresults");
 const showResults=()=>{const h=searchResultsHTML(G.query);results.innerHTML=h;results.hidden=!h};
 showResults();
 document.querySelectorAll("[data-gfilter]").forEach(b=>b.onclick=()=>{G.filter=b.dataset.gfilter;save({gfilter:G.filter});
  document.querySelectorAll("[data-gfilter]").forEach(x=>{x.classList.toggle("on",x===b);x.setAttribute("aria-pressed",x===b)});draw()});
 $("#gq").addEventListener("input",e=>{G.query=e.target.value;showResults();draw()});
 $("#gmode").onclick=e=>{G.mode=G.mode==="3d"?"2d":"3d";
  e.currentTarget.innerHTML=modeLabel();e.currentTarget.setAttribute("aria-pressed",G.mode==="3d");draw()};
 const zoomAt=(f,cx=W/2,cy=H/2)=>{if(G.mode==="3d"){G.z3=Math.min(3.2,Math.max(.55,G.z3*f))}
  else{const ns=Math.min(G.fit*9,Math.max(G.fit*.6,G.scale*f));
   G.ox=cx-(cx-G.ox)*ns/G.scale;G.oy=cy-(cy-G.oy)*ns/G.scale;G.scale=ns}draw()};
 $("#zin").onclick=()=>zoomAt(1.35);$("#zout").onclick=()=>zoomAt(1/1.35);
 $("#zreset").onclick=()=>{fit();draw()};
 cv.addEventListener("wheel",e=>{e.preventDefault();const r=cv.getBoundingClientRect();
  zoomAt(e.deltaY<0?1.14:1/1.14,e.clientX-r.left,e.clientY-r.top)},{passive:false});
 /* Pan / spin, pinch zoom, tap. One pointer drags, two pinch.
    3D spin signs (real-device testing, Dec 17: the spin felt opposite to the
    user's finger): measured with a real-input probe tracking the front-most node —
    drag right +120px moved it LEFT 239px with ry+=dx (fixed: ry-=dx), while
    drag down +110px moved it DOWN 124px with rx+=dy (kept). The playtest
    re-asserts both directions from tracked node positions. */
 const pts=new Map();let moved=0,pinch=0,mid=null;
 cv.addEventListener("pointerdown",e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1)moved=0;
  try{cv.setPointerCapture(e.pointerId)}catch(_){}});
 cv.addEventListener("pointermove",e=>{if(!pts.has(e.pointerId))return;
  const old=pts.get(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pts.size===1){const dx=e.clientX-old[0],dy=e.clientY-old[1];moved+=Math.abs(dx)+Math.abs(dy);
   if(moved>3){if(G.mode==="3d"){G.ry-=dx*.008;G.rx=Math.max(-1.2,Math.min(1.2,G.rx+dy*.006))}
    else{G.ox+=dx;G.oy+=dy}draw()}}
  else if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),
    m=[(a[0]+b[0])/2,(a[1]+b[1])/2],r=cv.getBoundingClientRect();moved=99;
   if(pinch){if(G.mode!=="3d"&&mid){G.ox+=m[0]-mid[0];G.oy+=m[1]-mid[1]}
    zoomAt(d/pinch,m[0]-r.left,m[1]-r.top)}
   pinch=d;mid=m}});
 const end=e=>{pts.delete(e.pointerId);if(pts.size<2){pinch=0;mid=null}};
 cv.addEventListener("pointerup",e=>{const wasTap=moved<7&&pts.size===1;end(e);if(!wasTap)return;
  const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const hub=DISCIPLINES.find(d=>HUBS[d]._p&&Math.hypot(HUBS[d]._p.x-x,HUBS[d]._p.y-y)<Math.max(16,HUBS[d]._r||0));
  if(hub&&G.mode==="2d"){const target=G.fit*3.4;G.scale=target;
   G.ox=W/2-HUBS[hub].x*target;G.oy=H/2-HUBS[hub].y*target;draw();return}
  let best=null,bd=28;
  GNODES.filter(gVisible).forEach(n=>{if(!n._p)return;const d=Math.hypot(n._p.x-x,n._p.y-y);
   const score=d-(n.major?5:0);if(score<bd){bd=score;best=n}});
  if(best){G.sel=best.id;showPreview(best);hap()}else if(G.sel)closePreview();draw()});
 cv.addEventListener("pointercancel",end);
 cv.addEventListener("dblclick",e=>{const r=cv.getBoundingClientRect();
  zoomAt(1.6,e.clientX-r.left,e.clientY-r.top)});
 let rz;addEventListener("resize",()=>{clearTimeout(rz);rz=setTimeout(()=>{if(document.body.contains(cv)){size();draw()}},120)})}
function nodeView(n){return n.kind==="family"?{name:"family",id:n.id}:
 n.kind==="collection"?{name:"collection",id:n.id}:{name:"claim",id:n.id}}
function openNode(n){navigate(nodeView(n))}
/* First tap on a node: a bottom-sheet preview, never a jump straight into a
   dense page. Back, Esc, the close button or a tap on empty canvas close it. */
function previewHTML(n){
 const open=n.kind==="family"?`data-family="${n.id}"`:n.kind==="collection"?`data-collection="${n.id}"`:`data-claim-open="${n.id}"`;
 let eyebrow="",title="",body="";
 if(n.kind==="family"){const f=n.f;
  eyebrow=`OpenAI · ${esc(f.discipline)}`;title=texProse(f.title_tex_verbatim_overview);
  body=`<div class="chips" style="margin-top:10px">${familyChips(f)}</div>
   <div class="small" style="margin-top:12px">In the lab's words · ${plural(famMsCount(f),"manuscript")}</div>
   <p class="small pvsum" style="margin-top:4px;color:var(--txt)">${texProse(f.summary_tex_verbatim_overview)}</p>`}
 else if(n.kind==="collection"){const x=byId(D.collections,n.id)||{},k=(CAT.alpoge_collection||{}).counts||{};
  eyebrow="Collection · Number theory";title=esc(x.title||n.title);
  body=`<div class="chips" style="margin-top:10px"><span class="chip">Formal passed · readable edition</span><span class="chip">Statement unverified</span><span class="chip">Peer unverified</span></div>
   <p class="small" style="margin-top:12px">${k.published_statements||41} published statements · ${k.further_listed||62} further listed · not an Anthropic entry</p>`}
 else{const c=claim(n.id);if(!c)return "";const st=stateAt(c);
  eyebrow=`${esc(c.lab)} · ${ROLE[c.ai_role.primary]||""}`;title=prose(c.title);
  body=`<div style="margin-top:14px">${bar(c,st,true,false)}</div>`}
 return `<div class="grab"></div><div class="pvhead"><div><div class="small">${eyebrow}</div><div class="pvtitle">${title}</div></div>
  <button class="iconbtn" data-close-preview="1" aria-label="Close preview">${ic("close")}</button></div>${body}
  <button class="filledbtn pvopen" ${open} data-testid="preview-open">Open${ic("chevron-right","sm")}</button>`}
function showPreview(n){const el=$("#gpreview");if(!el)return;el.innerHTML=previewHTML(n);el.hidden=false}
function closePreview(){const el=$("#gpreview");G.sel=null;if(el){el.hidden=true;el.innerHTML=""}
 if(window.__TRACKER_GRAPH_DRAW__&&$("#gcanvas"))window.__TRACKER_GRAPH_DRAW__()}
const previewOpen=()=>{const el=$("#gpreview");return !!(el&&!el.hidden)};


/* ---------- Deep catalogue family page (7bA) ----------
   Six separate rows, in words. No family verdict is derived, ever:
   family_verdict is null in the data and checker records cover named
   challenges at named commits only. */
function progressRows(f){const t=f.tracks_display||{},cp=f.checker_progress||{};
 const stmt=Array.isArray(t.statement_match)?t.statement_match:null;
 const human=t.human_proof&&typeof t.human_proof==="object"?t.human_proof:null;
 const rows=[
  ["Released","released","In the catalogue",t.released],
  ["Formal exists",f.formal_artifact_doc_exists?"listed":"waiting",
   f.formal_artifact_doc_exists?"Lean doc listed — not a pass":"No Lean doc listed",
   (t.formal_exists||"")+" · scope per manuscript: "+String(f.formal?.scope_per_manuscript||"").replaceAll("_"," ")+
   ". "+(f.formal?.note||"")],
  ["Independently checked",(cp.sutherland_pages||[]).length||(cp.other_primary||[]).length||(cp.isitsolved_receipts||[]).length?"records":"waiting",
   checkedCount(f)?plural(checkedCount(f),"named challenge")+" with records":(cp.isitsolved_receipts||[]).length?"Automated receipt only":"No record in the audit",
   (t.independently_checked||"")+". "+(cp.note||"Records cover the named challenges at the named commits only; no family-level verdict is derived.")],
  ["Statement match",stmt?"records":"waiting",stmt?"Evidence for named challenges":"Unverified",
   stmt?stmt.map(x=>x.challenge+": "+x.evidence).join(" "):t.statement_match],
  ["Peer review","waiting","Unverified",t.peer_review],
  ["Human proof",human?"records":"waiting",human?"Expert reading in progress — not a reconstruction":"None found / not assessed",
   human?human.person+", "+human.date+": "+human.evidence:t.human_proof]];
 return `<div class="card pad" data-testid="family-progress"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:6px">
  <b>Progress, kept separate</b><span class="small">no family verdict</span></div>
  ${rows.map(([name,state,word,detail])=>`<div class="prow">
   <div class="prowhead"><b>${name}</b><span class="small">${esc(word)}</span></div>
   <div class="track"><div class="fill ${state==="released"?"released":state==="listed"?"listed":state==="records"?"partial":""}"></div></div>
   <p class="small" style="margin-top:6px">${prose(detail||"")}</p>
   ${name==="Statement match"&&stmt?stmt.filter(x=>x.url).map(x=>`<p class="small"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.challenge)} statement evidence${EXT}</a></p>`).join(""):""}
   ${name==="Human proof"&&human?.url?`<p class="small"><a href="${esc(human.url)}" target="_blank" rel="noopener">Expert reading, primary page${EXT}</a></p>`:""}
  </div>`).join("")}
  <p class="small" style="margin-top:12px;color:var(--warn)">${WARN} Released, formal exists, independently checked, statement match, peer review and human proof are six different things. ${UNKNOWN_LINE}</p></div>`}

function checkerCards(f){const cp=f.checker_progress||{};let out="";
 out+=(cp.sutherland_pages||[]).map(s=>`<div class="card pad" data-testid="sutherland-${esc(s.page)}">
  <div class="small">${esc(s.checker).toUpperCase()} · ${esc(s.page_date_utc)} UTC</div>
  <b style="display:block;margin:6px 0">Sutherland page: ${esc(s.page)} — ${esc(s.current_state)}</b>
  <p class="small">Commit checked <code>${esc(s.commit_checked)}</code>${CAT_COMMIT&&!CAT_COMMIT.startsWith(String(s.commit_checked).slice(0,8))?" — not the current catalogue commit":""} · Lean ${esc(s.lean||"")} · Mathlib <code>${esc(s.mathlib||"")}</code></p>
  <p class="small" style="margin-top:7px"><b style="color:var(--txt)">Whole build:</b> ${prose(s.whole_build||"")}</p>
  ${s.notes?`<p class="small" style="margin-top:7px;color:var(--warn)">${WARN} ${prose(s.notes)}</p>`:""}
  <details><summary class="small">Checks run (${(s.checks||[]).length})</summary>
   ${(s.checks||[]).map(c=>`<p class="small" style="margin-top:5px">· ${prose(c)}</p>`).join("")}</details>
  <p class="small" style="margin-top:8px">${WARN} ${prose(s.caveat||"")}</p>
  <p style="margin-top:8px"><a href="${esc(s.url)}" target="_blank" rel="noopener">Checker page${EXT}</a></p></div>`).join("");
 out+=(cp.other_primary||[]).map(s=>`<div class="card pad">
  <div class="small">${esc(s.checker).toUpperCase()} · ${esc(s.page_date_utc||s.date||"")}${s.page_date_utc?" UTC":""}</div>
  <p class="small" style="margin-top:7px">Commit <code>${esc(s.commit||"")}</code>${(s.challenges||[]).length?" · "+s.challenges.map(esc).join(", "):""}</p>
  <p class="small" style="margin-top:7px">${prose(s.result||"")}</p>
  ${s.statement_evidence?`<p class="small" style="margin-top:7px"><b style="color:var(--txt)">Statement:</b> ${prose(s.statement_evidence)}</p>`:""}
  ${s.caveat?`<p class="small" style="margin-top:7px;color:var(--warn)">${WARN} ${prose(s.caveat)}</p>`:""}
  <p style="margin-top:8px"><a href="${esc(s.url)}" target="_blank" rel="noopener">Primary checker page${EXT}</a></p></div>`).join("");
 out+=(cp.isitsolved_receipts||[]).map(r=>`<div class="card pad">
  <div class="small">ISITSOLVED AUTOMATED RECEIPT · <code>${esc(r.receipt_id)}</code></div>
  <b style="display:block;margin:6px 0">${esc(r.verdict_verbatim_audit||"")}</b>
  <p class="small">${esc(r.kind||"")}. Commit <code>${esc(r.commit||"")}</code>${r.modules_count?" · "+r.modules_count+" modules":""}${r.done_utc?" · "+esc(r.done_utc):""}</p>
  ${(r.theorems||[]).length?`<p class="small" style="margin-top:6px">${r.theorems.map(t=>`<code>${esc(t)}</code>`).join("<br>")}</p>`:""}
  <p class="small" style="margin-top:6px">Mapping: ${prose(r.mapping_basis||"")}. Build and axioms only — a memory or node failure is not a proof failure, and this is not a statement reading.</p></div>`).join("");
 return out}

function familyScreen(id){const f=FAM_BY_ID[id];if(!f)return `<div class="scroll"><div class="head"><h1>Family not in this snapshot</h1></div></div>`;
 const ms=MS_BY_FAM[id]||[],cs=CH_BY_FAM[id]||[],prom=PROMOTED_IN[f.family_number],cp=f.checker_progress||{};
 const missing=[];
 if(!f.formal_artifact_doc_exists)missing.push("No Lean doc is listed for this family in the catalogue.");
 else if(!f.lean_doc_parsed_partial)missing.push("This family's Lean doc was not read in the Dec 17 audit (38 of 253 docs read before a rate-limit hard stop), so per-manuscript formal scope is unverified.");
 if(!checkedCount(f)&&!(cp.isitsolved_receipts||[]).length)missing.push("No independent checker record in the Dec 17 audit files.");
 if(!Array.isArray(f.tracks_display?.statement_match))missing.push("No statement-match evidence beyond the lab's own files.");
 missing.push("Peer review unverified — "+(/0 primary/.test(f.tracks_display?.peer_review||"")?"0 primary records found in the sources checked Dec 17, 2026, which is not “none exists”.":"not assessed per family in the Dec 17 audit."));
 if(!(f.tracks_display?.human_proof&&typeof f.tracks_display.human_proof==="object"))
  missing.push("Human proof: "+(f.tracks_display?.human_proof||"not assessed")+".");
 const details=`
 <div class="small" style="letter-spacing:1.2px;margin:4px 8px 10px">OPENAI FAMILY ${f.family_number} · ${esc(f.discipline).toUpperCase()} · CATALOGUE RECORD, NOT A PROMOTED CLAIM</div>
 <p class="small" style="margin:0 8px 12px">${plural(famMsCount(f),"manuscript")} · ${SNAPSHOT_LINE}</p>
 <div class="chips" style="margin:0 8px 14px">${familyChips(f,true)}</div>
 <div class="card pad"><div class="small" style="letter-spacing:1.2px">OPENAI CATALOGUE SUMMARY — LAB'S WORDING, NOT A TRACKER VERDICT</div>
  <p class="small" style="margin-top:8px">The lab's own caveats travel with it: “Not all have accompanying Lean formalizations.” “Some of the unformalized results could have issues.” Manuscripts are raw research data, not polished academic papers.</p></div>
 ${progressRows(f)}
 ${checkerCards(f)?`<div class="eyebrow">INDEPENDENT CHECKER RECORDS · NAMED CHALLENGES, NAMED COMMITS</div>${checkerCards(f)}`:""}
 <div class="eyebrow">MANUSCRIPTS (${famMsCount(f)}) · ABSTRACTS AS TEXT, PINNED LINKS</div>
 <div class="card pad" data-testid="family-manuscripts">${!DETAIL?LOADING:ms.map(m=>`<details class="msitem">
   <summary>${abstractHTML(m.title_verbatim_contents)}${m.contents_suffix_note?` <span class="small">${esc(m.contents_suffix_note)}</span>`:""}</summary>
   <p class="abstract">${abstractHTML(m.abstract_verbatim_contents)}</p>
   <p class="small">Abstract verbatim from CONTENTS.md, notation set with KaTeX where it parses. Directory date ${esc(m.date_in_directory_name||"")} — not asserted as a public release date.</p>
   <p class="small" style="margin-top:6px"><b style="color:var(--txt)">Formal scope:</b> ${esc(String(m.formal_scope||"").replaceAll("_"," "))}${(m.formal_scope_evidence||[]).length?" · "+m.formal_scope_evidence.map(esc).join("; "):""}<br>${esc(m.formal_scope_note||"")}</p>
   <p style="margin-top:8px"><a href="${esc(m.manuscript_url_pinned)}" target="_blank" rel="noopener">Pinned manuscript${EXT}</a> <span class="small">${esc(m.manuscript_path)}</span></p>
  </details>`).join("")}</div>
 <div class="eyebrow">EXACT-MAPPED CHALLENGES${DETAIL?` (${cs.length})`:""}</div>
 <div class="card pad" data-testid="family-challenges">${!DETAIL?LOADING:cs.length?cs.map(c=>`<details class="msitem">
   <summary><code>${esc(c.name)}</code>${(c.checker_records||[]).length?` <span class="chip chk">checker record</span>`:""}</summary>
   <p class="small" style="margin-top:7px"><b style="color:var(--txt)">Mapping basis:</b> ${prose(c.mapping_basis||"")}</p>
   ${(c.yaml_declarations||[]).map(d=>`<p class="small" style="margin-top:5px"><code>${esc(d.declaration)}</code><br>${esc(d.file)}</p>`).join("")}
   ${(c.checker_records||[]).map(r=>`<p class="small" style="margin-top:9px"><b style="color:var(--txt)">${esc(r.checker)}</b> · ${esc(r.page_date_utc)} UTC · commit <code>${esc(r.commit_checked)}</code><br>
     ${prose(r.result_verbatim_audit||"")}${r.statement_evidence?"<br>Statement: "+prose(r.statement_evidence):""}<br>
     <span style="color:var(--warn)">${WARN} ${prose(r.scope_note||"")}</span><br><a href="${esc(r.url)}" target="_blank" rel="noopener">Checker page${EXT}</a></p>`).join("")
     ||`<p class="small" style="margin-top:7px">No independent record for this challenge in the Dec 17 audit. Listed is not checked.</p>`}
   <p style="margin-top:8px"><a href="${esc(c.config_url_pinned)}" target="_blank" rel="noopener">Pinned Comparator config${EXT}</a></p>
  </details>`).join("")
  :`<p class="small">None exact-mapped in the audit files. ${N_CHS()-MAPPED_CH} of ${N_CHS()} known Comparator configs remain an unmapped pool — never guessed onto families.</p>`}</div>
 <div class="eyebrow">WHAT IS MISSING</div>
 <div class="card">${missing.map(m=>`<div class="timeline-row">${ic("radio-button-unchecked","sm")}<div class="small" style="flex:1">${prose(m)}</div></div>`).join("")}</div>
 <div class="eyebrow">PRIMARY RESOURCES</div>
 <div class="card">
  ${f.lean_doc_url?`<div class="row"><a style="flex:1" href="${esc(f.lean_doc_url)}" target="_blank" rel="noopener">Pinned Lean doc, ${esc(f.lean_doc_path)}${EXT}</a></div>`:""}
  <div class="row"><span class="small" style="flex:1">openai/math catalogue at pinned commit <code>${esc(CAT_COMMIT.slice(0,12))}</code> · CONTENTS.md and overview.tex · Apache-2.0. ${SNAPSHOT_LINE}.</span></div>
  <div class="row"><a style="flex:1" href="https://github.com/openai/math" target="_blank" rel="noopener">openai/math — primary repository${EXT}</a></div></div>
 <p class="small" style="padding:4px 12px">A formal pass alone does not settle a named conjecture, and this family has no derived verdict at all.</p>`;
 const lab=`<div class="eyebrow">IN THE LAB'S WORDS</div><div class="card pad" data-testid="lab-words"><div class="small">OpenAI's catalogue summary · ${plural(famMsCount(f),"manuscript")}</div>
  <p style="margin-top:8px;line-height:1.65;font-size:14.5px" data-gloss-scope>${texProse(f.summary_tex_verbatim_overview)}</p></div>`;
 const why=`<div class="eyebrow">WHY IT MATTERS</div>${explainerHTML(explainerFor("family",id),{fallbackDisc:f.discipline})}`;
 return `<div class="scroll" data-testid="family-page-${f.family_number}">
 <div class="head"><div class="appbar"><button class="back" data-back="1">${ic("arrow-back")}Back</button><span style="flex:1"></span>${followBtn("family:"+id)}${shareBtn("family",id)}</div>
  <button class="chip discchip" data-disc="${slug(f.discipline)}" data-testid="family-disc-chip">${esc(f.discipline)}</button>
  <h1 style="margin-top:10px">${texProse(f.title_tex_verbatim_overview)}</h1>
  <div class="sub">OpenAI · catalogue family</div></div>
 ${standsFamily(f)}
 ${prom?`<div class="card"><button class="row" data-claim-open="${prom}" data-testid="promoted-inside">
   <span class="famnum">${ic("star","sm")}</span><span style="flex:1"><b>${prose(claim(prom).title)}</b>
   <span class="small" style="display:block">Promoted claim inside this family — its own audited page, with the three checks recorded event by event. It is not an extra family and is never double-counted.</span></span>${CHEV}</button></div>`:""}
 ${f.family_number==="385"?`<div class="card pad"><b>Beal and Fermat live here only</b>
   <p class="small" style="margin-top:6px">This catalogue family is the tracker's only Beal/FLT node. There is no separate promoted Beal or Fermat's Last Theorem claim, and no family verdict: the checker records in Details cover the named Beal and FermatLastTheorem challenges at the named commit.</p></div>`:""}
 ${student()?lab+why:why+lab}
 <div class="eyebrow">RELATED</div><div class="card">
  <button class="row" data-disc="${slug(f.discipline)}"><span class="lic">${ic("school")}</span><span style="flex:1"><b>${esc(f.discipline)}</b><span class="small" style="display:block">Discipline guide</span></span>${CHEV}</button>
  ${prom?`<button class="row" data-claim-open="${prom}"><span class="lic">${ic("star")}</span><span style="flex:1"><b>${prose(claim(prom).title)}</b><span class="small" style="display:block">Promoted claim in this family</span></span>${CHEV}</button>`:""}</div>
 ${DETAILS("family-details",details)}</div>`}

/* ---------- Screens ---------- */
function catalogueCountsCard(){return `<div class="card pad" data-testid="catalogue-counts">
 <b>OpenAI catalogue · ${fmt(CAT_DATE,true)} snapshot</b>
 <div class="countgrid">
  ${[[FAMS.length,"families"],[N_MSS(),"manuscripts"],[DISCIPLINES.length,"disciplines"],
     [LEAN_FAMS,"Lean doc listed"],[WAIT_FAMS,"no Lean doc listed"],[SUTH_FAMS.length,"Sutherland-checked families"]]
    .map(([n,l])=>`<div><b>${n}</b><span>${l}</span></div>`).join("")}</div>
 <p class="small" style="margin-top:10px">${UNKNOWN_LINE} The lab's “~42%” has no numerator and is not encoded as a count. ${MAPPED_CH} of ${N_CHS()} known Comparator configs are exact-mapped to families; ${N_CHS()-MAPPED_CH} remain an unmapped pool. Pinned commit <code>${esc(CAT_COMMIT.slice(0,12))}</code>. ${SNAPSHOT_LINE}.</p></div>`}
function sutherlandCaveats(){return `<p class="small" style="margin-top:8px;color:var(--warn)">${WARN} Commits differ per family (381 at 231fff3d; 382 and 384 at 0a7d702ba75d, not the current catalogue commit; 383 and 385 rerun at d8a83e95f278). Two whole-build non-completions travel with the records: the Schanuel leanchecker --fresh replay ran out of memory after 24h35m with no declaration rejected, and the Zilber–Pink leanchecker --fresh replay was interrupted after 7h and is not in its table. Checks were run with Claude Code: independence is from OpenAI, not from AI tooling. Statement match is separate; peer review 0 primary records found in the sources checked Dec 17, 2026 — unverified, not “none exists”.</p>`}
function sutherlandCard(){return `<div class="card pad" data-testid="sutherland-summary"><b>Sutherland: ${SUTH_FAMS.length} of ${FAMS.length} OpenAI families · ${SUTH_CH} challenges</b>
  <p class="small" style="margin-top:6px">Families ${SUTH_FAMS.map(f=>f.family_number).join(", ")}. Per-challenge tables pass where listed; no family verdict is derived, and the other ${FAMS.length-SUTH_FAMS.length} families have no Sutherland page.</p>
  ${sutherlandCaveats()}
  <div class="chips" style="margin-top:10px">${SUTH_FAMS.map(f=>`<button class="chip chk" data-family="${f.id}">Family ${f.family_number}${ic("chevron-right","inl")}</button>`).join("")}</div></div>`}
function historyHeadings(){return `<div class="eyebrow">OPENAI HISTORY HEADINGS (${(OA.releases_history||[]).length}) · LAB'S WORDING</div>
 <p class="small" style="padding:0 12px 10px">The only dated catalogue headings in the source, withdrawals included. Directory dates are not release dates, and nothing here backdates the other families. The catalogue is a snapshot and is never scrubbed back in time.</p>
 <div class="card pad" data-testid="history-headings">${[...(OA.releases_history||[])].sort((a,b)=>b.date.localeCompare(a.date)).map(h=>`<details class="msitem">
   <summary>${esc(h.heading_verbatim||h.date)}${(h.family_numbers_mentioned||[]).length?` <span class="small">· families ${h.family_numbers_mentioned.map(esc).join(", ")}</span>`:""}</summary>
   <p class="small" style="margin-top:8px;white-space:pre-wrap">${esc(stripMD(h.text_verbatim_history||""))}</p>
   ${(h.family_numbers_mentioned||[]).map(n=>{const f=FAMS.find(x=>x.family_number===n);return f?`<p style="margin-top:6px"><button class="chip" data-family="${f.id}">Family ${n}${ic("chevron-right","inl")}</button></p>`:""}).join("")}
  </details>`).join("")}</div>`}
/* Latest: plain dated cards, newest first, one sentence each, a link to the
   result. Promoted-claim events and the collection's own dated release
   facts only; the catalogue is a snapshot and has no event feed. Followed
   results come first. */
function latestItems(){const items=D.events.map(e=>({at:e.event_at,kind:"claim",id:e.claim_id,title:claim(e.claim_id).title,text:e.summary,
  who:(actor(e.actor_id)?.name||"")+" · primary source"}));
 for(const x of D.collections||[]){
  if(x.statements_announced_at)items.push({at:x.statements_announced_at,kind:"collection",id:x.id,title:x.title,text:`${(x.items||[]).length} statements announced.`,who:"Release date from the primary pages"});
  if(x.proofs_released_at)items.push({at:x.proofs_released_at,kind:"collection",id:x.id,title:x.title,text:"Proofs released, with Lean files.",who:"Release date from the primary pages"});
  const fl=x.human_proof_flag;if(fl)items.push({at:fl.statement_date,kind:"collection",id:x.id,title:x.title,
   text:"Readability flagged: an advisory statement said the proofs were unnecessarily difficult to understand. It is not a finding that any proof is wrong.",
   who:`${fl.attribution} · secondary reporting (Quanta Magazine)`})}
 const fol=new Set(SAVED.follow||[]),key=i=>i.kind+":"+i.id;
 return items.sort((a,b)=>(fol.has(key(b))-fol.has(key(a)))||new Date(b.at)-new Date(a.at)).map(i=>({...i,followed:fol.has(key(i))}))}
function latestCard(i){const open=i.kind==="claim"?`data-claim-open="${i.id}"`:`data-collection="${i.id}"`,[mo,dy]=fmt(i.at).split(" ");
 return `<div class="card"><button class="row lrow" ${open} data-testid="latest-card"><span class="ldate"><b>${mo}</b><span>${dy}</span></span>
  <span style="flex:1;min-width:0"><b style="line-height:1.35">${prose(i.title)}</b>${i.followed?` <span class="chip">${ic("star-fill","inl")}Following</span>`:""}
  <span class="small" style="display:block;margin-top:4px;color:var(--txt)">${prose(i.text)}</span>
  <span class="small" style="display:block;margin-top:4px">${esc(i.who)}</span></span>${CHEV}</button></div>`}
function updates(){const items=latestItems(),fol=items.filter(i=>i.followed),rest=items.filter(i=>!i.followed);
 return `<div class="scroll" data-testid="latest"><div class="head">${headGear()}<h1>Latest</h1><div class="sub">What changed, newest first · each item from a primary source unless marked</div></div>
 ${followChangesHTML()}
 ${fol.length?`<div class="eyebrow">FOLLOWING</div>${fol.map(latestCard).join("")}<div class="eyebrow">EVERYTHING ELSE</div>`:""}
 ${rest.map(latestCard).join("")}
 <p class="small" style="padding:4px 24px 24px">The catalogue counts, the Sutherland summary and the lab's dated history headings are in Labs, under Catalogue details.</p></div>`}

let listFilter="all",listLimit=80,listQuery="";
function catalogueListHTML(){
 let fs=FAMS.filter(f=>listFilter==="all"||(listFilter==="lean")===!!f.formal_artifact_doc_exists);
 if(listQuery.trim()){const ids=new Set(runSearch(listQuery).items.filter(e=>e.kind==="family").map(e=>e.id));fs=fs.filter(f=>ids.has(f.id))}
 fs=[...fs].sort(prominence);
 return `<div class="small" style="padding:0 24px 8px" data-testid="catalogue-list-count">${fs.length} families · checked first, then Lean doc listed, then formal-waiting · no score or ranking</div>
 <div class="card">${fs.slice(0,listLimit).map(familyRow).join("")||`<div class="row"><span class="small">No family matches. Unmapped Comparator challenges stay in the pool, never guessed onto a family.</span></div>`}</div>
 ${fs.length>listLimit?`<div style="padding:0 16px 14px"><button class="widebtn" data-list-more="1" data-testid="list-more">Show more · ${listLimit} of ${fs.length}</button></div>`:""}`}
function claims(){return `<div class="scroll"><div class="head">${headGear()}<h1>Results</h1>
 <div class="sub" data-testid="claims-counts">${D.claims.length} promoted claims · 1 collection · ${FAMS.length} catalogue families · no scores. Extended Riemann, ${safeMath("abc")} and Schanuel sit inside families 384, 383 and 382 and are never double-counted.</div></div>
 <div class="eyebrow">PROMOTED CLAIMS</div>
 <div class="claimsgrid">${D.claims.map(c=>claimCard(c)).join("")}</div>${(D.collections||[]).map(collectionCard).join("")}
 <div class="eyebrow">FULL OPENAI CATALOGUE · LIST EQUIVALENT OF THE GRAPH</div>
 ${catalogueCountsCard()}
 <div class="graphbar listbar" role="group" aria-label="Catalogue list filters">
  ${[["all",`All ${FAMS.length}`],["lean","Lean listed"],["waiting","Waiting"]].map(([k,n])=>
   `<button class="gchip ${listFilter===k?"on":""}" data-list-filter="${k}" data-testid="list-filter-${k}" aria-pressed="${listFilter===k}">${n}</button>`).join("")}
  <input id="lq" data-testid="list-search" type="search" placeholder="⌕ Search" aria-label="Search the catalogue list" value="${esc(listQuery)}" autocomplete="off"></div>
 <div id="catlist">${catalogueListHTML()}</div>
 <div class="card">
 <div class="row"><div style="flex:1"><b>Competition landmarks</b><div class="small">None in this build · no competition nodes on the graph</div></div></div>
 <div class="row"><div style="flex:1"><b>Famous-conjecture landmarks</b><div class="small">${(D.landmarks||[]).map(l=>esc(l.name)).join(", ")} — open reference only, not graph nodes and carrying no verdicts</div></div></div></div></div>`}
function initClaims(){const q=$("#lq");if(!q)return;
 q.addEventListener("input",e=>{listQuery=e.target.value;listLimit=80;$("#catlist").innerHTML=catalogueListHTML()})}

function labs(){const st=D.claims.filter(c=>c.lab_id==="openai").map(c=>stateAt(c));
 return `<div class="scroll"><div class="head">${headGear()}<h1>Labs</h1><div class="sub">Labs and collaborations · no ranking, no scores, no reliability percentage</div></div>
 <div class="card"><button data-go="lab" style="display:block;width:100%"><span class="hero" style="display:block;height:150px"><img src="assets/zeta-3d.png" alt=""></span>
 <span style="display:flex;gap:14px;align-items:center;padding:18px"><span class="mono">OAI</span>
 <span style="flex:1"><span class="title">OpenAI</span><span class="small" style="display:block" data-testid="lab-counts">${FAMS.length} families · ${N_MSS()} manuscripts · ${DISCIPLINES.length} disciplines · 3 promoted claims inside them · Lean</span>
 <span style="display:flex;gap:7px;flex-wrap:wrap;margin-top:12px"><span class="chip">${LEAN_FAMS} have Lean code</span>
 <span class="chip">${WAIT_FAMS} formal-waiting</span><span class="chip chk">${SUTH_FAMS.length} Sutherland-checked families</span>
 <span class="chip">${st.filter(s=>s.formal_check==="passed").length} promoted formal passed</span><span class="chip">peer unverified</span></span></span>${CHEV}</span></button></div>
 ${(D.collections||[]).map(collectionCard).join("")}
 <div class="card"><button class="row" data-claim-open="equational-theories-2025"><span class="mono">ETP</span><span style="flex:1"><b>Equational Theories Project</b><div class="small">Classical automation · human collaboration · Lean · formal partial, graph extension external to Lean</div></span>${CHEV}</button></div>
 <div class="eyebrow">INDEPENDENT CHECKERS</div><div class="card">
 ${D.actors.filter(a=>a.kind==="person").map(a=>`<button class="row" data-checker="${a.id}"><span class="mono" style="background:var(--chip);color:var(--chip-txt)">${esc(a.name.split(" ").map(x=>x[0]).join(""))}</span>
  <span style="flex:1"><b>${esc(a.name)}</b><div class="small">${esc(a.affiliation)}${a.id==="sutherland-andrew"?` · ${SUTH_FAMS.length} OpenAI families, ${SUTH_CH} challenges`:""}</div></span>${CHEV}</button>`).join("")}</div>
 <div style="margin:0 16px 20px">${DETAILS("labs-details",catalogueCountsCard()+sutherlandCard()+historyHeadings(),"Catalogue details")}</div>
</div>`}
function lab(){return `<div class="scroll"><div class="head"><button class="back" data-back="1">${ic("arrow-back")}Labs</button>
 <div style="display:flex;gap:14px;align-items:center"><span class="mono">OAI</span><div><h1>OpenAI</h1>
 <div class="sub">${FAMS.length} families · ${N_MSS()} manuscripts · <span class="chip">Lean</span> · ${SNAPSHOT_LINE}</div></div></div></div>
 ${catalogueCountsCard()}
 <div class="card pad"><b>Coverage, plainly</b>
  <p class="small" style="margin-top:6px">${LEAN_FAMS} families have a Lean doc listed and ${WAIT_FAMS} do not; 38 of the 253 Lean docs were read before a rate-limit hard stop, so the exact formalized-manuscript count is unknown and a Lean doc listed is never an independent pass. Sutherland has pages for ${SUTH_FAMS.length} families (${SUTH_CH} challenges); ${MAPPED_CH} of ${N_CHS()} known Comparator configs are exact-mapped and ${N_CHS()-MAPPED_CH} stay unmapped. Peer review: 0 primary records found in the sources checked Dec 17, 2026 for families 381–385, not assessed per family elsewhere. Human proof: no reconstruction found in the scope checked; one expert reading in progress on family 381.</p>
  ${sutherlandCaveats()}</div>
 <div class="eyebrow">PROMOTED CLAIMS, INSIDE THEIR FAMILIES</div>
 ${D.claims.filter(c=>c.lab_id==="openai").map(c=>claimCard(c)).join("")}
 <div class="card">
  <button class="row" data-go="claims"><span style="flex:1"><b>Browse all ${FAMS.length} families</b><div class="small">The catalogue list, with search and formal filters</div></span>${CHEV}</button>
  <div class="row"><div style="flex:1"><b>Contributors / project leads</b>
  <div class="small">Not named in the primary sources checked. The repository credits an unnamed internal model; no names are inferred.</div></div></div>
  <div class="row"><div style="flex:1"><b>Lab caveats</b><div class="small">“Not all have accompanying Lean formalizations.” “Some of the unformalized results could have issues.” Manuscripts are raw research data, rather than polished academic papers.</div></div></div>
  <div class="row"><a href="https://github.com/openai/math" target="_blank" rel="noopener">openai/math — primary repository${EXT}</a></div></div></div>`}
function checker(id){const a=actor(id),evs=D.events.filter(e=>e.actor_id===id);
 return `<div class="scroll">${id==="sutherland-andrew"?`<div class="card" style="margin-top:16px"><img class="photo" src="assets/sutherland.jpg" alt="Andrew Sutherland at MIT in 2016"><div class="small" style="padding:8px 14px">Ken Richardson · CC BY-SA 4.0 · Wikimedia Commons · cropped, same licence</div></div>`:""}<div class="head"><button class="back" data-back="1">${ic("arrow-back")}Labs</button><h1>${esc(a.name)}</h1>
 <div class="sub">${esc(a.affiliation)} · independent checker, not the lab</div></div>
 <div class="card pad"><b>Method</b><p class="small" style="margin-top:6px">${prose(a.checker_profile?.methods||"")}</p>
 ${(a.checker_profile?.scope_limits||[]).map(s=>`<p class="small" style="margin-top:10px">${WARN} ${prose(s)}</p>`).join("")}
 ${(a.checker_profile?.pages||[]).map(u=>`<p style="margin-top:10px"><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}${EXT}</a></p>`).join("")}</div>
 ${id==="sutherland-andrew"?`<div class="card pad" data-testid="checker-catalogue"><b>OpenAI catalogue: ${SUTH_FAMS.length} of ${FAMS.length} families · ${SUTH_CH} challenges</b>
  <p class="small" style="margin-top:6px">Families ${SUTH_FAMS.map(f=>f.family_number).join(", ")}, across 8 pages. Records cover named challenges at named commits only; no family verdict is derived, and the rest of the catalogue has no Sutherland page.</p>
  ${sutherlandCaveats()}
  <div class="chips" style="margin-top:10px">${SUTH_FAMS.map(f=>`<button class="chip chk" data-family="${f.id}">Family ${f.family_number}${ic("chevron-right","inl")}</button>`).join("")}</div></div>`:""}
 ${id==="rubinstein-michael"?`<div class="card pad"><b>OpenAI catalogue</b><p class="small" style="margin-top:6px">Duplicates family 384 only, 2 challenges, with the audit's one hand statement read. Statement evidence elsewhere is source-text or lab files, not a hand review.</p>
  <div class="chips" style="margin-top:10px"><button class="chip chk" data-family="openai-family-384">Family 384${ic("chevron-right","inl")}</button></div></div>`:""}
 <div class="eyebrow">RECORDED CHECKS ON PROMOTED CLAIMS</div><div class="card">${evs.map(e=>`<button class="row" data-claim-open="${e.claim_id}">
  <span style="flex:1"><b>${prose(claim(e.claim_id).title)}</b><div class="small">${fmt(e.event_at)} · ${prose(e.summary)}</div></span>${CHEV}</button>`).join("")}</div></div>`}

function collectionCard(x){const a=CAT.alpoge_collection||{},k=a.counts||{};
 return `<div class="card"><button data-collection="${x.id}" style="display:block;width:100%">
 <span class="hero" style="display:block;height:120px"><img src="assets/collection.png" alt="Computed schematic of 41 statements"></span>
 <span style="display:block;padding:15px 17px"><span class="title">${esc(x.title)}</span>
 <span class="small" style="display:block;margin:5px 0 10px">One collection · ${k.published_statements||41} published statements · ${k.target_theorems_reported||59} target theorems · ${k.further_listed||62} further listed, ${k.further_standalone||60} standalone · not an Anthropic entry</span>
 <span style="display:flex;gap:7px;flex-wrap:wrap"><span class="chip">Formal passed · readable edition</span><span class="chip">Statement unverified</span><span class="chip">Peer unverified</span></span></span></button></div>`}
function collectionScreen(id){const x=byId(D.collections,id),a=CAT.alpoge_collection||{},k=a.counts||{};
 const items=a.published_statements||[],further=a.further_theorems||[],ex=explainerFor("collection",id);
 const details=`
 <div class="card pad"><b>Who did what</b><p class="small" style="margin-top:6px">${prose(a.authorship_label||x.role_label)}</p>
 <p class="small" style="margin-top:10px">No model version, division of work, anonymous identity or lab role for this release in the primary sources checked. Affiliation leads for other projects are not evidence this is an Anthropic lab release.</p>
 <p class="small" style="margin-top:10px">Statements ${fmt(x.statements_announced_at,true)} · proofs ${fmt(x.proofs_released_at,true)} · readable edition checked ${fmt(x.checked_at,true)}</p></div>
 <div class="card pad" data-testid="collection-counts"><b>Counts, exactly</b>
  <div class="countgrid">${[[k.published_statements||41,"published statements"],[k.proof_files||56,"proof files"],
   [k.target_theorems_reported||59,"target theorems"],[k.per_target_checks_reported||448,"checks, 8 per proof file"],
   [k.further_listed||62,"further listed"],[k.further_standalone||60,"further standalone"]]
   .map(([n,l])=>`<div><b>${n}</b><span>${l}</span></div>`).join("")}</div>
  <p class="small" style="margin-top:10px">${esc(k.checks_arithmetic||"56 proof-file exports, 8 checks each")}. ${k.further_checks||480} further checks pass on the ${k.further_standalone||60} standalone theorems; the other 2 listed are conditional Artin forms. 41 plus 62 is not the total mathematics: the source holds unlisted internal theorems, and one announced candidate has no file.</p>
  ${(a.more_than_41_plus_62||[]).map(m=>`<p class="small" style="margin-top:6px">· ${prose(m)}</p>`).join("")}</div>
 <div class="card pad"><b>Formal check, statement, peer, human — separate</b><p class="small" style="margin-top:6px">${prose(x.formal_summary)}</p>
 <p class="small" style="margin-top:10px;color:var(--warn)">${WARN} ${prose(x.statement_note)} Comparison checks prove exactly the published statement, not its intended meaning. Further theorems are unverified except partial Formal Conjectures bridges, and a bridge is not a proof check.</p>
 <p class="small" style="margin-top:10px">Peer review and human proof: none found in the primary sources checked through Dec 17, 2026 — absence in sources checked, not proof of none. The readable edition is renamed Lean, not a human proof.</p>
 ${x.human_proof_flag?`<p class="small" style="margin-top:10px;color:var(--warn)" data-testid="collection-human-flag">${WARN} Flagged on the human-proof lane: ${prose(x.human_proof_flag.note)}</p>
 <p class="small" style="margin-top:10px">${prose(x.human_proof_flag.meaning)} Source: <a href="${esc(x.human_proof_flag.url)}" target="_blank" rel="noopener">Quanta Magazine update${EXT}</a> (secondary reporting of the ${esc(x.human_proof_flag.attribution)} statement, ${fmt(x.human_proof_flag.statement_date,true)}).</p>`:""}</div>
 <div class="eyebrow">${items.length||41} PUBLISHED STATEMENTS</div><div class="card">${(items.length?items:x.items).map(i=>`<div class="row"><span style="color:var(--teal)">${ic("check","sm")}</span>
  <div style="flex:1;min-width:0"><b style="font-size:14px;overflow-wrap:anywhere">${esc(i.name)}</b>
  <div class="small">${esc(i.field_group_rubinstein||"")}${i.field_group_rubinstein?" · ":""}Formal passed · statement unverified · peer unverified</div></div></div>`).join("")}</div>
 <div class="eyebrow">FURTHER THEOREMS · GROUPED IN THIS COLLECTION, NEVER PINS</div>
 <div class="card pad"><b>${k.further_listed||x.further.listed} listed · ${k.further_standalone||x.further.standalone_checked} standalone</b>
 <p class="small" style="margin-top:6px">${prose(x.further.note)}</p>
 ${further.map(i=>`<details class="msitem"><summary>${esc(i.name)}${i.standalone_statement?"":` <span class="chip">conditional, no standalone statement</span>`}</summary>
   <p class="small" style="margin-top:7px">${esc(i.editorial_group||"")} · edition-chosen name and statement, not announced by the authors.<br>
   Formal: ${esc(i.formal_check||"")} · Statement: ${esc(i.statement_match||"")} · Peer: ${esc(i.peer_review||"")}${i.notes?"<br>"+prose(i.notes):""}</p></details>`).join("")}</div>
 <div class="eyebrow">PRIMARY RESOURCES</div><div class="card">${(a.sources?.length?a.sources.map(u=>({label:u,url:u})):x.resources).map(r=>`<div class="row"><a style="flex:1" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.label)}${EXT}</a></div>`).join("")}</div>`;
 const groups=[...new Set(items.map(i=>i.field_group_rubinstein).filter(Boolean))];
 const stmt=`<div class="eyebrow">THE STATEMENTS</div><div class="card pad" data-gloss-scope><p>${k.published_statements||41} published statements in ${groups.length} groups. Each is a Lean statement with its own Formal, Statement and Peer review states.</p>
  <div class="chips" style="margin-top:10px">${groups.map(g=>`<span class="chip">${prose(g)}</span>`).join("")}</div>
  <p class="small" style="margin-top:10px">The full list, with counts and caveats, is in Details.</p></div>`;
 const why=`<div class="eyebrow">WHY IT MATTERS</div>${explainerHTML(ex,{fallbackDisc:"Number theory"})}`;
 return `<div class="scroll" data-testid="collection-page">
 <div class="head"><div class="appbar"><button class="back" data-back="1">${ic("arrow-back")}Back</button><span style="flex:1"></span>${followBtn("collection:"+id)}${shareBtn("collection",id)}</div>
 <h1>${esc(x.title)}</h1>${ex?`<p class="headline" data-gloss-scope>${prose(ex.headline)}</p>`:""}
 <div class="sub">One collection · Lean · proofs released ${fmt(x.proofs_released_at,true)} · not an Anthropic entry</div></div>
 ${standsCollection(x)}
 ${student()?stmt+why:why+stmt}
 <div class="card"><div class="hero"><img src="assets/collection.png" alt="Computed schematic of 41 statements"><span class="badge">Computed schematic · static</span></div></div>
 <div class="eyebrow">RELATED</div><div class="card">
  <button class="row" data-disc="number-theory"><span class="lic">${ic("school")}</span><span style="flex:1"><b>Number theory</b><span class="small" style="display:block">Discipline guide</span></span>${CHEV}</button>
  ${D.claims.filter(c=>c.lab_id==="openai").map(c=>`<button class="row" data-claim-open="${c.id}"><span class="lic">${ic("star")}</span><span style="flex:1"><b>${prose(c.title)}</b><span class="small" style="display:block">A separate OpenAI claim on related territory</span></span>${CHEV}</button>`).join("")}</div>
 ${DETAILS("collection-details",details)}</div>`}

function claimScreen(id){const c=claim(id),st=stateAt(c),evs=eventsFor(id),sv=c.statement_view||{},ex=explainerFor("claim",id),disc=claimDisc(c);
 const trust=[...evs].reverse().find(e=>(e.trust_base||[]).length);
 const lag=STAGES.slice(1).map(([k,n])=>{const ch=st.changes[k];
  return `<div class="row"><b style="flex:1">${n}</b><span class="small">${ch?WORD[ch.to]+" · "+fmt(ch.event.event_at)+" ("+Math.max(0,Math.round((new Date(ch.event.event_at)-new Date(st.released.event_at))/36e5))+" h after release)":"Waiting · "+daysAt({until:LATEST,lastChange:null,released:st.released})+" days since release"}</span></div>`}).join("");
 const famN=FAMILY_OF_CLAIM[c.id],fam=famN?FAMS.find(f=>f.family_number===famN):null;
 const details=`
 <p class="small" style="margin:4px 8px 12px">${esc(c.lab)} · <span class="chip">${esc(c.proof_assistant)}</span> · ${plural(c.challenges.length,"challenge")} · ${daysAt(st)} days at this stage${famN?` · catalogue family ${famN}`:""}</p>
 <div class="card pad"><div style="display:flex;justify-content:space-between;margin-bottom:14px"><b>Progress</b><span class="small">Milestones, not a percentage · tap a stage</span></div>
 ${bar(c,st,true,true)}
 <div class="wait"><span class="dot"></span><div><b>Waiting on</b><div class="small">${waitingOn(st)} · peer review none found through ${fmt(D.meta.data_date)}</div></div></div></div>
 <div class="card">${humanLane(c)}</div>
 <div class="eyebrow">WHAT WOULD SETTLE THIS</div><div class="card">${c.settlement_requirements.map(s=>`<div class="timeline-row">${ic("adjust","sm")}
   <div><b>${esc((STAGES.find(([k])=>k===s.track)||[])[1]||s.track)}</b><div class="small">${prose(s.requirement)}</div></div></div>`).join("")}</div>
 ${sv.formal_text?`<div class="eyebrow">FORMAL STATEMENT · ${esc(sv.proof_assistant||c.proof_assistant).toUpperCase()}</div>
 <div class="card pad"><pre>${esc(sv.formal_text)}</pre><p class="small" style="margin-top:10px">${esc(sv.declaration)} · ${esc(sv.file)}<br>${prose(sv.note||"")}</p>
 <p style="margin-top:8px"><a href="${esc(sv.url)}" target="_blank" rel="noopener">Pinned challenge file${EXT}</a></p></div>`:""}
 <div class="eyebrow">EVIDENCE TIMELINE</div><div class="card">${[...evs].reverse().map(e=>`<div class="timeline-row">
   <span style="color:var(--blue)">${ic("schedule","sm")}</span><div style="flex:1"><b>${fmt(e.event_at,true)} · ${esc(actor(e.actor_id)?.name||"")}</b>
   <div class="small">${prose(e.summary)}</div><div class="small" style="margin-top:5px">${prose(e.detail)}</div>
   ${(e.caveats||[]).map(x=>`<div class="small" style="margin-top:5px;color:var(--warn)">${WARN} ${prose(x)}</div>`).join("")}
   ${source(e.source_id)?`<div style="margin-top:6px"><a href="${esc(source(e.source_id).url)}" target="_blank" rel="noopener">Primary source${EXT}</a></div>`:""}</div></div>`).join("")}</div>
 ${trust?`<div class="eyebrow">TRUST BASE · LATEST RECORDED CHECK</div><div class="card">${trust.trust_base.map(t=>`<div class="row">
   ${ic(t.status==="checked"?"check":t.status==="assumed"?"contrast":"radio-button-unchecked","sm")}<div style="flex:1"><b style="font-size:14px">${esc(t.item.replace(/_/g," "))}</b>
   <div class="small">${esc(t.status.replace(/_/g," "))} · ${prose(t.note)}</div></div></div>`).join("")}</div>`:""}
 <div class="eyebrow">VERIFICATION LAG</div><div class="card">${lag}</div>
 <div class="eyebrow">PRIMARY RESOURCES</div><div class="card">${c.resources.map(r=>`<div class="row"><a style="flex:1" href="${esc(r.url)}" target="_blank" rel="noopener">${prose(r.label)}${EXT}</a></div>`).join("")}</div>
 <p class="small" style="padding:4px 12px">A formal pass alone does not settle a named conjecture. Offline data ${fmt(D.meta.data_date,true)}; primary pages rechecked ${fmt(D.meta.last_successful_check,true)}.</p>`;
 const statement=`<div class="eyebrow">THE STATEMENT</div><div class="card statement" data-testid="claim-statement" data-gloss-scope>${prose(sv.ordinary_statement||c.claim_summary)}<div class="small" style="margin-top:8px">${esc(sv.ordinary_kind||"")}</div>
  ${student()&&sv.url?`<p style="margin-top:12px"><a href="${esc(sv.url)}" target="_blank" rel="noopener" data-testid="view-lean">${ic("code","inl")} View Lean code${EXT}</a></p>`:""}</div>${student()?leanPeek(c):""}`;
 const why=`<div class="eyebrow">WHY IT MATTERS</div>${explainerHTML(ex,{fallbackDisc:disc})}`;
 return `<div class="scroll" data-testid="claim-page">
 <div class="head"><div class="appbar"><button class="back" data-back="1">${ic("arrow-back")}Back</button><span style="flex:1"></span>${followBtn("claim:"+id)}${shareBtn("claim",id)}</div>
 <h1>${prose(c.title)}</h1>${ex?`<p class="headline" data-gloss-scope>${prose(ex.headline)}</p>`:""}
 <div class="sub">${esc(c.lab)} · ${ROLE[c.ai_role.primary]||""}${st.released?` · released ${fmt(st.released.event_at,true)}`:""}</div></div>
 ${standsClaim(c,st)}
 ${student()?statement+why:why+statement}
 <div class="card"><div class="hero ${art(c).ms?"ms":""}"><img src="${art(c).img}" alt="${esc(art(c).alt)}"><span class="badge">${esc(art(c).cap)}</span></div></div>
 <div class="eyebrow">RELATED</div><div class="card">
  <button class="row" data-disc="${slug(disc)}"><span class="lic">${ic("school")}</span><span style="flex:1"><b>${esc(disc)}</b><span class="small" style="display:block">Discipline guide</span></span>${CHEV}</button>
  ${fam?`<button class="row" data-family="${fam.id}" data-testid="claim-family-link"><span class="lic">${ic("hub")}</span><span style="flex:1"><b>${texProse(fam.title_tex_verbatim_overview)}</b><span class="small" style="display:block">This claim sits inside that family of the lab's catalogue. The family page has every manuscript and checker record, with no family verdict. Not double-counted.</span></span>${CHEV}</button>`:""}
  <button class="row" data-human="${c.id}"><span class="lic">${ic("edit-note")}</span><span style="flex:1"><b>Human-readable proof</b><span class="small" style="display:block">${c.human_proof?esc(c.human_proof.label):"None found in the sources checked"}</span></span>${CHEV}</button></div>
 ${DETAILS("claim-details",details)}</div>`}

function stageScreen(id,k){const c=claim(id),st=stateAt(c),name=(STAGES.find(([x])=>x===k)||[])[1],s=stageState(st,k);
 const evs=eventsFor(id).filter(e=>k==="released"?e.kind==="claim_released":
  k==="formal_check"?(e.track_changes||[]).some(t=>t.track===k)||e.kind==="independent_check":
  k==="statement_match"?(e.track_changes||[]).some(t=>t.track===k)||/Formal Conjectures/.test(e.summary):
  (e.track_changes||[]).some(t=>t.track===k));
 const settle=c.settlement_requirements.filter(x=>x.track===k);
 return `<div class="scroll"><div class="head"><button class="back" data-back="1">${ic("arrow-back")}${prose(c.title)}</button>
 <h1>${name}${k==="formal_check"?" check":k==="statement_match"?" match":""}</h1>
 <div class="sub">${WORD[s]} · ${esc(c.proof_assistant)} · evidence below, caveats included</div></div>
 <div class="card pad">${bar(c,st,true,true)}</div>
 ${evs.length?evs.map(e=>{const ch=(e.track_changes||[]).find(t=>t.track===k);
  return `<div class="card pad"><div class="small">${fmt(e.event_at,true).toUpperCase()} · ${esc(actor(e.actor_id)?.name||"")}</div>
  <b style="display:block;margin:7px 0;line-height:1.45">${prose(e.summary)}</b>
  ${ch?`<p class="small">${ic("check","inl")} Scope: ${prose(ch.scope||"")}</p>${ch.gap?`<p class="small" style="color:var(--warn);margin-top:6px">${ic("contrast","inl")} Did not settle: ${prose(ch.gap)}</p>`:""}`:""}
  ${(e.challenge_results||[]).length?`<div style="margin-top:12px">${e.challenge_results.map(r=>{const chn=byId(c.challenges,r.challenge_id);
    return `<div class="small" style="padding:4px 0">${ic(r.result==="passed"?"check":"contrast","inl")} <b style="color:var(--txt)">${esc(chn?.name||r.challenge_id)}</b> — ${prose(r.note||r.result)}</div>`}).join("")}</div>`:""}
  <p class="small" style="margin-top:10px">${prose(e.detail)}</p>
  ${(e.not_checked||[]).map(x=>`<p class="small" style="margin-top:6px">${ic("radio-button-unchecked","inl")} Not checked: ${prose(x)}</p>`).join("")}
  ${(e.caveats||[]).map(x=>`<p class="small" style="margin-top:6px;color:var(--warn)">${WARN} ${prose(x)}</p>`).join("")}
  ${source(e.source_id)?`<p style="margin-top:10px"><a href="${esc(source(e.source_id).url)}" target="_blank" rel="noopener">${esc(source(e.source_id).url)}${EXT}</a></p>`:""}</div>`}).join("")
 :`<div class="card pad"><b>None found</b><p class="small" style="margin-top:6px">No ${name.toLowerCase()} record in the sources checked through ${fmt(D.meta.data_date,true)}. Absence of evidence, not proof none exists.</p></div>`}
 ${settle.map(x=>`<div class="card pad"><b>What would settle this</b><p class="small" style="margin-top:6px">${prose(x.requirement)}</p></div>`).join("")}</div>`}

function humanScreen(id){const c=claim(id),st=stateAt(c);
 if(c.human_proof)return `<div class="scroll"><div class="head"><button class="back" data-back="1">${ic("arrow-back")}${prose(c.title)}</button><h1>Human proof</h1><div class="sub">${esc(c.human_proof.label)}</div></div><div class="card pad"><p class="small">${prose(c.human_proof.note)}</p><p class="small" style="margin-top:10px">Parallel lane: this does not replace the formal check or peer review.</p></div></div>`;
 const steps=[["AI manuscript + formal artifact",fmt(st.released.event_at,true),true],["Proof outline","None found"],["Key lemmas explained","None found"],
 ["Expert exposition","None found"],["Independent human proof","None found"],["Human paper","None found"]];
 return `<div class="scroll"><div class="head"><button class="back" data-back="1">${ic("arrow-back")}${prose(c.title)}</button>
 <div style="display:flex;align-items:start"><div style="flex:1"><h1>Human-readable proof</h1><div class="sub">From ${esc(c.proof_assistant)} to reasoning people can read · checked ${fmt(D.meta.data_date)}</div></div>
 <button class="info iconbtn" id="humaninfo" aria-label="What counts as a human proof">${ic("info")}</button></div></div>
 ${humanInfo?`<div class="card pad"><b>What counts</b><p class="small" style="margin-top:6px">A primary record of expert mathematicians constructing or explaining a human proof or its reasoning — an outline, exposition, or independent proof. It runs in parallel: it neither replaces the formal check nor counts as peer review. None was found in the sources checked through ${fmt(D.meta.data_date,true)}.</p></div>`:""}
 <div class="card"><div class="hero ${art(c).ms?"ms":""}" style="${art(c).ms?"":"height:110px"}"><img src="${art(c).img}" alt=""></div><div style="padding:20px 4px 10px">
 ${steps.map(([a,b,done],i)=>`<div style="display:flex;gap:16px;padding:0 20px"><div style="display:flex;flex-direction:column;align-items:center">
  <div style="width:34px;height:34px;border-radius:50%;background:${done?"var(--step-done)":"var(--step-todo)"};display:grid;place-items:center;font-weight:700;color:${done?"var(--step-done-txt)":"var(--step-todo-txt)"}">${done?ic("check","sm"):i}</div>
  ${i<steps.length-1?`<div style="width:3px;height:34px;background:var(--step-line)"></div>`:""}</div>
  <div style="padding-top:4px"><b>${a}</b><div class="small">${b}</div></div></div>`).join("")}</div></div></div>`}

/* ---------- Learn: explainers, glossary, primer (brief §9–10) ----------
   Editorial material, always labelled, never evidence. Explainers describe
   the problem and why it matters; every check state on screen comes from
   the event data, never from editorial text. */
const GL=D.glossary||[], GL_BY_ID=Object.fromEntries(GL.map(g=>[g.id,g]));
const EXPL=D.explainers||[];
const slug=s=>String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const DISC_BY_SLUG=Object.fromEntries(DISCIPLINES.map(d=>[slug(d),d]));
const explainerFor=(kind,id)=>EXPL.find(e=>e.target&&e.target.kind===kind&&e.target.id===id)||null;
const discExplainer=d=>explainerFor("discipline",slug(d));
const student=()=>SAVED.level==="student";
/* The catalogue discipline a promoted claim or collection sits in. */
function claimDisc(c){const n=FAMILY_OF_CLAIM[c.id];if(n){const f=FAMS.find(x=>x.family_number===n);if(f)return f.discipline}
 const g=GNODES.find(x=>x.id===c.id);return g?g.d:"Number theory"}
const exLabel=e=>`<div class="exlabel">${ic("lightbulb","sm")}Explainer${e.reviewed_by?"":" · draft"}</div>`;
function prereqChips(e){return (e.prerequisites||[]).length?`<div class="small" style="margin-top:12px">Courses it builds on</div>
 <div class="chips" style="margin-top:6px" data-testid="prereq-chips">${e.prerequisites.map(p=>`<span class="chip">${ic("school","inl")}${esc(p)}</span>`).join("")}</div>`:""}
function explainerHTML(e,{fallbackDisc}={}){
 if(!e){const d=fallbackDisc&&discExplainer(fallbackDisc);if(!d)return "";
  return `<div class="card pad explainer" data-testid="explainer-fallback" data-gloss-scope>${exLabel(d)}
   <p><b>${esc(fallbackDisc)}.</b> ${prose(d.headline)}</p>${d.why_it_matters.slice(0,1).map(p=>`<p>${prose(p)}</p>`).join("")}
   <p class="small">More soon: an explainer for this result has not been written yet. <button class="textbtn" data-disc="${slug(fallbackDisc)}">About ${esc(fallbackDisc.toLowerCase())}${ic("chevron-right","inl")}</button></p></div>`}
 return `<div class="card pad explainer" data-testid="explainer" data-gloss-scope>${exLabel(e)}
  ${e.why_it_matters.map(p=>`<p>${prose(p)}</p>`).join("")}
  ${student()?prereqChips(e):""}
  ${(e.further_reading||[]).length?`<div class="small" style="margin-top:12px">Further reading</div>${e.further_reading.map(r=>`<p class="small" style="margin-top:4px"><a href="${esc(r.url)}" target="_blank" rel="noopener">${prose(r.label)}${EXT}</a></p>`).join("")}`:""}
  <p class="small exnote">Editorial text, written ${fmt(e.written_at,true)}${e.reviewed_by?`, reviewed by ${esc(e.reviewed_by)}`:", not yet reviewed by the owner"}. It explains the problem and never records a check.</p></div>`}

/* Where it stands: three separate chips, never merged, plus one sentence
   generated from the same states, so it cannot drift from the evidence.
   Unverified is "not found yet", never "none exists". */
const CHECKS=[["formal_check","Formal","formal-check"],["statement_match","Statement","statement-match"],["peer_review","Peer review","peer-review"]];
const ST_ICON={passed:"check",partial:"contrast",unverified:"schedule",failed:"close",disputed:"warning",listed:"code"};
const SENT={
 formal_check:{passed:"A computer checked every step of the formal proof.",partial:"A computer has checked part of the formal proof.",unverified:"No computer check of the proof has been found yet.",failed:"A computer check of the proof failed.",disputed:"The computer check is disputed."},
 statement_match:{passed:"Someone confirmed the formal statement matches the problem as mathematicians state it.",partial:"The formal statement has only been partly matched to the problem as mathematicians state it.",unverified:"No check that the formal statement matches the famous problem has been found yet.",failed:"The formal statement was found not to match the famous problem.",disputed:"Whether the formal statement matches the famous problem is disputed."},
 peer_review:{passed:"Experts in the field have reviewed and accepted it.",partial:"Expert review is under way.",unverified:"No expert peer review has been found yet.",failed:"Expert review did not accept it.",disputed:"Experts disagree about it."}};
function checkChip(k,name,gid,word,state,ctx=""){
 return `<button class="stchip ${state}" data-gloss="${gid}" ${ctx} data-testid="stchip-${k}" aria-label="${name}: ${esc(word)}. What does ${name} mean?">
  <span class="stic">${ic(ST_ICON[state]||"schedule","sm")}</span><span class="stw"><b>${name}</b><span>${esc(word)}</span></span>${ic("info","inl")}</button>`}
function standsHTML(chips,sentence){return `<div class="stands" data-testid="where-it-stands">
 <div class="eyebrow" style="margin:0 0 10px">WHERE IT STANDS</div><div class="stchips">${chips}</div>
 <p class="standsum" data-testid="stands-summary">${sentence}</p></div>`}
function standsClaim(c,st){
 return standsHTML(CHECKS.map(([k,n,g])=>checkChip(k,n,g,WORD[st[k]],st[k],`data-claim="${c.id}" data-check="${k}"`)).join(""),
  CHECKS.map(([k])=>SENT[k][st[k]]).join(" "))}
function standsFamily(f){const ch=checkedCount(f),stmt=Array.isArray(f.tracks_display?.statement_match);
 const sent=[f.formal_artifact_doc_exists?"The lab published Lean code for this family.":"No Lean code is listed for this family yet.",
  ch?`An independent checker has records for ${plural(ch,"named challenge")} in it, not for the family as a whole.`:"No independent check of it has been found yet.",
  stmt?"Some statement evidence exists for named challenges.":"",SENT.peer_review.unverified].filter(Boolean).join(" ");
 return standsHTML(
  checkChip("formal_check","Formal","formal-check",f.formal_artifact_doc_exists?(ch?"Has Lean code · some records":"Has Lean code"):"No Lean code listed",f.formal_artifact_doc_exists?"listed":"unverified")+
  checkChip("statement_match","Statement","statement-match",stmt?"Records for named challenges":"Waiting",stmt?"partial":"unverified")+
  checkChip("peer_review","Peer review","peer-review","Waiting","unverified"),sent)}
function collectionStates(x){const items=x.items||[],agg=k=>items.length&&items.every(i=>i[k]==="passed")?"passed":
 items.some(i=>i[k]==="passed"||i[k]==="partial")?"partial":"unverified";
 return{formal_check:agg("formal_check"),statement_match:agg("statement_match"),peer_review:agg("peer_review")}}
function standsCollection(x){const st=collectionStates(x),n=(x.items||[]).length;
 return standsHTML(CHECKS.map(([k,nm,g])=>checkChip(k,nm,g,WORD[st[k]]+(k==="formal_check"&&st[k]==="passed"?` · all ${n}`:""),st[k])).join(""),
  CHECKS.map(([k])=>SENT[k][st[k]]).join(" ")+` Each of the ${n} statements carries its own three checks.`)}

/* One bottom sheet for glossary terms and check explainers. */
function sheetEls(){let s=$("#sheet");if(!s){const sc=document.createElement("div");sc.id="scrim";sc.hidden=true;sc.dataset.closeSheet="1";
 s=document.createElement("div");s.id="sheet";s.setAttribute("role","dialog");s.setAttribute("aria-modal","true");s.dataset.testid="sheet";s.hidden=true;
 document.body.append(sc,s)}return{s,sc:$("#scrim")}}
const sheetOpen=()=>{const s=$("#sheet");return !!(s&&!s.hidden)};
function openSheet(html,label){const{s,sc}=sheetEls();s.innerHTML=html;s.setAttribute("aria-label",label||"Details");s.hidden=false;sc.hidden=false;
 s.scrollTop=0;const f=s.querySelector("[data-close-sheet]");if(f)f.focus({preventScroll:true});hap()}
function closeSheet(){const s=$("#sheet"),sc=$("#scrim");if(s){s.hidden=true;s.innerHTML=""}if(sc)sc.hidden=true}
function glossSheetHTML(id,ctx={}){const g=GL_BY_ID[id];if(!g)return "";
 const ev=ctx.claim&&ctx.check?`<button class="filledbtn" data-stage="${esc(ctx.check)}" data-claim="${esc(ctx.claim)}" data-close-sheet-after="1" data-testid="sheet-evidence">See the evidence${ic("chevron-right","sm")}</button>`:"";
 return `<div class="grab"></div><div class="pvhead"><div><div class="small">Glossary · editorial</div><div class="pvtitle" data-testid="sheet-term">${esc(g.term)}</div></div>
  <button class="iconbtn" data-close-sheet="1" aria-label="Close">${ic("close")}</button></div>
  <p class="glshort">${prose(g.short)}</p><p class="small" style="margin-top:8px;line-height:1.6">${prose(g.body)}</p>
  ${g.latex_example?`<div class="glex">${prose(g.latex_example)}</div>`:""}
  ${(g.see_also||[]).length?`<div class="small" style="margin-top:14px">See also</div><div class="chips" style="margin-top:6px">${g.see_also.filter(x=>GL_BY_ID[x]).map(x=>`<button class="chip" data-gloss="${x}">${esc(GL_BY_ID[x].term)}</button>`).join("")}</div>`:""}
  <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">${ev}<button class="tonalbtn" data-go="glossary" data-close-sheet-after="1">All terms</button></div>`}

/* Glossary terms are underlined in rendered prose, once per screen. Only
   [data-gloss-scope] text is scanned; maths, links and buttons are skipped. */
let GL_MATCH=null;
function glossMatcher(){if(GL_MATCH)return GL_MATCH;const pairs=[];
 for(const g of GL){if(g.underline===false)continue;for(const t of [g.term,...(g.aliases||[])])pairs.push([t,g.id])}
 pairs.sort((a,b)=>b[0].length-a[0].length);
 const map=new Map(pairs.map(([t,id])=>[t.toLowerCase(),id]));
 GL_MATCH={src:"\\b("+pairs.map(([t])=>t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")\\b",map};return GL_MATCH}
function linkGlossary(root){if(!GL.length||!root)return;const{src,map}=glossMatcher(),used=new Set();
 root.querySelectorAll("[data-gloss-scope]").forEach(scope=>{
  const w=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest(".katex,a,button,code,pre,.gterm,summary")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  const nodes=[];while(w.nextNode())nodes.push(w.currentNode);
  for(let node of nodes){for(let guard=0;node&&guard<12;guard++){const re=new RegExp(src,"gi");let m,hit=null;
    while((m=re.exec(node.nodeValue))){const id=map.get(m[0].toLowerCase());if(id&&!used.has(id)){hit={m,id};break}}
    if(!hit)break;used.add(hit.id);
    const mid=node.splitText(hit.m.index),rest=mid.splitText(hit.m[0].length);
    const b=document.createElement("button");b.className="gterm";b.dataset.gloss=hit.id;b.textContent=mid.nodeValue;
    b.setAttribute("aria-label",`${mid.nodeValue}, glossary`);mid.replaceWith(b);node=rest}}})}

let glQuery="";
function glossaryListHTML(){const q=glQuery.trim().toLowerCase();
 const gs=GL.filter(g=>!q||[g.term,g.short,...(g.aliases||[])].some(s=>String(s).toLowerCase().includes(q))).sort((a,b)=>a.term.localeCompare(b.term));
 if(!gs.length)return `<div class="card"><div class="row"><span class="small">No term matches “${esc(glQuery)}”.</span></div></div>`;
 const groups={};for(const g of gs)(groups[g.term[0].toUpperCase()]||(groups[g.term[0].toUpperCase()]=[])).push(g);
 return Object.entries(groups).map(([l,arr])=>`<div class="eyebrow">${l}</div><div class="card">${arr.map(g=>`<button class="row" data-gloss="${g.id}" data-testid="gloss-row-${g.id}">
  <span style="flex:1;min-width:0"><b>${esc(g.term)}</b><span class="small" style="display:block">${prose(g.short)}</span></span>${CHEV}</button>`).join("")}</div>`).join("")}
function glossaryScreen(){return `<div class="scroll" data-testid="glossary"><div class="head"><div class="appbar"><button class="back" data-back="1">${ic("arrow-back")}Back</button></div>
 <h1>Glossary</h1><div class="sub">${GL.length} terms · plain definitions, editorial, not evidence</div></div>
 <div class="graphbar listbar"><label class="searchwrap" style="flex:1">${ic("search")}<input id="glq" type="search" placeholder="Search terms" aria-label="Search the glossary" value="${esc(glQuery)}" autocomplete="off" data-testid="glossary-search"></label></div>
 <div id="gllist">${glossaryListHTML()}</div></div>`}
function initGlossary(){const q=$("#glq");if(q)q.addEventListener("input",e=>{glQuery=e.target.value;$("#gllist").innerHTML=glossaryListHTML()})}

/* Primer: five cards, read-only. No questions, no score, no check at the end. */
const PRIMER=[
 {icon:"edit-note",title:"What a proof is",body:["A proof is an argument with no gaps. Each step follows from the steps before it, starting from agreed rules called axioms.","When mathematicians accept a proof, a conjecture becomes a theorem. Until then it is a claim."]},
 {icon:"code",title:"What a proof assistant does",body:["A proof assistant, such as Lean, is software that checks proofs. You write the statement and the proof in a precise language.","It refuses any step that does not follow from the rules. If it accepts the whole proof, the logic has no gaps."]},
 {icon:"warning",title:"Why a computer check isn't the end of the story",body:["The computer checks a proof of the statement it was given. If that statement differs, even slightly, from the famous problem, the check says nothing about the famous problem.","And a proof that only a computer can follow teaches people very little. Mathematicians still want to read and understand it."]},
 {icon:"visibility",title:"What Statement and Peer review add",body:["Statement: someone compares the formal statement with the problem as mathematicians state it, and checks they mean the same thing.","Peer review: experts in the field read the work and accept it, usually through a journal. Formal, Statement and Peer review answer three different questions."]},
 {icon:"touch-app",title:"How to read this app",body:["Every result shows three chips: Formal, Statement and Peer review. Each has its own state: Passed, Partial, Waiting, Failed or Disputed. They are never added up into a score.","Tap a chip or an underlined word to learn what it means. Open Details on any page for the full audit record and its sources."]}];
function primerScreen(){const start=Math.min(Math.max(+(view.id||1)-1,0),PRIMER.length-1);save({primerSeen:true});
 return `<div class="primer" data-testid="primer" data-start="${start}">
 <div class="primerbar"><span class="small">How AI proofs get checked</span><button class="textbtn" data-primer-done="1" data-testid="primer-skip">Skip</button></div>
 <div class="pcards" id="pcards">${PRIMER.map((p,i)=>`<section class="pcard" aria-label="Card ${i+1} of ${PRIMER.length}">
  <div class="pic">${ic(p.icon)}</div><div class="small">${i+1} of ${PRIMER.length}</div><h2>${esc(p.title)}</h2>
  <div data-gloss-scope>${p.body.map(b=>`<p>${prose(b)}</p>`).join("")}</div></section>`).join("")}</div>
 <div class="primerfoot"><div class="dots">${PRIMER.map((_,i)=>`<span class="${i===start?"on":""}"></span>`).join("")}</div>
  <button class="filledbtn" data-primer-next="1" data-testid="primer-next">Next${ic("arrow-forward","sm")}</button></div></div>`}
function primerIndex(){const c=$("#pcards");return c?Math.round(c.scrollLeft/Math.max(1,c.clientWidth)):0}
function primerSync(){const i=primerIndex(),last=i>=PRIMER.length-1;document.querySelectorAll(".dots span").forEach((d,j)=>d.classList.toggle("on",j===i));
 const b=$("[data-primer-next]");if(b){b.innerHTML=last?`Done${ic("check","sm")}`:`Next${ic("arrow-forward","sm")}`;b.dataset.testid=last?"primer-done":"primer-next"}}
function initPrimer(){const c=$("#pcards");if(!c)return;const s=+$(".primer").dataset.start||0;
 requestAnimationFrame(()=>{c.scrollLeft=s*c.clientWidth;primerSync()});let t;c.addEventListener("scroll",()=>{clearTimeout(t);t=setTimeout(primerSync,60)},{passive:true})}
function primerNext(){const c=$("#pcards");if(!c)return;const i=primerIndex();
 if(i>=PRIMER.length-1){primerDone();return}
 c.scrollTo({left:(i+1)*c.clientWidth,behavior:REDUCED.matches?"auto":"smooth"});setTimeout(primerSync,REDUCED.matches?0:380)}
function primerDone(){save({primerSeen:true});if(depth>0)history.back();else navigate({name:"map"},{replace:true,dir:"back"})}

function learnScreen(){return `<div class="scroll" data-testid="learn"><div class="head">${headGear()}<h1>Learn</h1>
 <div class="sub">Short, plain explanations. Nothing to test you on, nothing to score.</div></div>
 <div class="card"><button class="row" data-go="primer" data-testid="learn-primer"><span class="lic">${ic("school")}</span>
  <span style="flex:1"><b>How AI proofs get checked</b><span class="small" style="display:block">Five short cards · about two minutes</span></span>${CHEV}</button>
  <button class="row" data-go="glossary" data-testid="learn-glossary"><span class="lic">${ic("menu-book")}</span>
  <span style="flex:1"><b>Glossary</b><span class="small" style="display:block">${GL.length} terms, from axiom to zeta function</span></span>${CHEV}</button>
  <button class="row" data-primer-card="5"><span class="lic">${ic("touch-app")}</span>
  <span style="flex:1"><b>How to read this app</b><span class="small" style="display:block">Chips, states and Details</span></span>${CHEV}</button></div>
 <div class="eyebrow">THE THREE CHECKS · TAP TO LEARN MORE</div>
 <div class="card">${CHECKS.map(([k,n,g])=>`<button class="row" data-gloss="${g}"><span class="lic">${ic(k==="formal_check"?"code":k==="statement_match"?"visibility":"edit-note")}</span>
  <span style="flex:1"><b>${n}</b><span class="small" style="display:block">${esc(GL_BY_ID[g]?.short||"")}</span></span>${ic("info","inl")}</button>`).join("")}</div>
 <div class="eyebrow">DISCIPLINE GUIDES · ${DISCIPLINES.length}</div>
 <div class="card">${[...DISCIPLINES].sort().map(d=>{const e=discExplainer(d);return `<button class="row" data-disc="${slug(d)}" data-testid="disc-row-${slug(d)}">
  <span style="flex:1;min-width:0"><b>${esc(d)}</b><span class="small" style="display:block">${e?prose(e.headline):""}</span></span>${CHEV}</button>`}).join("")}</div>
 <p class="small" style="padding:4px 24px 20px">Explainers and definitions are editorial. They help you read the evidence; they are never part of it.</p></div>`}

/* Discipline guide: plain intro, the courses it connects to, its
   explainer-backed results first, then the rest of the catalogue in it. */
function disciplineScreen(id){const d=DISC_BY_SLUG[id];if(!d)return `<div class="scroll"><div class="head"><h1>Not found</h1></div></div>`;
 const e=discExplainer(d),fams=FAMS.filter(f=>f.discipline===d).sort(prominence);
 const top=[...D.claims.filter(c=>claimDisc(c)===d).map(c=>({kind:"claim",c})),...(D.collections||[]).filter(x=>(GNODES.find(n=>n.id===x.id)||{}).d===d).map(x=>({kind:"collection",x}))];
 return `<div class="scroll" data-testid="discipline-page"><div class="head"><div class="appbar"><button class="back" data-back="1">${ic("arrow-back")}Back</button></div>
 <h1>${esc(d)}</h1>${e?`<p class="headline" data-gloss-scope>${prose(e.headline)}</p>`:""}
 <div class="sub">${plural(fams.length,"catalogue family","catalogue families")}${top.length?` · ${plural(top.length,"featured result")}`:""}</div></div>
 ${e?`<div class="card pad explainer" data-gloss-scope>${exLabel(e)}${e.why_it_matters.map(p=>`<p>${prose(p)}</p>`).join("")}${prereqChips(e)}
  <p class="small exnote">Editorial text, written ${fmt(e.written_at,true)}${e.reviewed_by?`, reviewed by ${esc(e.reviewed_by)}`:", not yet reviewed by the owner"}.</p></div>`:""}
 ${top.length?`<div class="eyebrow">RESULTS WITH EXPLAINERS</div>${top.map(t=>t.kind==="claim"?claimCard(t.c):collectionCard(t.x)).join("")}`:""}
 <div class="eyebrow">IN THE CATALOGUE · CHECKED FIRST, NO RANKING</div>
 <div class="card">${fams.map(familyRow).join("")||`<div class="row"><span class="small">No catalogue families in this discipline.</span></div>`}</div></div>`}
const DETAILS=(key,html,label="Details")=>`<details class="panel" data-persist="${key}" data-testid="details-${key}"${detOpen(key)}>
 <summary><span class="pt">${ic("format-list-bulleted","sm")}<b>${label}</b></span><span class="small">Audit record, evidence, sources and caveats</span>${ic("chevron-right","inl pchev")}</summary><div class="pbody">${html}</div></details>`;

/* ---------- Phase 3: follow, share card, Lean peek, map tour ----------
   Follow: a star on any result. Followed results lead Latest. The app ships
   its data, so "something changed" is noticed when a new data release is
   opened, never by polling a server. Share: an image card that always shows
   all three checks. Lean peek: editorial notes beside verbatim Lean lines
   (Student reading level only). Tour: three coach marks, once. */
const FOLLOW_LABEL={claim:id=>plainTex(claim(id)?.title||id),family:id=>plainTex(FAM_BY_ID[id]?.title_tex_verbatim_overview||id),collection:id=>byId(D.collections||[],id)?.title||id};
const isFollowed=key=>(SAVED.follow||[]).includes(key);
function followBtn(key){const on=isFollowed(key),[k,id]=key.split(":");
 return `<button class="iconbtn" data-follow="${esc(key)}" aria-pressed="${on}" data-testid="follow" aria-label="${on?"Stop following":"Follow"} ${esc(FOLLOW_LABEL[k]?FOLLOW_LABEL[k](id):id)}">${ic(on?"star-fill":"star",on?"starred":"")}</button>`}
const shareBtn=(kind,id)=>`<button class="iconbtn" data-share="${kind}:${esc(id)}" data-testid="share" aria-label="Share a summary card">${ic("share")}</button>`;
/* The three check states for anything followable, in words. */
function checksOf(key){const[k,id]=key.split(":");
 if(k==="claim"){const c=claim(id);if(!c)return null;const st=stateAt(c);return CHECKS.map(([t,n])=>[n,WORD[st[t]],st[t]])}
 if(k==="collection"){const x=byId(D.collections||[],id);if(!x)return null;const st=collectionStates(x);return CHECKS.map(([t,n])=>[n,WORD[st[t]],st[t]])}
 if(k==="family"){const f=FAM_BY_ID[id];if(!f)return null;const ch=checkedCount(f),stmt=Array.isArray(f.tracks_display?.statement_match);
  return [["Formal",f.formal_artifact_doc_exists?(ch?"Has Lean code · some records":"Has Lean code"):"No Lean code listed",f.formal_artifact_doc_exists?"listed":"unverified"],
   ["Statement",stmt?"Records for named challenges":"Waiting",stmt?"partial":"unverified"],["Peer review","Waiting","unverified"]]}
 return null}
const sigOf=key=>JSON.stringify((checksOf(key)||[]).map(x=>x[1]));
function toggleFollow(key){const list=new Set(SAVED.follow||[]),sigs={...(SAVED.followSig||{})};
 if(list.has(key)){list.delete(key);delete sigs[key]}else{list.add(key);sigs[key]=sigOf(key);askNotify()}
 save({follow:[...list],followSig:sigs});hap();
 document.querySelectorAll(`[data-follow="${CSS.escape(key)}"]`).forEach(b=>b.outerHTML=followBtn(key))}
function askNotify(){const ln=plugin("LocalNotifications");if(ln)safe(ln.requestPermissions())}
/* On start: compare followed results with the states seen last time. */
let FOLLOW_CHANGES=[];
function checkFollowChanges(){const sigs={...(SAVED.followSig||{})};FOLLOW_CHANGES=[];
 for(const key of SAVED.follow||[]){const now=sigOf(key);if(sigs[key]&&sigs[key]!==now)FOLLOW_CHANGES.push(key);sigs[key]=now}
 save({followSig:sigs});
 const ln=plugin("LocalNotifications");
 if(ln&&FOLLOW_CHANGES.length)safe(ln.schedule({notifications:FOLLOW_CHANGES.slice(0,5).map((key,i)=>{const[k,id]=key.split(":");
  return{id:1000+i,title:"Check updated: "+(FOLLOW_LABEL[k]?FOLLOW_LABEL[k](id):id),body:(checksOf(key)||[]).map(x=>x[0]+": "+x[1]).join(" · "),extra:{key}}})}))}
function followChangesHTML(){if(!FOLLOW_CHANGES.length)return "";
 return `<div class="card pad changed" data-testid="follow-changes"><b>${ic("notifications","inl")} Changed since your last visit</b>
  ${FOLLOW_CHANGES.map(key=>{const[k,id]=key.split(":");return `<p class="small" style="margin-top:6px">${esc(FOLLOW_LABEL[k]?FOLLOW_LABEL[k](id):id)}: ${(checksOf(key)||[]).map(x=>esc(x[0]+" "+x[1])).join(" · ")}</p>`}).join("")}</div>`}

/* Share card: 1080×1350 PNG drawn on a canvas. All three checks, always. */
async function shareCard(kind,id){const key=kind+":"+id,checks=checksOf(key);if(!checks)return;
 const title=FOLLOW_LABEL[kind](id),lab=kind==="claim"?(claim(id)?.lab||""):kind==="family"?"OpenAI · catalogue family":"One collection";
 const cv=document.createElement("canvas");cv.width=1080;cv.height=1350;const x=cv.getContext("2d");
 const F="Inter, Roboto, 'Segoe UI', system-ui, sans-serif";
 x.fillStyle="#0D1020";x.fillRect(0,0,1080,1350);
 x.fillStyle="#8FB8AE";x.font=`600 34px ${F}`;x.fillText("AI FORMAL PROOF TRACKER",90,140);
 x.fillStyle="#E8E9EC";x.font=`700 76px ${F}`;let y=290;
 const wrap=(t,max,lh)=>{const words=String(t).split(/\s+/);let line="";for(const w of words){const test=line?line+" "+w:w;
  if(x.measureText(test).width>max&&line){x.fillText(line,90,y);y+=lh;line=w}else line=test}if(line){x.fillText(line,90,y);y+=lh}};
 wrap(title,900,92);x.fillStyle="#A8ADB9";x.font=`400 36px ${F}`;y+=10;wrap(lab,900,48);
 y=Math.max(y+40,640);const col={passed:"#8FB8AE",partial:"#C9B078",listed:"#C9B078",unverified:"#A8ADB9",failed:"#D3BE8D",disputed:"#D3BE8D"};
 for(const[n,word,state]of checks){x.fillStyle="#1D2029";x.beginPath();x.roundRect(90,y,900,150,40);x.fill();
  x.fillStyle=col[state]||"#A8ADB9";x.beginPath();x.arc(165,y+75,26,0,7);x.fill();
  x.fillStyle="#E8E9EC";x.font=`700 44px ${F}`;x.fillText(n,225,y+68);
  x.fillStyle="#B9C0CF";x.font=`400 36px ${F}`;x.fillText(word,225,y+116);y+=180}
 x.fillStyle="#A8ADB9";x.font=`400 30px ${F}`;
 x.fillText("Three separate checks, never a score. Data "+fmt(D.meta.data_date,true)+".",90,1260);
 const blob=await new Promise(r=>cv.toBlob(r,"image/png"));const name=`tracker-${slug(title).slice(0,40)}.png`;
 const text=`${title}: ${checks.map(c=>c[0]+" "+c[1]).join(" · ")} (AI Formal Proof Tracker, data ${fmt(D.meta.data_date,true)})`;
 window.__TRACKER_LAST_SHARE__={name,text,checks:checks.map(c=>c[0]+":"+c[1]),size:blob?.size||0};
 const fs=plugin("Filesystem"),sh=plugin("Share");
 if(fs&&sh){const b64=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(String(fr.result).split(",")[1]);fr.readAsDataURL(blob)});
  const w=await fs.writeFile({path:name,data:b64,directory:"CACHE"}).catch(()=>null);
  if(w)return safe(sh.share({title,text,files:[w.uri],dialogTitle:"Share"}))}
 const file=new File([blob],name,{type:"image/png"});
 if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title,text});return}catch(e){if(e.name==="AbortError")return}}
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}

function leanPeek(c){const e=explainerFor("claim",c.id);if(!e||!(e.lean_peek||[]).length)return "";
 return `<div class="card pad leanpeek" data-testid="lean-peek"><div class="exlabel">${ic("code","sm")}Lean peek · editorial notes</div>
  ${e.lean_peek.map(l=>`<div class="lpline"><pre>${esc(l.code)}</pre><p class="small">${prose(l.note)}</p></div>`).join("")}
  <p class="small exnote">The code is copied verbatim from the pinned challenge file. The notes are plain-language readings, not a check; the Lean file is the authority.</p></div>`}

/* Map tour: three coach marks on the first visit to Explore. */
const TOUR=[
 {sel:"#gcanvas",title:"Clusters are fields of maths",text:"Each cluster is one discipline. The number in its centre counts the results in it. Tap a cluster to zoom in, then tap a dot for a preview."},
 {sel:"#glegend",title:"What the dots mean",text:"A filled dot has Lean code or other formal evidence. A ring is still waiting. An outer ring marks independent checker records or a promoted claim."},
 {sel:".graphbar",title:"Filter and search",text:"Show only results with formal evidence, or only those waiting. Search for a problem, a manuscript or a challenge. 3D shows the same map in depth."}];
let tourStep=-1;
const tourOpen=()=>tourStep>=0&&!!$("#tour");
function startTour(){if(SAVED.tourSeen||view.name!=="map"||tourOpen())return;tourStep=0;drawTour()}
function drawTour(){let el=$("#tour");const s=TOUR[tourStep],t=s&&$(s.sel);if(!s||!t){endTour();return}
 if(!el){el=document.createElement("div");el.id="tour";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.dataset.testid="tour";document.body.appendChild(el)}
 const r=t.getBoundingClientRect(),pad=6,vh=innerHeight,below=r.top+r.height/2<vh/2;
 el.innerHTML=`<div class="tourspot" style="left:${r.left-pad}px;top:${r.top-pad}px;width:${r.width+pad*2}px;height:${r.height+pad*2}px"></div>
  <div class="tourbubble" style="${below?`top:${Math.min(r.bottom+16,vh-240)}px`:`bottom:${Math.max(vh-r.top+16,16)}px`}" aria-live="polite">
   <div class="small">${tourStep+1} of ${TOUR.length}</div><b>${s.title}</b><p class="small" style="margin-top:6px;color:var(--txt)">${s.text}</p>
   <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><button class="textbtn" data-tour-skip="1">Skip</button>
   <button class="filledbtn" data-tour-next="1" data-testid="tour-next" style="width:auto;padding:0 22px">${tourStep===TOUR.length-1?"Done":"Next"}</button></div></div>`;
 const b=el.querySelector("[data-tour-next]");if(b)b.focus({preventScroll:true})}
function tourNext(){tourStep++;if(tourStep>=TOUR.length)endTour();else drawTour()}
function endTour(){tourStep=-1;const el=$("#tour");if(el)el.remove();save({tourSeen:true})}

/* ---------- Settings ---------- */
const APP_VERSION=CFG.version||"";
function settingsScreen(){const t=SAVED.theme||"system";
 return `<div class="scroll" data-testid="settings"><div class="head"><div class="appbar"><button class="back" data-back="1">${ic("arrow-back")}Back</button></div>
 <h1>Settings</h1></div>
 <div class="eyebrow">THEME</div>
 <div class="card" role="radiogroup" aria-label="Theme">
  ${[["system","System default","brightness-auto"],["dark","Dark","dark-mode"],["light","Light","light-mode"]].map(([k,n,i])=>
   `<button class="opt" role="radio" aria-checked="${t===k}" data-theme-opt="${k}" data-testid="theme-${k}">${ic(i)}<span style="flex:1">${n}</span><span class="radio"></span></button>`).join("")}</div>
 <div class="eyebrow">READING LEVEL</div>
 <div class="card" role="radiogroup" aria-label="Reading level">
  ${[["simple","Simple","Plain language first: why it matters, then the statement"],["student","Student","Statement first, the courses it builds on, Lean code on the main page"]].map(([k,n,d])=>
   `<button class="opt" role="radio" aria-checked="${(SAVED.level||"simple")===k}" data-level-opt="${k}" data-testid="level-${k}">${ic(k==="simple"?"lightbulb":"school")}<span style="flex:1"><b style="font-weight:500">${n}</b><span class="small" style="display:block">${d}</span></span><span class="radio"></span></button>`).join("")}</div>
 <div class="eyebrow">THIS APP</div>
 <div class="card">
  <div class="row"><div style="flex:1"><b>Version</b><div class="small">${esc(APP_VERSION)}</div></div></div>
  <div class="row"><div style="flex:1"><b>Data</b><div class="small">Offline snapshot ${fmt(D.meta.data_date,true)} · primary pages rechecked ${fmt(D.meta.last_successful_check,true)}</div></div></div>
  <div class="row"><div style="flex:1"><b>Works offline</b><div class="small">No network, accounts or analytics. Maths is set with bundled KaTeX; icons are Material Symbols (Apache-2.0).</div></div></div>
  <button class="row" data-reset-saved="1" data-testid="reset-saved"><div style="flex:1"><b>Reset saved view</b><div class="small">Forget the last tab, filters, theme, reading level, follows and open sections, and show the intro cards again</div></div></button></div></div>`}

/* ---------- Theme ---------- */
const MQ_LIGHT=matchMedia("(prefers-color-scheme: light)");
function applyTheme(){const t=SAVED.theme||"system",eff=t==="system"?(MQ_LIGHT.matches?"light":"dark"):t;
 document.documentElement.dataset.theme=eff;const bg=eff==="light"?"#F7F8FC":"#12141B";
 const m=$('meta[name=theme-color]');if(m)m.content=bg;
 const sb=plugin("StatusBar");if(sb){safe(sb.setStyle({style:eff==="light"?"LIGHT":"DARK"}));safe(sb.setBackgroundColor({color:bg}))}
 if(window.__TRACKER_GRAPH_DRAW__&&$("#gcanvas"))window.__TRACKER_GRAPH_DRAW__()}
MQ_LIGHT.addEventListener("change",()=>{if((SAVED.theme||"system")==="system")applyTheme()});

/* ---------- Shell: routes, history, Android back ----------
   Every screen has a hash route (#/family/<id>, #/claim/<id>, …) kept in
   browser history, so a reload or a shared link opens the same screen.
   depth counts detail screens pushed since the last tab root: Back pops one
   (history.back), a tab root goes to the Map, and Back on the Map leaves
   the app on Android. A preview sheet is closed before anything else. */
const TABS=[["map","Explore","hub"],["updates","Latest","newspaper"],["claims","Results","format-list-bulleted"],["learn","Learn","school"],["labs","Labs","science"]];
const TAB_NAMES=TABS.map(([k])=>k);
const SIMPLE=new Set([...TAB_NAMES,"lab","settings","glossary"]);
function hashOf(v){const e=encodeURIComponent;
 return v.name==="stage"?`#/stage/${e(v.id)}/${e(v.stage)}`:v.id?`#/${v.name}/${e(v.id)}`:`#/${v.name}`}
function viewOfHash(h){let p;try{p=String(h||"").replace(/^#\/?/,"").split("/").map(decodeURIComponent)}catch(e){return null}
 const[name,id,stage]=p;if(!name)return null;
 if(SIMPLE.has(name))return{name};
 if(name==="primer")return id&&/^[1-5]$/.test(id)?{name,id}:{name};
 if(name==="discipline"&&DISC_BY_SLUG[id])return{name,id};
 if(name==="family"&&FAM_BY_ID[id])return{name,id};
 if((name==="claim"||name==="human")&&claim(id))return{name,id};
 if(name==="collection"&&byId(D.collections||[],id))return{name,id};
 if(name==="checker"&&actor(id))return{name,id};
 if(name==="stage"&&claim(id)&&STAGES.some(([k])=>k===stage))return{name,id,stage};
 return null}
const tabFor=v=>TAB_NAMES.includes(v.name)?v.name:v.name==="lab"||v.name==="checker"?"labs":v.name==="settings"?tab:
 ["glossary","primer","discipline"].includes(v.name)?"learn":"claims";
let depth=0;
function rememberScroll(){const sc=mainScrollEl();if(sc&&history.state)try{history.replaceState({...history.state,scroll:sc.scrollTop},"")}catch(e){}}
function navigate(v,{replace=false,dir}={}){
 const toTab=TAB_NAMES.includes(v.name);
 if(toTab&&!replace&&v.name===view.name){const sc=$("#app .scroll");if(sc)sc.scrollTo({top:0,behavior:"smooth"});return}
 rememberScroll();
 if(toTab){tab=v.name;depth=0;save({tab})}else{if(!replace)depth++;if(!TAB_NAMES.includes(view.name)&&view.name!=="settings")tab=tab||tabFor(v)}
 view=v;
 try{history[replace?"replaceState":"pushState"]({v,tab,depth},"",hashOf(v))}catch(e){}
 show(dir||(toTab?"tab":"fwd"))}
function goBack(fromSystem){
 if(tourOpen()){endTour();return}
 if(sheetOpen()){closeSheet();return}
 if(previewOpen()){closePreview();return}
 const sc=$("#gresults");if(sc&&!sc.hidden&&$("#gq")){$("#gq").value="";$("#gq").dispatchEvent(new Event("input"));return}
 if(depth>0){history.back();return}
 if(view.name!=="map"){navigate({name:"map"},{replace:true,dir:"back"});return}
 if(fromSystem){const app=plugin("App");if(app)safe(app.exitApp())}}
addEventListener("popstate",e=>{const st=e.state;
 const v=(st&&st.v)||viewOfHash(location.hash)||{name:"map"};
 const d=st&&typeof st.depth==="number"?st.depth:0;
 const dir=d<depth||(d===depth&&TAB_NAMES.includes(v.name)&&!TAB_NAMES.includes(view.name))?"back":TAB_NAMES.includes(v.name)?"tab":"fwd";
 depth=d;tab=(st&&st.tab)||tabFor(v);view=v;show(dir,st&&st.scroll)});

/* Transitions: View Transitions where the WebView has them, a CSS entry
   animation otherwise, nothing at all under reduced motion. */
const REDUCED=matchMedia("(prefers-reduced-motion: reduce)");
function show(dir,scroll){
 const paint=()=>{render(scroll==null);if(scroll!=null){const sc=mainScrollEl();if(sc)sc.scrollTop=scroll}};
 if(REDUCED.matches||!dir){paint();return}
 if(document.startViewTransition){const root=document.documentElement;root.dataset.vt=dir;
  try{const t=document.startViewTransition(paint);t.finished.finally(()=>{if(root.dataset.vt===dir)delete root.dataset.vt}).catch(()=>{})}
  catch(e){delete root.dataset.vt;paint()}return}
 paint();const a=$("#app");a.classList.remove("anim-fwd","anim-back","anim-tab");void a.offsetWidth;a.classList.add("anim-"+dir)}

/* Wide screens (brief §9): a result opened from Results or Latest keeps
   that list in a left pane and shows in the right pane, instead of
   replacing the whole screen. Routes, history and depth are unchanged —
   render() only wraps the two screens side by side. The pane is the
   Latest list when the current tab is Latest, otherwise Results (so a
   result opened from Explore, Labs or search also lands two-pane). */
const DETAIL_VIEWS=new Set(["claim","collection","family","stage","human"]);
const WIDE_PANE=matchMedia("(min-width: 1024px)");
const mainScrollEl=()=>$("#app .pane-detail .scroll")||$("#app .scroll");
let paneScroll={name:null,top:0};
const paneNameFor=()=>tab==="updates"?"updates":"claims";

function render(scrollTop=true){
 $("#nav").innerHTML=TABS.map(([k,n,i])=>`<button data-tab="${k}" class="${tab===k?"on":""}" aria-current="${tab===k?"page":"false"}"><span class="ic">${ic(i)}</span><span>${n}</span></button>`).join("");
 const v=view;
 const prevList=$("#app .pane-list .scroll");
 if(prevList)paneScroll={name:$("#app .pane-list").dataset.pane,top:prevList.scrollTop};
 let html=v.name==="map"?mapScreen():v.name==="updates"?updates():v.name==="claims"?claims():
  v.name==="labs"?labs():v.name==="lab"?lab():v.name==="learn"?learnScreen():v.name==="glossary"?glossaryScreen():
  v.name==="primer"?primerScreen():v.name==="discipline"?disciplineScreen(v.id):v.name==="checker"?checker(v.id):v.name==="settings"?settingsScreen():
  v.name==="family"?familyScreen(v.id):v.name==="collection"?collectionScreen(v.id):v.name==="claim"?claimScreen(v.id):v.name==="stage"?stageScreen(v.id,v.stage):humanScreen(v.id);
 let pane=null;
 if(WIDE_PANE.matches&&DETAIL_VIEWS.has(v.name)){pane=paneNameFor();
  html=`<div class="twopane"><div class="pane pane-list" data-pane="${pane}">${pane==="claims"?claims():updates()}</div><div class="pane pane-detail">${html}</div></div>`}
 $("#app").innerHTML=html;
 if(pane){const ls=$("#app .pane-list .scroll");if(ls&&paneScroll.name===pane)ls.scrollTop=paneScroll.top}
 if(v.name==="map")initMap();
 if(v.name==="claims"||pane==="claims")initClaims();
 if(v.name==="glossary")initGlossary();
 if(v.name==="primer")initPrimer();
 document.body.classList.toggle("immersive",v.name==="primer");
 closeSheet();linkGlossary($("#app"));
 if(tourOpen()&&v.name!=="map")endTour();
 if(v.name==="map"&&!SAVED.tourSeen)setTimeout(startTour,450);
 const hi=$("#humaninfo");if(hi)hi.onclick=()=>{humanInfo=!humanInfo;render(false)};
 if(scrollTop){const s=mainScrollEl();if(s)s.scrollTop=0}}

document.addEventListener("click",e=>{
 const t=e.target.closest("[data-tab],[data-claim-open],[data-stage],[data-human],[data-go],[data-checker],[data-collection],[data-layer],[data-family],[data-list-filter],[data-list-more],[data-back],[data-close-preview],[data-theme-opt],[data-reset-saved],[data-gloss],[data-close-sheet],[data-disc],[data-primer-next],[data-primer-done],[data-primer-card],[data-level-opt],[data-follow],[data-share],[data-tour-next],[data-tour-skip]");if(!t)return;
 if(t.dataset.tourNext){tourNext();return}
 if(t.dataset.tourSkip){endTour();return}
 if(t.dataset.follow){toggleFollow(t.dataset.follow);return}
 if(t.dataset.share){const[k,...rest]=t.dataset.share.split(":");shareCard(k,rest.join(":"));return}
 if(t.dataset.closeSheet){closeSheet();return}
 if(t.dataset.gloss){openSheet(glossSheetHTML(t.dataset.gloss,{claim:t.dataset.claim,check:t.dataset.check}),"Glossary: "+(GL_BY_ID[t.dataset.gloss]?.term||""));return}
 if(t.dataset.primerNext){primerNext();return}
 if(t.dataset.primerDone){primerDone();return}
 if(t.dataset.levelOpt){save({level:t.dataset.levelOpt});document.querySelectorAll("[data-level-opt]").forEach(x=>x.setAttribute("aria-checked",x===t));hap();return}
 if(t.dataset.closeSheetAfter)closeSheet();
 if(t.dataset.listMore){listLimit+=80;const el=$("#catlist");if(el)el.innerHTML=catalogueListHTML();return}
 if(t.dataset.listFilter){listFilter=t.dataset.listFilter;listLimit=80;save({listFilter});
  document.querySelectorAll("[data-list-filter]").forEach(x=>{const on=x===t;x.classList.toggle("on",on);x.setAttribute("aria-pressed",on)});
  const el=$("#catlist");if(el)el.innerHTML=catalogueListHTML();return}
 if(t.dataset.back){goBack(false);return}
 if(t.dataset.closePreview){closePreview();return}
 if(t.dataset.themeOpt){save({theme:t.dataset.themeOpt});applyTheme();
  document.querySelectorAll("[data-theme-opt]").forEach(x=>x.setAttribute("aria-checked",x===t));hap();return}
 if(t.dataset.resetSaved){SAVED={};try{localStorage.removeItem(STORE_KEY)}catch(_){}
  const p=plugin("Preferences");if(p)safe(p.remove({key:STORE_KEY}));
  G.filter="all";listFilter="all";applyTheme();render(false);return}
 if(t.dataset.layer){layers[t.dataset.layer]=!layers[t.dataset.layer];render(false);return}
 let v=null;
 if(t.dataset.tab){v={name:t.dataset.tab};hap()}
 else if(t.dataset.family)v={name:"family",id:t.dataset.family};
 else if(t.dataset.stage)v={name:"stage",id:t.dataset.claim,stage:t.dataset.stage};
 else if(t.dataset.human){v={name:"human",id:t.dataset.human};humanInfo=false}
 else if(t.dataset.collection)v={name:"collection",id:t.dataset.collection};
 else if(t.dataset.checker)v={name:"checker",id:t.dataset.checker};
 else if(t.dataset.claimOpen)v={name:"claim",id:t.dataset.claimOpen};
 else if(t.dataset.disc)v={name:"discipline",id:t.dataset.disc};
 else if(t.dataset.primerCard)v={name:"primer",id:t.dataset.primerCard};
 else if(t.dataset.go)v={name:t.dataset.go};
 if(v)navigate(v)});

/* Remember which disclosure sections are open. */
document.addEventListener("toggle",e=>{const d=e.target;
 if(d&&d.dataset&&d.dataset.persist)save({details:{...(SAVED.details||{}),[d.dataset.persist]:d.open}})},true);

/* Material touch feedback: a ripple from the touch point. */
document.addEventListener("pointerdown",e=>{if(REDUCED.matches)return;
 const t=e.target.closest("button,.row,a.row");if(!t||t.disabled)return;
 const host=t.closest("#nav button")?t.querySelector(".ic")||t:t;
 const r=host.getBoundingClientRect(),d=Math.max(r.width,r.height)*2.2;
 if(getComputedStyle(host).position==="static")host.style.position="relative";
 if(getComputedStyle(host).overflow==="visible")host.style.overflow="hidden";
 const sp=document.createElement("span");sp.className="ripple";
 sp.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;
 host.appendChild(sp);sp.addEventListener("animationend",()=>sp.remove())},{passive:true});

/* Keyboard: Esc closes the preview or search, "/" focuses search. */
document.addEventListener("keydown",e=>{
 const typing=/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName||"");
 if(e.key==="Escape"){if(tourOpen()){endTour();e.preventDefault()}else if(sheetOpen()){closeSheet();e.preventDefault()}else if(previewOpen()){closePreview();e.preventDefault()}else if(typing)document.activeElement.blur()}
 else if(e.key==="/"&&!typing){const q=$("#gq")||$("#lq");if(q){q.focus();e.preventDefault()}}});

/* Lazy detail bundle (manuscripts, challenge configs): refresh only the
   screens that show them, keeping the reading position. */
window.__TRACKER_DETAIL_READY__=()=>{const X=window.TRACKER_DETAIL;if(!X||DETAIL)return;
 MSS=X.manuscripts||[];CHS=X.challenges_pool_all_known||[];DETAIL=true;indexDetail();SEARCH_INDEX=null;_qCache=["",null];
 if(view.name==="family"){const sc=mainScrollEl(),top=sc?sc.scrollTop:0;render(false);const s2=mainScrollEl();if(s2)s2.scrollTop=top}
 else if(view.name==="map"&&G.query&&$("#gq"))$("#gq").dispatchEvent(new Event("input"));
 else if(view.name==="claims"&&listQuery&&$("#catlist"))$("#catlist").innerHTML=catalogueListHTML()};

/* Unobtrusive QA hooks: state and node screen positions, no data mutation
   beyond the same navigation a tap would do. */
window.__TRACKER_QA__={
 state:()=>({view:view.name,id:view.id||null,tab,depth,hash:location.hash,mode:G.mode,filter:G.filter,query:G.query,
  nodes:GNODES.length,families:FAMS.length,manuscripts:N_MSS(),disciplines:DISCIPLINES.length,detail:DETAIL,
  leanFamilies:LEAN_FAMS,waitingFamilies:WAIT_FAMS,visible:G.drawn,labels:G.labels,preview:previewOpen(),sheet:sheetOpen(),
  level:SAVED.level||"simple",tour:tourOpen()?tourStep+1:0,follow:[...(SAVED.follow||[])],followChanges:[...FOLLOW_CHANGES],glossTerms:document.querySelectorAll("#app .gterm").length,
  theme:document.documentElement.dataset.theme,
  scale:+G.scale.toFixed(4),fit:+G.fit.toFixed(4),zoom:+(G.mode==="3d"?G.z3:G.scale/G.fit).toFixed(3),
  ox:Math.round(G.ox),oy:Math.round(G.oy),ry:+G.ry.toFixed(3),rx:+G.rx.toFixed(3),z3:+G.z3.toFixed(3),sel:G.sel,cols:G_COLS,
  snapshot:SNAPSHOT_LINE,commit:CAT_COMMIT}),
 nodes:()=>GNODES.map(n=>({id:n.id,kind:n.kind,num:n.num,d:n.d,lean:n.lean,leanDoc:n.leanDoc,waiting:n.waiting,formalEvidence:n.formalEvidence,checked:n.checked,
  promoted:n.promoted||null,major:!!n.major,visible:gVisible(n),
  x:n._p?Math.round(n._p.x):null,y:n._p?Math.round(n._p.y):null,r:n._r?+n._r.toFixed(1):null})),
 hubs:()=>DISCIPLINES.map(d=>({d,count:GNODES.filter(n=>n.d===d&&gVisible(n)).length,
  x:HUBS[d]._p?Math.round(HUBS[d]._p.x):null,y:HUBS[d]._p?Math.round(HUBS[d]._p.y):null})),
 search:q=>{const r=runSearch(q);return{items:r.items.map(e=>e.id),pool:r.pool.map(c=>c.name)}},
 openFamily:id=>navigate({name:"family",id}),
 go:name=>navigate({name}),
 back:()=>goBack(true),
 share:(k,id)=>shareCard(k,id).then(()=>window.__TRACKER_LAST_SHARE__),
 /* Simulate an older data release for a followed result (test-only). */
 fakeOldSig:key=>{save({followSig:{...(SAVED.followSig||{}),[key]:"[\"old\"]"}})}};

/* ---------- Start ---------- */
(function start(){
 G.filter=["all","lean","waiting"].includes(SAVED.gfilter)?SAVED.gfilter:"all";
 listFilter=["all","lean","waiting"].includes(SAVED.listFilter)?SAVED.listFilter:"all";
 applyTheme();checkFollowChanges();
 addEventListener("resize",()=>{if(tourOpen())drawTour()});
 let wideWas=WIDE_PANE.matches;
 addEventListener("resize",()=>{if(WIDE_PANE.matches!==wideWas){wideWas=WIDE_PANE.matches;render(false)}});
 const fromHash=viewOfHash(location.hash);
 view=fromHash||(!SAVED.primerSeen?{name:"primer"}:{name:TAB_NAMES.includes(SAVED.tab)?SAVED.tab:"map"});
 tab=tabFor(view);if(view.name==="settings")tab="map";depth=0;
 try{history.replaceState({v:view,tab,depth},"",hashOf(view))}catch(e){}
 render();
 if(NATIVE){
  const app=plugin("App");if(app)safe(app.addListener("backButton",()=>goBack(true)));
  const sp=plugin("SplashScreen");if(sp)safe(sp.hide({fadeOutDuration:180}));
  const pr=plugin("Preferences");
  if(pr&&!localStorage.getItem(STORE_KEY))safe(pr.get({key:STORE_KEY}).then(r=>{if(!r||!r.value)return;
   try{SAVED=JSON.parse(r.value)||{};localStorage.setItem(STORE_KEY,r.value)}catch(e){return}
   G.filter=SAVED.gfilter||"all";listFilter=SAVED.listFilter||"all";applyTheme();
   if(!fromHash&&TAB_NAMES.includes(SAVED.tab)&&SAVED.tab!==view.name)navigate({name:SAVED.tab},{replace:true});else render(false)}))}
})();
