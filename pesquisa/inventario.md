# Inventário público de 88pedr

Consulta em 2026-12-08T21:22:32-03:00 (Bahia). A API retornou 10 repositórios em uma página de até 100 itens. O cabeçalho Link não indicou página seguinte. Todos pertencem à conta e nenhum é fork.

| Repositório | Descrição | Fork | Linguagens (bytes) |
|---|---|---|---|
| [automation_for_windows](https://github.com/88pedr/automation_for_windows) | Automação para formatação na bancada | Não | Nenhuma detectada |
| [AWS_Developer](https://github.com/88pedr/AWS_Developer) | As an AWS Student Leader, here is my progress in studying AWS. | Não | Shell (415) |
| [class-notes-](https://github.com/88pedr/class-notes-) | algumas anotações de aula | Não | TeX (22550), HTML (3890) |
| [IA_AGENTS_DEVELOPER](https://github.com/88pedr/IA_AGENTS_DEVELOPER) | Desenvolvimento de software com time de agentes de ia | Não | Nenhuma detectada |
| [Learning-the-C-language](https://github.com/88pedr/Learning-the-C-language) | Atualmente, estou matriculado(a) na disciplina de Linguagem de Programação I, cujo conteúdo ministrado pela docente tem como foco a linguagem C. Usando seu compilador pessoal para estudarmos a linguagem. | Não | C (69771) |
| [Project-RPG_website](https://github.com/88pedr/Project-RPG_website) | Projeto de site de RPG. O README identifica o tema, mas não documenta funcionalidades, público ou estado de conclusão. [README consultado](https://github.com/88pedr/Project-RPG_website/blob/main/README.md) | Não | Python (579), HTML (473) |
| [projeto_planilha](https://github.com/88pedr/projeto_planilha) | planilha para gestão financeira com python | Não | Python (23555), CSS (3171), Dockerfile (353) |
| [Scratch_Projects_introdution_a_programmer](https://github.com/88pedr/Scratch_Projects_introdution_a_programmer) | tive a materia de introdução a programação aqui alguns do projetos que tive que construir | Não | Nenhuma detectada |
| [skills-introduction-to-git](https://github.com/88pedr/skills-introduction-to-git) | Exercise: Introduction to Git | Não | Shell (10246), JavaScript (9897), CSS (2537), HTML (1800) |
| [study-of-the-PYTHON-linguage](https://github.com/88pedr/study-of-the-PYTHON-linguage) | my new journey in my career | Não | Jupyter Notebook (65285) |

## Linguagens por volume

Somamos os bytes atribuídos a cada linguagem pelo endpoint /languages dos repositórios com fork=false. Forks aparecem no inventário e ficam fora da soma e da contagem por linguagem. Respostas vazias contribuem com zero bytes. Cada percentual usa o total de 214522 bytes como denominador. A coluna de presença conta cada repositório uma vez por linguagem.

| Linguagem | Bytes | % | Repositórios |
|---|---:|---:|---:|
| C | 69771 | 32.52 | 1 |
| Jupyter Notebook | 65285 | 30.43 | 1 |
| Python | 24134 | 11.25 | 2 |
| TeX | 22550 | 10.51 | 1 |
| Shell | 10661 | 4.97 | 2 |
| JavaScript | 9897 | 4.61 | 1 |
| HTML | 6163 | 2.87 | 3 |
| CSS | 5708 | 2.66 | 2 |
| Dockerfile | 353 | 0.16 | 1 |

## Conferência local

A partir da raiz do projeto, a primeira linha repete a coleta pela API pública e imprime os valores atuais. A segunda valida a amostra histórica sem rede. O JSON preserva a descrição original nula do projeto RPG para testar o resumo pelo README.

```bash
python3 pesquisa/consultar.py
python3 pesquisa/conferir.py
```

O README foi consultado com o comando abaixo. O campo content contém o arquivo em base64. O identificador do conteúdo consultado está em inventario.json.

```bash
curl -fsSL https://api.github.com/repos/88pedr/Project-RPG_website/readme
```
