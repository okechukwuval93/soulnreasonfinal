#!/usr/bin/env python3
"""Single-file HTML previews of every page (CSS, JS and images inlined; links point at sibling preview files)."""
import re, base64, os, mimetypes, sys
P='public'; OUT=sys.argv[1] if len(sys.argv)>1 else 'previews'; os.makedirs(OUT, exist_ok=True)
pages=[f[:-5] for f in os.listdir(P) if f.endswith('.html') and f!='counsellor-desk.html' and not f.startswith(('read-','subject-'))]
import io
from PIL import Image
def data(path):
    m=mimetypes.guess_type(path)[0] or 'application/octet-stream'
    raw=open(os.path.join(P,path),'rb').read()
    if m in ('image/jpeg','image/png') and len(raw)>40000:   # previews only: shrink big photos so everything fits in one zip
        try:
            car='carousel/' in path; im=Image.open(io.BytesIO(raw)); im.thumbnail((600,600) if car else (900,900)); b=io.BytesIO()
            if m=='image/png' and im.mode in ('RGBA','LA','P'): im.save(b,'PNG',optimize=True)
            else: im.convert('RGB').save(b,'JPEG',quality=50 if car else 68,optimize=True); m='image/jpeg'
            raw=b.getvalue()
        except Exception: pass
    return 'data:%s;base64,%s'%(m,base64.b64encode(raw).decode())
for pg in pages:
    h=open(f'{P}/{pg}.html',encoding='utf-8').read()
    h=re.sub(r'<link rel="stylesheet" href="(assets/[^"]+\.css)"[^>]*>',lambda m:'<style>'+open(f'{P}/{m.group(1)}',encoding='utf-8').read()+'</style>',h)
    h=re.sub(r'<script defer src="(assets/[^"]+\.js)"></script>',lambda m:'<script>'+open(f'{P}/{m.group(1)}',encoding='utf-8').read().replace('</script','<\\/script')+'</script>',h)
    h=re.sub(r'<script[^>]*src="/_vercel[^>]*></script>','',h)
    h=re.sub(r'<link rel="(?:manifest|canonical|icon|apple-touch-icon|shortcut icon)"[^>]*>','',h)
    h=re.sub(r'(src|poster)="(assets/[^"]+\.(?:png|jpe?g|webp|svg|gif))"',lambda m:'%s="%s"'%(m.group(1),data(m.group(2))),h)
    h=re.sub(r'url\((["\']?)(assets/[^)"\']+\.(?:png|jpe?g|webp|svg))\1\)',lambda m:'url(%s)'%data(m.group(2)),h)
    h=re.sub(r'href="(index|subjects|daily|support|books|institution|about|join|space|tearing-room|the-word(?:-[a-z]+)?|scriptures|legal|you|codex|human-continuum)\.html(#[^"]*)?"',lambda m:'href="soul-and-reason-%s-preview.html%s"'%(m.group(1),m.group(2) or ''),h)
    if pg=='index':
        art='{'+','.join('%d:"%s"'%(k,data('assets/scripture/art%d.jpg'%k)) for k in range(10))+'}'
        h=h.replace('<head>','<head>\n<script>window.__SR_ART='+art+'</script>',1)
    if pg=='index':
        import json as _j
        h=h.replace('<head>','<head>\n<script>window.__SR_STAGE='+_j.dumps(open(f'{P}/assets/stage3d.js',encoding='utf-8').read()).replace('</','<\\/')+'</script>',1)
    h=re.sub(r'<head>','<head>\n<script>try{sessionStorage.setItem("sr_intro","1")}catch(e){}</script>',h,1)
    n='soul-and-reason-%s-preview.html'%pg
    open(f'{OUT}/{n}','w',encoding='utf-8').write(h); print(n, round(len(h)/1e6,2),'MB')
