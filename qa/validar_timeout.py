"""Verifica timeout, cache e recuperação em processos locais isolados."""
import asyncio
from contextlib import ExitStack
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import websockets


STUB = "http://127.0.0.1:18211"
DEBUG = "http://127.0.0.1:18222"


def ler(url):
    try:
        resposta = urlopen(url, timeout=5)
    except HTTPError as erro:
        resposta = erro
    with resposta:
        return resposta.status, json.load(resposta)


def cenario(nome):
    with urlopen(Request(STUB + "/cenario", data=nome.encode(), method="PUT"), timeout=5):
        pass


def chamadas():
    return [c["path"] for c in ler(STUB + "/__calls__")[1]["calls"]
            if c["path"].startswith(("/users/", "/repos/"))]


def iniciar(stack, cmd, env=None, log=subprocess.DEVNULL):
    processo = subprocess.Popen(cmd, env=env, stdout=log, stderr=subprocess.STDOUT)
    def parar():
        processo.terminate()
        processo.wait(timeout=8)
    stack.callback(parar)
    return processo


async def pronto(url, processo):
    for _ in range(80):
        if processo.poll() is not None:
            raise RuntimeError(f"Falha ao iniciar processo para {url}")
        try:
            return ler(url)[1]
        except OSError:
            await asyncio.sleep(.1)
    raise RuntimeError(f"Serviço indisponível em {url}")


async def verificar(tipo, pasta):
    porta = 18201 if tipo == "frio" else 18202
    site = f"http://127.0.0.1:{porta}"
    api = site + "/api/v1/catalogo"
    with ExitStack() as stack:
        arquivo = pasta / f"{tipo}.log"
        log = stack.enter_context(arquivo.open("w"))
        processo = iniciar(stack, [os.getenv("BACKEND_PYTHON", sys.executable), "-m", "uvicorn",
                                  "backend.main:app", "--host", "127.0.0.1", "--port", str(porta),
                                  "--no-access-log"],
                           os.environ | dict(GITHUB_API_BASE=STUB, GITHUB_USERNAME="88pedr",
                                             GITHUB_TOKEN="", CACHE_TTL_SECONDS="3", EXPOSE_DOCS="true",
                                             GITHUB_TIMEOUT_SECONDS="1.1", FAILURE_RETRY_SECONDS="4",
                                             GITHUB_COLLECT_TIMEOUT_SECONDS="10"), log)
        await pronto(site + "/openapi.json", processo)
        cenario("amostra" if tipo == "vencido" else "lento")
        if tipo == "vencido":
            status, base = ler(api)
            assert status == 200 and base["total"] == 10
            await asyncio.sleep(3.2)
            cenario("lento")

        pagina = next(t for t in ler(DEBUG + "/json/list")[1] if t["type"] == "page")
        async with websockets.connect(pagina["webSocketDebuggerUrl"]) as ws:
            seq = 0
            async def cmd(metodo, **params):
                nonlocal seq
                seq += 1
                await ws.send(json.dumps(dict(id=seq, method=metodo, params=params)))
                while True:
                    msg = json.loads(await ws.recv())
                    if msg.get("id") == seq:
                        return msg["result"]

            async def avaliar(expressao):
                r = await cmd("Runtime.evaluate", expression=expressao, returnByValue=True)
                return r["result"].get("value")

            async def tela(esperado):
                for _ in range(160):
                    resultado = await avaliar("""(() => {
                        const status = document.querySelector('#catalogo-status');
                        if (!status) return null;
                        return {texto: status.innerText, classe: status.className,
                                cartoes: document.querySelectorAll('.projeto-card').length,
                                marcador: !![...document.querySelectorAll('.projeto-nome')].find(
                                    n => n.textContent === 'fork-linguagem-c'),
                                http: performance.getEntriesByType('resource').filter(
                                    r => r.name.endsWith('/api/v1/catalogo')).at(-1)?.responseStatus};
                    })()""")
                    if resultado and esperado in resultado["classe"] and resultado.get("http") and resultado["texto"].strip():
                        return resultado
                    await asyncio.sleep(.05)
                raise AssertionError((tipo, resultado, await avaliar("location.href"), arquivo.read_text()[-2000:]))

            await cmd("Emulation.setEmulatedMedia", features=[dict(name="prefers-reduced-motion", value="reduce")])
            inicio = time.monotonic()
            await cmd("Page.navigate", url=site)
            falha = await tela("status-erro" if tipo == "frio" else "status-aviso")
            instante_falha = time.monotonic()
            segundos = instante_falha - inicio
            assert "Próxima tentativa" in falha["texto"]
            assert await avaliar("document.querySelector('#btn-tentar').disabled")
            primeira = chamadas()
            assert len(primeira) == 2 and "page=2" in primeira[-1]
            status, dados = ler(api)
            assert status == falha["http"] == (503 if tipo == "frio" else 200)
            assert falha["cartoes"] == (0 if tipo == "frio" else 10)
            if tipo == "vencido":
                assert dados["projetos"] == base["projetos"] and dados["cache"]["estado"] == "desatualizado"
            aviso = dados.get("aviso") or dados["erro"]
            prazo = datetime.fromisoformat(aviso["tentar_em"].replace("Z", "+00:00"))
            assert aviso["codigo"] == "github_indisponivel"
            assert chamadas() == primeira
            cenario("fork")  # remove o atraso e zera o histórico do stub
            for _ in range(3):
                assert ler(api)[0] == status
            assert not chamadas()
            await asyncio.sleep(max(0, (prazo - datetime.now(timezone.utc)).total_seconds()) + .15)
            await avaliar("document.querySelector('#btn-tentar').click()")
            recuperada = await tela("status-ok")
            resposta, atual = ler(api)
            assert resposta == recuperada["http"] == 200 and atual["cache"]["estado"] == "atual"
            assert recuperada["marcador"] and recuperada["cartoes"] == atual["total"] == 11
            resultado = dict(falha=falha, segundos_ate_interface=round(segundos, 3),
                             tentativa_na_origem=primeira, chamadas_adicionais_durante_espera=0,
                             tentar_em=aviso["tentar_em"], recuperacao=recuperada,
                             segundos_entre_falha_e_recuperacao=round(time.monotonic()-instante_falha, 3),
                             chamadas_na_recuperacao=len(chamadas()))
    resultado["logs"] = [l for l in arquivo.read_text().splitlines() if "catalogo " in l]
    assert any("falha=timeout" in l for l in resultado["logs"])
    return resultado


async def main():
    with ExitStack() as stack:
        pasta = Path(stack.enter_context(tempfile.TemporaryDirectory(dir=".", prefix=".qa-copilot-profile-")))
        stub = iniciar(stack, [sys.executable, "-m", "tests.github_stub", "--port", "18211", "--atraso-segundos", "2"])
        await pronto(STUB + "/__calls__", stub)
        chrome = iniciar(stack, ["google-chrome", "--headless=new", "--disable-gpu", "--no-first-run",
                                "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=18222",
                                "--user-data-dir=" + str((pasta / "chrome").resolve()), "about:blank"])
        await pronto(DEBUG + "/json/list", chrome)
        resultado = {"atraso_pagina_2_s": 2, "timeout_por_chamada_s": 1.1,
                     "orcamento_coleta_s": 10, "backoff_s": 4, "ttl_s": 3}
        for tipo in ("frio", "vencido"):
            resultado[tipo] = await verificar(tipo, pasta)
        print(json.dumps(resultado, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
