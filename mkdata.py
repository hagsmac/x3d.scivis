# src/cryo-data.js from the user's own page (EMD-3001 map, 6DNH / 6FUW / 1AAY atoms); run: python3 -I mkdata.py "x3d-cryoem-atlas (3).html"
import sys,json,hashlib
s=open(sys.argv[1],encoding='utf8').read(); k=s.index('const D=')+8; D,_=json.JSONDecoder().raw_decode(s[k:])
o={'emd':D['emd'],'models':{n:{q:m[q] for q in('n','xyz','el','b','ch','ca','exp','res','cit','ext')} for n,m in D['models'].items() if n!='6fuw'}}
open('src/cryo-data.js','w').write('window.CRYO='+json.dumps(o,separators=(',',':')).replace('<','\\u003c')+';\n'); print(hashlib.sha256(s.encode()).hexdigest())
