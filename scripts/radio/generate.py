"""Offline police speech sprite generator. ElevenLabs v4 only on explicit invocation.

Requires ELEVENLABS_API_KEY or --key-file (outside repository). The regular
application/build never calls the API. Resumes completed batches without billing twice.
"""
from __future__ import annotations
import argparse, base64, concurrent.futures, hashlib, json, math, os, pathlib, time, urllib.error, urllib.request, wave, subprocess
import numpy as np
from scipy.signal import butter,sosfiltfilt,resample_poly
ROOT=pathlib.Path(__file__).resolve().parents[2]
SR=24000; TARGET=16000

def jdump(path, obj): path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--key-file');p.add_argument('--workers',type=int,default=2);p.add_argument('--pack-only',action='store_true');args=p.parse_args()
 out=pathlib.Path(args.output);out.mkdir(parents=True,exist_ok=True)
 spec=json.loads((ROOT/'scripts/radio/lines-0282.json').read_text()); lines=spec['lines'];roles=spec['voices'];model=spec['model']
 assert model=='eleven_v4'; groups=[]
 for role in roles:
  # Dynamic model/color snippets go together but every individual phrase is
  # aligned and extracted. Separators are blank lines, never spoken markers.
  pending=[]; count=0
  for line in filter(lambda l:l['voice']==role,lines):
   size=len(line['text'])+2
   if pending and count+size>650:
    groups.append((role,pending));pending=[];count=0
   pending.append(line);count+=size
  if pending:groups.append((role,pending))
 jobs=[]
 for role,batch in groups:
  text='\n\n'.join((l['style']+' ' if l['style'] else '')+l['text'] for l in batch)
  ident=hashlib.sha256((role+'\n'+text).encode()).hexdigest()[:14]
  jobs.append((role,batch,text,ident))
 print('planned',len(lines),'clips',len(jobs),'batches',sum(len(l['text']) for l in lines),'spoken chars',flush=True)
 key=None
 if not args.pack_only:
  key=pathlib.Path(args.key_file).read_text().strip() if args.key_file else os.environ.get('ELEVENLABS_API_KEY')
  if not key:raise SystemExit('Missing key; no API call made')
  def getquota():
   req=urllib.request.Request('https://api.elevenlabs.io/v1/user/subscription',headers={'xi-api-key':key,'Accept':'application/json'})
   with urllib.request.urlopen(req,timeout=25) as f:return json.load(f)
  q=getquota();needed=sum(sum(len(l['text'])+2 for l in batch) for role,batch,_,ident in jobs if not (out/(ident+'.json')).exists())
  available=q['character_limit']-q['character_count'];print('quota remaining',available,'planned billable upper estimate',needed,flush=True)
  assert available>=needed+100, 'Insufficient remaining free quota. No generation attempted.'
 def generate(job):
  role,batch,text,ident=job; target=out/(ident+'.json')
  if target.exists():return
  assert key is not None
  url='https://api.elevenlabs.io/v1/text-to-speech/'+roles[role]['id']+'/with-timestamps?output_format=pcm_24000'
  body={'text':text,'model_id':model,'language_code':'ru','voice_settings':{'stability':0.5}}
  for attempt in range(4):
   req=urllib.request.Request(url,data=json.dumps(body,ensure_ascii=False).encode(),headers={'xi-api-key':key,'Content-Type':'application/json','Accept':'application/json','User-Agent':'NIGHTSHIFT-radio-production'})
   try:
    with urllib.request.urlopen(req,timeout=180) as f:
     response=json.load(f);cost=f.headers.get('character-cost');request_id=f.headers.get('request-id')
    # If alignment disagrees, retain the response rather than automatically
    # spending credits again. Never write an auth header to any file.
    jdump(target,{'body':response,'cost':cost,'request_id':request_id,'text':text,'role':role,'ids':[l['id'] for l in batch]})
    print('generated',role,len(batch),ident,'billed',cost,flush=True);return
   except urllib.error.HTTPError as e:
    if e.code==429 and attempt<3:
     time.sleep(5*(attempt+1));continue
    raise RuntimeError(f'{role} {ident}: HTTP {e.code}, '+e.read(350).decode(errors='replace').replace(key,'[redacted]')) from None
   except Exception as e:
    raise RuntimeError(f'{role} {ident} uncertain generation; do not auto-retry: {type(e).__name__}') from None
 if not args.pack_only:
  with concurrent.futures.ThreadPoolExecutor(max_workers=max(1,min(2,args.workers))) as pool:
   list(pool.map(generate,jobs))
  q=getquota();print('quota after generation',q['character_count'],'of',q['character_limit'],flush=True)
 # All source material is requested speech. Band-pass, controlled gain and
 # mild soft compression are applied to the existing generated waveform only.
 sos=butter(2,[310,3650],btype='bandpass',fs=SR,output='sos');parts={};durations=[]
 for role,batch,text,ident in jobs:
  record=json.loads((out/(ident+'.json')).read_text());response=record['body'];a=response.get('alignment')
  assert a and ''.join(a['characters'])==text, f'Unexpected alignment {ident}'
  starts=a['character_start_times_seconds'];ends=a['character_end_times_seconds'];assert len(starts)==len(ends)==len(text)
  raw=np.frombuffer(base64.b64decode(response['audio_base64']),dtype='<i2').astype(np.float64)/32768; total=len(raw)/SR
  cursor=0;spans=[]
  for l in batch:
   prefix=l['style']+' ' if l['style'] else '';start=cursor+len(prefix);end=start+len(l['text'])-1
   assert text[start:end+1]==l['text'];spans.append((starts[start],ends[end]));cursor=end+3
  for i,(l,(a0,b0)) in enumerate(zip(batch,spans)):
   # Retain a little leading/breath tail, but never cross the adjacent phrase.
   left=(spans[i-1][1]+a0)*.5 if i else 0
   right=(b0+spans[i+1][0])*.5 if i+1<len(spans) else total
   start=max(0,left,a0-.06);end=min(total,right,b0+.065)
   clip=raw[round(start*SR):round(end*SR)].copy();assert .17<=len(clip)/SR<=9,(l['id'],len(clip)/SR)
   clip=sosfiltfilt(sos,clip)
   # Normalize voiced RMS, preserving deliberate uncertainty/emotional dynamics;
   # cap boost and tame short loud transients. No generated sound or soundtrack.
   rms=math.sqrt(float(np.mean(clip**2)));assert rms>.001,(l['id'],rms)
   amp=min(3.8,0.115/max(rms,.015));clip=np.tanh(clip*amp*1.1)/math.tanh(1.1)*.84
   clip=resample_poly(clip,2,3);fade=min(round(TARGET*.018),len(clip)//4);ramp=np.linspace(0,1,fade)
   clip[:fade]*=ramp;clip[-fade:]*=ramp[::-1]
   pcm=np.clip(clip*32767,-32767,32767).astype('<i2');parts[l['id']]=pcm;durations.append((l['id'],len(pcm)/TARGET,float(np.max(np.abs(clip)))))
 assert set(parts)=={l['id'] for l in lines}
 # Sprite slots contain 220 ms of guard space. Current playback trims 22 ms
 # before the anchor and pads 63 ms, so no tail can leak into the next take.
 pad=np.zeros(round(TARGET*.11),dtype='<i2'); assembled=[];manifest={};samples=0
 for l in lines:
  clip=parts[l['id']];assembled.extend([pad,clip,pad]);start=(samples+len(pad))/TARGET;duration=len(clip)/TARGET
  manifest[l['id']]=[round(start,6),round(duration,6),l['text']];samples+=len(clip)+2*len(pad)
 wav=out/'pursuit-radio.wav'
 with wave.open(str(wav),'wb') as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(TARGET);f.writeframes(np.concatenate(assembled).tobytes())
 mp3=ROOT/'assets/sounds/pursuit-radio.mp3';subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-ac','1','-ar',str(TARGET),'-b:a','64k','-map_metadata','-1',str(mp3)],check=True)
 # Manual splice points only apply to the original timing map.
 index=ROOT/'assets/sounds/pursuit-radio.json'
 if not index.exists() or json.loads(index.read_text(encoding='utf-8'))!=manifest:
  jdump(ROOT/'assets/sounds/pursuit-joins.json',[])
 jdump(index,manifest)
 jdump(out/'sprite-qa.json',{'model':model,'voices':{r:v['name'] for r,v in roles.items()},'clips':len(manifest),'characters':sum(len(l['text']) for l in lines),'duration':samples/TARGET,'shortest':min(t[1] for t in durations),'longest':max(t[1] for t in durations),'peak':max(t[2] for t in durations),'bytes':mp3.stat().st_size,'sha256':hashlib.sha256(mp3.read_bytes()).hexdigest(),'all':durations})
 print('packed',len(manifest),'slots',round(samples/TARGET,2),'seconds',mp3.stat().st_size,'bytes',flush=True)
if __name__=='__main__':main()
