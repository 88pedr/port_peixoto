import json
from collections import Counter
from pathlib import Path

dados = json.loads(Path(__file__).with_name("inventario.json").read_text())
repos = {r["name"]: r for r in dados["repositorios"]}
assert len(repos) == len(dados["repositorios"]) == 10
assert sum(r["fork"] for r in repos.values()) == 0
assert sum(not r["languages"] for r in repos.values()) == 3
assert repos["automation_for_windows"]["languages"] == {}
rpg = repos["Project-RPG_website"]
assert rpg["description"] is None and rpg["readme"]["url"].endswith("/README.md")
assert rpg["languages"] == {"Python": 579, "HTML": 473}
totais = Counter()
for repo in repos.values():
    if not repo["fork"]:
        totais.update(repo["languages"])
assert totais.most_common(3) == [("C", 69771), ("Jupyter Notebook", 65285), ("Python", 24134)]
print("OK: total, forks, linguagens ausentes, fonte README e três linguagens líderes.")
