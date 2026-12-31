"use strict";
(()=> {
 const $=id=>document.getElementById(id),code=$("code"),out=$("console"),metrics=$("metrics"),status=$("status"),canvas=$("canvas"),ctx=canvas.getContext("2d");
 const data=JSON.parse($("examplesData").textContent);
 const engine=$("engine").textContent;
 let language="cn",worker=null,timer=null,blobUrl=null,runGeneration=0,result=null,view="console",dirty=false;
 const messages={
  ready:["就绪。点击运行或按 Ctrl/⌘ + Enter。","Ready. Click Run or Ctrl/⌘ + Enter."],
  working:["运行中…","Running…"],checking:["检查中…","Checking…"],done:["执行完成","Completed"],checked:["语法检查通过","Syntax check passed"],error:["程序错误","Program error"],stopped:["已停止执行","Stopped"],timeout:["运行超过看门狗限制，已停止。","Watchdog deadline exceeded. Worker terminated."],invalid:["无法加载源码：文件过大或不是 UTF-8 文件。","Cannot load source: file too large or not UTF-8."],linkLoaded:["已从分享链接导入源码，尚未运行。","Source loaded from share link; not executed."],linkError:["分享链接无效，未修改代码。","Invalid share link; code not changed."],tooLong:["源码超过 6 KiB，使用导出功能。","Source exceeds 6 KiB. Export a file instead."],copyOk:["已复制链接。","Link copied."],copyFail:["无法自动复制，请手动选择链接。","Copy unavailable. Select the link manually."],loadPrompt:["覆盖当前编辑器内容？未导出的编辑内容会被替换。","Replace current editor contents? Unsaved edits will be replaced."],visualEmpty:["运行包含 scene 的示例查看 3D 画面。","Run a scene script to view 3D output."],visualHint:["拖动旋转视角，滚轮缩放。","Drag to orbit, wheel to zoom."],gameHint:["WASD / 方向键 · 到达目标 · R 重置","WASD / arrows · Reach the goal · R resets"],gameWon:["已到达目标！","GOAL REACHED!"],hostLink:["此链接将打开外部网站。继续？","This link opens an external website. Continue?"],noWorker:["浏览器无法启动 Web Worker；没有回退到主线程。","Worker could not start; no main-thread fallback."],noUi:["运行含 ui 模块的程序查看界面。","Run a script using the ui module to view its interface."]};
 const T=k=>(messages[k]??[k,k])[language==="cn"?0:1];
 const setStatus=s=>{status.textContent=T(s)};
 const setOutput=(s,error=false)=>{out.textContent=s;out.classList.toggle("error",error)};
 const refreshPosition=()=>{let cur=code.selectionStart,pre=code.value.slice(0,cur),last=pre.lastIndexOf("\n");$("position").textContent="Ln "+(pre.split("\n").length)+", Col "+(cur-last);$("size").textContent=code.value.length+" / 49152"};
 const refreshLines=()=>{let n=code.value.split("\n").length;$("gutter").textContent=Array.from({length:n},(_,i)=>i+1).join("\n");$("gutter").scrollTop=code.scrollTop;refreshPosition()};
 const setCode=(source,mark=false)=>{if(source.length>49152){setStatus("invalid");return false}code.value=source;dirty=mark;refreshLines();setStatus("ready");return true};
 function rebuildExamples(){let selection=$("examples").value;while($("examples").options.length>1)$("examples").remove(1);for(let ex of data){let opt=document.createElement("option");opt.value=ex.id;opt.textContent=language==="cn"?ex.cn:ex.en;$("examples").append(opt)}$("examples").value=selection}
 function updateLang(){document.documentElement.lang=language==="cn"?"zh-Hans":"en";for(let el of document.querySelectorAll("[data-cn][data-en]"))el.textContent=el.dataset[language];rebuildExamples();if(!worker)setStatus("ready");if(!result)setOutput(T("ready"));renderVisual();if(result)renderUi(result.window)}
 $("lang").addEventListener("click",()=>{language=language==="cn"?"en":"cn";updateLang()});
 code.addEventListener("input",()=>{dirty=true;refreshLines()});code.addEventListener("scroll",()=>{$("gutter").scrollTop=code.scrollTop});
 for(let event of ["click","keyup","select"])code.addEventListener(event,refreshPosition);
 code.addEventListener("keydown",e=>{if(e.key==="Tab"){e.preventDefault();let a=code.selectionStart,b=code.selectionEnd;code.setRangeText("    ",a,b,"end");dirty=true;refreshLines()}else if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();start("run")}});
 function tab(name){
  view=name;for(let [n,button,panel] of [["console","tabConsole","consolePanel"],["visual","tabVisual","visualPanel"],["ui","tabUI","uiPanel"]]){$(button).setAttribute("aria-selected",String(n===name));$(panel).hidden=n!==name}
  if(name==="visual")renderVisual();
 }
 for(let [n,b] of [["console","tabConsole"],["visual","tabVisual"],["ui","tabUI"]])$(b).addEventListener("click",()=>tab(n));
 $("loadExample").addEventListener("click",()=>{let ex=data.find(x=>x.id===$("examples").value);if(!ex)return;if(dirty&&!confirm(T("loadPrompt")))return;stop(false);setCode(ex.source);clearResult();setOutput(T("ready"));tab("console")});
 $("run").onclick=()=>start("run");$("check").onclick=()=>start("check");$("stop").onclick=()=>stop(true);
 function controls(active){$("run").disabled=active;$("check").disabled=active;$("stop").disabled=!active}
 function release(){
  if(worker){worker.terminate();worker=null}if(timer){clearTimeout(timer);timer=null}if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null}controls(false);
 }
 function stop(announce){runGeneration++;release();if(announce){setStatus("stopped");setOutput(T("stopped"));metrics.textContent="Worker terminated"}}
 function clearResult(){result=null;geometry=[];game=null;player=null;keys.clear();$("gameControls").hidden=true;renderUi(null);renderVisual()}
 function start(action){
  if(worker)return;clearResult();setStatus(action==="run"?"working":"checking");setOutput(T(action==="run"?"working":"checking"));tab("console");controls(true);
  const source=code.value,gen=++runGeneration,startTime=performance.now();
  try{blobUrl=URL.createObjectURL(new Blob([engine],{type:"text/javascript"}));worker=new Worker(blobUrl)}catch(err){release();setStatus("error");setOutput(T("noWorker"),true);return}
  worker.onmessage=e=>{
   if(gen!==runGeneration)return;const r=e.data;release();
   if(!r||typeof r.ok!=="boolean"){setStatus("error");setOutput("Invalid worker result.",true);return}
   if(!r.ok){setStatus("error");setOutput(String(r.error||"Execution error"),true);metrics.textContent="MC1271 Web · "+(r.code??"error");highlightError(r.line,r.column);return}
   setStatus(action==="run"?"done":"checked");setOutput(r.output||"(no output)");
   metrics.textContent=(r.steps||0).toLocaleString()+" steps · "+Math.round(performance.now()-startTime)+" ms · Safe Mode";
   if(action==="run"){result=r;loadVisual(r);renderUi(r.window);if(r.triangles?.length||r.game)tab("visual");else if(r.window)tab("ui")}
  };
  worker.onerror=()=>{if(gen!==runGeneration)return;release();setStatus("error");setOutput(T("noWorker"),true)};
  timer=setTimeout(()=>{if(gen!==runGeneration)return;stop(false);setStatus("error");setOutput(T("timeout"),true);metrics.textContent="Watchdog: 2000 ms"},2000);
  worker.postMessage({source,action});
 }
 function highlightError(line,column){if(!Number.isInteger(line)||line<1)return;let rows=code.value.split("\n"),index=0;for(let i=0;i<Math.min(rows.length,line-1);i++)index+=rows[i].length+1;index=Math.min(code.value.length,index+Math.max(0,(column||1)-1));code.setSelectionRange(index,Math.min(index+1,code.value.length));code.scrollTop=Math.max(0,(line-4)*23);refreshPosition()}
 $("import").onclick=()=>$("file").click();
 $("file").addEventListener("change",async()=>{let f=$("file").files[0];$("file").value="";if(!f)return;if(f.size>196608){setStatus("invalid");return}try{const s=new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer());if(s.length>49152)throw Error("limit");if(dirty&&!confirm(T("loadPrompt")))return;stop(false);setCode(s,true);clearResult();setOutput(T("ready"));tab("console")}catch{setStatus("invalid")}});
 $("export").onclick=()=>{let url=URL.createObjectURL(new Blob([code.value],{type:"text/plain;charset=utf-8"}));let a=document.createElement("a");a.href=url;a.download="main.mc1271";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);dirty=false};
 function b64(bytes){let s="";for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
 function unb64(s){if(s.length>8192||!/^[A-Za-z0-9_-]+$/.test(s))throw Error("invalid");let b=atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"="));return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(b,c=>c.charCodeAt(0)))}
 $("share").onclick=()=>{const bytes=new TextEncoder().encode(code.value);if(bytes.length>6144){setStatus("tooLong");return}let url=new URL(location.href);url.search="";url.hash="code="+b64(bytes);$("shareUrl").value=url.href;$("shareStatus").textContent="";$("shareDialog").showModal()};
 $("closeShare").onclick=()=>$("shareDialog").close();
 $("copyLink").onclick=async()=>{let url=$("shareUrl");try{await navigator.clipboard.writeText(url.value);$("shareStatus").textContent=T("copyOk")}catch{url.focus();url.select();$("shareStatus").textContent=T("copyFail")}};
 function checkFragment(){const hash=location.hash;if(!hash)return false;if(!hash.startsWith("#code="))return false;try{const s=unb64(hash.slice(6));if(new TextEncoder().encode(s).length>6144||s.length>49152)throw Error("limit");setCode(s,true);setOutput(T("linkLoaded"));setStatus("ready");return true}catch{setOutput(T("linkError"),true);return false}}
 function renderUi(spec){
  const box=$("uiPreview");box.replaceChildren();if(!spec){let p=document.createElement("p");p.textContent=T("noUi");box.append(p);return}
  let h=document.createElement("h2");h.textContent=spec.title||"MC1271 Script";box.append(h);
  for(let item of spec.elements??[]){if(item.link){let a=document.createElement("button");a.textContent=item.text;a.type="button";a.title=item.link;a.onclick=()=>{let u;try{u=new URL(item.link)}catch{return}if(u.protocol!=="https:"||u.username||u.password)return;if(confirm(T("hostLink")+"\n"+u.href))window.open(u.href,"_blank","noopener,noreferrer")};box.append(a,document.createElement("br"))}
   else{let p=document.createElement("p");p.textContent=item.text;if(Number.isInteger(item.color))p.style.color=toCss(item.color);box.append(p)}}
 }
 const toCss=n=>"#"+(Math.floor(n/256)>>>0).toString(16).padStart(6,"0");
 let geometry=[],game=null,player=null,won=false,keys=new Set(),yaw=.72,tilt=.58,zoom=1,drag=null,raf=0,last=0;
 function loadVisual(r){geometry=Array.isArray(r.triangles)?r.triangles.slice(0,4096):[];game=r.game??null;player=game?game.spawn.slice():null;won=false;keys.clear();yaw=.72;tilt=.58;zoom=1;$("gameControls").hidden=!game;renderVisual();}
 function resetGame(){if(game){player=game.spawn.slice();won=false;keys.clear();renderVisual()}}
 $("resetGame").onclick=resetGame;
 const allowedKey=k=>({ArrowUp:"w",ArrowDown:"s",ArrowLeft:"a",ArrowRight:"d"})[k]??k.toLowerCase();
 canvas.addEventListener("keydown",e=>{if(!game)return;let k=allowedKey(e.key);if(["w","a","s","d"].includes(k)){e.preventDefault();keys.add(k);animate()}else if(k==="r"){e.preventDefault();resetGame()}});
 canvas.addEventListener("keyup",e=>{keys.delete(allowedKey(e.key))});canvas.addEventListener("blur",()=>keys.clear());window.addEventListener("blur",()=>keys.clear());
 for(let btn of $("gameControls").querySelectorAll("[data-key]")){const k=btn.dataset.key;btn.addEventListener("pointerdown",e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);keys.add(k);animate()});for(let ev of ["pointerup","pointercancel","lostpointercapture"])btn.addEventListener(ev,()=>keys.delete(k));btn.addEventListener("keydown",e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();keys.add(k);animate()}});btn.addEventListener("keyup",()=>keys.delete(k))}
 canvas.addEventListener("pointerdown",e=>{canvas.focus();canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]});
 canvas.addEventListener("pointermove",e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.01;tilt=Math.max(-1.4,Math.min(1.4,tilt+(e.clientY-drag[1])*.01));drag=[e.clientX,e.clientY];renderVisual()});
 for(let ev of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(ev,()=>drag=null);
 canvas.addEventListener("wheel",e=>{e.preventDefault();zoom=Math.min(3,Math.max(.4,zoom*Math.exp(-e.deltaY*.001)));renderVisual()},{passive:false});
 function animate(){if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}}
 function frame(now){raf=0;if(!game||!player||won||!keys.size||view!=="visual")return;let dt=Math.min(.06,(now-last)/1000);last=now;
  let dx=(keys.has("d")?1:0)-(keys.has("a")?1:0),dz=(keys.has("w")?1:0)-(keys.has("s")?1:0);
  let len=Math.hypot(dx,dz)||1,step=game.speed*dt/len;dx*=step;dz*=step;
  const blocked=(x,z)=>game.walls.some(w=>Math.abs(x-w.c[0])<w.size[0]/2+.28&&Math.abs(z-w.c[2])<w.size[2]/2+.28);
  let nx=Math.max(-game.bounds,Math.min(game.bounds,player[0]+dx));if(!blocked(nx,player[2]))player[0]=nx;
  let nz=Math.max(-game.bounds,Math.min(game.bounds,player[2]+dz));if(!blocked(player[0],nz))player[2]=nz;
  if(Math.hypot(player[0]-game.goal[0],player[2]-game.goal[2])<.6)won=true;
  renderVisual();if(keys.size&&!won)raf=requestAnimationFrame(frame);
 }
 function cube(c,size,color){let v=[];for(let z of [-1,1])for(let[x,y]of[[-1,-1],[1,-1],[1,1],[-1,1]])v.push([c[0]+x*size[0]/2,c[1]+y*size[1]/2,c[2]+z*size[2]/2]);let ids=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5],a=[];for(let i=0;i<ids.length;i+=3)a.push({a:v[ids[i]],b:v[ids[i+1]],c:v[ids[i+2]],rgba:color});return a}
 function renderVisual(){
  if(!ctx)return;let w=canvas.width,h=canvas.height;ctx.fillStyle="#071427";ctx.fillRect(0,0,w,h);
  let mesh=geometry.slice();if(game&&player){mesh.push(...cube([player[0],player[1]+.45,player[2]],[.55,.9,.55],0xffdb40ff));mesh.push(...cube([game.goal[0],game.goal[1]+.4,game.goal[2]],[.65,.8,.65],0x57e650ff))}
  if(!mesh.length){ctx.fillStyle="#8ea5bd";ctx.font="16px system-ui";ctx.textAlign="center";ctx.fillText(T("visualEmpty"),w/2,h/2);$("visualHint").textContent=T("visualEmpty");return}
  let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let t of mesh)for(let p of [t.a,t.b,t.c])for(let i=0;i<3;i++){min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i])}
  let center=min.map((n,i)=>(n+max[i])/2),span=Math.max(1,Math.hypot(...max.map((n,i)=>n-min[i])));if(game){center=[(game.spawn[0]+game.goal[0])/2,0.5,(game.spawn[2]+game.goal[2])/2];span=Math.min(span,Math.max(10,Math.min(24,game.bounds*1.35)));}let scale=Math.min(w,h)*.86*zoom/span;
  function rot(p){let [x,y,z]=p.map((v,i)=>v-center[i]),c=Math.cos(yaw),s=Math.sin(yaw),x1=x*c+z*s,z1=z*c-x*s,ct=Math.cos(tilt),st=Math.sin(tilt);return[x1,y*ct-z1*st,y*st+z1*ct]}
  const project=p=>{let k=span*2.5/(span*2.5-p[2]);return [w/2+p[0]*scale*k,h/2-p[1]*scale*k]};
  let faces=mesh.map(t=>({a:rot(t.a),b:rot(t.b),c:rot(t.c),rgba:t.rgba??0x32cde7ff,ground:game&&Math.max(t.a[1],t.b[1],t.c[1])<=.15})).sort((a,b)=>a.ground!==b.ground?(a.ground?-1:1):a.a[2]+a.b[2]+a.c[2]-b.a[2]-b.b[2]-b.c[2]);
  for(let t of faces){let a=t.a,b=t.b,c=t.c,u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);if(l<1e-7)continue;let light=.28+.72*Math.abs((n[0]*-.4+n[1]*.6+n[2])/(l*Math.hypot(.4,.6,1)));let p=[project(a),project(b),project(c)];let color=[24,16,8].map(s=>Math.round((Math.floor(t.rgba/2**s)%256)*light));ctx.fillStyle="rgb("+color.join(",")+")";ctx.beginPath();ctx.moveTo(...p[0]);ctx.lineTo(...p[1]);ctx.lineTo(...p[2]);ctx.closePath();ctx.fill();ctx.strokeStyle="rgba(160,220,240,.15)";ctx.lineWidth=.65;ctx.stroke()}
  ctx.fillStyle="#d3edff";ctx.font="14px system-ui";ctx.textAlign="left";ctx.fillText(geometry.length.toLocaleString()+" triangles",12,23);
  if(game&&player){ctx.fillStyle=won?"#76ffbe":"#fff";ctx.fillText(won?T("gameWon"):Math.hypot(player[0]-game.goal[0],player[2]-game.goal[2]).toFixed(2)+" m",12,45)}
  $("visualHint").textContent=game?(won?T("gameWon"):T("gameHint")):T("visualHint");
 }
 rebuildExamples();setCode(data[0].source);if(!checkFragment())setOutput(T("ready"));renderVisual();controls(false);
 window.addEventListener("hashchange",()=>{if(!location.hash.startsWith("#code="))return;if(dirty&&!confirm(T("loadPrompt")))return;stop(false);clearResult();checkFragment();tab("console")});
})();