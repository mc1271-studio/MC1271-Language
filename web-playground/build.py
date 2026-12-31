from pathlib import Path
import json, hashlib, base64
root=Path(__file__).parent
examples=json.loads((root/'examples.json').read_text(encoding='utf-8'))
engine=(root/'engine.js').read_text(encoding='utf-8-sig')
style=(root/'style.css').read_text(encoding='utf-8-sig')
app=(root/'app.js').read_text(encoding='utf-8-sig')
# Escape script terminators in JSON; engine and app are authored local code, no interpolated source.
ex=json.dumps(examples,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
assert '</script' not in engine.lower() and '</script' not in app.lower()
s=(root/'template.html').read_text(encoding='utf-8-sig')
for k,v in [('/*__CSS__*/',style),('/*__ENGINE__*/',engine),('/*__EXAMPLES__*/',ex),('/*__APP__*/',app)]:assert s.count(k)==1;s=s.replace(k,v)
p=root/'index.html';p.write_text(s,encoding='utf-8',newline='\n')
assert p.stat().st_size<300*1024
sha=lambda x:hashlib.sha256(x).hexdigest()
h=lambda text:"'sha256-"+base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()+"'"
policy="default-src 'none'; script-src "+h(app)+"; worker-src blob:; style-src "+h(style)+"; img-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none';"
(root/'csp.txt').write_text(policy,encoding='utf-8')
print(f'{p.name} {p.stat().st_size} bytes SHA256 {sha(p.read_bytes())}')
print(policy)
