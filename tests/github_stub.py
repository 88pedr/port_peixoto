from __future__ import annotations

import argparse
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse


SAMPLE_REPOS = [
    {
        "id": 1001,
        "name": "automation_for_windows",
        "html_url": "https://github.com/88pedr/automation_for_windows",
        "description": "Automação para formatação na bancada",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1002,
        "name": "AWS_Developer",
        "html_url": "https://github.com/88pedr/AWS_Developer",
        "description": "As an AWS Student Leader, here is my progress in studying AWS.",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1003,
        "name": "class-notes-",
        "html_url": "https://github.com/88pedr/class-notes-",
        "description": "algumas anotações de aula",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1004,
        "name": "IA_AGENTS_DEVELOPER",
        "html_url": "https://github.com/88pedr/IA_AGENTS_DEVELOPER",
        "description": "Desenvolvimento de software com time de agentes de ia",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1005,
        "name": "Learning-the-C-language",
        "html_url": "https://github.com/88pedr/Learning-the-C-language",
        "description": "Atualmente, estou matriculado(a) na disciplina de Linguagem de Programação I, cujo conteúdo ministrado pela docente tem como foco a linguagem C. Usando seu compilador pessoal para estudarmos a linguagem.",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1006,
        "name": "Project-RPG_website",
        "html_url": "https://github.com/88pedr/Project-RPG_website",
        "description": None,
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1007,
        "name": "projeto_planilha",
        "html_url": "https://github.com/88pedr/projeto_planilha",
        "description": "planilha para gestão financeira com python",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1008,
        "name": "Scratch_Projects_introdution_a_programmer",
        "html_url": "https://github.com/88pedr/Scratch_Projects_introdution_a_programmer",
        "description": "tive a materia de introdução a programação aqui alguns do projetos que tive que construir",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1009,
        "name": "skills-introduction-to-git",
        "html_url": "https://github.com/88pedr/skills-introduction-to-git",
        "description": "Exercise: Introduction to Git",
        "fork": False,
        "default_branch": "main",
    },
    {
        "id": 1010,
        "name": "study-of-the-PYTHON-linguage",
        "html_url": "https://github.com/88pedr/study-of-the-PYTHON-linguage",
        "description": "my new journey in my career",
        "fork": False,
        "default_branch": "main",
    },
]

LANGUAGES = {
    "automation_for_windows": {},
    "AWS_Developer": {"Shell": 415},
    "class-notes-": {"TeX": 22550, "HTML": 3890},
    "IA_AGENTS_DEVELOPER": {},
    "Learning-the-C-language": {"C": 69771},
    "Project-RPG_website": {"Python": 579, "HTML": 473},
    "projeto_planilha": {"Python": 23555, "CSS": 3171, "Dockerfile": 353},
    "Scratch_Projects_introdution_a_programmer": {},
    "skills-introduction-to-git": {"Shell": 10246, "JavaScript": 9897, "CSS": 2537, "HTML": 1800},
    "study-of-the-PYTHON-linguage": {"Jupyter Notebook": 65285},
}

README_RPG = "# Project-RPG_website\n\nProjeto de site de RPG\n"

FORK_REPO = {
    "id": 9999,
    "name": "fork-linguagem-c",
    "html_url": "https://github.com/88pedr/fork-linguagem-c",
    "description": "Fork de exemplo para teste",
    "fork": True,
    "default_branch": "main",
}
FORK_LANGUAGES = {"C": 100000}


class StubState:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.scenario = "amostra"
        self.calls: list[dict] = []

    def set_scenario(self, scenario: str) -> None:
        with self.lock:
            self.scenario = scenario.strip().lower()
            self.calls.clear()

    def get_scenario(self) -> str:
        with self.lock:
            return self.scenario

    def record(self, method: str, path: str) -> None:
        with self.lock:
            self.calls.append({"method": method, "path": path, "ts": time.time()})

    def snapshot_calls(self) -> list[dict]:
        with self.lock:
            return list(self.calls)


STATE = StubState()


def _json_bytes(data: object) -> bytes:
    return json.dumps(data, ensure_ascii=False).encode("utf-8")


def _repos_for_scenario(scenario: str) -> list[dict]:
    if scenario == "fork":
        return [dict(repo) for repo in SAMPLE_REPOS] + [dict(FORK_REPO)]
    repos = [dict(repo) for repo in SAMPLE_REPOS]
    if scenario in {"readme_ausente", "readme_lacuna"}:
        for repo in repos:
            if repo["name"] == "Project-RPG_website":
                repo["description"] = None
    return repos


