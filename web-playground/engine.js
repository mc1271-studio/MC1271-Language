/* MC1271 Web Playground compatible interpreter, adapted from the public 0.8.0 grammar.
 * Deliberately no eval, Function, WASM dynamic loading, host shell, fetch, filesystem or DOM access.
 * Web subset uses finite IEEE-754 numbers rather than System.Decimal.
 */
"use strict";
(function (root) {
const LIMIT={source:49152,tokens:12000,steps:250000,output:32768,text:8192,chars:2000000,depth:48,expr:128,data:100000,triangles:4096};
class MCError extends Error{
 constructor(t,msg,code="MC2000"){super(msg);this.line=t?.line??1;this.column=t?.col??1;this.code=code;}
 format(){return this.line+":"+this.column+": ["+this.code+"] "+this.message;}
}
const fail=(t,m,c)=>{throw new MCError(t,m,c)};
function lex(src){
 if(typeof src!=="string"||src.length>LIMIT.source)fail(null,"Source limit exceeded (48 Ki UTF-16 units).","MC1001");
 src=src.replace(/^\uFEFF/,"");
 const nl=src.indexOf("\n"), first=nl<0?src:src.slice(0,nl);
 if(first.replace(/[\r \t]+$/,"")!=="mc1271")fail(null,"First line must be mc1271.","MC1001");
 let i=nl<0?src.length:nl,line=1,col=7,out=[];
 const step=()=>{const c=src[i++]; if(c==="\n"){line++;col=1}else col++;return c};
 const tok=(k,v,l,c)=>{out.push({k,v,line:l,col:c});if(out.length>LIMIT.tokens)fail({line:l,col:c},"Token limit exceeded.","MC1001")};
 while(i<src.length){
  let c=src[i],l=line,a=col;
  if(/[\r\n\t ]/.test(c)){step();continue}
  if(src.startsWith("//",i)){while(i<src.length&&src[i]!=="\n")step();continue}
  if(src.startsWith("/*",i)){step();step();let level=1;while(i<src.length&&level){
   if(src.startsWith("/*",i)){step();step();if(++level>16)fail({line:l,col:a},"Comment nesting limit exceeded.","MC1001")}
   else if(src.startsWith("*/",i)){step();step();level--}else step()
  }if(level)fail({line:l,col:a},"Unclosed comment.","MC1001");continue}
  if(c==='"'){
   step();let v="",done=false;
   while(i<src.length){let x=step();if(x==='"'){done=true;break}if(x==="\n"||x==="\r")fail({line:l,col:a},"Newline in string.","MC1001");
    if(x==="\\"){const y=step();const esc={n:"\n",r:"\r",t:"\t",'"':'"', "\\":"\\"};if(!Object.hasOwn(esc,y))fail({line:l,col:a},"Unknown string escape.","MC1001");x=esc[y]}
    v+=x;if(v.length>LIMIT.text)fail({line:l,col:a},"Text literal limit exceeded.","MC1001")
   }if(!done)fail({line:l,col:a},"Unclosed string.","MC1001");tok("str",v,l,a);continue;
  }
  if(/[A-Za-z_]/.test(c)){let v=step();while(i<src.length&&/[A-Za-z0-9_]/.test(src[i]))v+=step();if(v.length>256)fail({line:l,col:a},"Name too long.","MC1001");tok("id",v,l,a);continue}
  if(/[0-9]/.test(c)){let v=step();while(i<src.length&&/[0-9]/.test(src[i]))v+=step();if(src[i]==="."&&/[0-9]/.test(src[i+1]??"")){v+=step();while(i<src.length&&/[0-9]/.test(src[i]))v+=step()}
   const n=Number(v);if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)fail({line:l,col:a},"Number outside web precision limit.","MC1001");tok("num",n,l,a);continue}
  const pair=src.slice(i,i+2);if(["==","!=","<=",">=","+=","-=","*=","/=","%=","&&","||","++","--"].includes(pair)){step();step();tok(pair,pair,l,a);continue}
  if("(){}[];,=+-*/%!<>.?:".includes(c)){step();tok(c,c,l,a);continue}
  fail({line:l,col:a},"Unexpected character '"+c+"'.","MC1001");
 }
 tok("eof","",line,col);return out;
}
const RESERVED=new Set("import as let const fn if else while do for repeat break continue return true false null mc1271 try catch raise assert unless".split(" "));
const MODULES=new Set("io math text time scene test logic uri ui json collections net shell game color calc".split(" "));
const ARITIES=Object.freeze(Object.fromEntries(
 ("io.print:1 game.spawn:3 game.goal:3 game.speed:1 game.bounds:1 game.wall:6 net.get:1 net.post:2 net.status:1 net.head:1 net.content_type:1 shell.run:2 shell.status:2 math.sqrt:1 math.pow:2 math.sin:1 math.cos:1 math.tan:1 math.atan2:2 math.log:1 math.exp:1 math.pi:0 math.e:0 math.lerp:3 math.trunc:1 math.abs:1 math.min:2 math.max:2 math.round:1 math.clamp:3 math.floor:1 math.ceil:1 math.sign:1 text.starts_with:2 text.ends_with:2 text.index_of:2 text.slice:3 text.to_number:1 text.is_empty:1 text.length:1 text.upper:1 text.lower:1 text.contains:2 text.trim:1 text.replace:3 time.steps:0 collections.list:0 collections.map:0 collections.kind:1 collections.count:1 collections.get:2 collections.set:3 collections.remove:2 collections.has:2 collections.append:2 json.parse:1 json.stringify:1 json.null_value:0 json.is_null:1 uri.is_https:1 uri.host:1 uri.path:1 uri.normalize:1 uri.escape:1 ui.title:1 ui.size:2 ui.text:1 ui.link:2 ui.clear:0 ui.text_color:2 logic.xor:2 test.eq:2 test.ok:1 scene.clear:0 scene.obj:1 scene.count:0 scene.triangle:9 scene.box:6 scene.color:1 scene.color_reset:0 color.rgb:3 color.rgba:4 color.red:1 color.green:1 color.blue:1 color.alpha:1 color.mix:3 color.css:1 color.luma:1 calc.degrees:1 calc.radians:1 calc.hypot:2 calc.distance3:6 calc.mod:2 calc.percent:2 calc.map:5 calc.factorial:1 calc.gcd:2 calc.lcm:2 calc.is_integer:1 calc.in_range:3").split(" ").map(s=>{const [k,v]=s.split(":");return[k,Number(v)]})
));
const prec={"||":1,"&&":2,"==":3,"!=":3,"<":4,"<=":4,">":4,">=":4,"+":5,"-":5,"*":6,"/":6,"%":6};
const assignment=new Set(["=","+=","-=","*=","/=","%=","++","--"]);
class Parser{
 constructor(s){this.ts=lex(s);this.i=0;this.depth=0;this.nodes=0;this.loop=0;this.fn=false;this.imports=new Set;this.fns=new Map}
 t(){return this.ts[this.i]??this.ts[this.ts.length-1]}
 is(k){const t=this.t();return t.k===k||(t.k==="id"&&t.v===k)}
 take(){return this.ts[this.i++]}
 eat(k){return this.is(k)?this.take():null}
 need(k){if(!this.is(k))fail(this.t(),"Expected '"+k+"'. Found "+String(this.t().v)+".","MC1002");return this.take()}
 name(){const t=this.need("id");if(RESERVED.has(t.v))fail(t,"Reserved word cannot be a name.","MC1002");return t}
 down(t,run){if(++this.depth>LIMIT.depth)fail(t,"Syntax nesting limit exceeded.","MC1002");try{return run()}finally{this.depth--}}
 parse(){
  while(this.eat("import")){
   if(this.is("str"))fail(this.t(),"Relative imports require the desktop project runner; Web Playground is single-file.","MC1101");
   const t=this.name();this.need(";");if(!MODULES.has(t.v))fail(t,"Unknown SDK module '"+t.v+"'.","MC1101");if(this.imports.has(t.v))fail(t,"Module already imported.","MC1002");this.imports.add(t.v);
  }
  const body=[];
  while(!this.is("eof")){
   if(this.is("import"))fail(this.t(),"Imports must precede code.","MC1002");
   if(this.eat("fn")){let t=this.name(),params=[];this.need("(");if(!this.is(")"))do{let n=this.name();if(params.length>=16||params.includes(n.v))fail(n,"Too many or duplicate parameters.","MC1002");params.push(n.v)}while(this.eat(","));
    this.need(")");this.fn=true;let b=this.block();this.fn=false;if(this.fns.size>=64||this.fns.has(t.v))fail(t,"Too many or duplicate functions.","MC1002");this.fns.set(t.v,{params,b})
   }else body.push(this.statement())
  }
  const tree={body,imports:this.imports,fns:this.fns};
  validate(tree);return tree;
 }
 block(){const t=this.need("{");return this.down(t,()=>{let b=[];while(!this.is("}")&&!this.is("eof"))b.push(this.statement());this.need("}");return b})}
 loopBlock(){this.loop++;try{return this.block()}finally{this.loop--}}
 decl(){let t=this.take(),n=this.name();this.need("=");return{k:t.v,t:n,n:n.v,e:this.expr()}}
 assign(){let t=this.name(),op=this.take();if(!assignment.has(op.k))fail(op,"Expected assignment operator.","MC1002");
  let e=op.k==="++"||op.k==="--"?{k:"lit",t:op,v:1}:this.expr();if(op.k!=="=")e={k:"bin",t:op,v:op.k[0],a:{k:"var",t,v:t.v},b:e};
  return{k:"set",t,n:t.v,e};
 }
 statement(){
  let t=this.t();
  if(this.is("let")||this.is("const")){let d=this.decl();this.need(";");return d}
  if(this.eat("break")||this.eat("continue")){if(!this.loop)fail(t,t.v+" only allowed in loop.","MC1002");this.need(";");return{k:t.v,t}}
  if(this.eat("for")){this.need("(");let init=this.is(";")?null:this.is("let")||this.is("const")?this.decl():this.assign();this.need(";");let e=this.is(";")?null:this.expr();this.need(";");let step=this.is(")")?null:this.assign();this.need(")");return{k:"for",t,init,e,step,body:this.loopBlock()}}
  if(this.eat("repeat")||this.eat("while")){this.need("(");let e=this.expr();this.need(")");return{k:t.v,t,e,body:this.loopBlock()}}
  if(this.eat("do")){let body=this.loopBlock();this.need("while");this.need("(");let e=this.expr();this.need(")");this.need(";");return{k:"do",t,e,body}}
  if(this.eat("return")){if(!this.fn)fail(t,"Return is only allowed in a function.","MC1002");let e=this.is(";")?{k:"lit",t,v:null}:this.expr();this.need(";");return{k:"return",t,e}}
  if(this.eat("try")){let body=this.block();this.need("catch");this.need("(");let n=this.name();this.need(")");return{k:"try",t,n:n.v,body,alt:this.block()}}
  if(this.eat("raise")){let e=this.expr();this.need(";");return{k:"raise",t,e}}
  if(this.eat("assert")){this.need("(");let e=this.expr(),reason=this.eat(",")?this.expr():null;this.need(")");this.need(";");return{k:"assert",t,e,reason}}
  if(this.eat("if")||this.eat("unless")){this.need("(");let e=this.expr();this.need(")");if(t.v==="unless")e={k:"un",t,v:"!",a:e};let body=this.block(),alt=null;if(this.eat("else"))alt=this.is("if")||this.is("unless")?this.down(t,()=>[this.statement()]):this.block();return{k:"if",t,e,body,alt}}
  if(t.k==="id"&&assignment.has(this.ts[this.i+1]?.k)){let a=this.assign();this.need(";");return a}
  let e=this.expr();this.need(";");return{k:"expr",t,e}
 }
 expr(){this.nodes=0;return this.pratt(1)}
 pratt(min){let t=this.t();return this.down(t,()=>{
  if(++this.nodes>LIMIT.expr)fail(t,"Expression size limit exceeded.","MC1002");let x;
  if(this.eat("-")||this.eat("+")||this.eat("!"))x={k:"un",t,v:t.v,a:this.pratt(7)};
  else if(this.eat("(")){x=this.pratt(1);this.need(")")}
  else if(t.k==="num"||t.k==="str"){this.take();x={k:"lit",t,v:t.v}}
  else if(this.eat("true")||this.eat("false")||this.eat("null"))x={k:"lit",t,v:t.v==="null"?null:t.v==="true"};
  else if(this.eat("[")){let args=[];if(!this.is("]"))do{if(args.length>=64)fail(t,"Literal item limit exceeded.","MC1002");args.push(this.pratt(1))}while(this.eat(","));this.need("]");x={k:"list",t,args}}
  else if(this.eat("{")){let args=[];if(!this.is("}"))do{if(args.length>=64)fail(t,"Literal item limit exceeded.","MC1002");let key=this.need("str");this.need(":");args.push([key.v,this.pratt(1)])}while(this.eat(","));this.need("}");x={k:"map",t,args}}
  else{let n=this.name().v,qual=false;if(this.eat(".")){n+="."+this.name().v;qual=true}if(this.eat("(")){let args=[];if(!this.is(")"))do{if(args.length>=16)fail(t,"Argument limit exceeded.","MC1002");args.push(this.pratt(1))}while(this.eat(","));this.need(")");x={k:"call",t,v:n,args}}
   else{if(qual)fail(t,"Module members must be called.","MC1002");x={k:"var",t,v:n}}}
  while(this.eat("[")){let b=this.pratt(1);this.need("]");x={k:"index",t,a:x,b}}
  while((Object.hasOwn(prec,this.t().k)?prec[this.t().k]:0)>=min){let op=this.take();x={k:"bin",t:op,v:op.k,a:x,b:this.pratt(prec[op.k]+1)}}
  if(min===1&&this.eat("?")){let b=this.pratt(1);this.need(":");x={k:"cond",t,a:x,b,c:this.pratt(1)}}
  return x;
 })}
}
function validate(tree){
 const exp=e=>{if(!e)return;if(e.k==="call"){let expected;
  if(e.v.includes(".")){let mod=e.v.split(".")[0];if(!tree.imports.has(mod))fail(e.t,"Import '"+mod+"' first.","MC1101");
   if(!Object.hasOwn(ARITIES,e.v))fail(e.t,"Unknown SDK function '"+e.v+"'.","MC1102");
   if(mod==="net"||mod==="shell")fail(e.t,"Host network and shell are disabled in Web Safe Mode.","MCWEB01");
   expected=ARITIES[e.v];
  }else{let f=tree.fns.get(e.v);if(!f)fail(e.t,"Unknown function '"+e.v+"'.","MC1102");expected=f.params.length}
  if(expected!==e.args.length)fail(e.t,"'"+e.v+"' expects "+expected+" argument(s).","MC1103");
 }
 if(e.a)exp(e.a);if(e.b)exp(e.b);if(e.c)exp(e.c);if(e.args)for(let a of e.args)exp(e.k==="map"?a[1]:a);
 };
 const st=s=>{if(!s)return;exp(s.e);exp(s.reason);st(s.init);st(s.step);for(let b of s.body??[])st(b);for(let b of s.alt??[])st(b)};
 for(let s of tree.body)st(s);for(let f of tree.fns.values())for(let s of f.b)st(s);
}
class Scope{
 constructor(parent=null){this.p=parent;this.v=new Map}
 find(n){return this.v.has(n)?this:this.p?.find(n)}
 get(t,n){const s=this.find(n);if(!s)fail(t,"Unknown variable '"+n+"'.");return s.v.get(n).value}
 let(t,n,value,frozen=false){if(this.v.size>=128||this.v.has(n))fail(t,"Too many or duplicate local variables.");this.v.set(n,{value,frozen})}
 set(t,n,value){const s=this.find(n);if(!s)fail(t,"Unknown variable '"+n+"'.");let p=s.v.get(n);if(p.frozen)fail(t,"Cannot assign to const '"+n+"'.");p.value=value}
}
function number(t,v){if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER)fail(t,"Expected number within Web precision range.","MC2101");return v}
function bool(t,v){if(typeof v!=="boolean")fail(t,"Expected boolean.");return v}
function str(t,v){if(typeof v!=="string")fail(t,"Expected text.");return v}
function kind(x){return x===null?"null":Array.isArray(x)?"list":x instanceof Map?"map":typeof x==="string"?"text":typeof x==="boolean"?"boolean":"number"}
const show=x=>x===null?"null":Array.isArray(x)?"[list]":x instanceof Map?"[map]":String(x);
const eq=(a,b)=>a===b;
const jump=(type,value)=>({type,value});
class VM {
 constructor(tree){this.tree=tree;this.root=new Scope;this.steps=0;this.depth=0;this.calls=0;this.chars=0;this.alloc=0;this.output="";this.triangles=[];this.rgba=null;this.ui={title:null,width:540,height:340,elements:[]};this.game={spawn:null,goal:null,speed:4,bounds:15,walls:[]}}
 tick(t){if(++this.steps>LIMIT.steps)fail(t,"Execution budget exceeded.","MC2201")}
 text(t,x){this.chars+=x.length;if(x.length>LIMIT.text||this.chars>LIMIT.chars)fail(t,"String allocation budget exceeded.","MC2201");return x}
 checked(t,x){let nodes=0,chars=0;const walk=(v,d)=>{this.tick(t);if(++nodes>1024||d>16)fail(t,"Collection size or nesting limit exceeded.");
  if(typeof v==="string")chars+=v.length;else if(Array.isArray(v)){if(v.length>256)fail(t,"Collection item limit exceeded.");for(let a of v)walk(a,d+1)}
  else if(v instanceof Map){if(v.size>256)fail(t,"Collection item limit exceeded.");for(let [k,a] of v){chars+=k.length;walk(a,d+1)}}else if(v!==null&&typeof v!=="boolean")number(t,v);
  if(chars>LIMIT.text)fail(t,"Collection text budget exceeded.")
 };walk(x,0);if((this.alloc+=nodes)>LIMIT.data)fail(t,"Collection allocation budget exceeded.","MC2201");return x}
 exec(body,s){
  for(let st of body){this.tick(st.t);let t=st.t;const e=()=>this.eval(st.e,s);let r;
   switch(st.k){
    case "let":case "const":s.let(t,st.n,e(),st.k==="const");break;
    case "set":s.set(t,st.n,e());break;
    case "expr":e();break;
    case "raise":{let x=str(t,e());if(!x.trim()||x.length>512||/[\x00-\x1f\x7f]/.test(x))fail(t,"Invalid diagnostic text.");fail(t,x,"MC2103");break}
    case "assert":if(!bool(t,e()))fail(t,st.reason?str(t,this.eval(st.reason,s)).slice(0,512):"Assertion failed.","MC2203");break;
    case "try":
     try{r=this.exec(st.body,new Scope(s))}catch(err){if(!(err instanceof MCError)||!["MC2101","MC2102","MC2103"].includes(err.code))throw err;let scope=new Scope(s);scope.let(t,st.n,this.text(t,"["+err.code+"] "+err.message),true);r=this.exec(st.alt,scope)}if(r)return r;break;
    case "return":return jump("return",e());
    case "break":case "continue":return jump(st.k);
    case "if":{let body=bool(t,e())?st.body:st.alt;if(body&&(r=this.exec(body,new Scope(s))))return r;break}
    case "do":do{this.tick(t);r=this.exec(st.body,new Scope(s));if(r?.type==="break")break;if(r?.type==="return")return r}while(bool(t,e()));break;
    case "repeat":case "while":case "for":{let loop=new Scope(s);if(st.init)this.exec([st.init],loop);let left=st.k==="repeat"?number(t,this.eval(st.e,loop)):0;
     if(st.k==="repeat"&&(!Number.isInteger(left)||left<0||left>LIMIT.steps))fail(t,"repeat needs a nonnegative whole count within the execution budget.");
     while(st.k==="repeat"?left-->0:!st.e||bool(t,this.eval(st.e,loop))){this.tick(t);r=this.exec(st.body,new Scope(loop));if(r?.type==="break")break;if(r?.type==="return")return r;if(st.step)this.exec([st.step],loop)}break}
    default:fail(t,"Unknown statement.");
   }
  }
  return null;
 }
 eval(x,s){
  this.tick(x.t);if(++this.depth>192)fail(x.t,"Evaluation nesting limit exceeded.","MC2202");
  let t=x.t,a,b;const E=y=>this.eval(y,s);try{switch(x.k){
   case "lit":return x.v;case "var":return s.get(t,x.v);
   case "un":a=E(x.a);return x.v==="!"?!bool(t,a):x.v==="-"?number(t,-number(t,a)):number(t,a);
   case "cond":return bool(t,E(x.a))?E(x.b):E(x.c);
   case "list":return this.checked(t,x.args.map(E));
   case "map":{let m=new Map;for(let [k,v] of x.args){if(k.length>256||m.has(k))fail(t,"Duplicate or oversized map literal key.");m.set(k,E(v))}return this.checked(t,m)}
   case "index":return this.data(t,"collections.get",[E(x.a),E(x.b)]);
   case "call":return this.call(t,x.v,x.args.map(E));
   case "bin":{
    a=E(x.a);if(x.v==="&&")return bool(t,a)&&bool(t,E(x.b));if(x.v==="||")return bool(t,a)||bool(t,E(x.b));b=E(x.b);
    if(x.v==="=="||x.v==="!=")return x.v==="=="?eq(a,b):!eq(a,b);
    if(x.v==="+"&&(typeof a==="string"||typeof b==="string"))return this.text(t,show(a)+show(b));
    a=number(t,a);b=number(t,b);let o;
    switch(x.v){case "+":o=a+b;break;case "-":o=a-b;break;case "*":o=a*b;break;case "/":if(!b)fail(t,"Division by zero.","MC2102");o=a/b;break;case "%":if(!b)fail(t,"Division by zero.","MC2102");o=a%b;break;case "<":return a<b;case "<=":return a<=b;case ">":return a>b;case ">=":return a>=b;default:fail(t,"Unknown operator.")}
    return number(t,o)
   }default:fail(t,"Unknown expression.");
  }}finally{this.depth--}
 }
 data(t,name,a){
  const idx=(v,len)=>{let n=number(t,v);if(!Number.isInteger(n)||n<0||n>=len)fail(t,"List index out of range.");return n};
  const key=v=>{v=str(t,v);if(v.length>256)fail(t,"Map key too long.");return v};
  const list=v=>{if(!Array.isArray(v))fail(t,"Expected a list.");return v};
  const map=v=>{if(!(v instanceof Map))fail(t,"Expected a map.");return v};
  const check=v=>this.checked(t,v);
  const toPlain=(v,d=0)=>{if(d>16)fail(t,"JSON nesting limit exceeded.");if(v instanceof Map){let p=Object.create(null);for(let[k,x]of v)p[k]=toPlain(x,d+1);return p}return Array.isArray(v)?v.map(x=>toPlain(x,d+1)):v};
  const decodeJson=source=>{
    let p=0,nodes=0;
    const ws=()=>{while(p<source.length&&/[ \t\r\n]/.test(source[p]))p++};
    const need=c=>{ws();if(source[p++]!==c)fail(t,"Invalid JSON.")};
    const text=()=>{ws();if(source[p++]!=='"')fail(t,"Invalid JSON.");let begin=p-1;while(p<source.length){let c=source[p++];if(c==='\\'){p++;continue}if(c==='"'){let v;try{v=JSON.parse(source.slice(begin,p))}catch{fail(t,"Invalid JSON.")};return v}}fail(t,"Invalid JSON.")};
    const val=d=>{this.tick(t);if(++nodes>1024||d>16)fail(t,"JSON size or nesting limit exceeded.");ws();let c=source[p];if(c==='"')return text();
      if(c==='{'){p++;ws();let m=new Map;if(source[p]==='}'){p++;return m}do{let k=key(text());if(m.has(k))fail(t,"Duplicate JSON key.");need(':');m.set(k,val(d+1));if(m.size>256)fail(t,"Collection item limit exceeded.");ws();if(source[p]!==',')break;p++}while(true);need('}');return m}
      if(c==='['){p++;ws();let a=[];if(source[p]===']'){p++;return a}do{a.push(val(d+1));if(a.length>256)fail(t,"Collection item limit exceeded.");ws();if(source[p]!==',')break;p++}while(true);need(']');return a}
      for(let [token,v] of [["true",true],["false",false],["null",null]])if(source.startsWith(token,p)){p+=token.length;return v}
      let m=/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(p));if(!m)fail(t,"Invalid JSON.");p+=m[0].length;return number(t,Number(m[0]));
    };
    let value=val(0);ws();if(p!==source.length)fail(t,"Invalid JSON.");return value;
  };

