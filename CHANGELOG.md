# Changelog

Segue [Versionamento Semântico](https://semver.org/lang/pt-BR/).

`v1.0.0-rc.1` foi a primeira versão na `main`; a atual é a `v1.0.0-rc.2`. É um *release candidate*: o código está completo e testado, mas o deploy (Neon e Vercel), os telemóveis reais e o Wi-Fi do campus ainda não foram verificados (ver [VALIDACAO-SEGURANCA.md](docs/VALIDACAO-SEGURANCA.md)). Passa a `v1.0.0` depois dessa verificação.

## [v1.2.2-rc.1] — 2026-12-01

### Documentos institucionais em PDF
- **Novo motor de documentos** (`lib/pdf-doc.ts`) usado nos três relatórios exportados (inquérito, situação e votação para a Direção): margens largas, **texto justificado** com entrelinha folgada e controlo de linhas órfãs, secções numeradas, cabeçalho e rodapé correntes com a classificação **«documento confidencial»** e «Página X de Y», tabelas com cabeçalho repetido, caixas de números e barras com o valor alinhado à direita.
- **Relatório do inquérito**: ficha de identificação, aviso de confidencialidade, vista geral (com tabelas de participação por faculdade e curso), **síntese** com a opção mais indicada de cada pergunta, resultados por tema (opção mais indicada destacada; «n de N respostas») e **notas metodológicas**.
- **Relatório de situação**: resumo executivo com números e pontos-chave, itens gerados automaticamente assinalados como «modelo», SWOT em quadro 2×2 e notas e limitações.
- **Relatório para a Direção** (votação) passa ao mesmo formato.
- `npm test` 159 · `npm run e2e` 101.

## [v1.2.1-rc.1] — 2026-12-01

- **Relatórios com vista geral**: o PDF do inquérito (e o relatório de situação) abrem agora com a vista geral — respostas, faculdades, cursos, turmas registadas e estudantes aproximados — seguida da descrição, objetivo, público e âmbito, data de realização, temas e das faculdades e cursos que participaram. Os resultados no ecrã têm a mesma secção.
- **Estudantes aproximados**: o painel, a base de dados e os relatórios passam a indicar "aprox." — o número vem das estimativas dos delegados, não de uma contagem exata.
- `npm test` 157 · `npm run e2e` 101.

## [v1.2.0-rc.1] — 2026-11-28

### Auscultação, ocorrências e painel de Desafios
- **"Auditoria" passa a "Auscultação"** em toda a interface (Auscultação de sala, Auscultações).
- **Ocorrências**: novas categorias (Tecnologia, Serviços administrativos), campo *Local*, **origem** (delegado, GAE ou inquérito dos estudantes) e registo direto pelo GAE. **Ocorrências-modelo** em vários estados (novo, em análise, encaminhado, resolvido, arquivado), marcadas como *Exemplo* e removíveis de uma só vez.
- **Desafios** (`/insights`): lista de desafios, **gráfico e quadro da análise SWOT**, painel de **sugestões de melhoria**, gráficos dos inquéritos (também dos futuros) e Banco de Desafios. O GAE gera modelos a partir do último inquérito aos delegados e das ocorrências, e pode acrescentar ou remover itens.
- **Relatórios para apresentar**: *Relatório de situação* em PDF (ocorrências, desafios, SWOT, sugestões e resultados do inquérito) e PDF de cada inquérito.
- Migração 004 (idempotente). `npm test` 156 · `npm run e2e` 99.

## [v1.1.0-rc.1] — 2026-11-28

### Votações, inquéritos e dados reais
- **Votações** com descrição visível ao estudante, referência própria (`VOT-XXXX`) e âmbito geral ou por faculdade; o estudante indica o código da turma e, havendo várias votações abertas, a referência. (Os "ciclos" passam a chamar-se "Votações" na interface; "Auditorias" mantém-se.)
- **Inquéritos** criados no GAE à mão ou **importados de PDF** (texto selecionável), com revisão antes de abrir; para estudantes (referência + código da turma + n.º, anónimo) ou delegados (na sua área); âmbito geral ou por faculdade.
- **Resultados** com filtros, **relatórios semanais e mensais** e exportação CSV; textos livres de estudantes só com 5 ou mais respostas.
- **Base de dados do GAE** (`/gae/base-dados`): faculdades, cursos, turmas, estudantes estimados e delegados; resumo no painel.
- Migrações 002 e 003 (idempotentes); importador das respostas em papel do "Inquérito aos Delegados" (os dados reais ficam fora do repositório).
- `npm test` 151 · `npm run e2e` 94.

## [v1.0.0-rc.2] — 2026-11-26

- Identidade visual da UGS: logótipo e emblema no login (logótipo em cima, descrição centrada), página inicial, menu lateral, votação, páginas de erro, ícones do browser e cabeçalho do PDF.
- Removida a página interna `/design`.
- Correção: os formulários já não podem ser submetidos antes de a página carregar o JavaScript (o browser submetia por GET e a palavra-passe do login podia ir para o endereço). Botões inativos até à hidratação e `method="post"` nos formulários com palavra-passe.
- Primeiro deploy na Vercel + Neon, com contas demo de produção (palavra-passe provisória forte, troca obrigatória no 1.º acesso).
- `npm run e2e`: 73 verificações; `npm run e2e:prod`: 76.

## [v1.0.0-rc.1] — 2026-11-26

### Fase 4 — Segurança, UX mobile e produção
- CSP com nonce por pedido, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy; `robots` sem indexação; páginas 404 e de erro genéricas.
- `npm run verificar:bundle` (segredos no bundle do browser) e primeiro build de produção verificado.
- Bateria T1–T8 no browser e fluxo de voto a 360×740 e 390×844; `npm run e2e` (69 verificações) e `npm run e2e:prod`.
- Documentação: validação de segurança, deploy (Neon + Vercel) e guia de 1 página para o GAE.
- Contas e dados de demonstração para a base local (`npm run db:demo`); testes T1/T6 no browser passam a verificar o estado HTTP 403 (antes eram vácuos).

## [v0.4.0] — 2026-11-26

### Fase 3 — BI, relatórios e painel de desafios
- Dashboard de BI em `/gae`: KPIs, filtros, IDD, classificação e alertas, com a barreira k ≥ 5 aplicada no SQL.
- Triagem de ocorrências com parecer e envio para o Banco de Desafios com resumo impessoal verificado.
- `/insights` para o Observador (só o que o GAE aprovou, sem dados identificáveis).
- Exportações PDF e CSV para a Direção, só para o GAE e registadas em `audit_logs`.
- "Observador FENT Fest" passa a "Observador" na interface.

## [v0.3.0] — 2026-11-26

### Fase 2 — Votação anónima e auditoria do Delegado
- Voto cego com nullifier HMAC-SHA256, transação atómica, honeypot e rate limit em base de dados (migração `001_rate_limits`).
- `/gae/ciclos` (abrir/encerrar ciclos, rodar códigos), `/votar` mobile-first, painel do Delegado e auditoria de sala.

## [v0.2.0] — 2026-11-26

### Fase 1 — Base de dados, autenticação e estrutura académica
- Esquema PostgreSQL, seed, scrypt, sessões assinadas com revogação por `session_version`, RBAC e bloqueio após 5 falhas.
- `/gae/estrutura` (turmas A–D, máx. 4) e `/gae/utilizadores` (máx. 3 cargos por turma, palavra-passe provisória).

## [v0.1.0] — 2026-11-26

### Fase 0 — Fundação e governança
- Fluxo `feat/* → develop → main`, proteção de branches, modelos de PR, guia de contribuição, especificação e roadmap.
