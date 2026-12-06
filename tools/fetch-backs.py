#!/usr/bin/env python3
"""Real back covers for the 3D cases, and screenshots for a back that has to be made.

    python3 tools/fetch-backs.py <data_dir>

For every owned game in <data_dir>/games.js it looks the game up on TheGamesDB (the system
and every word of the title must match), takes the back scan when there is one, and turns
it into <data_dir>/backs/*.webp. A game with no back scan gets libretro screenshots instead,
found by its dump's name in roms.json. It writes <data_dir>/backs.json for the page. Results
are cached in <data_dir>/.backs-cache.json, so a second run only looks up new games.
Converting needs the Chromium that Playwright installs. Nothing here names a game.
"""
import sys,os
DATA=os.path.abspath(sys.argv[1]) if len(sys.argv)>1 else sys.exit("usage: fetch-backs.py <data_dir>")
WORK=os.path.join(DATA,".backs-work"); os.makedirs(WORK,exist_ok=True); os.chdir(WORK)
import urllib.request,urllib.parse,re,html,json,time,subprocess,sys,unicodedata
PLAT={"GB":4,"GBC":41,"GBA":5,"DS":8,"3DS":4912,"N64":3,"GC":2,"Wii":9,"WiiU":38,"NSW":4971,"PS2":11,"X360":15}
STOP={"the","a","of","and","legend","zelda","version","edition"}
def words(s):
    t=unicodedata.normalize("NFKD",s); t="".join(c for c in t if not unicodedata.combining(c)).lower()
    t=re.sub(r"\([^)]*\)|\[[^\]]*\]"," ",t).replace("&"," and ").replace("'","").replace("’","")
    return [w for w in re.split(r"[^a-z0-9]+",t) if w and w not in STOP]