class Handler(BaseHTTPRequestHandler):
    server_version = "GitHubStub/1.0"

    def log_message(self, fmt: str, *args: object) -> None:
        # quieter
        return

    def _send_json(self, status: int, payload: object, headers: dict[str, str] | None = None) -> None:
        body = _json_bytes(payload)
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if headers:
            for k, v in headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _send_text(self, status: int, text: str, headers: dict[str, str] | None = None) -> None:
        body = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if headers:
            for k, v in headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self) -> str:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return ""
        return self.rfile.read(length).decode("utf-8", errors="replace")

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        STATE.record("PUT", self.path)
        if parsed.path == "/cenario":
            body = self._read_body().strip().lower()
            accepted = {
                "amostra",
                "vazio",
                "indisponivel",
                "limite",
                "fork",
                "parcial",
                "readme_ausente",
                "readme_lacuna",
            }
            if body not in accepted:
                self._send_json(400, {"erro": "cenario_invalido", "aceitos": sorted(accepted)})
                return
            STATE.set_scenario(body)
            self._send_json(200, {"ok": True, "cenario": body})
            return
        self._send_json(404, {"erro": "nao_encontrado"})

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        STATE.record("GET", self.path)
        scenario = STATE.get_scenario()

        if parsed.path == "/__calls__":
            self._send_json(200, {"cenario": scenario, "calls": STATE.snapshot_calls()})
            return

        # Rate limit scenario (applies to all GitHub-like endpoints)
        if scenario == "limite":
            reset = int(time.time()) + 5
            self._send_json(
                403,
                {
                    "message": "API rate limit exceeded for local test.",
                    "documentation_url": "https://docs.github.com/rest/overview/resources-in-the-rest-api#rate-limiting",
                },
                headers={
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(reset),
                },
            )
            return

        if scenario == "indisponivel":
            self._send_json(503, {"message": "Service unavailable"})
            return

        # repos list
        if parsed.path == "/users/88pedr/repos":
            if scenario == "vazio":
                self._send_json(200, [])
                return

            query = parse_qs(parsed.query)
            page = int((query.get("page", ["1"]) or ["1"])[0])
            per_page = int((query.get("per_page", ["100"]) or ["100"])[0])
            repos = _repos_for_scenario(scenario)

            # split in two pages for amostra/fork/parcial
            page1 = repos[:5]
            page2 = repos[5:]
            base = f"http://{self.headers.get('Host', '127.0.0.1:8011')}/users/88pedr/repos?type=owner&per_page={per_page}"

            if scenario == "parcial":
                if page == 1:
                    headers = {"Link": f'<{base}&page=2>; rel="next", <{base}&page=2>; rel="last"'}
                    self._send_json(200, page1, headers=headers)
                    return
                # second page fails
                self._send_json(503, {"message": "Service unavailable on second page"})
                return

            # amostra/fork
            if page <= 1:
                headers = {"Link": f'<{base}&page=2>; rel="next", <{base}&page=2>; rel="last"'}
                self._send_json(200, page1, headers=headers)
                return
            else:
                headers = {"Link": f'<{base}&page=1>; rel="prev", <{base}&page=1>; rel="first"'}
                self._send_json(200, page2, headers=headers)
                return

        # languages
        if parsed.path.startswith("/repos/88pedr/") and parsed.path.endswith("/languages"):
            name = parsed.path[len("/repos/88pedr/"):-len("/languages")]
            if name == "fork-linguagem-c" and scenario == "fork":
                self._send_json(200, FORK_LANGUAGES)
                return
            if name in LANGUAGES:
                self._send_json(200, LANGUAGES[name])
                return
            self._send_json(404, {"message": "Not Found"})
            return

        # readme
        if parsed.path.startswith("/repos/88pedr/") and parsed.path.endswith("/readme"):
            name = parsed.path[len("/repos/88pedr/"):-len("/readme")]
            if name == "Project-RPG_website":
                if scenario == "readme_ausente":
                    self._send_json(404, {"message": "Not Found"})
                    return
                import base64
                readme_text = (
                    "# README\n\n## Sobre\n\n## Projeto\n"
                    if scenario == "readme_lacuna"
                    else README_RPG
                )
                content = base64.b64encode(readme_text.encode("utf-8")).decode("ascii")
                self._send_json(200, {
                    "name": "README.md",
                    "path": "README.md",
                    "html_url": "https://github.com/88pedr/Project-RPG_website/blob/main/README.md",
                    "download_url": None,
                    "encoding": "base64",
                    "content": content,
                })
                return
            # No README for others in this stub (or return 404)
            self._send_json(404, {"message": "Not Found"})
            return

        self._send_json(404, {"message": "Not Found"})


def main() -> None:
    parser = argparse.ArgumentParser(description="Simulador local da API do GitHub para o portfólio.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8011)
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"GitHub stub rodando em http://{args.host}:{args.port} (cenario=amostra)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
