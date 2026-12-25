"""Compare two matched QA data folders. Optional Pillow for screenshot parity.
Never calls software-renderer timing FPS a hardware-performance result.
"""
import argparse
import json
import math
from pathlib import Path
from statistics import mean

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('before',type=Path)
p.add_argument('after',type=Path)
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
def read(path): return json.loads(path.read_text(encoding='utf8'))
b,c=[read(x/'results.json') for x in [a.before,a.after]]
for key in ['width','height','frames','warmup','softwareRequested']:
    assert b[key]==c[key],f'Fixture mismatch: {key}'
assert b['device']['renderer']==c['device']['renderer'],'Renderer mismatch'
assert b['device']['userAgent']==c['device']['userAgent'],'Browser version mismatch'
before={r['c']['name']:r for r in b['results']}
after={r['c']['name']:r for r in c['results']}
assert list(before)==list(after),'Scene matrix/order mismatch'
hardware=not b['softwareRequested'] and not any(x in b['device']['renderer'].lower() for x in ['swiftshader','llvmpipe','software','subzero'])
try:
    from PIL import Image,ImageChops,ImageDraw
except ImportError: Image=None
summary=[]
for name,row in before.items():
    r=after[name]
    for k in ['c','render','cars']: assert row[k]==r[k],f'{name}: {k} mismatch'
    def flatten(d):
        for v in d.values():
            if isinstance(v,list):yield from v
            else:yield v
    pose_error=max(abs(a-b) for a,b in zip(flatten(row['pose']),flatten(r['pose'])))
    assert pose_error<1e-3,f'{name} unmatched pose {pose_error}'
    entry={'name':name,'poseMaxAbsError':pose_error,'hardwareRenderer':hardware}
    for k in ['draw','triangles','cpu','frame','gpu','active']:
        x,y=row.get(k),r.get(k)
        if x and y:
            entry[k]={'beforeMean':x['mean'],'afterMean':y['mean'],'deltaPct':100*(y['mean']/x['mean']-1) if x['mean'] else None,'beforeP95':x['p95'],'afterP95':y['p95'],'beforeN':x['n'],'afterN':y['n']}
    bp,cp=a.before/(name+'.png'),a.after/(name+'.png')
    if Image and bp.exists() and cp.exists():
        x,y=Image.open(bp).convert('RGB'),Image.open(cp).convert('RGB');assert x.size==y.size
        d=ImageChops.difference(x,y)
        hist=d.histogram()
        total=x.width*x.height*3
        sums=[sum(hist[v+i*256] for i in range(3)) for v in range(256)]
        entry['pixels']={'size':x.size,'meanAbsRGB':sum(i*n for i,n in enumerate(sums))/total,'changedChannelPct':100*(1-sums[0]/total),'channelDiffGt16Pct':100*sum(sums[17:])/total}
        w,h=x.size
        sheet=Image.new('RGB',(w*2,h+34),'#0e1720');sheet.paste(x,(0,34));sheet.paste(y,(w,34))
        draw=ImageDraw.Draw(sheet);draw.text((10,8),f'0.34.0 BEFORE - {name}',fill='white');draw.text((w+10,8),f'0.35.0 AFTER - {name}',fill='white')
        sheet.save(a.out/(name+'.jpg'),quality=92)
    summary.append(entry)
(a.out/'compare.json').write_text(json.dumps({'hardwareRenderer':hardware,'renderer':b['device']['renderer'],'warning':'Software renderer timing is diagnostic only, not UHD610 performance' if not hardware else 'Matched same-device render-only benchmark; not a driving physics FPS claim','scenes':summary},indent=2),encoding='utf8')
for e in summary:
    print(e['name'], 'draw delta',round(e['draw']['deltaPct'],2),'tri delta',round(e['triangles']['deltaPct'],2),'pixel MAE',round(e['pixels']['meanAbsRGB'],3) if 'pixels' in e else 'not captured', 'HW' if hardware else 'SW correctness')
