#!/usr/bin/env node
/* Real-input Chromium (CDP) play-test: phone 390x844 touch + desktop 1440x900.
   No npm deps; Chromium from Playwright cache or $CHROME. Graph C screenshots in playtest-graph-c/; old playtest/ evidence untouched. */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir, tmpdir } from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = join(ROOT, "playtest-graph-c");
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
  return !!ok;
}

/* Expected "recent" brain nodes, recomputed from the shipped bundle with
   the app's own rule (a recorded change inside the data's last 14 days,
   LATEST = data_date 23:59 UTC): claim nodes by their events, family nodes
   by their promoted claim's events, the collection by its recorded dates,
   plus quarantined claims' runtime nodes. Derived from the data on every
   run so a data-date advance can never stale it - a hardcoded threshold
   blocked two consecutive publishes (2026-12-29 and 2026-12-30). A mismatch
   here means the app's window logic is wrong, not the calendar. */
function expectedRecentCount() {
  const raw = readFileSync(join(ROOT, "www", "data.js"), "utf8");
  const D = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  const LATEST = new Date(D.meta.data_date + "T23:59:00Z").getTime();
  const RECENT_MS = 14 * 864e5;
  const ev = {};
  for (const e of D.events) (ev[e.claim_id] ??= []).push(new Date(e.event_at).getTime());
  const isRecent = (dates) => dates.some((t) => LATEST - t <= RECENT_MS && t <= LATEST);
  let count = 0;
  for (const n of D.catalogue.graph.nodes) {
    if (n.kind === "discipline_hub") continue;
    let dates = [];
    if (n.kind === "promoted_claim") dates = dates.concat(ev[n.id] || []);
    const promoted = (n.promoted_claim_ids || [])[0];
    if (promoted) dates = dates.concat(ev[promoted] || []);
    if (n.kind === "collection") {
      const col = (D.collections || []).find((c) => c.id === n.id) || {};
      dates = [col.statements_announced_at, col.proofs_released_at, col.human_proof_flag?.statement_date]
        .filter(Boolean).map((t) => new Date(t).getTime());
    }
    if (isRecent(dates)) count++;
  }
  for (const c of D.claims) if (c.quarantine_badge && isRecent(ev[c.id] || [])) count++;
  return count;
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = join(homedir(), ".cache/ms-playwright");
  if (existsSync(cache)) {
    for (const d of readdirSync(cache).filter((x) => x.startsWith("chromium-")).sort().reverse()) {
      for (const rel of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
        const p = join(cache, d, rel);
        if (existsSync(p)) return p;
      }
    }
  }
  throw new Error("No Chromium found; set CHROME=/path/to/chrome");
}
const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); });
  s.on("error", rej);
});

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener("message", (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.errors.push("exception: " + (msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text));
      } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) {
        this.errors.push(`console.${msg.params.type}: ` + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
      } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
        this.errors.push("log: " + msg.params.entry.text);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", {
      expression, returnByValue: true, awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async waitFor(expression, label, timeout = 8000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await this.eval(`!!(${expression})`).catch(() => false)) return true;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for ${label}`);
  }
  async navigate(url) {
    await this.send("Page.navigate", { url });
    await this.waitFor(`document.readyState === "complete"`, "load");
    await this.waitFor(`window.__TRACKER_QA__ && (document.querySelector("#gcanvas") || document.querySelector("[data-testid=primer]"))`, "graph C or first-launch primer");
    await sleep(150);
  }
  /* --- real input --- */
  mouse(type, x, y, extra = {}) {
    return this.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra });
  }
  async click(x, y, clickCount = 1) {
    await this.mouse("mouseMoved", x, y, { buttons: 0 });
    await this.mouse("mousePressed", x, y, { clickCount });
    await this.mouse("mouseReleased", x, y, { clickCount });
    await sleep(120);
  }
  async drag(x, y, dx, dy, steps = 10) {
    await this.mouse("mouseMoved", x, y, { buttons: 0 });
    await this.mouse("mousePressed", x, y);
    for (let i = 1; i <= steps; i++) { await this.mouse("mouseMoved", x + (dx * i) / steps, y + (dy * i) / steps); await sleep(16); }
    await this.mouse("mouseReleased", x + dx, y + dy);
    await sleep(150);
  }
  async wheel(x, y, deltaY) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY });
    await sleep(150);
  }
  async key(key, code = key, vk = 0) {
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await sleep(80);
  }
  async tap(x, y) {
    await this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await sleep(60);
    await this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(250);
  }
  async touchDrag(x, y, dx, dy, steps = 10) {
    await this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    for (let i = 1; i <= steps; i++) {
      await this.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps, id: 1 }] });
      await sleep(20);
    }
    await this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(200);
  }
  async pinch(cx, cy, from, to, steps = 10) {
    const pts = (d) => [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }];
    await this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(from) });
    for (let i = 1; i <= steps; i++) {
      await this.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(from + ((to - from) * i) / steps) });
      await sleep(20);
    }
    await this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(200);
  }
  async shot(name) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    const p = join(SHOTS, name);
    writeFileSync(p, Buffer.from(data, "base64"));
    console.log(`      screenshot ${p}`);
    return p;
  }
  async setViewport(width, height, mobile) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile,
      screenWidth: width, screenHeight: height,
    });
    await this.send("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 5 });
    await sleep(200);
  }
}

/* Page-side helpers, injected as expressions (measurement only; all
 * interaction goes through CDP input above). */
const rectOf = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)});
  if (!e) return null; const r = e.getBoundingClientRect();
  return {x:r.x, y:r.y, w:r.width, h:r.height, cx:r.x+r.width/2, cy:r.y+r.height/2, right:r.right, bottom:r.bottom}; })()`;
const scrollTo = (sel) => `document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({behavior:"instant", block:"center"})`;

/* Graph C formal QA. Bug scenarios recorded here (input / expected / observed):
 * B1 Graph filter "Lean listed" showed 255 nodes / expected: 253 families have a
 *    Lean doc, Alpöge+ETP have formal_evidence with lean_doc:null / observed: the
 *    chip implied 255 Lean docs. Fixed: "Lean/formal" + snapshot note spells it out.
 * B2 Claims list filter tap / expected: list updates in place / observed: full
 *    render() jumped the scroll to the top. Fixed: in-place list update.
 * B3 Phone default map / expected: all 17 hub labels / observed: 15 (Alg./Diff.
 *    geometry yielded to neighbours) and search placeholder clipped to "Searc".
 *    Fixed: shorter hub names, 8.5px phone hub labels, tighter phone chips.
 *    (v3: hubs are gone — the brain has 17 tappable field chips instead, and
 *    discipline counts come from the QA hubs() hook, anchors included.)
 * B4 Zoomed labels / expected: no text across major circles or under zoom buttons
 *    / observed: 013 label across 384 node, 358 under buttons. Fixed: circles
 *    reserved in collision, labels kept above the control row.
 * B5 ETP page "1 challenges" -> plural().
 * B6 (v1.1.1, real device) 3D spin felt opposite to the user's finger / probe on
 *    v1.1.0: drag right +120 moved the front node LEFT 239px (ry+=dx); drag
 *    down +110 moved it DOWN 124px (rx+=dy, already following). Fix: ry-=dx
 *    only. Asserted below from tracked front-node positions, both axes.
 *    (v3: the map is 2D only — 3D and its spin are removed. The brain checks
 *    below assert drift, neighbourhood selection and the recent-change pulse
 *    population instead.)
 *    (v3.1: the brain is 3D again — the v3 web laid out and rendered in 3D
 *    with v1's perspective construction and B6's corrected spin signs
 *    (ry -= dx, rx += dy). A one-pointer drag now orbits instead of
 *    panning, so the drag check below asserts ry/rx change, and the reload
 *    check asserts mode "3d". Two-pointer drag still pans.)
 * B7 (v1.1.1, real device) title clipped at the top edge / expected: title
 *    fully below the status-bar inset / fix: CSS env(safe-area-inset-top)
 *    padding in the web app + native status-bar padding in the APK shell.
 *    Asserted with a simulated 34px inset (CDP safe-area override).
 * B8 (v1.1.1, real device) Catalogue sheet ~1/3 of the screen, wall of
 *    text, graph cramped / fix: short visible note + collapsed <details>,
 *    smaller hubs and capped major nodes, hub labels yield to major circles
 *    and far-side 3D hub labels are skipped.
 *    (v3: the sheet, the header block and the tour are deleted outright; the
 *    brain takes the whole Explore screen and the catalogue audit text lives
 *    in Labs > Details.) */
async function main(){
 const [httpPort,cdpPort]=[await freePort(),await freePort()];
 const server=spawn("python3",["-m","http.server",String(httpPort),"--bind","127.0.0.1","--directory",join(ROOT,"www")],{stdio:"ignore"});
 const chrome=spawn(findChrome(),["--headless=new","--no-sandbox","--disable-gpu","--hide-scrollbars",`--remote-debugging-port=${cdpPort}`,`--user-data-dir=${join(tmpdir(),"proof-graphc-"+process.pid)}`,"--window-size=1440,900","about:blank"],{stdio:"ignore"});
 try{
  let targets; for(let i=0;i<100;i++){targets=await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then(r=>r.json()).catch(()=>null); if(targets?.some(t=>t.type==="page"))break; await sleep(150)}
  const ws=new WebSocket(targets.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener("open",res);ws.addEventListener("error",rej)});
  const cdp=new CDP(ws); for(const d of ["Page","Runtime","Log","Emulation"]) await cdp.send(d+".enable").catch(()=>{});
  const url=`http://127.0.0.1:${httpPort}/index.html`;
  const text=()=>cdp.eval(`document.body.innerText`);
  const state=()=>cdp.eval(`window.__TRACKER_QA__.state()`);
  const tapSel=async(sel,mobile)=>{await cdp.eval(scrollTo(sel));await sleep(130);const r=await cdp.eval(rectOf(sel));if(!r)throw new Error("missing "+sel);
    mobile?await cdp.tap(r.cx,r.cy):await cdp.click(r.cx,r.cy);await sleep(220)};
  const typeIn=async(sel,s,mobile)=>{await tapSel(sel,mobile);await cdp.send("Input.insertText",{text:s});await sleep(350)};
  const clearIn=async(sel,mobile)=>{await tapSel(sel,mobile);
    await cdp.send("Input.dispatchKeyEvent",{type:"keyDown",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65});
    await cdp.send("Input.dispatchKeyEvent",{type:"keyUp",key:"a",code:"KeyA",modifiers:2,windowsVirtualKeyCode:65});
    await cdp.key("Backspace","Backspace",8);await sleep(300)};
  const canvasHash=()=>cdp.eval(`(()=>{const c=document.querySelector("#gcanvas"),x=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let h=0,n=0;for(let i=0;i<x.length;i+=997){h=(h*31+x[i]+x[i+1]*3+x[i+2]*7)>>>0;if(x[i+3])n++}return h+":"+n})()`);
  const noBad=async(label,where)=>{const t=await text();
    check(`${label} ${where}: no Nexus/Formal Papers/pending candidates/undefined`,!(/Nexus|Formal Papers|pending candidate|undefined|\[object/i.test(t)||/\bNaN\b/.test(t)))};

  async function run(label,W,H,mobile){
   await cdp.setViewport(W,H,mobile);
   await cdp.navigate(url); await cdp.eval(`localStorage.clear()`);
   const t0=Date.now(); await cdp.navigate(url);
   // v2: first launch shows the read-only primer once, never over a deep link
   { const p=await cdp.eval(`(()=>{const el=document.querySelector("[data-testid=primer]");return el?{cards:el.querySelectorAll(".pcard").length,inputs:el.querySelectorAll("input,select,textarea,[role=radio]").length,nav:getComputedStyle(document.querySelector("#nav")).display}:null})()`);
     check(label+" first launch: primer, 5 read-only cards, no questions, nav hidden",p&&p.cards===5&&p.inputs===0&&p.nav==="none",JSON.stringify(p));
     await cdp.shot(label+"-00-primer.png");
     for(let i=0;i<5;i++){await tapSel('[data-primer-next]',mobile);await sleep(420)}
     await cdp.waitFor(`document.querySelector("#gcanvas")`,"map after primer");
     check(label+" primer Done lands on Explore map",(await state()).view==="map");
     await cdp.shot(label+"-00b-brain.png");
     check(label+" v3 Explore chrome: no tour, no header block, floating search + field chips",
       !(await cdp.eval(`!!document.querySelector("#tour,.maphead,[data-testid=start-here],[data-testid=snapshot-details]")`))&&
       await cdp.eval(`!!document.querySelector(".braintop .searchpill")&&document.querySelectorAll("[data-gdisc]").length===17`)); }
   await cdp.waitFor(`window.__TRACKER_QA__ && window.__TRACKER_QA__.state().detail`,"core + detail data"); await sleep(250);
   const loadMs=Date.now()-t0;
   // Fast start: index.html paints a skeleton and loads data only from boot.js after the first frame
   const shell=await cdp.eval(`fetch("index.html").then(r=>r.text()).then(h=>({skeleton:/class="skel/.test(h),syncData:/<script[^>]+src="data(-detail)?\\.js"/.test(h),boot:/js\\/boot\\.js/.test(h)}))`);
   check(label+" fast start: skeleton shell, no blocking data script",shell.skeleton&&!shell.syncData&&shell.boot,JSON.stringify(shell));
   let s=await state(), t=await text();
   check(label+" load counts 384/380/752/17, 253/127 (382 catalogue + quarantined Fermat node + BSD node)",s.nodes===384&&s.families===380&&s.manuscripts===752&&s.disciplines===17&&s.leanFamilies===253&&s.waitingFamilies===127&&s.visible===384,JSON.stringify(s)+` load=${loadMs}ms`);
   const hubs=await cdp.eval(`window.__TRACKER_QA__.hubs()`);
   check(label+" brain: 17 discipline anchors, counts sum to 384, majors labelled at default",
     hubs.length===17&&hubs.reduce((a,h)=>a+h.count,0)===384&&hubs.every(h=>h.x!=null)&&s.labels>=4,
     hubs.map(h=>h.count).join(",")+" labels="+s.labels);
   const align=await cdp.eval(`[...document.querySelectorAll("#nav button")].map(d=>{const a=d.querySelector(".ic").getBoundingClientRect(),b=d.lastElementChild.getBoundingClientRect(),c=d.getBoundingClientRect();return{tab:d.innerText,pill:(a.left+a.right)/2,label:(b.left+b.right)/2,cell:(c.left+c.right)/2}})`);
   check(label+" nav: 5 tabs Explore/Latest/Results/Learn/Labs",align.map(a=>a.tab.trim()).join(",")==="Explore,Latest,Results,Learn,Labs",align.map(a=>a.tab.trim()).join(","));
   check(label+" nav centres aligned",align.length===5&&align.every(x=>Math.abs(x.pill-x.cell)<1&&Math.abs(x.label-x.cell)<1.5),JSON.stringify(align.map(x=>[+(x.pill-x.cell).toFixed(2),+(x.label-x.cell).toFixed(2)])));
   check(label+" Explore carries no audit chrome: no range input, no tagline, no About/Start-here",
     await cdp.eval(`!document.querySelector("input[type=range],#timeline")`)&&
     !/how far each has been checked|About this map/.test(t));
   check(label+" brain filter chips: All / Formal / Waiting",
     await cdp.eval(`[["all","All"],["lean","Formal"],["waiting","Waiting"]].every(([k,n])=>document.querySelector('[data-testid=filter-'+k+']').innerText.trim()===n)`));
   const sheet=await cdp.eval(`(()=>{const cv=document.querySelector("#gcanvas").getBoundingClientRect();return{canvasH:Math.round(cv.height)}})()`);
   check(label+" brain takes the whole Explore screen",(!mobile||sheet.canvasH>=600),JSON.stringify(sheet));
   const nonfam=await cdp.eval(`window.__TRACKER_QA__.nodes().filter(n=>n.kind!=="family")`);
   check(label+" Alpöge/ETP leanDoc null + formal evidence; Fermat node quarantined beside the catalogue; BSD node flags",
     nonfam.length===4&&nonfam.filter(n=>n.id!=="openai-fermat-2026"&&n.id!=="openai-bsd-2026").every(n=>n.leanDoc===null&&n.formalEvidence&&!n.waiting)&&
     nonfam.some(n=>n.id==="openai-fermat-2026"&&n.kind==="claim"&&n.formalEvidence==="quarantined_deduction"&&n.waiting&&n.leanDoc===null&&n.major)&&
     (nonfam.find(n=>n.id==="openai-bsd-2026")||{}).leanDoc===true,JSON.stringify(nonfam));
   const drawMs=await cdp.eval(`(()=>{const a=performance.now();for(let i=0;i<30;i++)window.__TRACKER_GRAPH_DRAW__();return +((performance.now()-a)/30).toFixed(2)})()`);
   console.log(`      ${label} Chromium-only perf: navigate+settle ${loadMs}ms, mean canvas draw ${drawMs}ms (headless, --disable-gpu)`);
   await cdp.shot(label+"-01-map.png");
   // orbit by drag, then pinch (phone) / wheel (desktop)
   let cr=await cdp.eval(rectOf("#gcanvas")); const cx=cr.cx, cy=cr.cy;
   mobile?await cdp.touchDrag(cx,cy,-60,30):await cdp.drag(cx,cy,-80,30);
   let s2=await state(); check(label+" drag orbits the brain (ry/rx change)",s2.ry!==s.ry||s2.rx!==s.rx,`${s.ry},${s.rx} -> ${s2.ry},${s2.rx}`);
   if(mobile) await cdp.pinch(cx,cy,80,210); else {await cdp.wheel(cx,cy,-600);await cdp.wheel(cx,cy,-600);await cdp.wheel(cx,cy,-600)}
   s2=await state(); check(label+(mobile?" pinch zoom in":" wheel zoom in"),s2.zoom>1.25,"zoom="+s2.zoom+" labels="+s2.labels);
   await cdp.shot(label+"-02-zoom.png");
   await tapSel("#zreset",mobile);
   // exact filters
   for(const [f,n] of [["lean",256],["waiting",128],["all",384]]){
     await tapSel(`[data-testid=filter-${f}]`,mobile); s=await state();
     const sum=(await cdp.eval(`window.__TRACKER_QA__.hubs()`)).reduce((a,h)=>a+h.count,0);
     check(`${label} filter ${f} exact ${n}`,s.visible===n&&sum===n,`visible=${s.visible} hubsum=${sum}`);}
   // search Schanuel, then an unmapped pool challenge
   await typeIn("#gq","Schanuel",mobile); t=await text();
   check(label+" search Schanuel -> family 382 + promoted claim",/382/.test(t)&&/Schanuel/.test(t)&&
     (await cdp.eval(`window.__TRACKER_QA__.search("Schanuel").items`)).includes("openai-family-382"));
   check(label+" search BSD -> promoted BSD claim found",
     (await cdp.eval(`window.__TRACKER_QA__.search("BSD").items`)).includes("openai-bsd-2026"));
   check(label+" audit fixes: FLT/386/elliptic/zeta searches reach their claims, ETP pool is clean",
     (await cdp.eval(`window.__TRACKER_QA__.search("FLT").items`)).includes("openai-fermat-2026")&&
     (await cdp.eval(`window.__TRACKER_QA__.search("386").items`)).includes("openai-bsd-2026")&&
     (await cdp.eval(`window.__TRACKER_QA__.search("elliptic").items`)).includes("openai-bsd-2026")&&
     (await cdp.eval(`window.__TRACKER_QA__.search("zeta").items`)).includes("openai-extended-riemann-2026")&&
     !(await cdp.eval(`window.__TRACKER_QA__.search("ETP").pool`)).includes("SolenoidalSheetPrograms"));
   await cdp.shot(label+"-03-search.png");
   await clearIn("#gq",mobile);
   await typeIn("#gq","AffineBernstein",mobile); t=await text();
   check(label+" unmapped pool search guesses no family",/unmapped Comparator pool: AffineBernstein/.test(t)&&/no family is guessed/.test(t),
     JSON.stringify(await cdp.eval(`window.__TRACKER_QA__.search("AffineBernstein")`)));
   await clearIn("#gq",mobile);
   check(label+" search cleared, results hidden",await cdp.eval(`document.querySelector("#gresults").hidden&&document.querySelector("#gq").value===""`));
   // discipline chip filters the brain; tapping it again clears
   await tapSel('[data-testid=disc-chip-number-theory]',mobile); s=await state();
   check(label+" field chip filters brain to Number theory (38)",s.disc==="Number theory"&&s.visible===38,`disc=${s.disc} visible=${s.visible}`);
   await cdp.shot(label+"-04-field-filter.png");
   await tapSel('[data-testid=disc-chip-number-theory]',mobile); s=await state();
   check(label+" field chip again clears the filter",s.disc===null&&s.visible===384,`visible=${s.visible}`);
   cr=await cdp.eval(rectOf("#gcanvas"));
   let n383=(await cdp.eval(`window.__TRACKER_QA__.nodes()`)).find(n=>n.num==="383");
   cr=await cdp.eval(rectOf("#gcanvas"));
   if(n383.y>cr.h-40||n383.y<40||n383.x<40||n383.x>cr.w-60){ // reset to the home view first, as a person would (v3.1: a drag orbits, it cannot pan a node into view)
     await tapSel("#zreset",mobile); await sleep(200);
     n383=(await cdp.eval(`window.__TRACKER_QA__.nodes()`)).find(n=>n.num==="383")}
   console.log(`      ${label} node383 at canvas ${n383.x},${n383.y} of ${Math.round(cr.w)}x${Math.round(cr.h)}`);
   mobile?await cdp.tap(cr.x+n383.x,cr.y+n383.y):await cdp.click(cr.x+n383.x,cr.y+n383.y); await sleep(400);
   s=await state();
   const pvT=await cdp.eval(`(document.querySelector("#gpreview")||{}).innerText||""`);
   check(label+" node tap opens preview sheet for 383, stays on map",s.view==="map"&&s.preview===true&&/Diophantine/.test(pvT),pvT.slice(0,80));
   await cdp.shot(label+"-04b-preview383.png");
   await tapSel('[data-testid=preview-open]',mobile); await sleep(300);
   s=await state();
   check(label+" family page: discipline chip, three separate check rows, no summary sentence, explainer fallback",
     await cdp.eval(`!!document.querySelector("[data-testid=family-disc-chip]")&&document.querySelectorAll("[data-testid=where-it-stands] .stchip").length===3&&!document.querySelector("[data-testid=stands-summary],.standsum")&&!!document.querySelector("[data-testid=explainer-fallback]")`));
   check(label+" family Details collapsed by default",await cdp.eval(`document.querySelector("[data-testid=details-family-details]").open===false`));
   await cdp.eval(`document.querySelector("[data-testid=details-family-details]").open=true`); await sleep(150); t=await text();
   check(label+" preview Open goes to deep family 383 (depth 1, hash)",s.view==="family"&&s.id==="openai-family-383"&&s.depth===1&&s.hash.includes("family/openai-family-383"),JSON.stringify(s));
   check(label+" 383 caveats: Zilber–Pink 7h interruption, no family verdict, lab wording",
     /Zilber/.test(t)&&/7h|7 hours|interrupted/.test(t)&&/no family verdict/i.test(t)&&/LAB'S WORDING, NOT A TRACKER VERDICT/.test(t)&&/Peer review/.test(t));
   check(label+" 383 KaTeX rendered, no raw $ in summary",await cdp.eval(`document.querySelectorAll(".katex").length>3`)&&!/\\varepsilon|\$abc\$/.test(t),
     "katex="+await cdp.eval(`document.querySelectorAll(".katex").length`));
   await noBad(label,"family383");
   await cdp.shot(label+"-05-family383.png");
   await cdp.eval(scrollTo('[data-testid=family-progress]')); await sleep(200);
   await cdp.shot(label+"-06-family383-progress.png");
   // promoted claim cross-link and back
   await cdp.eval(`document.querySelector("[data-testid=details-family-details]").open=false`); await sleep(100);
   await tapSel('[data-testid=promoted-inside]',mobile); s=await state();
   check(label+" claim page: headline, 3 chips, generated summary, explainer labelled (reviewed, no draft tag), glossary terms underlined",
     await cdp.eval(`!!document.querySelector(".headline")&&document.querySelectorAll("[data-testid=where-it-stands] .stchip").length===3&&/Explainer/.test(document.querySelector("[data-testid=explainer]").innerText)&&!/Explainer · draft/.test(document.querySelector("[data-testid=explainer]").innerText)`)&&s.glossTerms>=2,"glossTerms="+s.glossTerms);
   check(label+" claim stands: icon + name + status word only (Passed/Partial/Not found)",
     await cdp.eval(`[...document.querySelectorAll("[data-testid=where-it-stands] .stword")].map(e=>e.innerText.trim()).join(",")`)===
       await cdp.eval(`[...document.querySelectorAll("[data-testid=where-it-stands] .stword")].map(e=>e.innerText.trim()).filter(w=>["Passed","Partial","Not found","Failed","Disputed"].includes(w)||w.startsWith("Passed")).join(",")`));
   // glossary sheet: a check chip opens it, Back closes it and stays on the page
   await tapSel('[data-testid=stchip-peer_review]',mobile); await sleep(200); s=await state();
   check(label+" check chip opens glossary sheet (Peer review)",s.sheet&&/Peer review/.test(await cdp.eval(`document.querySelector("[data-testid=sheet-term]").innerText`)));
   await cdp.shot(label+"-07a-gloss-sheet.png");
   await cdp.eval(`window.__TRACKER_QA__.back()`); await sleep(200); s=await state();
   check(label+" Back closes the sheet first, stays on claim",!s.sheet&&s.view==="claim",JSON.stringify({sheet:s.sheet,v:s.view}));
   await tapSel('#app .gterm',mobile); await sleep(200);
   check(label+" underlined term opens its glossary sheet",(await state()).sheet);
   await tapSel('[data-close-sheet="1"].iconbtn',mobile); await sleep(150);
   check(label+" sheet close button",!(await state()).sheet);
   await cdp.eval(`document.querySelector("[data-testid=details-claim-details]").open=true`); await sleep(150);
   t=await text(); s=await state();
   check(label+" promoted abc claim inside 383, stage bars",s.view==="claim"&&/inside that family|Catalogue family 383/.test(t)&&/Waiting on/.test(t));
   await cdp.shot(label+"-07-claim-abc.png");
   await cdp.eval(`document.querySelector("[data-testid=details-claim-details]").open=false`); await sleep(100);
   // Follow + share (all three checks, always)
   await tapSel('[data-testid=follow]',mobile);
   check(label+" follow star toggles on",(await state()).follow.includes("claim:openai-abc-2026")&&await cdp.eval(`document.querySelector("[data-testid=follow]").getAttribute("aria-pressed")==="true"`));
   const sh=await cdp.eval(`window.__TRACKER_QA__.share("claim","openai-abc-2026")`);
   check(label+" share card: PNG with all three checks",sh&&sh.size>10000&&sh.checks.length===3&&sh.checks.join()==="Formal:Passed,Statement:Partial,Peer review:Not found",JSON.stringify(sh&&{c:sh.checks,size:sh.size}));
   await tapSel('[data-testid=claim-family-link]',mobile); s=await state();
   check(label+" claim -> family 383 cross-link back",s.view==="family"&&s.id==="openai-family-383");
   check(label+" claim -> family pushes history (depth 3)",s.depth===3,"depth="+s.depth);
   const zBefore=(await state()).zoom; const sBefore=await state();
   await tapSel(".back",mobile); s=await state();
   check(label+" back pops to promoted claim",s.view==="claim"&&s.depth===2,JSON.stringify({v:s.view,d:s.depth}));
   await tapSel(".back",mobile); s=await state();
   check(label+" back pops to family 383",s.view==="family"&&s.id==="openai-family-383",JSON.stringify({v:s.view,id:s.id}));
   await tapSel(".back",mobile); await sleep(250); s=await state();
   check(label+" back returns to map, zoom kept",s.view==="map"&&s.depth===0&&Math.abs(s.scale-sBefore.scale)/sBefore.scale<.01,`zoom ${zBefore} -> ${s.zoom}; scale ${sBefore.scale}->${s.scale} fit ${sBefore.fit}->${s.fit}`);
   // Details expander open state persists across navigation (Labs catalogue details)
   await tapSel('[data-tab="labs"]',mobile);
   await cdp.eval(`document.querySelector("[data-testid=details-labs-details]").open=true`); await sleep(150);
   await tapSel('[data-tab="map"]',mobile); await tapSel('[data-tab="labs"]',mobile); await sleep(200);
   check(label+" Details expander state remembered",await cdp.eval(`document.querySelector("[data-testid=details-labs-details]").open`));
   await tapSel('[data-tab="map"]',mobile); await sleep(150);
   // Brain behaviour: slow drift, real edges, recent pulses, selection
   { const brain=await cdp.eval(`window.__TRACKER_QA__.brain()`);
     check(label+" brain structure: 401 bodies, 398 real edges (incl. the dashed quarantine edge), 17 anchors, recent nodes = the 14-day window recomputed from the shipped data",
       brain.ball===401&&brain.edges===398&&brain.anchors===17&&brain.recent===expectedRecentCount(),JSON.stringify(brain)+" expectedRecent="+expectedRecentCount());
     const pos=()=>cdp.eval(`window.__TRACKER_QA__.nodes().filter(n=>n.x!=null).map(n=>n.x+","+n.y).join("|")`);
     const p1=await pos(); await sleep(1600); const p2=await pos();
     check(label+" brain drifts slowly while visible (not frozen)",p1!==p2);
     let n383b=(await cdp.eval(`window.__TRACKER_QA__.nodes()`)).find(n=>n.num==="383");
     cr=await cdp.eval(rectOf("#gcanvas"));
     mobile?await cdp.tap(cr.x+n383b.x,cr.y+n383b.y):await cdp.click(cr.x+n383b.x,cr.y+n383b.y); await sleep(400);
     s=await state();
     check(label+" node tap selects 383 and opens its preview (neighbourhood lit)",s.sel==="openai-family-383"&&s.preview===true,JSON.stringify({sel:s.sel,preview:s.preview}));
     await cdp.eval(`window.__TRACKER_QA__.back()`); await sleep(250); }
   // Updates
   // Student reading level: statement first, courses, Lean peek, View Lean code
   await cdp.eval(`(()=>{const s=JSON.parse(localStorage.getItem("tracker.v2"));s.level="student";localStorage.setItem("tracker.v2",JSON.stringify(s))})()`);
   await cdp.eval(`location.hash="#/claim/openai-abc-2026"`); await sleep(200);
   await cdp.send("Page.reload"); await cdp.waitFor(`window.__TRACKER_QA__ && window.__TRACKER_QA__.state().view==="claim"`,"reload claim"); await sleep(400);
   check(label+" Student level: statement before Why it matters, Lean peek, View Lean code, courses",await cdp.eval(`(()=>{const st=document.querySelector("[data-testid=claim-statement]"),ex=document.querySelector("[data-testid=explainer]");
     return !!(st&&ex&&(st.compareDocumentPosition(ex)&Node.DOCUMENT_POSITION_FOLLOWING)&&document.querySelector("[data-testid=lean-peek]")&&document.querySelector("[data-testid=view-lean]")&&document.querySelector("[data-testid=prereq-chips]"))})()`));
   await cdp.shot(label+"-07b-student.png");
   await cdp.eval(`(()=>{const s=JSON.parse(localStorage.getItem("tracker.v2"));delete s.level;localStorage.setItem("tracker.v2",JSON.stringify(s))})()`);
   await cdp.send("Page.reload"); await cdp.waitFor(`window.__TRACKER_QA__ && window.__TRACKER_QA__.state().view==="claim"`,"reload claim"); await sleep(400);
   check(label+" Simple level: no Lean peek",!(await cdp.eval(`!!document.querySelector("[data-testid=lean-peek]")`)));
   await cdp.eval(`window.__TRACKER_QA__.fakeOldSig("claim:openai-abc-2026")`);
   await cdp.send("Page.reload"); await cdp.waitFor(`window.__TRACKER_QA__ && document.querySelector("#app")`,"reload for follow change"); await sleep(400);
   check(label+" followed result changed since last visit is noticed on start",(await state()).followChanges.includes("claim:openai-abc-2026"));
   await tapSel('[data-tab="updates"]',mobile); t=await text();
   check(label+" Latest: followed first + changed-since-last-visit card",/FOLLOWING/.test(t)&&/Changed since your last visit/.test(t)&&
     await cdp.eval(`document.querySelector("[data-testid=latest-card]").getAttribute("data-claim-open")==="openai-abc-2026"`));
   check(label+" Latest: dated plain cards, newest first, no slider",await cdp.eval(`document.querySelectorAll("[data-testid=latest-card]").length===11`)&&/DEC/i.test(t)&&await cdp.eval(`!document.querySelector("input[type=range]")`));
   check(label+" Latest Option B: Fermat card badged quarantined + dashed, Beal card carries the written-proof note",
     await cdp.eval(`(()=>{const f=document.querySelector("[data-testid=latest-card][data-claim-open=openai-fermat-2026]"),b=document.querySelector("[data-testid=latest-card][data-claim-open=openai-beal-2026]");
      return !!f&&!!b&&f.closest(".card").classList.contains("qcard")&&/Quarantined — deduced from a claim/.test(f.textContent)&&/Not an independent proof/.test(f.textContent)&&/unreviewed/.test(b.textContent)&&/different proof/.test(b.textContent)})()`));
   check(label+" Latest: one card per problem, abc card is the Dec 15 update",
     await cdp.eval(`(()=>{const cs=[...document.querySelectorAll("[data-testid=latest-card]")];
      const keys=cs.map(c=>c.getAttribute("data-claim-open")||("collection:"+c.getAttribute("data-collection")));
      const abc=cs.find(c=>c.getAttribute("data-claim-open")==="openai-abc-2026");
      return new Set(keys).size===keys.length&&!!abc&&/Dec 15/.test(abc.textContent)})()`));
   check(label+" Latest: secondary reporting marked as such",/secondary reporting/.test(t));
   check(label+" Latest cards: three separate tracker bars each, no percentages",
     await cdp.eval(`(()=>{const cs=[...document.querySelectorAll("[data-testid=latest-card]")];if(!cs.length)return false;
      return cs.every(c=>{const b=c.querySelector("[data-testid=tracker-bars]");return b&&b.querySelectorAll(".tbar").length===3&&!/\\d+%/.test(b.textContent)})})()`));
   await noBad(label,"updates"); await cdp.shot(label+"-10-updates.png");
   // catalogue stats moved to Labs, inside Details
   await tapSel('[data-tab="labs"]',mobile);
   await cdp.eval(`document.querySelector("[data-testid=details-labs-details]").open=true`); await sleep(150); t=await text();
   check(label+" Labs Details: Sutherland 5/380, history headings, never scrubbed",/Sutherland: 5 of 380/.test(t)&&/HISTORY HEADINGS/.test(t)&&/never scrubbed/.test(t));
   check(label+" snapshot honesty lives in the audit details: not scrubbed, unknown, never a pass",
     /not timeline-scrubbed/.test(t)&&/formalized-manuscript count unknown/.test(t)&&/never an independent pass/.test(t));
   // family 385 from the Sutherland chip
   await tapSel('[data-family="openai-family-385"]',mobile);
   await cdp.eval(`document.querySelector("[data-testid=details-family-details]").open=true`); await sleep(150); t=await text(); s=await state();
   check(label+" family 385: Beal/Fermat claims stand beside it, family itself has no verdict",s.id==="openai-family-385"&&/Beal and Fermat stand beside this family/.test(t)&&/still has no verdict/.test(t)&&await cdp.eval(`!!document.querySelector("[data-testid=family385-beal]")&&!!document.querySelector("[data-testid=family385-fermat]")`));
   await cdp.eval(`location.hash="#/family/openai-family-002"`); await sleep(250); s=await state(); t=await text();
   check(label+" family 002: not-the-BSD-claim card links to the promoted BSD claim",s.id==="openai-family-002"&&/Not the December 2026 BSD claim/.test(t)&&await cdp.eval(`!!document.querySelector("[data-testid=family002-bsd]")`));
   await cdp.eval(`location.hash="#/checker/openai"`); await sleep(250); t=await text();
   check(label+" audit fix: OpenAI page is the lab, not an independent checker",!/independent checker, not the lab/.test(t)&&/RECORDED RELEASES ON PROMOTED CLAIMS/.test(t)&&/the lab/.test(t));
   await cdp.eval(`location.hash="#/stage/openai-bsd-2026/formal_check"`); await sleep(250); t=await text();
   check(label+" BSD formal stage: Eto corroboration recorded, grade still Passed",/Tokuhiro Eto/.test(t)&&/14,694/.test(t)&&/no grade moves/.test(t));
   await cdp.eval(`location.hash="#/family/openai-family-385"`); await sleep(250); t=await text();
   check(label+" audit fix: family 385 page has no internal note",!/Aaron/.test(t)&&!/Option B/.test(t)&&/tracked as their own claims beside this family/.test(t));
   await cdp.eval(`location.hash="#/claim/openai-beal-2026"`); await sleep(250);
   check(label+" audit fix: Beal page shows no zeta plot",!(await cdp.eval(`[...document.images].some(i=>i.src.includes("zeta-3d"))`)));
   await cdp.eval(`__TRACKER_QA__.go("updates")`); await sleep(400); t=await text();
   check(label+" audit fix: Latest shows the year on the 2025 ETP card",/Dec 16, 2025/.test(t));
   await cdp.shot(label+"-11-family385.png");
   // Claims list + exact list filters + B2 scroll preserved
   await tapSel('[data-tab="claims"]',mobile); t=await text();
   check(label+" Claims counts, never double-counted",/10 promoted claims/.test(t)&&/380 catalogue families/.test(t)&&/never double-counted/.test(t));
   check(label+" Results cards: tracker bars on all 10 claim cards + the collection card",
     await cdp.eval(`document.querySelectorAll(".claimsgrid [data-testid=tracker-bars]").length===10&&!!document.querySelector("[data-collection] [data-testid=tracker-bars]")`));
   check(label+" Results Option B bars: Fermat formal in quarantine colour, statement a genuine pass; Beal formal passed",
     await cdp.eval(`(()=>{const bar=(id,n)=>{const card=document.querySelector("[data-claim-open="+id+"]").closest(".card");const b=[...card.querySelectorAll(".tbar")].find(x=>x.querySelector(".tbname").textContent===n);return b?[...b.querySelectorAll(".tbfill")].map(f=>f.className):[]};
      const ff=bar("openai-fermat-2026","Formal"),fs=bar("openai-fermat-2026","Statement"),bf=bar("openai-beal-2026","Formal");
      return ff.length===3&&ff.every(c=>/disputed/.test(c))&&fs.length===3&&fs.every(c=>/passed/.test(c))&&bf.length===3&&bf.every(c=>/passed/.test(c))})()`));
   // Fermat claim page: quarantine banner up front, Formal shown Disputed, connection row to Beal
   await tapSel('[data-claim-open="openai-fermat-2026"]',mobile); t=await text();
   check(label+" Fermat page: quarantine banner, Formal Disputed, never shown as proven",
     /QUARANTINED — DEDUCED FROM A CLAIM/i.test(t)&&/Disputed/.test(t)&&/Not an independent proof/.test(t)&&
     await cdp.eval(`!!document.querySelector("[data-testid=quarantine-banner]")&&!!document.querySelector("[data-testid=claim-connection]")`));
   await cdp.shot(label+"-12b-fermat.png");
   await tapSel('[data-testid="claim-connection"]',mobile); t=await text();
   check(label+" Fermat connection row leads to the Beal claim, with its written-proof note",
     /Beal's conjecture/.test(t)&&/unreviewed/.test(t)&&/different proof from the Lean one/.test(t)&&
     await cdp.eval(`!!document.querySelector("[data-testid=card-note]")`));
   await cdp.shot(label+"-12c-beal.png");
   await tapSel('[data-tab="claims"]',mobile); await sleep(150);

   check(label+" ERH bars from the record: formal 3/3, statement 3/3, peer release only",
     await cdp.eval(`(()=>{const card=document.querySelector("[data-claim-open=openai-extended-riemann-2026]").closest(".card");
      const bars=[...card.querySelectorAll(".tbar")].map(b=>({n:b.querySelector(".tbname").textContent,f:b.querySelectorAll(".tbfill").length,t:b.querySelectorAll(".tbseg").length}));
      const F=bars.find(b=>b.n==="Formal"),S=bars.find(b=>b.n==="Statement"),P=bars.find(b=>b.n==="Peer review");
      return F.f===3&&F.t===3&&S.f===3&&S.t===3&&P.f===1&&P.t===2})()`));
   check(label+" ETP bars from the record: formal 2/3, no independent check",
     await cdp.eval(`(()=>{const card=document.querySelector("[data-claim-open=equational-theories-2025]").closest(".card");
      const F=[...card.querySelectorAll(".tbar")].find(b=>b.querySelector(".tbname").textContent==="Formal");
      return F.querySelectorAll(".tbfill").length===2&&F.querySelectorAll(".tbseg").length===3})()`));
   await cdp.shot(label+"-12-claims.png");
   await tapSel('[data-claim-open="openai-extended-riemann-2026"]',mobile); await sleep(200);
   check(label+" ERH page: computed zeta figure loads with its caption",
     await cdp.eval(`(()=>{const w=document.querySelector("[data-testid=figure-openai-extended-riemann-2026]");const i=w&&w.querySelector("img");
      return i&&i.complete&&i.naturalWidth>0&&/Computed by the tracker/.test(w.innerText)})()`));
   await cdp.shot(label+"-12b-erh-figure.png");
   await tapSel('[data-tab="claims"]',mobile);
   await tapSel('[data-testid=list-filter-lean]',mobile);
   const sc1=await cdp.eval(`document.querySelector(".scroll").scrollTop`);
   check(label+" list Lean listed exact 253",/^253 families/.test(await cdp.eval(`document.querySelector("[data-testid=catalogue-list-count]").innerText`)));
   check(label+" B2 list filter keeps scroll (no jump to top)",sc1>200,"scrollTop="+sc1);
   await tapSel('[data-testid=list-filter-waiting]',mobile);
   check(label+" list Waiting exact 127",/^127 families/.test(await cdp.eval(`document.querySelector("[data-testid=catalogue-list-count]").innerText`)));
   await tapSel('#catlist [data-family]',mobile);
   await cdp.eval(`document.querySelector("[data-testid=details-family-details]").open=true`); await sleep(150); t=await text(); s=await state();
   check(label+" waiting family page: no Lean doc, unverified",s.view==="family"&&/No Lean doc listed/.test(t)&&/WHAT IS MISSING/.test(t),s.id);
   await cdp.shot(label+"-13-waiting-family.png");
   await tapSel('[data-tab="claims"]',mobile);
   await tapSel('[data-testid=list-filter-all]',mobile).catch(()=>{});
   await cdp.eval(`document.querySelector(".scroll").scrollTop=0`); await sleep(150);
   // Alpöge + ETP
   await tapSel('[data-collection]',mobile);
   check(label+" collection: explainer + 3 chips",await cdp.eval(`!!document.querySelector("[data-testid=explainer]")&&document.querySelectorAll("[data-testid=where-it-stands] .stchip").length===3`));
   check(label+" collection photo: licensed Alpöge portrait, credit line with licence",
     await cdp.eval(`(()=>{const w=document.querySelector("[data-testid=collection-photo]");const i=w&&w.querySelector("img");
      return i&&i.complete&&i.naturalWidth===400&&/Marlene Ruf/.test(w.innerText)&&/CC BY-SA 2.0 DE/.test(w.innerText)})()`));
   await cdp.eval(`document.querySelector("[data-testid=details-collection-details]").open=true`); await sleep(150); t=await text();
   check(label+" Alpöge 41/59/62/60, not Anthropic",/41/.test(t)&&/62/.test(t)&&/60/.test(t)&&/not an Anthropic entry/.test(t)&&/Further theorems are unverified/.test(t));
   check(label+" Alpöge human-proof flag: Advisory Group obfuscation, sourced",/Flagged on the human-proof lane/.test(t)&&/Advisory Group on Mathematics and Artificial Intelligence/.test(t)&&/human-readable reconstruction/.test(t)&&/not a finding that any proof is wrong/.test(t));
   await noBad(label,"alpoge"); await cdp.shot(label+"-14-alpoge.png");
   await tapSel('[data-tab="claims"]',mobile);
   await tapSel('[data-claim-open="equational-theories-2025"]',mobile); t=await cdp.eval(`(document.querySelector(".pane-detail")||document.body).innerText`); // wide layout: the Results list stays visible beside the detail, so read the detail pane
   check(label+" ETP classical automation, formal partial",/Classical automation/.test(t)&&/Partial/.test(t)&&!/AI-discovered/.test(t));
   await cdp.shot(label+"-15-etp.png");
   // Learn: glossary search + discipline guide
   await tapSel('[data-tab="learn"]',mobile); t=await text();
   check(label+" Learn: primer, glossary, three checks, 17 discipline guides, no quiz",/How AI proofs get checked/.test(t)&&/Glossary/.test(t)&&
     await cdp.eval(`document.querySelectorAll("[data-disc]").length===17`)&&!/quiz|streak|leaderboard|badge|your score/i.test(t));
   await cdp.shot(label+"-15b-learn.png");
   await tapSel('[data-testid=learn-glossary]',mobile);
   await typeIn("#glq","zeta",mobile);
   check(label+" glossary search finds zeta function",await cdp.eval(`!!document.querySelector("[data-testid=gloss-row-zeta-function]")&&document.querySelectorAll("#gllist [data-gloss]").length<=3`));
   await cdp.shot(label+"-15c-glossary.png");
   await clearIn("#glq",mobile);
   await tapSel('[data-tab="learn"]',mobile);
   await tapSel('[data-disc="topology"]',mobile); t=await text();
   check(label+" discipline guide: explainer + courses + families",(await state()).view==="discipline"&&/Courses it builds on/.test(t)&&await cdp.eval(`document.querySelectorAll("#app [data-family]").length>=10`));
   // Labs
   await tapSel('[data-tab="labs"]',mobile); t=await text();
   check(label+" Labs: computed stats on the cards, directory never ranked",/752/.test(t)&&/380/.test(t)&&/253/.test(t)&&!/leaderboard|reliability: \d/.test(t));
   await noBad(label,"labs"); await cdp.shot(label+"-16-labs.png");
   check(label+" Labs: OpenAI logo loads from the recorded asset",
     await cdp.eval(`(()=>{const i=document.querySelector("[data-labsec=labs] [data-testid=lab-logo]");return i&&i.complete&&i.naturalWidth>0})()`));
   await tapSel('[data-go="lab"]',mobile); await sleep(200);
   check(label+" OpenAI lab page: logo in header, credit line names the source",
     await cdp.eval(`(()=>{const i=document.querySelector(".logowrap [data-testid=lab-logo]");return i&&i.complete&&i.naturalWidth>0&&/Wikimedia Commons/.test(document.body.innerText)})()`));
   await cdp.shot(label+"-16d-lab-logo.png");
   await tapSel('[data-tab="labs"]',mobile); await sleep(150);
   check(label+" no horizontal overflow",await cdp.eval(`document.documentElement.scrollWidth<=innerWidth+1&&document.body.scrollWidth<=innerWidth+1`),
     await cdp.eval(`document.documentElement.scrollWidth+" vs "+innerWidth`));
   check(label+" no external resources (offline)",await cdp.eval(`performance.getEntriesByType("resource").every(r=>r.name.startsWith(location.origin))`),
     await cdp.eval(`performance.getEntriesByType("resource").filter(r=>!r.name.startsWith(location.origin)).map(r=>r.name).join(" ")`));
   // theme switch via Settings, then restore System
   await tapSel('[data-testid=open-settings]',mobile); await sleep(250);
   await tapSel('[data-theme-opt="light"]',mobile); await sleep(250);
   const th=await cdp.eval(`({attr:document.documentElement.dataset.theme,bg:getComputedStyle(document.body).backgroundColor})`);
   check(label+" Settings theme -> light applies",th.attr==="light"&&!/rgb\(1\d,|rgb\(\d,/.test(th.bg),JSON.stringify(th));
   await cdp.shot(label+"-16b-settings-light.png");
   await tapSel('[data-theme-opt="dark"]',mobile); await sleep(200);
   check(label+" Settings theme -> dark applies",(await cdp.eval(`document.documentElement.dataset.theme`))==="dark");
   await tapSel('[data-theme-opt="system"]',mobile); await sleep(200);
   // v3.1 settings: haptics, auto-rotate, reduce motion, labels, text size
   await tapSel('[data-testid=haptics-full]',mobile); await tapSel('[data-testid=rotate-fast]',mobile);
   await tapSel('[data-testid=labels-all]',mobile); await tapSel('[data-testid=textsize-large]',mobile);
   await tapSel('[data-testid=reduce-motion]',mobile); await sleep(150);
   s=await state();
   check(label+" Settings prefs apply + persist (haptics/rotate/labels/textsize/motion)",
     s.prefs.haptics==="full"&&s.prefs.rotate==="fast"&&s.prefs.labels==="all"&&s.prefs.textSize==="large"&&s.prefs.reduceMotion===true&&
     (await cdp.eval(`document.documentElement.dataset.textsize`))==="large",JSON.stringify(s.prefs));
   await cdp.shot(label+"-16c-settings-prefs.png");
   await tapSel('[data-testid=haptics-light]',mobile); await tapSel('[data-testid=rotate-slow]',mobile);
   await tapSel('[data-testid=labels-majors]',mobile); await tapSel('[data-testid=textsize-standard]',mobile);
   await tapSel('[data-testid=reduce-motion]',mobile); await sleep(150);
   s=await state();
   check(label+" Settings prefs restore to defaults",s.prefs.haptics==="light"&&s.prefs.rotate==="slow"&&s.prefs.labels==="majors"&&s.prefs.textSize==="standard"&&s.prefs.reduceMotion===false,JSON.stringify(s.prefs));
   // v3.2 updater: version compare, the Settings card, a manual check, the Latest banner
   check(label+" Updater version compare",await cdp.eval(`__TRACKER_QA__.update.cmp("3.2.0","3.1.1")===1&&__TRACKER_QA__.update.cmp("3.1.1","3.2.0")===-1&&__TRACKER_QA__.update.cmp("v3.2.0","3.2.0")===0&&__TRACKER_QA__.update.cmp("3.2.0","3.10.0")===-1`),"");
   check(label+" Settings shows the App updates card",await cdp.eval(`!!document.querySelector('[data-testid=update-box]')&&!!document.querySelector('[data-testid=update-check]')`),"");
   // stub the releases endpoint (404 = no release published yet) so the
   // manual check is deterministic and makes no real network request
   await cdp.eval(`window.__realFetch=window.fetch;window.fetch=(u,...a)=>String(u).includes("api.github.com")?Promise.resolve({status:404,ok:false,json:async()=>({})}):window.__realFetch(u,...a)`);
   await tapSel('[data-testid=update-check]',mobile); await sleep(600);
   const ustat=await cdp.eval(`(document.querySelector('[data-testid=update-status]')||{}).textContent||""`);
   check(label+" Manual update check reports a status",ustat.includes("Up to date"),ustat);
   await cdp.eval(`window.fetch=window.__realFetch`);
   await cdp.eval(`__TRACKER_QA__.update.setAvailable("v9.9.9","")`);
   await cdp.eval(`__TRACKER_QA__.go("updates")`); await sleep(400);
   check(label+" Update banner appears on Latest when a release is newer",await cdp.eval(`!!document.querySelector('[data-testid=update-banner]')`),"");
   await tapSel('[data-update-dismiss]',mobile); await sleep(200);
   check(label+" Update banner dismisses",await cdp.eval(`!document.querySelector('[data-testid=update-banner]')`),"");
   await tapSel('[data-tab="map"]',mobile); await sleep(200);
   // reload
   await cdp.send("Page.reload"); await cdp.waitFor(`window.__TRACKER_QA__ && document.querySelector("#gcanvas")`,"reload graph"); await sleep(400);
   s=await state();
   check(label+" reload: graph C default 384, 3D, all",s.view==="map"&&s.visible===384&&s.mode==="3d"&&s.filter==="all",JSON.stringify(s));
   check(label+" primer not shown again after first launch",!(await cdp.eval(`!!document.querySelector("[data-testid=primer]")`)));
   // B7 safe area: simulate a 34px top inset; the title must move fully below it
   let saOk=false,saDetail="";
   try{
     await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:34,bottom:0,left:0,right:0}});
     await sleep(350);
     const m=await cdp.eval(`(()=>{const h=document.querySelector(".braintop").getBoundingClientRect();return{top:+h.top.toFixed(1)}})()`);
     saOk=m.top>=40; saDetail=JSON.stringify(m);
     await cdp.shot(label+"-17-safe-area.png");
     await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:0,bottom:0,left:0,right:0}});
     await sleep(200);
   }catch(e){
     const css=await cdp.eval(`fetch("css/app.css").then(r=>r.text())`).catch(()=> "");
     saOk=/env\(safe-area-inset-top/.test(css); saDetail="CDP override unsupported; CSS env() fallback asserted";
   }
   check(label+" B7 safe-area inset pushes the search row fully below 34px inset",saOk,saDetail);
   const tIn=await cdp.eval(`(()=>{const h=document.querySelector(".braintop").getBoundingClientRect();return +h.top.toFixed(1)})()`);
   check(label+" B7 search row not clipped at zero inset",tIn>=8,"top="+tIn);
  }
  await run("phone",390,844,true);
  await run("desktop",1440,900,false);
  /* Large-phone aspect (~412x915 CSS): load, title, collapsed sheet, hubs. */
  await cdp.setViewport(412,915,true);
  await cdp.navigate(url); await cdp.eval(`localStorage.clear();localStorage.setItem("tracker.v2",JSON.stringify({primerSeen:true,tourSeen:true}))`); await cdp.navigate(url);
  await cdp.waitFor(`window.__TRACKER_QA__ && window.__TRACKER_QA__.state().detail`,"phoneXL data"); await sleep(300);
  { const s=await state();
    check("phoneXL load counts + majors labelled",s.nodes===384&&s.visible===384&&s.labels>=4,JSON.stringify({labels:s.labels,visible:s.visible}));
    const m=await cdp.eval(`(()=>{const h=document.querySelector(".braintop").getBoundingClientRect(),cv=document.querySelector("#gcanvas").getBoundingClientRect();return{top:+h.top.toFixed(1),canvasH:Math.round(cv.height),chips:document.querySelectorAll("[data-gdisc]").length}})()`);
    check("phoneXL search row clear, 17 field chips, canvas >= 600",m.top>=8&&m.chips===17&&m.canvasH>=600,JSON.stringify(m));
    await cdp.shot("phoneXL-01-map.png");
    await tapSel('#zin',true); await tapSel('#zin',true); await sleep(250);
    check("phoneXL zoom buttons zoom the brain",(await state()).zoom>1.4,"zoom="+(await state()).zoom);
    await cdp.shot("phoneXL-02-zoom.png");
  }
  check("no page errors",!cdp.errors.length,cdp.errors.join(" | "));
 } finally { chrome.kill(); server.kill(); }
 const failed=results.filter(r=>!r.ok);
 console.log(`\n${results.length-failed.length}/${results.length} checks passed`);
 if(failed.length){console.log("FAILED:\n"+failed.map(f=>" - "+f.name+" — "+f.detail).join("\n"));process.exit(1)}
}
main().catch(e=>{console.error(e);process.exit(2)});
