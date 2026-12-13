import asyncio,json,urllib.request,urllib.parse
import os
import websockets

async def main():
    targets=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list'))
    port=next(t for t in targets if t.get('url','').startswith(os.getenv('QA_SITE_URL', 'http://127.0.0.1:8002') + '/'))
    req=urllib.request.Request('http://127.0.0.1:9222/json/new?' + urllib.parse.quote('about:blank',safe=':/'), method='PUT')
    blank=json.load(urllib.request.urlopen(req))
    async def tab(t):
        async with websockets.connect(t['webSocketDebuggerUrl'], origin='http://127.0.0.1:9222') as ws:
            await ws.send(json.dumps({'id':1,'method':'Page.bringToFront','params':{}}))
            await ws.recv()
    await tab(blank)
    await asyncio.sleep(4)
    async with websockets.connect(port['webSocketDebuggerUrl'], origin='http://127.0.0.1:9222') as ws:
        await ws.send(json.dumps({'id':1,'method':'Page.bringToFront','params':{}})); await ws.recv()
        await asyncio.sleep(3)
        ident=2
        await ws.send(json.dumps({'id':ident,'method':'Runtime.evaluate','params':{'expression':'''(() => ({meta:document.querySelector('#projetos-meta')?.textContent,cards:document.querySelectorAll('.projeto-card').length,hidden:document.hidden,status:document.querySelector('#catalogo-status-texto')?.textContent,detail:document.querySelector('#catalogo-status-detalhe')?.textContent,errors:window.__portfolio?.errors||[]}))()''','returnByValue':True}}))
        while True:
            m=json.loads(await ws.recv())
            if m.get('id')==ident:
                print(json.dumps(m['result']['result']['value'],ensure_ascii=False,indent=2)); break
asyncio.run(main())
