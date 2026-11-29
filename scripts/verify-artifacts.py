#!/usr/bin/env python3
"""Hash every tracked artifact except this manifest; verify local JSON syntax."""
from pathlib import Path
import hashlib,json,os,subprocess,sys
ROOT=Path(__file__).resolve().parent.parent
os.chdir(ROOT)
manifest=Path('evidence/artifact-manifest.json')
files=[]
for raw in subprocess.check_output(['git','ls-files','-z']).split(b'\0'):
 if not raw: continue
 path=Path(os.fsdecode(raw))
 if path==manifest: continue
 data=path.read_bytes()
 if path.suffix=='.json': json.loads(data)
 files.append({'path':str(path),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
result={'algorithm':'SHA-256','scope':'All tracked artifacts except this manifest itself','files':files}
if '--write' in sys.argv:
 manifest.write_text(json.dumps(result,indent=2)+'\n')
else:
 assert json.loads(manifest.read_text())==result,'An artifact changed or the tracked file set differs'
print(f'PASS: {len(files)} artifact hashes and all tracked JSON files verified.')
