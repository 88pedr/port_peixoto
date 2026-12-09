"""Imprime um retrato dos repositórios públicos da conta 88pedr em JSON."""
import json
import re
from datetime import datetime
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

def consultar(url):
    pedido = Request(url, headers={"User-Agent": "portfolio-pesquisa", "X-GitHub-Api-Version": "2022-11-28"})
    with urlopen(pedido, timeout=30) as resposta:
        return json.load(resposta), resposta.headers.get("Link", "")

pagina = "https://api.github.com/users/88pedr/repos?type=owner&sort=full_name&per_page=100&page=1"
paginas = []
repositorios = []
while pagina:
    itens, links = consultar(pagina)
    paginas.append(pagina)
    for item in itens:
        linguagens, _ = consultar(item["languages_url"])
        registro = {campo: item[campo] for campo in ("name", "html_url", "description", "fork")}
        registro["languages"] = linguagens
        if not registro["description"]:
            try:
                readme, _ = consultar(item["url"] + "/readme")
                registro["readme"] = {"url": readme["html_url"], "blob_sha": readme["sha"]}
            except HTTPError as erro:
                if erro.code != 404:
                    raise
                registro["readme"] = None
        repositorios.append(registro)
    proxima = re.search(r'<([^>]+)>; rel="next"', links)
    pagina = proxima.group(1) if proxima else None
print(json.dumps({"consulta": datetime.now(ZoneInfo("America/Bahia")).isoformat(timespec="seconds"),
                  "paginas": paginas, "repositorios": repositorios}, indent=2, ensure_ascii=False))
