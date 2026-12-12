import asyncio,json,urllib.request
import websockets
async def main():
 targets=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json/list'))
 port=next(t for t in targets if t.get('url','').startswith('http://127.0.0.1:8006'))
 async with websockets.connect(port['webSocketDebuggerUrl'],origin='http://127.0.0.1:9222') as ws:
  async def cmd(i,m,p=None):
   await ws.send(json.dumps({'id':i,'method':m,'params':p or {}}))
   while True:
    x=json.loads(await ws.recv())
    if x.get('id')==i:return x
  await cmd(1,'Runtime.enable')
  r=await cmd(2,'Runtime.evaluate',{'expression':'''(() => { const cards=[...document.querySelectorAll('.projeto-card')]; cards[0]?.focus(); return {count:cards.length,first:cards[0]?.queryContent,skip:!!document.querySelector('#btn-pular-entrada')}; })()''','returnByValue':True})
  await cmd(3,'Input.dispatchKeyEvent',{'type':'keyDown','key':'ArrowRight','code':'ArrowRight','windowsVirtualKeyCode':39})
  await cmd(4,'Input.dispatchKeyEvent',{'type':'keyUp','key':'ArrowRight','code':'ArrowRight','windowsVirtualKeyCode':39})
  await asyncio.sleep(.2)
  r2=await cmd(5,'Runtime.evaluate',{'expression':'''(() => ({focused:[...document.querySelectorAll('.projeto-card')].findIndex(c=>c===document.activeElement), cards:[...document.querySelectorAll('.projeto-card')].map(c=>c.querySelector('.projeto-nome')?.textContent)}))()''','returnByValue':True})
  await cmd(6,'Input.dispatchKeyEvent',{'type':'keyDown','key':'Enter','code':'Enter','windowsVirtualKeyCode':13})
  await cmd(7,'Input.dispatchKeyEvent',{'type':'keyUp','key':'Enter','code':'Enter','windowsVirtualKeyCode':13})
  await asyncio.sleep(.2)
  r3=await cmd(8,'Runtime.evaluate',{'expression':'''(() => {const c=document.activeElement?.closest('.projeto-card');return {active:document.activeElement?.className,details:c?c.querySelector('.projeto-detalhes')?.hidden===false:false,skipVisible:!document.querySelector('#btn-pular-entrada')?.hidden};})()''','returnByValue':True})
  await cmd(9,'Input.dispatchKeyEvent',{'type':'keyDown','key':'ArrowLeft','code':'ArrowLeft','windowsVirtualKeyCode':37})
  await cmd(10,'Input.dispatchKeyEvent',{'type':'keyUp','key':'ArrowLeft','code':'ArrowLeft','windowsVirtualKeyCode':37})
  await asyncio.sleep(.2)
  r4=await cmd(11,'Runtime.evaluate',{'expression':'''(() => ({focusedCard:[...document.querySelectorAll('.projeto-card')].findIndex(c=>c===document.activeElement),detailsOpen:[...document.querySelectorAll('.projeto-detalhes')].filter(d=>!d.hidden).length}))()''','returnByValue':True})
  print(json.dumps({'initial':r['result']['result']['value'],'arrowRight':r2['result']['result']['value'],'details':r3['result']['result']['value'],'afterArrowLeft':r4['result']['result']['value']},ensure_ascii=False,indent=2))
asyncio.run(main())