  switch(name){
   case "collections.list":return check([]);case "collections.map":return check(new Map);case "collections.kind":return kind(a[0]);case "collections.count":return Array.isArray(a[0])?a[0].length:map(a[0]).size;
   case "collections.get":if(Array.isArray(a[0]))return a[0][idx(a[1],a[0].length)];{let m=map(a[0]),k=key(a[1]);if(!m.has(k))fail(t,"Map key not found.");return m.get(k)}
   case "collections.set":if(Array.isArray(a[0])){let x=a[0].slice();x[idx(a[1],x.length)]=a[2];return check(x)}return check(new Map(map(a[0])).set(key(a[1]),a[2]));
   case "collections.remove":if(Array.isArray(a[0])){let x=a[0].slice();x.splice(idx(a[1],x.length),1);return check(x)}{let m=new Map(map(a[0]));m.delete(key(a[1]));return check(m)}
   case "collections.has":if(Array.isArray(a[0])){let n=a[1];return typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<a[0].length}return map(a[0]).has(key(a[1]));
   case "collections.append":return check([...list(a[0]),a[1]]);
   case "json.parse":{let x=str(t,a[0]);if(x.length>LIMIT.text)fail(t,"JSON text limit exceeded.");return check(decodeJson(x))}
   case "json.stringify":return this.text(t,JSON.stringify(toPlain(check(a[0]))));
   case "json.null_value":return null;case "json.is_null":return a[0]===null;
   default:fail(t,"Unknown data operation.");
  }
 }
 call(t,name,a){
  if(!name.includes(".")){let f=this.tree.fns.get(name);if(++this.calls>32)fail(t,"Function recursion limit exceeded.","MC2202");let s=new Scope(this.root);for(let i=0;i<a.length;i++)s.let(t,f.params[i],a[i]);try{const r=this.exec(f.b,s);return r?r.value:false}finally{this.calls--}}
  const [m]=name.split(".");if(m==="net"||m==="shell")fail(t,"Host network and shell are disabled in Web Safe Mode.","MCWEB01");
  if(m==="collections"||m==="json")return this.data(t,name,a);
  const N=i=>number(t,a[i]),S=i=>str(t,a[i]),B=i=>bool(t,a[i]),V=i=>[N(i),N(i+1),N(i+2)].map(n=>{if(Math.abs(n)>10000)fail(t,"Scene coordinate range exceeded.");return n});
  const integer=(i,max,min=0)=>{let x=N(i);if(x<min||x>max||!Number.isInteger(x))fail(t,"Integer out of range.");return x};
  const calc=v=>number(t,v);const safeMath=v=>{if(!Number.isFinite(v))fail(t,"Math domain error.","MC2103");return calc(v)};
  const ratio=i=>{let n=N(i);if(n<0||n>1)fail(t,"Expected ratio 0..1.");return n};
  const rgba=i=>integer(i,4294967295),channel=(v,shift)=>Math.floor(v/2**shift)%256,pack=(r,g,b,a)=>r*16777216+g*65536+b*256+a;
  const gcd=(x,y)=>{if(!Number.isInteger(x)||!Number.isInteger(y))fail(t,"Expected integers.");x=Math.abs(x);y=Math.abs(y);while(y)[x,y]=[y,x%y];return x};
  const reserve=n=>{if(this.triangles.length+n>LIMIT.triangles)fail(t,"Scene triangle limit exceeded.")};
  const box=(c,size)=>{if(size.some(x=>x<=0))fail(t,"Box size must be positive.");reserve(12);const v=[];for(let z of [-1,1])for(let [x,y]of [[-1,-1],[1,-1],[1,1],[-1,1]])v.push([c[0]+x*size[0]/2,c[1]+y*size[1]/2,c[2]+z*size[2]/2]);let ids=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5];for(let i=0;i<ids.length;i+=3)this.triangles.push({a:v[ids[i]],b:v[ids[i+1]],c:v[ids[i+2]],rgba:this.rgba});return true};
  const uri=x=>{if(typeof x!=="string"||x.length>2048||!/^https:\/\//i.test(x)||/[\s\\\"\x00-\x1f]/.test(x)||/%(?:00|0a|0d)/i.test(x))return null;try{let u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password?u:null}catch{return null}};
  const getUri=i=>{let u=uri(S(i));if(!u)fail(t,"Expected a credential-free absolute HTTPS URI.");return u};
  const label=(i,max)=>{let v=S(i);if(!v.length||v.length>max||/[\x00-\x08\x0b-\x1f\x7f]/.test(v))fail(t,"Invalid label.");return v};
  const add=(text,link=null,color=null)=>{if(this.ui.elements.length>=64)fail(t,"UI element limit exceeded.");this.ui.elements.push({text,link,color});return true};
  const tri=(a,b,c)=>{reserve(1);const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(n.reduce((s,x)=>s+x*x,0)<1e-10)fail(t,"Degenerate triangle.");this.triangles.push({a,b,c,rgba:this.rgba});return true};
  switch(name){
   case "io.print":{let s=show(a[0]);if(this.output.length+s.length+1>LIMIT.output)fail(t,"Output limit exceeded.","MC2201");this.output+=s+"\n";return true}
   case "time.steps":return this.steps;
   case "math.abs":return Math.abs(N(0));case "math.min":return Math.min(N(0),N(1));case "math.max":return Math.max(N(0),N(1));
   case "math.round":{let n=N(0),f=Math.floor(n),d=n-f;return d===0.5?f%2===0?f:f+1:Math.round(n)}
   case "math.floor":return Math.floor(N(0));case "math.ceil":return Math.ceil(N(0));case "math.sign":return Math.sign(N(0));case "math.trunc":return Math.trunc(N(0));
   case "math.clamp":{let l=N(1),h=N(2);if(l>h)fail(t,"Lower bound exceeds upper bound.");return Math.max(l,Math.min(h,N(0)))}
   case "math.sqrt":return safeMath(Math.sqrt(N(0)));case "math.pow":return safeMath(Math.pow(N(0),N(1)));case "math.sin":return safeMath(Math.sin(N(0)));case "math.cos":return safeMath(Math.cos(N(0)));case "math.tan":return safeMath(Math.tan(N(0)));case "math.atan2":return safeMath(Math.atan2(N(0),N(1)));case "math.log":return safeMath(Math.log(N(0)));case "math.exp":return safeMath(Math.exp(N(0)));case "math.pi":return Math.PI;case "math.e":return Math.E;case "math.lerp":return calc(N(0)+(N(1)-N(0))*N(2));
   case "text.length":return show(a[0]).length;case "text.upper":return this.text(t,show(a[0]).toUpperCase());case "text.lower":return this.text(t,show(a[0]).toLowerCase());case "text.trim":return this.text(t,show(a[0]).trim());
   case "text.contains":return show(a[0]).includes(show(a[1]));case "text.starts_with":return S(0).startsWith(S(1));case "text.ends_with":return S(0).endsWith(S(1));case "text.index_of":return S(0).indexOf(S(1));case "text.is_empty":return !S(0).length;
   case "text.slice":{let s=S(0),i=integer(1,s.length),n=integer(2,s.length-i);return this.text(t,s.slice(i,i+n))}
   case "text.replace":{let s=show(a[0]),find=show(a[1]),r=show(a[2]);if(!find.length)fail(t,"Empty replacement pattern.");let parts=s.split(find);this.steps+=parts.length;if(this.steps>LIMIT.steps)fail(t,"Execution budget exceeded.","MC2201");if(s.length+(r.length-find.length)*(parts.length-1)>LIMIT.text)fail(t,"String allocation budget exceeded.");return this.text(t,parts.join(r))}
   case "text.to_number":{let x=S(0).trim().replace(/,/g,"");if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(x))fail(t,"Invalid decimal.");return calc(Number(x))}
   case "logic.xor":return B(0)!==B(1);case "test.eq":if(!eq(a[0],a[1]))fail(t,"test.eq assertion failed.","MC2203");return true;case "test.ok":if(!B(0))fail(t,"test.ok assertion failed.","MC2203");return true;
   case "uri.is_https":return !!uri(S(0));case "uri.host":return getUri(0).hostname;case "uri.path":return getUri(0).pathname;case "uri.normalize":return this.text(t,getUri(0).href);case "uri.escape":try{return this.text(t,encodeURIComponent(S(0)).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase()))}catch{fail(t,"Invalid URI text.")}
   case "ui.title":this.ui.title=label(0,80);return true;case "ui.size":this.ui.width=integer(0,1100,320);this.ui.height=integer(1,800,200);this.ui.title??="MC1271 Script";return true;case "ui.text":return add(label(0,500));case "ui.text_color":return add(label(0,500),null,rgba(1));case "ui.link":return add(label(0,72),getUri(1).href);case "ui.clear":this.ui={title:null,width:540,height:340,elements:[]};return true;
   case "scene.clear":this.triangles=[];this.rgba=null;return true;case "scene.count":return this.triangles.length;case "scene.color":this.rgba=rgba(0);return true;case "scene.color_reset":this.rgba=null;return true;case "scene.triangle":return tri(V(0),V(3),V(6));case "scene.box":return box(V(0),V(3));
   case "scene.obj":{let src=S(0);if(src.length>262144)fail(t,"OBJ source limit exceeded.");let vs=[],count=0;for(let raw of src.split("\n")){this.tick(t);let line=raw.split("#")[0].trim();if(!line)continue;let f=line.split(/\s+/);if(f[0]==="v"){if(f.length!==4||vs.length>=4096)fail(t,"Invalid OBJ vertex.");let v=f.slice(1).map(Number);if(v.some(n=>!Number.isFinite(n)||Math.abs(n)>10000))fail(t,"Invalid OBJ coordinate.");vs.push(v)}else if(f[0]==="f"){if(f.length<4||f.length>65)fail(t,"Invalid OBJ face.");let v=f.slice(1).map(s=>{let q=s.split("/")[0];if(!/^-?\d+$/.test(q))fail(t,"Invalid OBJ vertex index.");let i=Number(q);if(!i)fail(t,"Invalid OBJ vertex index.");i=i<0?vs.length+i:i-1;if(!vs[i])fail(t,"OBJ vertex index out of range.");return vs[i]});for(let i=1;i<v.length-1;i++){tri(v[0],v[i],v[i+1]);count++}}else if(!["vn","vt","o","g","s","usemtl","mtllib"].includes(f[0]))fail(t,"Unsupported OBJ statement.")}return count}
   case "game.spawn":this.game.spawn=V(0);return true;case "game.goal":this.game.goal=V(0);return true;case "game.speed":{let x=N(0);if(x<0.1||x>20)fail(t,"Game speed out of range.");this.game.speed=x;return true}case "game.bounds":{let x=N(0);if(x<1||x>1000)fail(t,"Game bounds out of range.");this.game.bounds=x;return true}case "game.wall":{let c=V(0),size=V(3);if(size.some(x=>x<=0)||this.game.walls.length>=100)fail(t,"Invalid wall or wall limit.");box(c,size);this.game.walls.push({c,size});return true}
   case "color.rgb":return pack(integer(0,255),integer(1,255),integer(2,255),255);
   case "color.rgba":return pack(integer(0,255),integer(1,255),integer(2,255),integer(3,255));
   case "color.red":return channel(rgba(0),24);case "color.green":return channel(rgba(0),16);case "color.blue":return channel(rgba(0),8);case "color.alpha":return channel(rgba(0),0);
   case "color.css":return "#"+rgba(0).toString(16).padStart(8,"0").toUpperCase();
   case "color.luma":return channel(rgba(0),24)*.2126+channel(rgba(0),16)*.7152+channel(rgba(0),8)*.0722;
   case "color.mix":{let x=rgba(0),y=rgba(1),r=ratio(2),c=[24,16,8,0].map(s=>Math.round(channel(x,s)+(channel(y,s)-channel(x,s))*r));return pack(...c)}
   case "calc.degrees":return calc(N(0)*180/Math.PI);case "calc.radians":return calc(N(0)*Math.PI/180);case "calc.hypot":return safeMath(Math.hypot(N(0),N(1)));case "calc.distance3":return safeMath(Math.hypot(N(0)-N(3),N(1)-N(4),N(2)-N(5)));
   case "calc.mod":if(!N(1))fail(t,"Division by zero.","MC2102");return (N(0)%N(1)+N(1))%N(1);case "calc.percent":return calc(N(0)*N(1)/100);case "calc.map":if(N(2)===N(1))fail(t,"Division by zero.","MC2102");return calc(N(3)+(N(0)-N(1))*(N(4)-N(3))/(N(2)-N(1)));
   case "calc.factorial":{let n=integer(0,18),x=1;for(let i=2;i<=n;i++)x*=i;return calc(x)}
   case "calc.gcd":return gcd(N(0),N(1));case "calc.lcm":return N(0)===0||N(1)===0?0:calc(Math.abs(N(0)/gcd(N(0),N(1))*N(1)));
   case "calc.is_integer":return Number.isInteger(N(0));case "calc.in_range":return N(0)>=N(1)&&N(0)<=N(2);
   default:fail(t,"SDK function not available in this web subset: "+name,"MCWEB01")
  }
 }
 run(){this.exec(this.tree.body,this.root);return {output:this.output,steps:this.steps,triangles:this.triangles,window:this.ui.title||this.ui.elements.length?this.ui:null,game:this.game.spawn&&this.game.goal?this.game:null}}
}
function execute(source,action="run"){
 try{const tree=new Parser(source).parse();if(action==="check")return {ok:true,output:"Syntax and references OK",steps:0,triangles:[],window:null,game:null};
  if(action!=="run")fail(null,"Unknown action.","MCWEB01");const r=new VM(tree).run();return {ok:true,...r};
 }catch(e){if(e instanceof MCError)return{ok:false,error:e.format(),line:e.line,column:e.column,code:e.code};return{ok:false,error:"Internal interpreter error (bounded execution stopped).",line:1,column:1,code:"MCWEB99"}}
}
const api={execute,version:"0.8.0-web-preview.1",limits:LIMIT};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else if(typeof WorkerGlobalScope!=="undefined"&&root instanceof WorkerGlobalScope){root.onmessage=event=>{let d=event.data;if(!d||typeof d!=="object"||typeof d.source!=="string")return;root.postMessage(execute(d.source,d.action))}}
else root.MC1271Engine=api;
})(globalThis);
