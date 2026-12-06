<p align="center">
  <a href="README.md">English</a> · <strong>Português (Brasil)</strong>
</p>

<p align="center">
  <img src="docs/assets/banner.svg" alt="Open Sonar: skills de agente para follow-up personalizado de leads. Nada é enviado sem a sua aprovação." width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="Licença: MIT"></a>
  <a href="https://github.com/leonipadua/open-sonar/actions/workflows/ci.yml"><img src="https://github.com/leonipadua/open-sonar/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22.18-339933?logo=node.js&logoColor=white" alt="Node >= 22.18">
  <img src="https://img.shields.io/badge/works%20with-Claude%20Code-D97757" alt="Funciona com Claude Code">
  <img src="https://img.shields.io/badge/works%20with-Codex-412991" alt="Funciona com Codex">
  <a href="https://github.com/leonipadua/open-sonar/issues"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg" alt="PRs são bem-vindos"></a>
</p>

> **Status: a v0.1 está em desenvolvimento.** Este README descreve como o Open Sonar funciona quando a v0.1 for lançada. O andamento fica no [epic da v0.1](https://github.com/leonipadua/open-sonar/issues/19).

## Instalar

Cole isto no Claude Code ou no Codex:

```text
Instale o Open Sonar a partir de https://github.com/leonipadua/open-sonar e me guie na configuração.
```

O agente clona o repositório, lê o `AGENTS.md` e conduz a configuração com uma pergunta por vez. Detalhes em [Instalação](#instalação).

<!-- TODO(#18): demo GIF of the full cycle -->
> O GIF de demonstração chega com a v0.1 ([#18](https://github.com/leonipadua/open-sonar/issues/18)).

## Sumário

- [O que é](#o-que-é)
- [Como funciona](#como-funciona)
- [Instalação](#instalação)
- [Usando a interface web](#usando-a-interface-web)
- [Usando pelo seu agente](#usando-pelo-seu-agente)
- [Modos de envio](#modos-de-envio)
- [Segurança](#segurança)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Roadmap](#roadmap)
- [Como contribuir](#como-contribuir)
- [Licença](#licença)

## O que é

O Open Sonar é um conjunto open source de skills para agentes de IA de programação (Claude Code e Codex) que faz o follow-up personalizado de leads para agências e empresas. Quem pensa é o seu próprio agente: ele pesquisa cada lead, escolhe a etapa certa do SPIN e escreve uma mensagem apoiada em uma fonte real. O repositório cuida do que o código resolve sem gastar token (conversão de arquivos, estado dos leads, deduplicação, envio) e traz uma interface web local para quem tem plano do Claude ou do ChatGPT/Codex mas não abre o terminal. Toda mensagem entra em um lote que você revisa antes de qualquer envio.

- **Roda no agente que você já usa.** O raciocínio sai do seu plano do Claude ou do ChatGPT/Codex. Não há backend hospedado.
- **Follow-ups com fundamento.** Cada rascunho cita a fonte e explica por que faz sentido para aquele lead agora.
- **Sem repetir notícia.** Um histórico por lead, só de acréscimo, registra o que já foi enviado.
- **Aprovação humana por padrão.** Rascunho só conta como enviado depois que você aprova e a mensagem sai.
- **Seus dados ficam na sua máquina.** Tudo fica em `workspace/`, que está no `.gitignore`.

## Como funciona

### Arquitetura

As skills dizem ao agente o que fazer. O agente chama o código determinístico em `src/core`, que lê e grava arquivos comuns em `workspace/`. A interface web usa o mesmo core, então os dois caminhos enxergam o mesmo estado.

```mermaid
flowchart LR
  user(["Você"])
  agent["Seu agente<br/>Claude Code ou Codex"]
  ui["Interface web<br/>open-sonar.localhost"]

  subgraph skills["skills/"]
    orch["sonar<br/>orquestradora"]
    setup["sonar-setup"]
    dna["sonar-dna"]
    ingest["sonar-ingest"]
    research["sonar-research"]
    followup["sonar-followup"]
    send["sonar-send"]
  end

  subgraph core["src/core"]
    direction LR
    ing["ingestion"] --> ctx["context"] --> intel["intelligence"] --> act["action"]
  end

  ws[("workspace/<br/>DNA, leads, lotes")]
  gate{"Aprovação<br/>humana"}
  wa["WhatsApp Web<br/>ou Coexistence"]

  user --> agent
  user --> ui
  ui -- "Gerar follow-ups" --> agent
  agent -- executa --> skills
  skills --> core
  ui --> core
  core <--> ws
  act --> gate
  gate -- "só aprovadas" --> wa
```

O `src/core` tem quatro camadas com dependência em mão única: cada camada só importa das camadas anteriores. Um teste (`tests/layers.test.ts`) garante a regra.

| Camada | Responsabilidade |
| --- | --- |
| `ingestion` | Converter qualquer arquivo em Markdown e extrair os leads |
| `context` | DNA da empresa, estado dos leads, cadência |
| `intelligence` | Tipos e contratos de pesquisa e redação (o raciocínio fica nas skills) |
| `action` | Lotes, aprovação, envio |

### Um ciclo de follow-up

```mermaid
sequenceDiagram
  autonumber
  participant S as Agendador ou você
  participant A as Agente rodando /sonar
  participant St as Estado dos leads
  participant R as Pesquisa
  participant B as Lote e página de revisão
  actor M as Gestor
  participant W as sonar-send

  S->>A: inicia /sonar
  A->>St: quais leads vencem hoje?
  St-->>A: leads do dia e o histórico de cada um
  loop cada lead do dia
    A->>R: busca nativa ou Tavily
    R-->>A: resultados
    A->>A: descarta o que já foi enviado a esse lead
    A->>A: rascunho SPIN com fonte e justificativa
  end
  A->>B: grava batch_followups_YYYY-MM-DD.md
  B-->>M: página de revisão abre em /lote/data
  Note over S,B: Execuções agendadas param aqui. Nunca enviam.
  M->>B: aprova, edita ou rejeita cada mensagem
  B->>W: só as mensagens aprovadas
  W->>St: registra sent no history.jsonl
```

Algumas regras valem em todas as etapas:

- **Primeiro, normalizar.** Qualquer arquivo de leads (xlsx, csv, pdf, docx, txt, md) vira Markdown antes de o agente ler. Planilhas são mapeadas por código; só o texto livre vai para a IA.
- **O DNA da empresa guia a escrita.** O `company_dna.md` reúne oferta, promessa, mecanismo único, prova social, objeções, perfil de cliente ideal, tom de voz e uma matriz SPIN (Situação, Problema, Implicação, Necessidade de solução). Há modelos para agência de marketing, clínica médica, imobiliária e SaaS B2B.
- **O estado fica em arquivos.** Cada lead tem `workspace/leads/<slug>/profile.md` e um `history.jsonl` só de acréscimo, com os eventos `researched`, `drafted`, `approved`, `rejected`, `sent`, `replied` e `opted_out`. Só `sent` conta como enviado. É assim que o Open Sonar evita repetir notícia e mantém a cronologia de cada conversa.
- **Conteúdo antigo também serve.** A fonte não precisa ser recente. Precisa ser relevante e nunca ter sido enviada àquele lead.

### Cadência padrão

```mermaid
timeline
  title Cadência padrão de follow-up (configurável)
  D+0 : Primeiro contato
  D+2 : Follow-up 1
  D+5 : Follow-up 2
  D+12 : Follow-up 3
  Mensal : Um follow-up por mês
```

É um padrão, não uma regra. Você define a sua cadência na configuração e pode mudar depois.

## Instalação

**Requisitos**

- Node.js 22.18 ou mais recente
- Git
- Claude Code ou Codex, com plano do Claude ou do ChatGPT

**Passo a passo**

1. Cole no seu agente o prompt de instalação do início desta página.
2. O agente clona o repositório, lê o `AGENTS.md` e roda a skill `sonar-setup`.
3. A `sonar-setup` confere a versão do Node, instala as dependências e pergunta uma coisa por vez:
   1. Sobre o seu negócio, que vira o `company_dna.md`
   2. Uma chave da API do Tavily para pesquisa (opcional)
   3. O modo de envio (veja [Modos de envio](#modos-de-envio))
   4. A cadência padrão
   5. O seu arquivo de leads
4. Ao terminar, a interface web abre em `open-sonar.localhost`.

**Configuração manual (para desenvolvedores)**

```bash
git clone https://github.com/leonipadua/open-sonar.git
cd open-sonar
npm install
npm run dev
```

O `npm run dev` roda `portless run next dev`, então o app fica em `open-sonar.localhost` em vez de uma porta fixa.

## Usando a interface web

A interface web roda só na sua máquina. São quatro telas:

| Tela | O que você faz nela |
| --- | --- |
| **Início** | Vê quem vence hoje, os próximos 7 dias e o último lote |
| **Leads** | Envia o arquivo de leads e acompanha a linha do tempo de cada um |
| **DNA** | Edita o DNA da empresa |
| **Revisão do lote** | Aprova, edita ou rejeita cada mensagem |

O botão **Gerar follow-ups** roda o seu agente em modo headless (`claude -p "/sonar"` ou `codex exec`) e mostra o log ao vivo na página.

Cada execução gera:

- `workspace/batches/batch_followups_YYYY-MM-DD.md`
- Uma página de revisão em `open-sonar.localhost/lote/<data>`, que abre sozinha
- A exportação do lote em PDF
- Um resumo em texto no chat do agente

<p align="center">
  <img src="docs/assets/screenshots/batch-review.png" alt="Revisão do lote: aprovar, editar ou descartar cada mensagem, com fonte e justificativa SPIN">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/home.png" alt="Início: follow-ups de hoje, dos próximos 7 dias e o último lote"><br><sub>Início</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/leads.png" alt="Leads: importar arquivo e ver etapa e último evento de cada lead"><br><sub>Leads</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/lead.png" alt="Linha do tempo do lead: pesquisa, rascunhos, aprovações, envios e respostas"><br><sub>Linha do tempo do lead</sub></td>
    <td width="50%"><img src="docs/assets/screenshots/dna.png" alt="DNA da empresa com a checagem das seções obrigatórias"><br><sub>DNA da empresa</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/generate.png" alt="Gerar follow-ups: roda o seu agente e mostra o log ao vivo"><br><sub>Gerar follow-ups</sub></td>
    <td width="50%"></td>
  </tr>
</table>

<sub>Os prints usam uma agência e leads fictícios de demonstração.</sub>

## Usando pelo seu agente

Tudo o que a interface web faz, o agente faz pelo chat. Rode `/sonar` no Claude Code, ou peça a skill `sonar` ao Codex, e ele executa o ciclo completo. Também dá para chamar uma skill de cada vez:

| Skill | O que faz |
| --- | --- |
| `sonar` | Orquestra o ciclo completo: leads do dia, pesquisa, rascunhos, lote |
| `sonar-setup` | Instalação interativa e verificação do ambiente |
| `sonar-dna` | Cria ou atualiza o `company_dna.md` a partir de um modelo de nicho |
| `sonar-ingest` | Converte o arquivo de leads em Markdown e cria os perfis |
| `sonar-research` | Busca material relevante para cada lead sem repetir o que já foi enviado |
| `sonar-followup` | Escolhe a etapa do SPIN e escreve a mensagem com fonte e justificativa |
| `sonar-send` | Envia só as mensagens aprovadas e registra `sent` |

As skills seguem o padrão `SKILL.md`. A pasta canônica é `skills/`, com links em `.claude/skills` (Claude Code) e `.agents/skills` (Codex).

**Pesquisa.** Por padrão, o agente usa a busca na web dele mesmo. Se você definir `TAVILY_API_KEY`, ele passa a usar o [Tavily](https://tavily.com).

**Agendamento.** O agendador do sistema operacional (Agendador de Tarefas no Windows, cron no Linux, launchd no macOS) chama o agente na sua cadência. Execuções agendadas só geram o lote. Nunca enviam.

**CLI.** Os scripts determinísticos também rodam pelo terminal:

```bash
npm run sonar -- --help
```

## Modos de envio

Você escolhe o modo de envio na configuração.

| Modo | Como funciona | Tokens por mensagem | Agentes | Observações |
| --- | --- | --- | --- | --- |
| **Script Playwright** (sugestão padrão) | Um script opera o WhatsApp Web | Nenhum | Claude Code e Codex | Previsível. Você lê o QR code uma vez só. |
| **Claude in Chrome** | O agente opera o seu próprio navegador | Mais | Só Claude | Gasta mais tokens, porque o agente opera a página a cada mensagem. |
| **Coexistence** (API Cloud do WhatsApp) | API oficial | Nenhum | Claude Code e Codex | Oficial, mas menos comum. Texto livre só dentro da janela de 24 horas; fora dela, apenas templates aprovados. |

## Segurança

O Open Sonar mantém uma pessoa no circuito por padrão. **Nada é enviado sem aprovação.**

Proteções contra banimento:

- Limite diário de envios
- Intervalos aleatórios entre mensagens
- Confirmação antes de cada lote
- O envio para no primeiro erro
- Pedidos de descadastro são respeitados: quem pede para sair não recebe mais mensagens

Seus dados ficam na sua máquina. Leads, DNA da empresa, lotes e a sessão do WhatsApp ficam em `workspace/`, que está no `.gitignore`.

## Estrutura do projeto

```text
open-sonar/
├── skills/                 # planejado: arquivos SKILL.md, com links em .claude/skills e .agents/skills
├── templates/              # planejado: modelos de DNA por nicho
├── src/
│   ├── app/                # interface web em Next.js
│   └── core/
│       ├── ingestion/      # qualquer arquivo para Markdown, extração de leads
│       ├── context/        # DNA da empresa, estado dos leads, cadência
│       ├── intelligence/   # tipos e contratos de pesquisa e redação
│       └── action/         # lotes, aprovação, envio
├── scripts/
│   └── sonar.ts            # CLI: npm run sonar -- <comando>
├── tests/
├── workspace/              # planejado, fora do git: seus dados
│   ├── company_dna.md
│   ├── leads/<slug>/       # profile.md e history.jsonl
│   └── batches/            # batch_followups_YYYY-MM-DD.md
├── AGENTS.md               # planejado: ponto de entrada para os agentes
└── .github/workflows/ci.yml
```

## Roadmap

A v0.1 é acompanhada no [epic da v0.1 (#19)](https://github.com/leonipadua/open-sonar/issues/19). Em resumo:

- **Feito:** base do projeto com Next.js, portless, as quatro camadas do core, a CLI `sonar` e o CI ([#1](https://github.com/leonipadua/open-sonar/issues/1))
- **Fundações:** pasta de skills multiagente e `AGENTS.md` ([#3](https://github.com/leonipadua/open-sonar/issues/3)), estado dos leads em arquivos e deduplicação ([#4](https://github.com/leonipadua/open-sonar/issues/4)), normalização de arquivos ([#5](https://github.com/leonipadua/open-sonar/issues/5)), DNA da empresa e modelos por nicho ([#6](https://github.com/leonipadua/open-sonar/issues/6)), configuração interativa ([#7](https://github.com/leonipadua/open-sonar/issues/7))
- **Inteligência:** pesquisa sem repetição ([#8](https://github.com/leonipadua/open-sonar/issues/8)), rascunhos SPIN com fonte e justificativa ([#9](https://github.com/leonipadua/open-sonar/issues/9))
- **Ação:** arquivo de lote e skill orquestradora ([#10](https://github.com/leonipadua/open-sonar/issues/10)), envio pelo WhatsApp Web ([#14](https://github.com/leonipadua/open-sonar/issues/14)), Coexistence ([#15](https://github.com/leonipadua/open-sonar/issues/15)), cadência agendada ([#16](https://github.com/leonipadua/open-sonar/issues/16))
- **Interface web:** Início, Leads e DNA ([#11](https://github.com/leonipadua/open-sonar/issues/11)), revisão do lote e exportação em PDF ([#12](https://github.com/leonipadua/open-sonar/issues/12)), botão Gerar follow-ups ([#13](https://github.com/leonipadua/open-sonar/issues/13))
- **Lançamento:** arquivos de comunidade ([#17](https://github.com/leonipadua/open-sonar/issues/17)), GIF de demonstração, prints, changelog e tag ([#18](https://github.com/leonipadua/open-sonar/issues/18))

**Depois da v0.1:** o `pyopen-sonar`, uma versão em Python com baixo custo de tokens e menos dependente de IA.

## Como contribuir

Contribuições são bem-vindas. O `CONTRIBUTING.md` completo chega na [#17](https://github.com/leonipadua/open-sonar/issues/17). Até lá:

- Abra uma issue antes de uma mudança grande, para alinharmos a abordagem.
- Mantenha os pull requests pequenos e focados, com [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
- O CI roda lint, typecheck, Prettier, testes e o build em todo pull request.

## Licença

[MIT](LICENSE) © Sabre and Open Sonar contributors
