"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),http=require("node:http"),cp=require("node:child_process"),assert=require("node:assert/strict");
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),root=__dirname;
async function wait(fn,message,ms=15000){const end=Date.now()+ms;let value;while(Date.now()<end){try{value=await fn();if(value)return value}catch{}await sleep(100)}throw Error(message)}
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"mc1271-web-browser-")),downloads=path.join(profile,"downloads");fs.mkdirSync(downloads);
 const localRequests=[];
 const server=http.createServer((req,res)=>{localRequests.push(req.url);if(req.url==="/playground"||req.url==="/playground/"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":fs.readFileSync(path.join(root,"csp.txt"),"utf8"),"X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});res.end(fs.readFileSync(path.join(root,"index.html")))}else{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const url="http://127.0.0.1:"+server.address().port+"/playground";
 const browser=process.argv[2]||"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
 const p=cp.spawn(browser,["--headless=new","--disable-gpu","--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--disable-sync","--remote-debugging-port=0","--window-size=1365,900","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:["ignore","ignore","pipe"]});
 let socket;let stderr="";p.stderr.on("data",x=>stderr+=x);let cnt=0;
 try{
  const active=path.join(profile,"DevToolsActivePort");await wait(()=>fs.existsSync(active),"Chrome devtools unavailable",30000);
  const port=fs.readFileSync(active,"utf8").split(/\r?\n/)[0];
  let targets=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();const target=targets.find(x=>x.type==="page");assert(target);
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j});let id=0;const pending=new Map,network=[],errors=[],dialogs=[];
  socket.onmessage=ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const f=pending.get(m.id);pending.delete(m.id);m.error?f.reject(Error(m.error.message)):f.resolve(m.result)}else if(m.method==="Network.requestWillBeSent")network.push(m.params.request.url);else if(m.method==="Runtime.exceptionThrown")errors.push(m.params.exceptionDetails.text+" "+(m.params.exceptionDetails.exception?.description??""));else if(m.method==="Page.javascriptDialogOpening"){dialogs.push(m.params.message);send("Page.handleJavaScriptDialog",{accept:true}).catch(()=>{})}};
  function send(method,params={}){const n=++id;return new Promise((resolve,reject)=>{pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));setTimeout(()=>{if(pending.has(n)){pending.delete(n);reject(Error("CDP timeout "+method))}},15000)})}
  const ev=async expr=>{const r=await send("Runtime.evaluate",{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
  async function setSource(source){await ev(`document.getElementById('code').value=${JSON.stringify(source)}; document.getElementById('code').dispatchEvent(new Event('input')); true`)}
  async function run(source,expected){if(source!==null)await setSource(source);await ev("document.getElementById('run').click(); true");await wait(async()=>String(await ev("document.getElementById('console').textContent")).includes(expected),"Missing output: "+expected);cnt++;console.log("PASS browser output",expected)}
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable");await send("Page.navigate",{url});
  await wait(async()=>await ev("document.readyState==='complete'&&document.getElementById('code').value.startsWith('mc1271')"),"Page did not initialize");
  console.log("PASS page under strict CSP");cnt++;
  await run(null,"Sum: 5050");
  await run('mc1271\nimport io;\nio.print("<img src=https://example.invalid/test onerror=alert(1)>");',"<img src=https://example.invalid/test");
  assert.equal(await ev("document.querySelectorAll('img').length"),0);cnt++;console.log("PASS XSS text only");
  await run('mc1271\nimport shell;\nshell.run("cmd.exe",[]);',"Host network and shell are disabled");
  await run("mc1271\nwhile(true){}","Execution budget exceeded");
  await setSource("mc1271\nwhile(true){}");await ev("document.getElementById('run').click();document.getElementById('stop').click();true");await wait(async()=>String(await ev("document.getElementById('console').textContent")).includes("已停止"),"Stop failed");cnt++;console.log("PASS terminate worker");
  await setSource('mc1271\nimport io;\nio.print("share 中文");');
  await ev("document.getElementById('check').click(); true");await wait(async()=>String(await ev("document.getElementById('console').textContent")).includes("Syntax and references OK"),"Check failed");cnt++;console.log("PASS syntax check");
  await ev("document.getElementById('share').click(); true");
  const share=await ev("document.getElementById('shareUrl').value");assert(share.startsWith(url+"#code="));await send("Page.navigate",{url:share});await send("Page.reload",{ignoreCache:true});
  await wait(async()=>String(await ev("document.getElementById('code')?.value")).includes("share 中文"),"Share link did not load");
  assert(!(await ev("document.getElementById('console').textContent")).includes("share 中文"));cnt++;console.log("PASS share fragment roundtrip and no autorun");
  await run(null,"share 中文");
  const importFile=path.join(profile,"import.mc1271");fs.writeFileSync(importFile,'mc1271\nimport io;\nio.print("imported");');
  await send("DOM.enable");const doc=await send("DOM.getDocument");let f=await send("DOM.querySelector",{nodeId:doc.root.nodeId,selector:"#file"});
  await send("DOM.setFileInputFiles",{nodeId:f.nodeId,files:[importFile]});await wait(async()=>String(await ev("document.getElementById('code').value")).includes("imported"),"Import failed");cnt++;console.log("PASS file import");
  await send("Page.setDownloadBehavior",{behavior:"allow",downloadPath:downloads});await ev("document.getElementById('export').click();true");await wait(()=>fs.existsSync(path.join(downloads,"main.mc1271")),"Export file absent");assert.equal(fs.readFileSync(path.join(downloads,"main.mc1271"),"utf8"),fs.readFileSync(importFile,"utf8"));cnt++;console.log("PASS local file export");
  await ev("document.getElementById('examples').value='game';document.getElementById('loadExample').click();true");await run(null,"Reach the green goal");
  assert.equal(await ev("document.getElementById('visualPanel').hidden"),false);
  let pixels=await ev(`(()=>{let c=document.getElementById('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let red=0,green=0,magenta=0;for(let i=0;i<d.length;i+=16){let[r,g,b]=d.slice(i,i+3);if(r>g*2&&r>b*2&&r>60)red++;if(g>r*2&&g>b*1.3&&g>60)green++;if(r>g*1.5&&b>g*1.5&&b>60)magenta++}return{red,green,magenta}})()`);
  assert(pixels.red>20&&pixels.green>20&&pixels.magenta>20,JSON.stringify(pixels));cnt++;console.log("PASS browser real RGB rendering",pixels);
  const before=await ev("document.getElementById('canvas').toDataURL()");
  await ev("document.getElementById('canvas').focus();document.getElementById('canvas').dispatchEvent(new KeyboardEvent('keydown',{key:'w',bubbles:true}));true");
  await sleep(400);
  await ev("document.getElementById('canvas').dispatchEvent(new KeyboardEvent('keyup',{key:'w',bubbles:true}));true");
  const after=await ev("document.getElementById('canvas').toDataURL()");assert.notEqual(before,after,"Game did not move");cnt++;console.log("PASS keyboard movement in real canvas game");
  let shot=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});fs.writeFileSync(path.join(root,"playground-desktop.png"),Buffer.from(shot.data,"base64"));
  await run('mc1271\nimport ui;\nimport color;\nui.title("Safe UI");ui.text_color("<script>alert(1)</script>",color.rgb(255,20,10));',"no output");
  assert.equal(await ev("document.getElementById('uiPreview').textContent"),"Safe UI<script>alert(1)</script>");assert.equal(await ev("document.getElementById('uiPanel').hidden"),false);cnt++;console.log("PASS UI preview literal text");
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await sleep(250);let dims=await ev("({scroll:document.documentElement.scrollWidth,width:window.innerWidth})");assert(dims.scroll<=dims.width+1,JSON.stringify(dims));let mobile=await send("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(root,"playground-mobile.png"),Buffer.from(mobile.data,"base64"));cnt++;console.log("PASS responsive mobile width",dims);
  const external=network.filter(x=>!x.startsWith(url)&&!x.startsWith("blob:")&&!x.startsWith("data:")&&!x.startsWith("http://127.0.0.1:"+server.address().port+"/favicon.ico"));
  assert.equal(external.length,0,JSON.stringify(external));assert.equal(errors.length,0,JSON.stringify(errors));cnt++;console.log("PASS zero external page network requests, zero JS runtime exceptions",JSON.stringify({pageRequests:network,localRequests}));
  console.log(JSON.stringify({browserPass:cnt,pixels,external:external.length,errors:errors.length}));
 }finally{if(socket)socket.close();p.kill();server.close();await sleep(400);try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100})}catch{}}
})().catch(e=>{console.error(e);process.exitCode=1});
