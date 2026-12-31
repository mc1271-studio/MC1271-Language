"use strict";
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),cp=require("node:child_process"),assert=require("node:assert/strict");
const {execute}=require("./engine.js");
const native=process.argv[2],examples=process.argv[3];let good=0,bad=0,parity=0;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"mc1271-web-test-"));
function nativeRun(src){const f=path.join(tmp,"main.mc1271");fs.writeFileSync(f,src);let r=cp.spawnSync(native,["run",f],{encoding:"utf8",timeout:10000,windowsHide:true});if(r.status!==0)throw Error("Native failed: "+r.stderr);return r.stdout.replace(/\r\n/g,"\n")}
function valid(name,src,expected){let r=execute(src);assert(r.ok,name+": "+r.error);assert.equal(r.output,expected,name);assert(execute(src,"check").ok,name);good++;if(native){assert.equal(nativeRun(src),r.output,name+" native parity");parity++}console.log("PASS",name);return r}
function invalid(name,src,code,action="run"){let r=execute(src,action);assert(!r.ok,name+" expected error");assert.equal(r.code,code,name+": "+r.error);assert(Number.isInteger(r.line)&&r.line>=1);bad++;console.log("PASS negative",name,r.code)}
const h="mc1271\nimport io;\n";
try{
 valid("nested comments",h+"/* x /* y */ z */ io.print(5);","5\n");
 valid("conditional and lazy",h+"io.print(3+2>4?7:8);io.print(false?1/0:true?4:5);","7\n4\n");
 valid("unless and else-if",h+"unless(false){io.print(1);}else{io.print(2);} if(false){}else unless(false){io.print(3);}","1\n3\n");
 valid("assert lazy",h+"assert(true,1/0);io.print(true?1:1/0);","1\n");
 valid("recover raise",h+'try{raise "reason";}catch(why){io.print(why);}',"[MC2103] reason\n");
 valid("recover divide",h+"try{1/0;}catch(why){io.print(why);}","[MC2102] Division by zero.\n");
 valid("function and recovery",h+'fn fail(){raise "bad";}fn calc(){try{return fail();}catch(e){return 9;}}io.print(calc());',"9\n");
 valid("loop jumps",h+"let x=0;repeat(4){try{x+=1;if(x==1){continue;}if(x==3){break;}}catch(why){x+=100;}}io.print(x);","3\n");
 valid("scope and try",h+'let x=0;try{x=9;io.print("before");raise "recover";}catch(e){io.print(x);}',"before\n9\n");
 valid("nested catch",h+'try{try{raise "first";}catch(e){raise "again";}}catch(e){io.print(e);}',"[MC2103] again\n");
 valid("sum 1..100",h+"let sum=0;for(let i=1;i<=100;i++){sum+=i;}io.print(sum);","5050\n");
 valid("postfix and do",h+"let q=0;do{q++;}while(q<4);q--;io.print(+q);","3\n");
 valid("null return",h+"import json;fn empty(){return;}io.print(json.is_null(empty()));","true\n");
 valid("functions and scope",h+"let a=2;fn f(x){return a*x;}io.print(f(21));","42\n");
 valid("typed booleans",h+'io.print(true||1/0==0);io.print(false&&1/0==0);',"true\nfalse\n");
 valid("immutable lists/maps",h+'import collections;let a=[1,2,3];let b=collections.set(a,1,42);io.print(a[1]);io.print(b[1]);let m={"key":5};io.print(m["key"]);',"2\n42\n5\n");
 valid("json parse and encode",h+'import json;let x=json.parse("{\\"a\\":1,\\"b\\":[true,null]}");io.print(json.stringify(x));','{"a":1,"b":[true,null]}\n');
 valid("banker's rounding",h+"import math;io.print(math.round(2.5));io.print(math.round(3.5));","2\n4\n");
 valid("text SDK",h+'import text;io.print(text.replace("a-b-a","a","x"));io.print(text.slice("MC1271",2,4));',"x-b-x\n1271\n");
 valid("calc and color",h+'import calc;import color;io.print(calc.gcd(84,36));io.print(calc.distance3(0,0,0,0,3,4));io.print(color.css(color.rgb(255,20,10)));io.print(color.red(color.mix(color.rgb(0,0,0),color.rgb(255,0,0),0.5)));',"12\n5\n#FF140AFF\n128\n");
 let geo=valid("colored geometry and UI",h+'import color;import scene;import ui;scene.color(color.rgb(255,0,0));scene.box(0,0,0,2,2,2);ui.title("Hello");ui.text_color("Red",color.rgb(255,0,0));io.print(scene.count());',"12\n");
 assert(geo.triangles.every(x=>x.rgba===0xff0000ff));assert.equal(geo.window.elements[0].color,0xff0000ff);
 let game=valid("game state",h+"import game;import scene;game.spawn(0,0,0);game.goal(0,0,5);game.wall(2,1,2,1,2,1);io.print(scene.count());","12\n");assert.equal(game.game.walls.length,1);
 if(examples){for(let [file,expected] of [["tutorial.mc1271","Score: 24\n"],["repeat.mc1271","ready\n"],["data.mc1271",'{"name":"MC1271","tasks":["Build","Test"]}\nMC1271\n2\n'],["scene.mc1271","49\n"],["window.mc1271","Window is ready\n"],["game3d.mc1271","Reach the green goal using WASD. R restarts.\n"],["toolchains/color.mc1271","Extended SDK passed\n"],["toolchains/color_game.mc1271","Reach the green goal. Explore the colored walls with WASD.\n"]])valid("native fixture "+file,fs.readFileSync(path.join(examples,file),"utf8"),expected)}
 invalid("header","import io;","MC1001");
 invalid("unclosed comment",h+"/* a","MC1001");
 invalid("missing semicolon",h+"let x=1","MC1002","check");
 invalid("bad syntax",h+"io.print(true?1 2);","MC1002","check");
 invalid("module missing",h+"math.min(1,2);","MC1101","check");
 invalid("unknown SDK",h+"io.nope(4);","MC1102","check");
 invalid("unknown unreachable function",h+"let x=true?1:missing();","MC1102","check");
 invalid("arity",h+"fn f(n){return n;}f();","MC1103","check");
 invalid("const assign",h+"const x=2;x=3;","MC2000");
 invalid("assert nonrecoverable",h+'try{assert(false,"wrong");}catch(e){io.print(e);}',"MC2203");
 invalid("budget loop",h+"try{while(true){}}catch(e){io.print(e);}","MC2201");
 invalid("recursion",h+"fn f(){return f();}try{f();}catch(e){io.print(e);}","MC2202");
 invalid("readonly catch",h+'try{raise "x";}catch(e){e="changed";}',"MC2000");
 invalid("output budget",h+'repeat(20){io.print("'+ "x".repeat(2048)+'");}',"MC2201");
 invalid("source cap",h+" ".repeat(50000),"MC1001");
 invalid("syntax nest",h+"io.print("+"(".repeat(80)+"1"+")".repeat(80)+");","MC1002");
 invalid("host network",h+'import net;net.get("https://example.com");',"MCWEB01","check");
 invalid("host shell",h+'import shell;shell.run("cmd.exe",[]);',"MCWEB01","check");
 invalid("host hidden branch",h+'import shell;if(false){shell.run("cmd.exe",[]);}',"MCWEB01","check");
 invalid("unsafe host object",h+'constructor.constructor("return globalThis")();',"MC1002","check");
 invalid("eval unavailable",h+'eval("alert(1)");',"MC1102","check");
 invalid("local import",h+'import "private.mc1271" as a;',"MC1101","check");
 invalid("large numeric",h+"io.print(99999999999999999999999999);","MC1001");
 invalid("duplicate JSON",h+'import json;json.parse("{\\"x\\":1,\\"x\\":2}");',"MC2000");
 invalid("map missing",h+'let m={};io.print(m["__proto__"]);',"MC2000");
 valid("prototype-safe map",h+'import collections;let m={"__proto__":42,"constructor":7};io.print(m["__proto__"]);io.print(m["constructor"]);',"42\n7\n");
 invalid("UI unsafe URL",h+'import ui;ui.link("x","javascript:alert(1)");',"MC2000");
 invalid("triangle limit",h+"import scene;repeat(500){scene.box(0,0,0,1,1,1);}","MC2000");
 console.log(JSON.stringify({positive:good,negative:bad,nativeParity:parity}));
}finally{for(let f of fs.readdirSync(tmp))fs.unlinkSync(path.join(tmp,f));fs.rmdirSync(tmp)}
