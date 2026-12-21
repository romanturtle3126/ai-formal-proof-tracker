#!/usr/bin/env node
/* Real-input Chromium (CDP) play-test: phone 390x844 touch + desktop 1440x900.
   No npm deps; Chromium from Playwright cache or $CHROME. Screenshots in playtest/. */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir, tmpdir } from "node:os";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = join(ROOT, "playtest");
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
    await this.waitFor(`document.querySelectorAll(".node").length === 4`, "4 claim nodes");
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

async function main(){
 const [httpPort,cdpPort]=[await freePort(),await freePort()];
 const server=spawn("python3",["-m","http.server",String(httpPort),"--bind","127.0.0.1","--directory",join(ROOT,"www")],{stdio:"ignore"});
 const chrome=spawn(findChrome(),["--headless=new","--no-sandbox","--disable-gpu","--hide-scrollbars",`--remote-debugging-port=${cdpPort}`,`--user-data-dir=${join(tmpdir(),"proof-app-playtest-"+process.pid)}`,"--window-size=1440,900","about:blank"],{stdio:"ignore"});
 try{
  let targets; for(let i=0;i<100;i++){targets=await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then(r=>r.json()).catch(()=>null); if(targets?.some(t=>t.type==="page"))break; await sleep(150)}
  const ws=new WebSocket(targets.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((res,rej)=>{ws.addEventListener("open",res);ws.addEventListener("error",rej)});
  const cdp=new CDP(ws); for(const d of ["Page","Runtime","Log","Emulation"]) await cdp.send(d+".enable").catch(()=>{});
  const url=`http://127.0.0.1:${httpPort}/index.html`;
  const text=()=>cdp.eval(`document.body.innerText`);
  const tapSel=async(sel,mobile)=>{await cdp.eval(scrollTo(sel));await sleep(120);const r=await cdp.eval(rectOf(sel));if(!r)throw new Error("missing "+sel);
    mobile?await cdp.tap(r.cx,Math.min(r.cy,830)):await cdp.click(r.cx,r.cy);await sleep(200)};
  const align=()=>cdp.eval(`[...document.querySelectorAll("#nav button")].map(d=>{const a=d.querySelector(".ic").getBoundingClientRect(),b=d.lastElementChild.getBoundingClientRect(),c=d.getBoundingClientRect();return{tab:d.innerText,pill:(a.left+a.right)/2,label:(b.left+b.right)/2,cell:(c.left+c.right)/2}})`);
  async function run(label,W,H,mobile){
   await cdp.setViewport(W,H,mobile); await cdp.navigate(url); await sleep(300);
   let a=await align(); check(label+" nav pill/label/cell centres aligned (<1px)",a.length===4&&a.every(x=>Math.abs(x.pill-x.cell)<1&&Math.abs(x.label-x.cell)<1.5),JSON.stringify(a.map(x=>[x.tab.split("\n").pop(),+(x.pill-x.cell).toFixed(2),+(x.label-x.cell).toFixed(2)])));
   let t=await text(); check(label+" map latest, 4 nodes, data date",/Latest/.test(t)&&/Dec 16, 2026/.test(t)&&(await cdp.eval(`document.querySelectorAll(".node").length`))===4);
   check(label+" glyph nodes A + lab badge",await cdp.eval(`[...document.querySelectorAll(".node")].every(n=>n.querySelector(".core .katex")&&["OpenAI","ETP"].includes(n.querySelector(".labbadge").innerText))`));
   await cdp.shot(label+"-01-map.png");
   // timeline: real tap/click near left end of range
   let r=await cdp.eval(rectOf("#timeline")); mobile?await cdp.tap(r.x+8,r.cy):await cdp.click(r.x+8,r.cy); await sleep(300);
   t=await text(); check(label+" timeline scrubs to earlier reconstructed state",/reconstructed from events/.test(t),await cdp.eval(`document.getElementById("snaplabel").innerText+" snap="+document.getElementById("timeline").value`));
   await cdp.shot(label+"-02-timeline.png");
   // pan/zoom real input
   const before=await cdp.eval(`document.getElementById("mapworld").style.transform`);
   mobile?await cdp.touchDrag(W/2,300,-60,30):await cdp.drag(W/2,300,-80,30);
   await tapSel("#zin",mobile);
   check(label+" pan+zoom changes transform",before!==(await cdp.eval(`document.getElementById("mapworld").style.transform`)));
   await tapSel("#zreset",mobile);
   // back to latest via Map tab
   await tapSel('[data-tab="map"]',mobile);
   // node tap -> Schanuel
   await tapSel('.node[data-claim-open="openai-schanuel-2026"]',mobile);
   t=await text(); check(label+" Schanuel manuscript hero",/Schanuel/.test(t)&&/Partial/.test(t)&&/Apache-2.0/.test(t)&&(await cdp.eval(`document.querySelector(".hero.ms img")?.naturalWidth>500`)));
   check(label+" no raw $ / undefined / score %",!/undefined|NaN|\[object|\$/.test(t)&&!/\d+%/.test(t));
   check(label+" KaTeX rendered + fonts",await cdp.eval(`document.querySelectorAll(".katex").length>3&&document.fonts.check("1em KaTeX_Math")`));
   check(label+" statement below hero, not clipped",await cdp.eval(`(()=>{const h=document.querySelector(".hero").getBoundingClientRect(),s=document.querySelector(".statement").getBoundingClientRect();return s.top>=h.bottom&&s.left>=0&&s.right<=innerWidth})()`));
   await cdp.shot(label+"-03-claim-schanuel.png");
   await tapSel('[data-stage="formal_check"]',mobile);
   t=await text(); check(label+" stage evidence OOM + checker + source",/out of memory/i.test(t)&&/Andrew Sutherland/.test(t)&&/math\.mit\.edu/.test(t));
   await cdp.shot(label+"-04-stage.png");
   await tapSel('.back',mobile);
   await tapSel('[data-human]',mobile);
   t=await text(); check(label+" human none found",/Human proof/.test(t)&&/None found/.test(t));
   await cdp.shot(label+"-05-human.png");
   await tapSel('#humaninfo',mobile); check(label+" human info affordance opens",/What counts/.test(await text()));
   for(const [tab,need,shot] of [["updates",/Primary developments/,"06-updates"],["claims",/tracked claims/,"07-claims"],["labs",/no ranking/,"08-labs"]]){
     await tapSel(`[data-tab="${tab}"]`,mobile); t=await text();
     check(label+" "+tab,need.test(t)); await cdp.shot(label+"-"+shot+".png");}
   await tapSel('[data-go="lab"]',mobile); t=await text();
   check(label+" lab: leads not named",/Not named in the primary sources/.test(t)); await cdp.shot(label+"-09-lab.png");
   t=await text(); check(label+" 4A no awaiting-audit list",!/Awaiting audit|awaiting audit|Not audited/.test(t));
   await tapSel('[data-tab="map"]',mobile); t=await text();
   check(label+" 7aA defaults+faint open",/Research ON/.test(t)&&/Competition OFF/.test(t)&&/Open ON/.test(t)&&(await cdp.eval(`document.querySelectorAll(".landmark").length`))===3);
   await tapSel('[data-layer="open"]',mobile); check(label+" open toggle off",await cdp.eval(`document.querySelectorAll(".landmark").length===0`));
   await tapSel('[data-layer="open"]',mobile); await tapSel('[data-layer="competition"]',mobile);
   check(label+" competition toggle (none audited)",/Competition ON/.test(await text())); await tapSel('[data-layer="competition"]',mobile);
   await cdp.shot(label+"-10-layers.png");
   await tapSel('[data-tab="labs"]',mobile); await tapSel('[data-checker="sutherland-andrew"]',mobile); t=await text();
   check(label+" 6A credited photo",/Ken Richardson/.test(t)&&/CC BY-SA 4.0/.test(t)&&(await cdp.eval(`document.querySelector(".photo")?.naturalWidth>0`)));
   await cdp.shot(label+"-10b-checker.png");
   check(label+" primary links present",await cdp.eval(`[...document.querySelectorAll("a")].some(a=>a.href.includes("math.mit.edu"))`));
   await tapSel('[data-tab="labs"]',mobile); await tapSel('[data-collection]',mobile); t=await text();
   check(label+" collection 41+grouped, honest role",/41 PUBLISHED/.test(t)&&/62 listed/.test(t)&&/Not an Anthropic lab entry/.test(t)&&(await cdp.eval(`document.querySelectorAll(".card .row").length`))>=41);
   await cdp.shot(label+"-11-collection.png");
   await tapSel('[data-tab="claims"]',mobile); await tapSel('[data-claim-open="equational-theories-2025"]',mobile); t=await text();
   check(label+" ETP classical automation partial",/Classical automation/.test(t)&&/Partial/.test(t)&&/Human \+ blueprint/.test(t)&&!/AI-discovered/.test(t));
   await cdp.shot(label+"-12-etp.png");
   check(label+" no horizontal overflow",await cdp.eval(`document.documentElement.scrollWidth<=innerWidth+1`));
   check(label+" no external resources",await cdp.eval(`performance.getEntriesByType("resource").every(r=>r.name.startsWith(location.origin))`),
     await cdp.eval(`performance.getEntriesByType("resource").filter(r=>!r.name.startsWith(location.origin)).map(r=>r.name).join(" ")`));
  }
  await run("phone",390,844,true);
  await run("desktop",1440,900,false);
  check("no page errors",!cdp.errors.length,cdp.errors.join(" | "));
 } finally { chrome.kill(); server.kill(); }
 const failed=results.filter(r=>!r.ok);
 console.log(`\n${results.length-failed.length}/${results.length} checks passed`);
 if(failed.length){console.log("FAILED:\n"+failed.map(f=>" - "+f.name+" — "+f.detail).join("\n"));process.exit(1)}
}
main().catch(e=>{console.error(e);process.exit(2)});
