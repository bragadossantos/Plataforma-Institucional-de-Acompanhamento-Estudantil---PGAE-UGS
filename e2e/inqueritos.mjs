// Inquéritos no browser: PDF real → rever → abrir → estudante (telemóvel) → delegado → resultados → CSV.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { hashPassword } from "../lib/password.ts";
import { abrirInquerito, criarInquerito } from "../lib/inqueritos-core.ts";

const LINHAS = [
  "GABINETE DE APOIO AO ESTUDANTE",
  "Caro estudante, a tua opiniao ajuda o GAE a melhorar os servicos de apoio disponiveis na universidade.",
  "I. SERVICOS DO GAE",
  "1. Conheces os servicos do GAE?",
  "[ ] Sim",
  "[ ] Nao",
  "2. Que servicos gostarias de ver reforcados?",
  "Pode seleccionar ate tres opcoes.",
  "[ ] Apoio psicologico",
  "[ ] Orientacao profissional",
  "[ ] Bolsas de estudo",
  "[ ] Outras: ____________",
  "II. SUGESTOES",
  "3. Que sugestao deixas ao GAE?",
  "__________________________",
];

export async function fluxoInqueritos({ base, browser, gae, sql, codigo, turmaA, check }) {
  console.log("\nInqueritos");
  await sql`DELETE FROM rate_limits`;

  // --- PDF real gerado aqui
  const doc = await PDFDocument.create();
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const pagina = doc.addPage([595, 842]);
  let y = 800;
  for (const l of LINHAS) {
    pagina.drawText(l, { x: 40, y, size: 10, font: fonte });
    y -= 16;
  }
  const caminho = join(tmpdir(), "pgae-e2e-inquerito.pdf");
  writeFileSync(caminho, await doc.save());

  await gae.goto(`${base}/gae/inqueritos`);
  await gae.fill("#pdf-titulo", "Servicos do GAE (E2E)");
  await gae.selectOption("#pdf-publico", "ESTUDANTES");
  await gae.setInputFiles("#pdf-ficheiro", caminho);
  await gae.click("button:has-text('Ler PDF e criar inquérito')");
  await gae.waitForURL("**/gae/inqueritos/*?importado=*");
  const banner = await gae.innerText("[role=status]");
  check("PDF lido: perguntas importadas para revisão", /Lidas 3 perguntas/.test(banner), banner.slice(0, 40));
  const corpo = await gae.innerText("main");
  check("a pergunta 'até três opções' ficou de escolha múltipla com limite 3", corpo.includes("Escolha múltipla · até 3"));
  check("as opções e a opção 'Outra' foram lidas", corpo.includes("Bolsas de estudo") && corpo.includes("Outra (texto livre)"));
  const referencia = (corpo.match(/INQ-[A-Z0-9]{4}/) ?? [""])[0];
  check("o inquérito recebeu uma referência", referencia !== "", referencia);
  const idInq = Number(gae.url().match(/inqueritos\/(\d+)/)[1]);

  // PDF sem texto é recusado com mensagem clara
  const vazio = await PDFDocument.create();
  vazio.addPage([595, 842]);
  const caminhoVazio = join(tmpdir(), "pgae-e2e-vazio.pdf");
  writeFileSync(caminhoVazio, await vazio.save());
  await gae.goto(`${base}/gae/inqueritos`);
  await gae.fill("#pdf-titulo", "Vazio");
  await gae.setInputFiles("#pdf-ficheiro", caminhoVazio);
  await gae.click("button:has-text('Ler PDF e criar inquérito')");
  await gae.waitForSelector("form [role=alert]:has-text('texto selecionável')");
  check("PDF digitalizado (sem texto) é recusado com explicação", true);

  await gae.goto(`${base}/gae/inqueritos/${idInq}`);
  await gae.click("button:has-text('Abrir inquérito')");
  await gae.waitForSelector("text=Inquérito aberto");
  check("GAE abre o inquérito", true);

  // --- Estudante no telemóvel
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const aluno = await ctx.newPage();
  aluno.setDefaultTimeout(45000);
  await aluno.goto(`${base}/inquerito`);
  await aluno.fill("#referencia", "INQ-ZZZZ");
  await aluno.fill("#codigo", codigo);
  await aluno.fill("#numero", "UGS20240777");
  await aluno.click("button:has-text('Continuar')");
  await aluno.waitForSelector("form [role=alert]");
  check("referência errada é recusada", (await aluno.innerText("form [role=alert]")).includes("inválidos"));

  await aluno.fill("#referencia", referencia.toLowerCase());
  await aluno.click("button:has-text('Continuar')");
  await aluno.waitForURL("**/inquerito/responder");
  const semScroll = await aluno.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check("formulário do inquérito sem scroll horizontal a 390 px", semScroll);

  await aluno.locator("input[type=radio]").first().check();
  await aluno.locator("input[type=checkbox]").nth(0).check();
  await aluno.locator("input[type=checkbox]").nth(2).check();
  await aluno.fill("textarea", "Mais horarios de atendimento");
  await aluno.click("button:has-text('Enviar respostas anónimas')");
  await aluno.waitForURL("**/inquerito/concluido");
  check("estudante responde e chega ao agradecimento", true);

  const [{ r }] = await sql`SELECT COUNT(*)::int AS r FROM inquerito_respostas WHERE inquerito_id = ${idInq}`;
  const [{ c }] = await sql`SELECT COUNT(*)::int AS c FROM inquerito_controlo WHERE inquerito_id = ${idInq}`;
  const dump = JSON.stringify(await sql`SELECT * FROM inquerito_respostas`) + JSON.stringify(await sql`SELECT * FROM inquerito_itens`);
  check("gravou 1 resposta e 1 controlo, sem o n.º de estudante", r === 1 && c === 1 && !dump.includes("UGS20240777"), `${r}/${c}`);

  await aluno.goto(`${base}/inquerito`);
  await aluno.fill("#referencia", referencia);
  await aluno.fill("#codigo", codigo);
  await aluno.fill("#numero", " ugs-2024-0777 ");
  await aluno.click("button:has-text('Continuar')");
  await aluno.waitForSelector("form [role=alert]");
  check("segunda resposta com outra grafia do n.º é bloqueada", (await aluno.innerText("form [role=alert]")).includes("Já respondeste"));

  const semToken = await (await browser.newContext()).newPage();
  await semToken.goto(`${base}/inquerito/responder`);
  check("responder sem passar pelo ecrã 1 volta ao ecrã 1", semToken.url().endsWith("/inquerito"));

  // --- Delegado
  const hash = await hashPassword("Delegado12345");
  await sql`INSERT INTO utilizadores (nome_completo, identificador, password_hash, role, turma_id, must_change_password)
            VALUES ('Secretario Inq', 'sec.inq@ugs.local', ${hash}, 'SECRETARIO', ${turmaA}, FALSE)`;
  const [adm] = await sql`SELECT id FROM utilizadores WHERE role = 'GAE_ADMIN' LIMIT 1`;
  const d = await criarInquerito(sql, {
    titulo: "Inquerito aos Delegados (E2E)", publico: "DELEGADOS",
    perguntas: [{ tipo: "UNICA", texto: "Participa nas atividades?", opcoes: ["Sim", "Nao"] }, { tipo: "TEXTO", texto: "Que ideia propoe?" }],
  }, adm.id);
  await abrirInquerito(sql, d.id);

  const dp = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  dp.setDefaultTimeout(45000);
  await dp.goto(`${base}/login`);
  await dp.fill("#identificador", "sec.inq@ugs.local");
  await dp.fill("#password", "Delegado12345");
  await dp.click("button:has-text('Entrar')");
  await dp.waitForURL("**/delegado");
  await dp.goto(`${base}/delegado/inqueritos`);
  check("delegado vê o inquérito aberto para a sua turma", (await dp.innerText("main")).includes("Inquerito aos Delegados (E2E)"));
  await dp.click("a:has-text('Responder')");
  await dp.locator("input[type=radio]").first().check();
  await dp.fill("textarea", "Feira de emprego");
  await dp.click("button:has-text('Enviar respostas')");
  await dp.waitForURL("**/delegado/inqueritos?respondido=1");
  check("delegado responde e vê a confirmação", (await dp.innerText("main")).includes("Já respondeu"));

  // --- Resultados e exportação
  await gae.goto(`${base}/gae/inqueritos/${idInq}/resultados`);
  const res = await gae.innerText("main");
  check("resultados: 1 resposta e contagens por opção", res.includes("1 resposta(s)") && /100 %/.test(res));
  check("anonimato: texto livre de estudantes oculto com menos de 5 respostas", res.includes("Amostra insuficiente") && !res.includes("Mais horarios de atendimento"));
  const resl = res.toLowerCase();
  check("resultados: vista geral com faculdades, cursos, realização e estudantes aproximados", ["vista geral do inquérito", "faculdades", "cursos", "realização", "estudantes (aprox.)"].every((x) => resl.includes(x)));
  const pdfInq = await gae.request.get(`${base}/api/export/inquerito-pdf?id=${idInq}`);
  check("PDF do inquérito exportável", pdfInq.status() === 200 && (await pdfInq.body()).subarray(0, 5).toString() === "%PDF-");
  check("relatório por semana disponível", res.includes("Respostas por semana"));
  const csv = await gae.request.get(`${base}/api/export/inquerito?id=${idInq}`);
  const txt = await csv.text();
  check("CSV do inquérito: 200, BOM e sem texto livre oculto", csv.status() === 200 && txt.startsWith("﻿") && !txt.includes("Mais horarios"));
  await gae.goto(`${base}/gae/base-dados`);
  const baseTxt = (await gae.innerText("main")).toLowerCase();
  check("base de dados do GAE: totais, por faculdade e por curso", baseTxt.includes("por faculdade") && baseTxt.includes("por curso") && baseTxt.includes("turmas registadas"));
  await gae.goto(`${base}/gae`);
  check("painel do GAE mostra o resumo do inquérito e da base de dados", (await gae.innerText("main")).toLowerCase().includes("respostas ao inquérito"));
  const anon = await (await browser.newContext()).request.get(`${base}/api/export/inquerito?id=${idInq}`);
  check("exportação do inquérito sem sessão devolve 401", anon.status() === 401);
}
