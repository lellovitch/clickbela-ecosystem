// Teste de ponta a ponta (navegador automatizado com câmera simulada).
// Requer: servidor recém-iniciado com banco vazio em localhost:3100 (PORTARIA_HTTP=1)
// e as imagens geradas por preparar-imagens.js em $S/img. Uso: S=/tmp/teste node tests/e2e.js
const { chromium } = require('playwright');
const S = process.env.S, URL = 'http://localhost:3100';
const shot = (p, n) => p.screenshot({ path: `${S}/shots/${n}.png`, fullPage: true });
const log = (...a) => console.log('✔', ...a);
const camArgs = (f) => ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${S}/img/${f}`];

async function newCtx(browser) {
  const c = await browser.newContext({ viewport: { width: 1180, height: 820 }, permissions: ['camera'] });
  return c;
}
async function login(p, u, s) {
  await p.goto(URL + '/login');
  await p.fill('#login', u); await p.fill('#senha', s);
  await p.click('button:has-text("Entrar")');
  await p.waitForURL(URL + '/');
}

(async () => {
  const browser = await chromium.launch({ args: camArgs('cam_A.y4m') });
  const g = await (await newCtx(browser)).newPage();
  g.on('pageerror', e => console.log('PAGEERROR', e.message));

  // 1. configuração inicial
  await g.goto(URL);
  await g.waitForURL(/configurar/);
  const inputs = g.locator('form input');
  await inputs.nth(0).fill('Sinagoga da Comunidade');
  await inputs.nth(1).fill('Ana Gestora');
  await inputs.nth(2).fill('ana');
  await inputs.nth(3).fill('Gestora2026');
  await inputs.nth(4).fill('Gestora2026');
  await g.click('button:has-text("Criar conta")');
  await g.waitForURL(URL + '/');
  log('gestor criado');

  // 2. porteiro
  await g.goto(URL + '/usuarios');
  await g.fill('input[placeholder="Nome"]', 'Carlos Porteiro');
  await g.fill('input[placeholder="Usuário"]', 'carlos');
  await g.fill('input[placeholder="Senha inicial"]', 'Portaria123');
  await g.click('button:has-text("Adicionar")');
  await g.waitForSelector('text=carlos');
  log('porteiro criado');

  // 3. cadastro com foto + conferência de documento
  async function cadastrar(foto, dados, doc) {
    await g.goto(URL + '/pessoas/nova');
    await g.locator('section').first().locator('input[type=file]').setInputFiles(`${S}/img/${foto}`);
    await g.waitForSelector('img[alt="Rosto capturado"]', { timeout: 90000 });
    if (doc) {
      await g.locator('input[capture=environment]').setInputFiles(`${S}/img/${doc}`);
      await g.waitForSelector('text=/rosto (confere|NÃO parece)/', { timeout: 60000 });
    }

  }
  // usa seletores por label próximos
  async function fillByLabel(label, value) {
    const el = g.locator(`label:has-text("${label}") + input, label:has-text("${label}") + select, label:has-text("${label}") + textarea`).first();
    if (await el.evaluate(e => e.tagName) === 'SELECT') await el.selectOption(value); else await el.fill(value);
  }

  await cadastrar('p1_0.jpg', {}, 'p1_0_var.jpg');
  const docMsg = await g.locator('text=/rosto (confere|NÃO parece)/').innerText();
  log('documento:', docMsg);
  await fillByLabel('Nome completo', 'Maria Aparecida Teste');
  await fillByLabel('Tipo', 'visitante');
  await fillByLabel('Família / vínculo', 'Família Levy');
  await fillByLabel('CPF', '529.982.247-25');
  await fillByLabel('Telefone', '(11) 98765-4321');
  await fillByLabel('Placa', 'abc1d23');
  await g.check('text=Consentimento (LGPD)');
  await shot(g, '03-cadastro');
  await g.click('button:has-text("Salvar cadastro")');
  await g.waitForURL(/\/pessoas\/\d+\?novo=1/);
  const mariaUrl = g.url().split('?')[0];
  await shot(g, '04-pessoa');
  log('Maria cadastrada', mariaUrl);

  await cadastrar('p1_1.jpg', {});
  await fillByLabel('Nome completo', 'João Exemplo Souza');
  await fillByLabel('Tipo', 'prestador');
  await fillByLabel('Empresa', 'Elétrica Luz');
  await fillByLabel('CPF', '111.444.777-35');
  await g.check('text=Consentimento (LGPD)');
  await g.click('button:has-text("Salvar cadastro")');
  await g.waitForURL(/\/pessoas\/\d+\?novo=1/);
  const joaoUrl = g.url().split('?')[0];
  await g.click('button:has-text("Marcar como restrito")');
  await g.fill('input[placeholder="Motivo da restrição"]', 'Furto de ferramentas em 10/2026');
  await g.click('button:has-text("Confirmar restrição")');
  await g.waitForSelector('text=PESSOA COM RESTRIÇÃO');
  log('João cadastrado e restrito');

  // CPF duplicado deve ser recusado
  await g.goto(URL + '/pessoas/nova');
  await fillByLabel('Nome completo', 'Outra Pessoa');
  await fillByLabel('CPF', '52998224725');
  await g.click('button:has-text("Salvar cadastro")');
  await g.waitForSelector('text=Este CPF já está cadastrado');
  log('CPF duplicado recusado');

  // 4. buscas
  for (const q of ['maria', '52998224725', 'ABC-1D23', '11987654321', 'joao souza']) {
    await g.goto(URL + '/');
    await g.fill('input[placeholder^="Nome, CPF"]', q);
    await g.waitForSelector('section a.card', { timeout: 10000 });
    const n = await g.locator('section a.card').count();
    log(`busca "${q}" → ${n} resultado(s): ${(await g.locator('section a.card .font-semibold').allInnerTexts()).join(', ')}`);
    if (q === 'joao souza') await shot(g, '05-busca-restrito');
  }
  await g.goto(URL + '/');
  await g.fill('input[placeholder^="Nome, CPF"]', 'ninguem aqui');
  await g.waitForSelector('text=Nenhum cadastro encontrado');
  log('busca sem resultado ok');

  // 5. busca facial COM prova de vida, câmera mostrando foto parada → não pode passar
  await g.goto(URL + '/facial');
  await g.click('button:has-text("Iniciar leitura facial")');
  await g.waitForSelector('text=/De frente/', { timeout: 90000 });
  await g.waitForTimeout(8000);
  log('mensagem na tela:', await g.locator('video ~ div').last().innerText().catch(() => '?'));
  const passou = await g.locator('text=Prova de vida concluída').count();
  await shot(g, '06-prova-de-vida');
  log('prova de vida com foto parada bloqueou:', passou === 0);

  // API recusa busca facial sem prova de vida
  const semVida = await g.evaluate(async () => (await fetch('/api/facial', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ descritor: Array(128).fill(0) }) })).status);
  log('API sem prova de vida →', semVida);

  // 6. desliga prova de vida e faz busca facial pela câmera
  await g.goto(URL + '/config');
  await g.uncheck('text=Exigir prova de vida');
  await g.click('button:has-text("Salvar configurações")');
  await g.waitForSelector('text=Configurações salvas');
  await g.goto(URL + '/facial');
  await g.click('button:has-text("Iniciar leitura facial")');
  await g.waitForSelector('button:has-text("Capturar"):not([disabled])', { timeout: 90000 });
  await g.click('button:has-text("Capturar")');
  await g.waitForSelector('text=/Possíveis cadastros|Nenhum cadastro corresponde/', { timeout: 30000 });
  log('facial câmera A →', (await g.locator('a.card .font-semibold').allInnerTexts()).join(', ') || 'nenhum', (await g.locator('a.card .chip').last().innerText().catch(() => '')));
  await shot(g, '07-facial-match');

  // facial por foto de outra pessoa nunca cadastrada
  await g.goto(URL + '/facial');
  await g.locator('input[type=file]').setInputFiles(`${S}/img/p2_0.jpg`);
  await g.waitForSelector('text=/Possíveis cadastros|Nenhum cadastro corresponde/', { timeout: 60000 });
  log('facial pessoa desconhecida →', await g.locator('text=/Possíveis cadastros|Nenhum cadastro corresponde/').innerText());
  // foto do João → restrito
  await g.goto(URL + '/facial');
  await g.locator('input[type=file]').setInputFiles(`${S}/img/p1_1.jpg`);
  await g.waitForSelector('text=/Possíveis cadastros|Nenhum cadastro corresponde/', { timeout: 60000 });
  log('facial João → alerta restrito:', await g.locator('text=PESSOA COM RESTRIÇÃO').count() > 0);
  await shot(g, '08-facial-restrito');

  // 7. autorização por link
  await g.goto(mariaUrl);
  await g.click('button:has-text("Confirmar com quem convidou")');
  await g.fill('input[placeholder^="Ex.: Kabalat"]', 'Kabalat Shabat');
  await g.fill('input[placeholder^="Ex.: Rabino"]', 'Sra. Helena');
  await g.click('button:has-text("Gerar link")');
  const link = await g.locator('input[readonly]').inputValue();
  log('link gerado', link.replace(/[^/]+$/, '…'));
  const m = await (await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 1 })).newPage();
  await m.goto(link);
  await shot(m, '09-morador');
  await m.fill('input[placeholder="Quem está confirmando"]', 'Helena');
  await m.getByRole('button', { name: 'Confirmo', exact: true }).click();
  await m.waitForSelector('text=Entrada confirmada');
  log('quem convidou confirmou');
  await g.goto(URL + '/');
  await g.waitForSelector('text=Confirmada por Helena');
  await shot(g, '10-painel-autorizada');
  await g.click('button:has-text("Liberar")');
  await g.waitForSelector('button:has-text("Saída")');
  await shot(g, '11-painel-dentro');
  await g.click('button:has-text("Saída")');
  await g.waitForSelector('text=Ninguém registrado dentro');
  log('liberar + saída ok');
  // link reutilizado
  const reuse = await m.evaluate(async (u) => (await fetch('/api/autorizar/' + u.split('/').pop(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ autorizar: true }) })).status, link);
  log('link reutilizado →', reuse);

  // 8. porteiro
  const pc = await newCtx(browser);
  const p = await pc.newPage();
  await login(p, 'carlos', 'Portaria123');
  await p.fill('input[placeholder^="Nome, CPF"]', 'maria');
  await p.waitForSelector('section a.card');
  log('porteiro vê CPF:', await p.locator('section a.card').first().innerText().then(t => (t.match(/CPF [^\n]+/) || [])[0]));
  await p.goto(joaoUrl);
  log('porteiro João bloqueado:', await p.locator('text=Entrada bloqueada').count() > 0);
  await shot(p, '12-porteiro-restrito');
  const rev = await p.evaluate(async (u) => (await fetch(u.replace('/pessoas/', '/api/pessoas/') + '/revelar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ motivo: 'teste teste' }) })).status, joaoUrl);
  log('porteiro revelar dados →', rev);
  const adm = (await p.goto(URL + '/auditoria')).url();
  log('porteiro abre auditoria → redirecionado:', p.url().includes('negado'));
  const copied = await p.evaluate(() => getComputedStyle(document.querySelector('.protegido')).userSelect);
  log('user-select na área protegida:', copied);
  const statuses = await p.evaluate(async () => {
    const r = [];
    for (let i = 0; i < 34; i++) r.push((await fetch('/api/busca', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: 'mar' }) })).status);
    return r;
  });
  log('limite de buscas: primeiras', statuses.filter(s => s === 200).length, 'ok, depois', statuses.filter(s => s === 429).length, '× 429');

  // 9. revelar como gestor + auditoria
  await g.goto(mariaUrl);
  await g.click('button:has-text("Ver dados completos")');
  await g.fill('input[placeholder^="Motivo"]', 'Confirmar identidade com a moradora');
  await g.click('button:has-text("Mostrar")');
  await g.waitForSelector('text=Dados completos');
  log('gestor revelou:', (await g.locator('text=/^CPF: /').innerText()));
  await g.goto(URL + '/auditoria');
  await shot(g, '13-auditoria');
  await g.goto(URL + '/historico?dias=1');
  await shot(g, '14-historico');
  await g.goto(URL + '/');
  await shot(g, '02-painel');

  // não logado
  const anon = await (await browser.newContext()).newPage();
  log('API sem login →', await anon.evaluate(async () => (await fetch('/api/busca', { method: 'POST', body: '{"q":"maria"}' })).status).catch(async () => { await anon.goto(URL + '/login'); return anon.evaluate(async () => (await fetch('/api/busca', { method: 'POST', body: '{"q":"maria"}' })).status); }));

  await browser.close();
})().catch(e => { console.error('FALHOU:', e); process.exit(1); });
