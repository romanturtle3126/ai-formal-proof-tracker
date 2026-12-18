/* Fast start: the skeleton in index.html paints first; the ~2 MB data
   bundle and the app are loaded only after that first frame, in order.
   The detail bundle (manuscripts and challenge configs, ~2 MB) loads
   after the app has rendered; screens that need it show a loading line
   and refresh themselves when it arrives. Everything is local: no network. */
"use strict";
(function(){
 const CORE=["vendor/katex/katex.min.js","js/config.js","js/icons.js","data.js","js/app.js"];
 const DETAIL="data-detail.js";
 function load(src){return new Promise((ok,fail)=>{const s=document.createElement("script");
  s.src=src;s.async=false;s.onload=ok;s.onerror=()=>fail(new Error("Could not load "+src));document.body.appendChild(s)})}
 function fail(e){document.getElementById("app").innerHTML=
  `<div class="scroll"><div class="head"><h1>Could not start</h1><div class="sub">${String(e.message).replace(/[<>&]/g,"")}. Rebuild with npm run build.</div></div></div>`}
 const start=()=>CORE.reduce((p,src)=>p.then(()=>load(src)),Promise.resolve())
  .then(()=>new Promise(r=>setTimeout(r,0)))
  .then(()=>load(DETAIL))
  .then(()=>window.__TRACKER_DETAIL_READY__&&window.__TRACKER_DETAIL_READY__())
  .catch(fail);
 /* Two frames: the first schedules paint, the second runs after it. */
 let started=false;const once=()=>{if(!started){started=true;start()}};
 requestAnimationFrame(()=>requestAnimationFrame(once));
 setTimeout(once,400); /* background tabs pause animation frames */
})();
