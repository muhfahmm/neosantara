import json
import pathlib
import re
import subprocess

ROOT=pathlib.Path(__file__).resolve().parent
REPO=ROOT.parents[5]
report=json.loads((ROOT/"audit-ar-report.json").read_text(encoding="utf-8"))

def flat(v,p="",o=None):
    if o is None:o={}
    if isinstance(v,dict):
        for k,c in v.items():flat(c,f"{p}.{k}" if p else k,o)
    else:o[p]=v
    return o

def setp(r,p,v):
    cur=r
    for part in p.split('.')[:-1]:cur=cur[part]
    cur[p.split('.')[-1]]=v

def baseline(rel):
    git_rel="apps/src/app/page/paused_menu/terjemahan_paused_menu/ar/"+rel
    try:
        raw=subprocess.check_output(["git","-C",str(REPO),"show","HEAD:"+git_rel],stderr=subprocess.DEVNULL)
        return json.loads(raw.decode("utf-8"))
    except Exception:return None

changed=0
for rel,find in report["files"].items():
    keys=set()
    for c in ("b","c","g"):
        keys.update(x["key"] for x in find[c] if "key" in x)
    if not keys:continue
    ap=ROOT/"ar"/rel
    target=json.loads(ap.read_text(encoding="utf-8"))
    base=baseline(rel)
    if base is None:continue
    tf,bf=flat(target),flat(base)
    for key in keys:
        cand=bf.get(key)
        if isinstance(cand,(str,list,dict)):
            tf[key]=cand
            setp(target,key,cand)
            changed+=1
    ap.write_text(json.dumps(target,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(f"[INFO] baseline_cg_values_restored={changed}")
