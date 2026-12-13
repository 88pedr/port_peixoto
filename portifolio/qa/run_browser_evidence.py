import asyncio, json, urllib.parse, urllib.request
import os
import websockets

async def main():
    site = os.getenv('QA_SITE_URL', 'http://127.0.0.1:8000').rstrip('/') + '/#projetos'
    req = urllib.request.Request('http://127.0.0.1:9222/json/new?' + urllib.parse.quote(site, safe=':/'), method='PUT')
    target = json.load(urllib.request.urlopen(req))
    async with websockets.connect(target['webSocketDebuggerUrl'], origin='http://127.0.0.1:9222') as ws:
        i=0
        async def cmd(method, params=None):
            nonlocal i
            i+=1
            ident=i
            await ws.send(json.dumps({'id':ident,'method':method,'params':params or {}}))
            while True:
                msg=json.loads(await ws.recv())
                if msg.get('id')==ident:
                    return msg
        await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Network.enable')
        await cmd('Page.navigate', {'url':site})
        await asyncio.sleep(4)
        console=[]; network=[]
        # drain events for 2 sec while collect
        end=asyncio.get_running_loop().time()+2
        while asyncio.get_running_loop().time()<end:
            try:
                msg=await asyncio.wait_for(ws.recv(), timeout=.2)
                e=json.loads(msg)
                if e.get('method')=='Runtime.consoleAPICalled':
                    console.append(e['params'])
                if e.get('method')=='Network.requestWillBeSent':
                    network.append({'url':e['params']['request']['url'],'type':e['params']['type']})
            except asyncio.TimeoutError:
                pass
        ev=await cmd('Runtime.evaluate', {'expression':'''(() => ({
          meta: document.querySelector('#projetos-meta')?.textContent,
          cards: document.querySelectorAll('.projeto-card').length,
          status: document.querySelector('#catalogo-status-texto')?.textContent,
          detail: document.querySelector('#catalogo-status-detalhe')?.textContent,
          port: [...document.querySelectorAll('.projeto-card')].find(c => c.querySelector('.projeto-nome')?.textContent.includes('port_peixoto'))?.innerText,
          skip: document.querySelector('#btn-pular-entrada')?.textContent,
          hidden: document.hidden,
          lifecycle: window.__portfolio?.lifecycleEvents,
          entries: document.querySelectorAll('.projeto-card').length
        }))()''','returnByValue':True})
        print(json.dumps({'target':target['id'],'dom':ev['result']['result']['value'],'console':console,'network':network},ensure_ascii=False,indent=2))

asyncio.run(main())