def get(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"}),timeout=30).read().decode("utf8","replace")
        except Exception as e: time.sleep(2)
    return ""
import subprocess as _sp
games=json.loads(_sp.run(["node","-e",'global.window={};require(process.argv[1]);const {P,OWN}=window.GAME_DATA;const k=[];P.forEach(p=>(OWN[p.id]||p.own||[]).forEach(t=>k.push(p.id+"|"+t)));console.log(JSON.stringify(k))',os.path.join(DATA,"games.js")],capture_output=True,text=True).stdout)
out=json.load(open(os.path.join(DATA,".backs-cache.json"))) if os.path.exists(os.path.join(DATA,".backs-cache.json")) else {}
for key in games:
    if key in out: continue
    sys_,title=key.split("|",1)
    if sys_ not in PLAT: out[key]=None; continue
    want=words(title)
    s=get("https://thegamesdb.net/search.php?"+urllib.parse.urlencode({"name":title,"platform_id[]":PLAT[sys_]}))
    cards=re.findall(r'game\.php\?id=(\d+)".*?class="card-footer[^"]*"[^>]*>\s*<p>([^<]+)',s,re.S)
    cands=[]
    for gid,name in cards:
        name=html.unescape(name).strip(); have=words(name)
        if all(w in have for w in want): cands.append((len([w for w in have if w not in want]),"[" in name,gid,name))
    cands.sort(key=lambda c:(c[1],c[0]))
    pick=None
    for _,_,gid,name in cands[:5]:
        pg=get("https://thegamesdb.net/game.php?id="+gid); time.sleep(.3)
        m=re.search(r'boxart/back/([^"\']+?\.(?:jpg|png))',pg)
        if m: pick={"id":gid,"name":name,"back":m.group(1)}; break
    out[key]=pick
    print(("ok " if pick else "-- ")+key+" → "+(pick["name"] if pick else str([c[3] for c in cands[:3]])),flush=True)
    json.dump(out,open(os.path.join(DATA,".backs-cache.json"),"w"),ensure_ascii=False,indent=0)
    time.sleep(.3)

# ---- download ----
import base64
found=json.load(open(os.path.join(DATA,".backs-cache.json"))); roms=json.load(open(os.path.join(DATA,"roms.json")))["games"]
os.makedirs("raw",exist_ok=True); os.makedirs("snap",exist_ok=True)
def dl(u,p):
    if os.path.exists(p) and os.path.getsize(p)>2000: return True
    try:
        d=urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"}),timeout=40).read()
        if len(d)<2000: return False
        open(p,"wb").write(d); return True
    except Exception as e: return False
slug=lambda k:re.sub(r"[^a-z0-9]+","-",k.lower().replace("|","-")).strip("-")
jobs=[]
for k,v in found.items():
    if v:
        p="raw/"+slug(k)+os.path.splitext(v["back"])[1]
        if dl("https://cdn.thegamesdb.net/images/original/boxart/back/"+v["back"],p): jobs.append(("back",k,p))
LR={"GB":"Nintendo_-_Game_Boy","GBC":"Nintendo_-_Game_Boy_Color","GBA":"Nintendo_-_Game_Boy_Advance","DS":"Nintendo_-_Nintendo_DS","3DS":"Nintendo_-_Nintendo_3DS","N64":"Nintendo_-_Nintendo_64","GC":"Nintendo_-_GameCube","Wii":"Nintendo_-_Wii","PS2":"Sony_-_PlayStation_2","X360":"Microsoft_-_Xbox_360"}
for k,v in found.items():
    if v: continue
    sys_=k.split("|")[0]; files=roms.get(k) or []
    if sys_ not in LR or not files: continue
    name=re.sub(r"\.[a-z0-9]+$","",files[0]["path"].split("/")[-1],flags=re.I)
    name=re.sub(r'[&*/:`<>?\\|"]',"_",name)
    for kind in ["Named_Snaps","Named_Titles"]:
        p="snap/"+slug(k)+"-"+kind[6]+".png"
        if dl(f"https://raw.githubusercontent.com/libretro-thumbnails/{LR[sys_]}/master/{kind}/"+urllib.parse.quote(name)+".png",p): jobs.append(("shot",k,p))
json.dump(jobs,open("jobs.json","w"))
print(len([j for j in jobs if j[0]=="back"]),"backs,",len([j for j in jobs if j[0]=="shot"]),"shots")

# ---- convert ----
jobs=json.load(open("jobs.json")); D=DATA+"/"
os.makedirs(D+"backs",exist_ok=True)
html='<body><script>const J='+json.dumps(jobs)+';Promise.all(J.map(([t,k,p])=>new Promise(r=>{const im=new Image();im.onload=()=>{const w=t==="back"?Math.min(640,im.naturalWidth):Math.min(320,im.naturalWidth);const c=document.createElement("canvas");c.width=w;c.height=Math.round(w*im.naturalHeight/im.naturalWidth);c.getContext("2d").drawImage(im,0,0,c.width,c.height);r(p+"\\t"+im.naturalWidth+"\\t"+im.naturalHeight+"\\t"+c.toDataURL("image/webp",.84))};im.onerror=()=>r(p+"\\terr");im.src=p}))).then(a=>{const e=document.createElement("pre");e.id="o";e.textContent=a.join("\\n");document.body.appendChild(e)})</script>'
open("conv.html","w").write(html)
CH=os.path.expanduser("~/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing")
out=subprocess.run([CH,"--headless=new","--allow-file-access-from-files","--virtual-time-budget=60000","--dump-dom","file://"+os.path.abspath("conv.html")],capture_output=True,text=True).stdout
body=re.search(r'<pre id="o">(.*?)</pre>',out,re.S).group(1)
cov={}
import subprocess as sp
node=sp.run(["node","-e",'global.window={};require("'+D+'games.js");console.log(JSON.stringify(window.GAME_DATA.COVERS))'],capture_output=True,text=True).stdout
COV=json.loads(node)
backs={};shots={};bad=[]
bykey={p:(t,k) for t,k,p in jobs}
for line in body.strip().split("\n"):
    parts=line.split("\t")
    if len(parts)<4: bad.append(parts[0]); continue
    p,w,h,data=parts; t,k=bykey[p]; ar=int(w)/int(h)
    name=os.path.splitext(os.path.basename(p))[0]+".webp"
    if t=="back":
        f=COV.get(k,{}).get("ar")
        # A back whose shape is far from the front's is a different item (a wrap scan, another edition).
        if f and abs(ar-f)/f>.2: bad.append(k+" ar "+str(round(ar,2))+" vs "+str(f)); continue
        open(D+"backs/"+name,"wb").write(base64.b64decode(data.split(",",1)[1])); backs[k]={"src":"backs/"+name,"ar":round(ar,3)}
    else:
        open(D+"backs/"+name,"wb").write(base64.b64decode(data.split(",",1)[1])); shots.setdefault(k,[]).append("backs/"+name)
json.dump({"v":1,"backs":backs,"shots":shots},open(D+"backs.json","w"),ensure_ascii=False,indent=0)
print(len(backs),"backs",len(shots),"with shots; skipped:",bad)
