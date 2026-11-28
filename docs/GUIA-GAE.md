# Guia rápido do GAE (1 página)

**PGAE** · Universidade Gregório Semedo. Entre em `/login` com o e-mail ou número que lhe deram. No 1.º acesso a plataforma pede-lhe uma palavra-passe nova (mínimo 8 caracteres, com letras e números).

## 1. Preparar o semestre (Administrador)

1. **Estrutura**: crie Faculdades, Cursos, Docentes e Turmas (A a D por curso, ano e semestre). Em *Turmas*, associe cada docente à turma e à disciplina. Cada turma recebe um **código de acesso** (ex.: `EI3A-7K9P`).
2. **Utilizadores**: crie o Delegado, o Subdelegado e o Secretário de cada turma (máx. 3 por turma, 1 de cada). A palavra-passe provisória aparece **uma só vez**: copie-a e entregue-a. Para quem perdeu a senha, use *Nova palavra-passe*.

## 2. Abrir a votação

1. **Ciclos** → *Novo ciclo* (título, semestre, datas) → *Abrir votação*. Só pode haver um ciclo ativo por semestre.
2. Dê o código a cada Delegado: ele vê-o em *Painel da turma*. Os alunos votam em **`/votar`** pelo telemóvel, com o código e o seu número de estudante (cerca de 1 minuto, sem conta).
3. **Rodar código** invalida o anterior na hora (use se o código for divulgado fora da turma). **Desativar** impede qualquer voto na turma.
4. No fim, *Encerrar* o ciclo. Não volta a abrir.

## 3. Acompanhar

- **Painel**: adesão, média pedagógica, docentes em destaque (IDD ≥ 4,20) e alertas. Use os filtros por ciclo, faculdade, curso e turma.
- Os resultados de um docente só aparecem com **5 ou mais votos**. Com menos, aparece "Amostra insuficiente": é de propósito, protege o anonimato dos alunos.
- **Auditorias**: ocorrências enviadas pelos Delegados. Passe-as a *Em análise*, *Encaminhado à Direção*, *Resolvido* ou *Arquivado* e escreva o parecer.
- Para o **Banco de Desafios** do FENT Fest: abra a ocorrência, marque *Enviar problema anonimizado* e escreva um resumo **sem nomes** de docentes, alunos ou de quem registou. Também aprova ou retira as *Inquietações dos estudantes*.

## 4. Relatório para a Direção

**Relatórios** (ou o botão no Painel) → escolha ciclo e filtros → *Exportar Relatório para a Direção (PDF)* ou *CSV* (abre no Excel). Cada exportação fica registada.

## Boas práticas e avisos

- Nunca partilhe a sua palavra-passe. Se sair da equipa, o Administrador desativa a conta e as sessões abertas terminam de imediato.
- Ninguém, nem a administração, consegue ligar um aluno ao seu voto.
- Cinco tentativas falhadas bloqueiam a conta 15 minutos. Se um aluno errar o código 5 vezes, a rede fica bloqueada 15 minutos.
- Problemas ou suspeitas de abuso: contacte a equipa técnica (ver `SECURITY.md`).

## 5. Votações por âmbito e inquéritos (novidades)

- **Votações** (antes "Ciclos"): ao criar, escreva uma **descrição** (os estudantes veem-na ao votar) e escolha o **âmbito**: geral ou por faculdade. Cada votação tem uma **referência** (`VOT-XXXX`). Os alunos votam com o código da turma; se houver mais de uma votação aberta para a turma, indicam também a referência.
- **Inquéritos**: em *Inquéritos*, crie um à mão ou **carregue um PDF** feito no Word (tem de ter texto, não pode ser uma fotografia). Reveja as perguntas (tipo e opções) e abra. Cada inquérito tem uma referência `INQ-XXXX`.
  - **Estudantes** respondem em `/inquerito` com a referência, o código da turma e o n.º de estudante (anónimo).
  - **Delegados** respondem em *Inquéritos*, na sua área.
- **Resultados**: contagens e percentagens por opção, filtros por faculdade e datas, relatório **semanal ou mensal** e exportação CSV. Os textos livres de estudantes só aparecem a partir de 5 respostas.
- **Base de dados**: resumo de faculdades, cursos, turmas, estudantes e delegados, para apoiar os estudantes.
