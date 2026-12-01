# src/fold-data.js: adenylate kinase heavy atoms (frame 0) and the C-alpha frames of the DIMS trajectory, from the user's page. python3 -I mkfold.py PAGE
import sys,json
s=open(sys.argv[1],encoding='utf8').read(); k=s.index('const D=')+8; D,_=json.JSONDecoder().raw_decode(s[k:])
open('src/fold-data.js','w').write('window.ADK='+json.dumps(D['adk'],separators=(',',':'))+';\n')
