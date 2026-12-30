# Recalculates the before/after workbooks and draws a preview, using LibreOffice.
import uno,sys,time,subprocess,os,json
from com.sun.star.beans import PropertyValue as PV
def pv(n,v):
    p=PV();p.Name=n;p.Value=v;return p
cfg=json.load(open(sys.argv[1],encoding='utf-8'));url=uno.systemPathToFileUrl
pipe='nanh%d'%os.getpid()
p=subprocess.Popen([cfg['soffice'],'-env:UserInstallation='+url(cfg['profile']),'--headless','--norestore','--nologo','--accept=pipe,name=%s;urp;'%pipe])
ctx=uno.getComponentContext();res=ctx.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver',ctx);c=None
for _ in range(120):
    try: c=res.resolve('uno:pipe,name=%s;urp;StarOffice.ComponentContext'%pipe);break
    except Exception: time.sleep(.5)
if c is None: p.kill();sys.exit('LibreOffice did not start')
dk=c.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop',c)
def used(s):
    k=s.createCursor();k.gotoEndOfUsedArea(False);a=k.RangeAddress;return a.EndColumn,a.EndRow
def load(f): return dk.loadComponentFromURL(url(f),'_blank',0,(pv('Hidden',True),pv('UpdateDocMode',0),pv('MacroExecutionMode',0)))
def values(d):
    d.calculateAll();o={}
    for s in d.Sheets:
        x,y=used(s);o[s.Name]=s.getCellRangeByPosition(0,0,x,y).getDataArray()
    return o
def L(i):
    s='';i+=1
    while i: i,r=divmod(i-1,26);s=chr(65+r)+s
    return s
try:
    out={}
    for src,pdf in cfg.get('convert',[]):
        d=load(src);d.storeToURL(url(pdf),(pv('FilterName','writer_pdf_Export'),));d.close(True)
    if cfg.get('convert'): d=None
    elif cfg.get('old'):
        d=load(cfg['old']);a=values(d);d.close(True)
        d=load(cfg['new']);b=values(d);keep=cfg.get('always',{})
        for n in b:
            o=a.get(n,());z={};k=set(keep.get(n,[]))
            for y,row in enumerate(b[n]):
                q=o[y] if y<len(o) else ()
                for x,v in enumerate(row):
                    w=q[x] if x<len(q) else None;r=L(x)+str(y+1)
                    if (v!=w or r in k) and v is not None: z[r]=v
            if z: out[n]=z
    else: d=load(cfg['new'])
    if cfg.get('pdf'):
        s=[q for q in d.Sheets if q.Name==cfg['sheet']][0];x,y=used(s);dp=s.DrawPage
        a=s.getCellRangeByPosition(0,0,x,y);w,h=a.Size.Width,a.Size.Height
        for i in range(dp.Count):
            g=dp.getByIndex(i)
            while g.Position.X+g.Size.Width>w and x<400: x+=1;w=s.getCellRangeByPosition(0,0,x,0).Size.Width
            while g.Position.Y+g.Size.Height>h and y<20000: y+=5;h=s.getCellRangeByPosition(0,0,0,y).Size.Height
        a=s.getCellRangeByPosition(0,0,x,y);w,h=a.Size.Width,a.Size.Height
        t=d.StyleFamilies.getByName('PageStyles').getByName(s.PageStyle);t.HeaderIsOn=False;t.FooterIsOn=False
        f=min(1,280000/max(w,h));t.IsLandscape=w>h
        for m in ('LeftMargin','RightMargin','TopMargin','BottomMargin'): setattr(t,m,500)
        t.Width=int(w*f)+1200;t.Height=int(h*f)+1200;t.ScaleToPagesX=1;t.ScaleToPagesY=1
        s.setPrintTitleRows(False);s.setPrintTitleColumns(False);s.setPrintAreas((a.RangeAddress,))
        d.storeToURL(url(cfg['pdf']),(pv('FilterName','calc_pdf_Export'),pv('FilterData',uno.Any('[]com.sun.star.beans.PropertyValue',(pv('Selection',a),)))))
    if d: d.close(True)
    json.dump(out,open(cfg['out'],'w',encoding='utf-8'),ensure_ascii=False)
finally:
    try: dk.terminate()
    except Exception: pass
    try: p.wait(15)
    except Exception: p.kill()
