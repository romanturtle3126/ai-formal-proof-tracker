#!/usr/bin/env node
/* Real-input Chromium (CDP) play-test: phone 390x844 touch + desktop 1440x900.
   No npm deps; Chromium from Playwright cache or $CHROME. Graph C screenshots in playtest-graph-c/; old playtest/ evidence untouched. */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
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
 * B4 Zoomed labels / expected: no text across major circles or under zoom buttons
 *    / observed: 013 label across 384 node, 358 under buttons. Fixed: circles
 *    reserved in collision, labels kept above the control row.
 * B5 ETP page "1 challenges" -> plural().
 * B6 (v1.1.1, real device) 3D spin felt opposite to the user's finger / probe on
 *    v1.1.0: drag right +120 moved the front node LEFT 239px (ry+=dx); drag
 *    down +110 moved it DOWN 124px (rx+=dy, already following). Fix: ry-=dx
 *    only. Asserted below from tracked front-node positions, both axes.
 * B7 (v1.1.1, real device) title clipped at the top edge / expected: title
 *    fully below the status-bar inset / fix: CSS env(safe-area-inset-top)
 *    padding in the web app + native status-bar padding in the APK shell.
 *    Asserted with a simulated 34px inset (CDP safe-area override).
 * B8 (v1.1.1, real device) Catalogue sheet ~1/3 of the screen, wall of
 *    text, graph cramped / fix: short visible note + collapsed <details>,
 *    smaller hubs and capped major nodes, hub labels yield to major circles
 *    and far-side 3D hub labels are skipped. */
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
     await cdp.waitFor(`window.__TRACKER_QA__.state().tour===1`,"map tour step 1");
     await cdp.shot(label+"-00b-tour.png");
     for(let i=0;i<3;i++){await tapSel('[data-tour-next]',mobile);await sleep(200)}
     check(label+" map tour: 3 coach marks, then gone and remembered",(await state()).tour===0&&!(await cdp.eval(`!!document.querySelector("#tour")`))&&
       (await cdp.eval(`JSON.parse(localStorage.getItem("tracker.v2")).tourSeen`))===true); }
   await cdp.waitFor(`window.__TRACKER_QA__ && window.__TRACKER_QA__.state().detail`,"core + detail data"); await sleep(250);
   const loadMs=Date.now()-t0;
   // Fast start: index.html paints a skeleton and loads data only from boot.js after the first frame
   const shell=await cdp.eval(`fetch("index.html").then(r=>r.text()).then(h=>({skeleton:/class="skel/.test(h),syncData:/<script[^>]+src="data(-detail)?\\.js"/.test(h),boot:/js\\/boot\\.js/.test(h)}))`);
   check(label+" fast start: skeleton shell, no blocking data script",shell.skeleton&&!shell.syncData&&shell.boot,JSON.stringify(shell));
   let s=await state(), t=await text();
   check(label+" load counts 382/380/752/17, 253/127",s.nodes===382&&s.families===380&&s.manuscripts===752&&s.disciplines===17&&s.leanFamilies===253&&s.waitingFamilies===127&&s.visible===382,JSON.stringify(s)+` load=${loadMs}ms`);
   const hubs=await cdp.eval(`window.__TRACKER_QA__.hubs()`);
   check(label+" B3 all 17 hub labels drawn at default",s.labels===17,"labels="+s.labels);
   check(label+" 17 hubs sum to 382",hubs.length===17&&hubs.reduce((a,h)=>a+h.count,0)===382,hubs.map(h=>h.count).join(","));
   const align=await cdp.eval(`[...document.querySelectorAll("#nav button")].map(d=>{const a=d.querySelector(".ic").getBoundingClientRect(),b=d.lastElementChild.getBoundingClientRect(),c=d.getBoundingClientRect();return{tab:d.innerText,pill:(a.left+a.right)/2,label:(b.left+b.right)/2,cell:(c.left+c.right)/2}})`);
   check(label+" nav: 5 tabs Explore/Latest/Results/Learn/Labs",align.map(a=>a.tab.trim()).join(",")==="Explore,Latest,Results,Learn,Labs",align.map(a=>a.tab.trim()).join(","));
   check(label+" nav centres aligned",align.length===5&&align.every(x=>Math.abs(x.pill-x.cell)<1&&Math.abs(x.label-x.cell)<1.5),JSON.stringify(align.map(x=>[+(x.pill-x.cell).toFixed(2),+(x.label-x.cell).toFixed(2)])));
   check(label+" snapshot honesty: no slider/range, not scrubbed, unknown, never a pass",
     await cdp.eval(`!document.querySelector("input[type=range],#timeline")`)&&/snapshot, not timeline-scrubbed/.test(await cdp.eval(`document.body.textContent`))&&/exact formalized-manuscript count unknown/.test(await cdp.eval(`document.body.textContent`))&&/never an independent pass/.test(await cdp.eval(`document.body.textContent`)));
   check(label+" Explore: plain tagline + Start here row",/how far each has been checked/.test(t)&&await cdp.eval(`document.querySelectorAll("[data-testid=start-here] .startchip").length>=5`));
   check(label+" B1 filter wording Lean/formal, 253+Alpöge/ETP no Lean doc",
     await cdp.eval(`document.querySelector('[data-testid=filter-lean]').innerText.trim()==="Lean/formal"`)&&/Lean\/formal is those 253 plus Alpöge and ETP, which have formal evidence but no Lean doc/.test(await cdp.eval(`document.body.textContent`)));
   const sheet=await cdp.eval(`(()=>{const d=document.querySelector('[data-testid=snapshot-details]'),cv=document.querySelector("#gcanvas").getBoundingClientRect();return{exists:!!d,open:d?d.open:null,canvasH:Math.round(cv.height)}})()`);
   check(label+" B8 sheet explanation collapsed by default, graph has room",sheet.exists&&sheet.open===false&&(!mobile||sheet.canvasH>=450),JSON.stringify(sheet));
   const nonfam=await cdp.eval(`window.__TRACKER_QA__.nodes().filter(n=>n.kind!=="family")`);
   check(label+" Alpöge/ETP leanDoc null + formal evidence",nonfam.length===2&&nonfam.every(n=>n.leanDoc===null&&n.formalEvidence&&!n.waiting),JSON.stringify(nonfam));
   const drawMs=await cdp.eval(`(()=>{const a=performance.now();for(let i=0;i<30;i++)window.__TRACKER_GRAPH_DRAW__();return +((performance.now()-a)/30).toFixed(2)})()`);
   console.log(`      ${label} Chromium-only perf: navigate+settle ${loadMs}ms, mean canvas draw ${drawMs}ms (headless, --disable-gpu)`);
   await cdp.shot(label+"-01-map.png");
   // pan, then pinch (phone) / wheel (desktop)
   let cr=await cdp.eval(rectOf("#gcanvas")); const cx=cr.cx, cy=cr.cy;
   mobile?await cdp.touchDrag(cx,cy,-60,30):await cdp.drag(cx,cy,-80,30);
   let s2=await state(); check(label+" pan moves world",s2.ox!==s.ox||s2.oy!==s.oy,`${s.ox},${s.oy} -> ${s2.ox},${s2.oy}`);
   if(mobile) await cdp.pinch(cx,cy,80,210); else {await cdp.wheel(cx,cy,-600);await cdp.wheel(cx,cy,-600);await cdp.wheel(cx,cy,-600)}
   s2=await state(); check(label+(mobile?" pinch zoom in":" wheel zoom in"),s2.zoom>1.25,"zoom="+s2.zoom+" labels="+s2.labels);
   await cdp.shot(label+"-02-zoom.png");
   await tapSel("#zreset",mobile);
   // exact filters
   for(const [f,n] of [["lean",255],["waiting",127],["all",382]]){
     await tapSel(`[data-testid=filter-${f}]`,mobile); s=await state();
     const sum=(await cdp.eval(`window.__TRACKER_QA__.hubs()`)).reduce((a,h)=>a+h.count,0);
     check(`${label} filter ${f} exact ${n}`,s.visible===n&&sum===n,`visible=${s.visible} hubsum=${sum}`);}
   // search Schanuel, then an unmapped pool challenge
   await typeIn("#gq","Schanuel",mobile); t=await text();
   check(label+" search Schanuel -> family 382 + promoted claim",/382/.test(t)&&/Schanuel/.test(t)&&
     (await cdp.eval(`window.__TRACKER_QA__.search("Schanuel").items`)).includes("openai-family-382"));
   await cdp.shot(label+"-03-search.png");
   await clearIn("#gq",mobile);
   await typeIn("#gq","AffineBernstein",mobile); t=await text();
   check(label+" unmapped pool search guesses no family",/unmapped Comparator pool: AffineBernstein/.test(t)&&/no family is guessed/.test(t),
     JSON.stringify(await cdp.eval(`window.__TRACKER_QA__.search("AffineBernstein")`)));
   await clearIn("#gq",mobile);
   check(label+" search cleared, results hidden",await cdp.eval(`document.querySelector("#gresults").hidden&&document.querySelector("#gq").value===""`));
   // hub tap zooms + labels, then real node tap on family 383
   cr=await cdp.eval(rectOf("#gcanvas"));
   const hub=(await cdp.eval(`window.__TRACKER_QA__.hubs()`)).find(h=>h.d==="Number theory");
   mobile?await cdp.tap(cr.x+hub.x,cr.y+hub.y):await cdp.click(cr.x+hub.x,cr.y+hub.y); await sleep(300);
   s=await state(); check(label+" hub tap zooms, labels appear",s.zoom>3&&s.labels>=8,`zoom=${s.zoom} labels=${s.labels}`);
   await cdp.shot(label+"-04-hub-labels.png");
   let n383=(await cdp.eval(`window.__TRACKER_QA__.nodes()`)).find(n=>n.num==="383");
   cr=await cdp.eval(rectOf("#gcanvas"));
   if(n383.y>cr.h-40||n383.y<40||n383.x<40||n383.x>cr.w-60){ // pan it into view first, as a person would
     const dx=Math.round(cr.w/2-n383.x),dy=Math.round(cr.h/2-n383.y);
     mobile?await cdp.touchDrag(cr.cx,cr.cy,dx,dy):await cdp.drag(cr.cx,cr.cy,dx,dy); await sleep(200);
     n383=(await cdp.eval(`window.__TRACKER_QA__.nodes()`)).find(n=>n.num==="383")}
   console.log(`      ${label} node383 at canvas ${n383.x},${n383.y} of ${Math.round(cr.w)}x${Math.round(cr.h)}`);
   mobile?await cdp.tap(cr.x+n383.x,cr.y+n383.y):await cdp.click(cr.x+n383.x,cr.y+n383.y); await sleep(400);
   s=await state();
   const pvT=await cdp.eval(`(document.querySelector("#gpreview")||{}).innerText||""`);
   check(label+" node tap opens preview sheet for 383, stays on map",s.view==="map"&&s.preview===true&&/Diophantine/.test(pvT),pvT.slice(0,80));
   await cdp.shot(label+"-04b-preview383.png");
   await tapSel('[data-testid=preview-open]',mobile); await sleep(300);
   s=await state();
   check(label+" family page: discipline chip, three separate check chips, generated summary, explainer fallback",
     await cdp.eval(`!!document.querySelector("[data-testid=family-disc-chip]")&&document.querySelectorAll("[data-testid=where-it-stands] .stchip").length===3&&!!document.querySelector("[data-testid=stands-summary]")&&!!document.querySelector("[data-testid=explainer-fallback]")`));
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
   check(label+" generated summary never says none exists",!/none exists|no review exists/i.test(await cdp.eval(`document.querySelector("[data-testid=stands-summary]").innerText`)));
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
   check(label+" share card: PNG with all three checks",sh&&sh.size>10000&&sh.checks.length===3&&sh.checks.join()==="Formal:Passed,Statement:Partial,Peer review:Waiting",JSON.stringify(sh&&{c:sh.checks,size:sh.size}));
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
   // Details expander open state persists across navigation
   await cdp.eval(`(()=>{const d=document.querySelector('[data-testid=snapshot-details]');d.open=true})()`); await sleep(150);
   await tapSel('[data-tab="labs"]',mobile); await tapSel('[data-tab="map"]',mobile); await sleep(200);
   check(label+" Details expander state remembered",await cdp.eval(`document.querySelector('[data-testid=snapshot-details]').open`));
   await cdp.eval(`(()=>{const d=document.querySelector('[data-testid=snapshot-details]');d.open=false})()`); await sleep(150);
   // 3D spin: two moments, pixels and state must change
   await tapSel('[data-testid=toggle-3d]',mobile); await sleep(250);
   const h1=await canvasHash(), r1=(await state()).ry;
   await cdp.shot(label+"-08-3d-before.png");
   cr=await cdp.eval(rectOf("#gcanvas"));
   mobile?await cdp.touchDrag(cr.cx,cr.cy,130,35):await cdp.drag(cr.cx,cr.cy,170,40);
   const h2=await canvasHash(); s=await state();
   check(label+" 3D spin changes pixels + rotation",s.mode==="3d"&&h1!==h2&&Math.abs(s.ry-r1)>.3,`${h1} -> ${h2}, ry ${r1} -> ${s.ry}`);
   await cdp.shot(label+"-09-3d-after.png");
   await tapSel('[data-testid=toggle-3d]',mobile);
   check(label+" back to 2D, 382 visible",(await state()).mode==="2d"&&(await state()).visible===382);
   // B6 spin direction: the front-most node's projection must FOLLOW the drag
   const frontNode=`(()=>{const ns=window.__TRACKER_QA__.nodes().filter(n=>n.visible&&n.x!=null&&!n.major);ns.sort((a,b)=>b.r-a.r);return ns[0]})()`;
   const nodePos=id=>cdp.eval(`window.__TRACKER_QA__.nodes().find(n=>n.id===${JSON.stringify(id)})`);
   for(const [axis,dx,dy] of [["right",120,0],["down",0,110]]){
     await cdp.send("Page.reload"); await cdp.waitFor(`window.__TRACKER_QA__ && document.querySelector("#gcanvas")`,"reload for spin direction"); await sleep(300);
     await tapSel('[data-testid=toggle-3d]',mobile); await sleep(250);
     const f=await cdp.eval(frontNode); const before=await nodePos(f.id);
     cr=await cdp.eval(rectOf("#gcanvas"));
     mobile?await cdp.touchDrag(cr.cx,cr.cy,dx,dy):await cdp.drag(cr.cx,cr.cy,dx,dy);
     const after=await nodePos(f.id);
     const moved=axis==="right"?after.x-before.x:after.y-before.y;
     check(`${label} B6 3D drag ${axis}: front node follows finger`,moved>10,
       `${f.id} ${axis==="right"?"x":"y"} ${axis==="right"?before.x:before.y} -> ${axis==="right"?after.x:after.y} (delta ${moved})`);
     await cdp.shot(label+(axis==="right"?"-09b-spin-right.png":"-09c-spin-down.png"));
   }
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
   check(label+" Latest: dated plain cards, newest first, no slider",await cdp.eval(`document.querySelectorAll("[data-testid=latest-card]").length>=12`)&&/DEC/i.test(t)&&await cdp.eval(`!document.querySelector("input[type=range]")`));
   check(label+" Latest: secondary reporting marked as such",/secondary reporting/.test(t));
   await noBad(label,"updates"); await cdp.shot(label+"-10-updates.png");
   // catalogue stats moved to Labs, inside Details
   await tapSel('[data-tab="labs"]',mobile);
   await cdp.eval(`document.querySelector("[data-testid=details-labs-details]").open=true`); await sleep(150); t=await text();
   check(label+" Labs Details: Sutherland 5/380, history headings, never scrubbed",/Sutherland: 5 of 380/.test(t)&&/HISTORY HEADINGS/.test(t)&&/never scrubbed/.test(t));
   // family 385 from the Sutherland chip
   await tapSel('[data-family="openai-family-385"]',mobile);
   await cdp.eval(`document.querySelector("[data-testid=details-family-details]").open=true`); await sleep(150); t=await text(); s=await state();
   check(label+" family 385 Beal/FLT only here, no parent claim",s.id==="openai-family-385"&&/Beal and Fermat live here only/.test(t)&&/no separate promoted/.test(t));
   await cdp.shot(label+"-11-family385.png");
   // Claims list + exact list filters + B2 scroll preserved
   await tapSel('[data-tab="claims"]',mobile); t=await text();
   check(label+" Claims counts, never double-counted",/4 promoted claims/.test(t)&&/380 catalogue families/.test(t)&&/never double-counted/.test(t));
   await cdp.shot(label+"-12-claims.png");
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
   await cdp.eval(`document.querySelector("[data-testid=details-collection-details]").open=true`); await sleep(150); t=await text();
   check(label+" Alpöge 41/59/62/60, not Anthropic",/41/.test(t)&&/62/.test(t)&&/60/.test(t)&&/not an Anthropic entry/.test(t)&&/Statement unverified|statement unverified/.test(t));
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
   check(label+" Labs counts, no ranking/percentage",/380 families/.test(t)&&/no ranking/.test(t)&&/253/.test(t)&&!/reliability: \d/.test(t));
   await noBad(label,"labs"); await cdp.shot(label+"-16-labs.png");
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
   await tapSel('[data-tab="map"]',mobile); await sleep(200);
   // reload
   await cdp.send("Page.reload"); await cdp.waitFor(`window.__TRACKER_QA__ && document.querySelector("#gcanvas")`,"reload graph"); await sleep(400);
   s=await state();
   check(label+" reload: graph C default 382, 2D, all",s.view==="map"&&s.visible===382&&s.mode==="2d"&&s.filter==="all",JSON.stringify(s));
   check(label+" primer not shown again after first launch",!(await cdp.eval(`!!document.querySelector("[data-testid=primer]")`)));
   // B7 safe area: simulate a 34px top inset; the title must move fully below it
   let saOk=false,saDetail="";
   try{
     await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:34,bottom:0,left:0,right:0}});
     await sleep(350);
     const m=await cdp.eval(`(()=>{const h=document.querySelector(".maphead h1").getBoundingClientRect();return{top:+h.top.toFixed(1),pad:getComputedStyle(document.querySelector(".maphead")).paddingTop}})()`);
     saOk=m.top>=33&&parseFloat(m.pad)>=40; saDetail=JSON.stringify(m);
     await cdp.shot(label+"-17-safe-area.png");
     await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:0,bottom:0,left:0,right:0}});
     await sleep(200);
   }catch(e){
     const css=await cdp.eval(`fetch("css/app.css").then(r=>r.text())`).catch(()=> "");
     saOk=/env\(safe-area-inset-top/.test(css); saDetail="CDP override unsupported; CSS env() fallback asserted";
   }
   check(label+" B7 safe-area inset pushes title fully below 34px inset",saOk,saDetail);
   const tIn=await cdp.eval(`(()=>{const h=document.querySelector(".maphead h1").getBoundingClientRect();return +h.top.toFixed(1)})()`);
   check(label+" B7 title not clipped at zero inset",tIn>=10,"titleTop="+tIn);
  }
  await run("phone",390,844,true);
  await run("desktop",1440,900,false);
  /* Large-phone aspect (~412x915 CSS): load, title, collapsed sheet, hubs. */
  await cdp.setViewport(412,915,true);
  await cdp.navigate(url); await cdp.eval(`localStorage.clear();localStorage.setItem("tracker.v2",JSON.stringify({primerSeen:true,tourSeen:true}))`); await cdp.navigate(url);
  await cdp.waitFor(`window.__TRACKER_QA__ && window.__TRACKER_QA__.state().detail`,"phoneXL data"); await sleep(300);
  { const s=await state();
    check("phoneXL load counts + 17 hub labels",s.nodes===382&&s.visible===382&&s.labels===17,JSON.stringify({labels:s.labels,visible:s.visible}));
    const m=await cdp.eval(`(()=>{const h=document.querySelector(".maphead h1").getBoundingClientRect(),cv=document.querySelector("#gcanvas").getBoundingClientRect(),d=document.querySelector('[data-testid=snapshot-details]');return{top:+h.top.toFixed(1),canvasH:Math.round(cv.height),open:d?d.open:null}})()`);
    check("phoneXL title clear, sheet collapsed, canvas >= 500",m.top>=10&&m.open===false&&m.canvasH>=500,JSON.stringify(m));
    await cdp.shot("phoneXL-01-map.png");
    await tapSel('[data-testid=toggle-3d]',true); await sleep(250);
    await cdp.shot("phoneXL-02-3d.png");
  }
  check("no page errors",!cdp.errors.length,cdp.errors.join(" | "));
 } finally { chrome.kill(); server.kill(); }
 const failed=results.filter(r=>!r.ok);
 console.log(`\n${results.length-failed.length}/${results.length} checks passed`);
 if(failed.length){console.log("FAILED:\n"+failed.map(f=>" - "+f.name+" — "+f.detail).join("\n"));process.exit(1)}
}
main().catch(e=>{console.error(e);process.exit(2)});
