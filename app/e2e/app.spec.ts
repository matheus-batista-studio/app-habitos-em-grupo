import { expect, test, type Browser, type Page } from '@playwright/test';

const FOTOS = process.env.TELAS; // pasta para guardar imagens das telas, se quiser olhar
let ordem = 0;
const olhar = async (p: Page, nome: string) => {
  // nenhuma tela pode vazar para o lado
  expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${nome} vazou`).toBeLessThanOrEqual(0);
  if (FOTOS) { await p.waitForTimeout(1300); await p.screenshot({ path: `${FOTOS}/${String(++ordem).padStart(2, '0')}-${nome}.png` }); }
};
async function celular(b: Browser) {
  const p = await (await b.newContext()).newPage();
  p.on('pageerror', (e) => { throw e; });
  p.on('console', (m) => { if (m.type() === 'error' && /Content Security|React/i.test(m.text())) throw new Error(m.text()); });
  return p;
}
async function criarGrupo(p: Page, apelido: string, nome: string) {
  await p.goto('./');
  await p.getByRole('button', { name: 'Criar meu grupo' }).click();
  await p.getByLabel('Nome do grupo').fill(nome);
  await p.getByLabel('Como o grupo te chama?').fill(apelido);
  await p.getByRole('button', { name: /e convidar$/ }).click();
  await expect(p.getByRole('heading', { name: 'Convidar amigas' })).toBeVisible();
  return (await p.locator('.quebra').textContent())!;
}
async function entrar(p: Page, link: string, apelido: string) {
  await p.goto(link);
  await p.getByLabel('Como o grupo te chama?').fill(apelido);
  await p.getByRole('button', { name: `Entrar como ${apelido}` }).click();
}
const abrirPorta = async (p: Page) => {
  await p.getByRole('button', { name: /Qualquer pessoa com o link/ }).click();
  await expect(p.getByRole('button', { name: /Qualquer pessoa com o link/ })).toHaveAttribute('aria-pressed', 'true');
};
const bloco = (p: Page, h: string) => p.locator('.dois .bloco', { hasText: h });
const comEmail = async (email: string) => {
  for (let k = 0; k < 40; k++) {
    const l = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=to:${encodeURIComponent(email)}`)).json();
    if (l.messages?.[0]) {
      const m = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${l.messages[0].ID}`)).json();
      await fetch('http://127.0.0.1:54324/api/v1/messages', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ IDs: [l.messages[0].ID] }) });
      return /href="([^"]+)"/.exec(m.HTML)![1].replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('o e-mail não chegou');
};

test('duas amigas: criar, convidar, registrar, ver, dar força, ranking e desfazer', async ({ browser }) => {
  const ana = await celular(browser), bia = await celular(browser);
  await ana.goto('./');
  await expect(ana.getByRole('heading', { name: /mais fácil juntas/ })).toBeVisible();
  await olhar(ana, 'entrada');
  await ana.getByRole('button', { name: 'Criar meu grupo' }).click();
  await expect(ana.getByLabel('Nome do grupo')).toBeVisible();
  await olhar(ana, 'criar');
  await ana.getByRole('button', { name: 'Voltar' }).click();
  const link = await criarGrupo(ana, 'Ana', 'Turma das 6h');
  await olhar(ana, 'convidar');
  await abrirPorta(ana);
  await ana.getByRole('button', { name: 'Copiar link do convite' }).click();
  expect(await ana.evaluate(() => navigator.clipboard.readText())).toBe(link);
  expect(link).toMatch(/\?g=[A-Z2-9]{6}$/);

  await bia.goto(link);
  await expect(bia.getByRole('heading', { name: 'Turma das 6h' })).toBeVisible();
  await olhar(bia, 'convite');
  await entrar(bia, link, 'Bia');
  await expect(bia.getByText('Seu grupo, 2 pessoas')).toBeVisible();
  expect(bia.url()).not.toContain('g=');

  // toque duplo grava uma vez
  await bloco(bia, 'Água').getByRole('button', { name: 'Marcar feito' }).dblclick();
  await expect(bloco(bia, 'Água').getByText('Feito! +1 para o grupo')).toBeVisible();
  await expect(bia.locator('.numero').first()).toContainText(/^1 /);

  await bloco(bia, 'Treino').getByRole('button', { name: 'Registrar com foto' }).click();
  await bia.getByRole('button', { name: 'Tirar foto' }).click();
  await expect(bia.getByAltText('A foto que você tirou')).toBeVisible();
  await olhar(bia, 'foto');
  await bia.getByRole('button', { name: 'Publicar no grupo' }).click();
  await expect(bia.getByRole('heading', { name: 'Treino feito' })).toBeVisible();
  await expect(bia.getByText('1 dia ativo nesta semana')).toBeVisible();
  await olhar(bia, 'feito');
  await bia.getByRole('button', { name: 'Voltar ao grupo' }).click();
  await expect(bia.getByText('Treino 1', { exact: true })).toBeVisible();

  // a amiga vê a foto e dá força
  await ana.goto('./#/grupo');
  await expect(ana.locator('.numero').first()).toContainText(/^2 /);
  const miniatura = ana.getByRole('button', { name: 'Ver a foto de Bia' });
  await expect(miniatura).toBeVisible();
  expect(await miniatura.locator('img').evaluate(async (i: HTMLImageElement) => { await i.decode(); return i.naturalWidth; })).toBeGreaterThan(100);
  await miniatura.click();
  await olhar(ana, 'foto-aberta');
  await ana.getByRole('button', { name: 'Fechar' }).click();
  await ana.getByRole('button', { name: 'Dar força para Bia em Treino' }).click();
  await expect(ana.getByRole('button', { name: 'Dar força para Bia em Treino' })).toHaveAttribute('aria-pressed', 'true');
  await expect(ana.getByText('1 força')).toBeVisible();
  await olhar(ana, 'grupo');

  await ana.getByRole('link', { name: 'Ranking', exact: true }).click();
  await expect(ana.locator('.ranking li').first()).toContainText('Bia');
  await expect(ana.locator('.ranking li').first()).toContainText('2 pontos');
  await olhar(ana, 'ranking');
  await ana.getByRole('button', { name: 'Treino', exact: true }).click();
  await expect(ana.locator('.ranking li').first()).toContainText('1 ponto');

  await bia.goto('./#/grupo');
  await bloco(bia, 'Treino').getByRole('button', { name: 'Desfazer' }).click();
  await expect(bloco(bia, 'Treino').getByRole('button', { name: 'Registrar com foto' })).toBeVisible();
  await expect(bia.locator('.numero').first()).toContainText(/^1 /);
});

test('a foto do celular chega sem localização e com até 1 MB', async ({ browser }) => {
  const p = await celular(browser);
  await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('não', 'NotAllowedError')); });
  await criarGrupo(p, 'Ana', 'Fotos');
  await p.goto('./#/foto/treino');
  await expect(p.getByText('A câmera não abriu')).toBeVisible();
  await olhar(p, 'camera-negada');
  // JPEG grande, com um bloco EXIF que leva um texto reconhecível
  const cru = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 4000; c.height = 3000;
    const x = c.getContext('2d')!; const d = x.createImageData(4000, 3000); for (let k = 0; k < d.data.length; k++) d.data[k] = k % 4 === 3 ? 255 : Math.random() * 255; x.putImageData(d, 0, 0);
    const b = new Uint8Array(await (await new Promise<Blob>((r) => c.toBlob((y) => r(y!), 'image/jpeg', 0.5))).arrayBuffer());
    let s = ''; for (let k = 0; k < b.length; k += 30000) s += String.fromCharCode(...b.subarray(k, k + 30000)); return btoa(s);
  });
  const jpeg = Buffer.from(cru, 'base64');
  const marca = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from('GPSLatitude -10.9111')]);
  const comExif = Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, marca.length + 2]), marca, jpeg.subarray(2)]);
  expect(comExif.includes('GPSLatitude')).toBe(true);
  await p.locator('input[type=file]').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: comExif });
  await p.getByRole('button', { name: 'Publicar no grupo' }).click();
  await expect(p.getByRole('heading', { name: 'Treino feito' })).toBeVisible();
  // baixa o que ficou guardado
  await p.goto('./#/grupo');
  const endereco = (await p.locator('.mini-foto img').getAttribute('src'))!;
  const guardada = await (await p.request.get(endereco)).body();
  expect(guardada.length).toBeGreaterThan(1000);
  expect(guardada.length).toBeLessThan(1_048_576);
  expect(guardada.includes('Exif')).toBe(false);
  expect(guardada.includes('GPS')).toBe(false);
});

test('meus hábitos: criar, marcar, tirar; constância conta o dia', async ({ browser }) => {
  const p = await celular(browser);
  await criarGrupo(p, 'Cami', 'Meninas');
  await p.goto('./#/meus');
  await expect(p.getByText('conta no grupo')).toHaveCount(2);
  await p.getByRole('link', { name: 'Novo hábito' }).first().click();
  await p.getByRole('button', { name: 'Leitura' }).click();
  await olhar(p, 'novo');
  await p.getByRole('button', { name: 'Adicionar Leitura' }).click();
  await p.getByRole('link', { name: 'Novo hábito' }).first().click();
  await p.getByLabel('Ou escreva o seu').fill('Estudar inglês');
  await p.getByRole('button', { name: 'Adicionar Estudar inglês' }).click();
  await p.getByRole('button', { name: 'Marcar Estudar inglês' }).click();
  await expect(p.locator('.numero')).toContainText('1 de 4 hoje');
  await olhar(p, 'meus');
  await p.getByRole('link', { name: 'Você', exact: true }).click();
  await expect(p.locator('.numero')).toContainText('1 dia ativo');
  await olhar(p, 'voce');
  await p.goto('./#/meus');
  await p.getByRole('button', { name: 'Tirar um hábito da lista' }).click();
  await p.getByRole('button', { name: 'Tirar Leitura' }).click();
  await p.getByRole('button', { name: 'Tirar da lista' }).click();
  await expect(p.getByText('Leitura')).toHaveCount(0);
});

test('entrada com aprovação, remoção, código trocado e mudança de hábitos para segunda', async ({ browser }) => {
  const ana = await celular(browser), bia = await celular(browser);
  const link = await criarGrupo(ana, 'Ana', 'Com porta');
  // aprovação é o padrão, sem tocar em nada
  await expect(ana.getByRole('button', { name: /Só com a sua aprovação/ })).toHaveAttribute('aria-pressed', 'true');
  await entrar(bia, link, 'Bia');
  await expect(bia.getByText('Pedido enviado')).toBeVisible();
  await olhar(bia, 'pendente');
  await ana.getByRole('button', { name: 'Ir para o grupo' }).click();
  await expect(ana.getByText('Bia quer entrar no grupo')).toBeVisible();
  await olhar(ana, 'pedido');
  await ana.getByRole('button', { name: 'Aceitar' }).click();
  await expect(ana.getByText('Seu grupo, 2 pessoas')).toBeVisible();
  await bia.getByRole('button', { name: 'Ver se já aprovaram' }).click();
  await expect(bia.getByText('Seu grupo, 2 pessoas')).toBeVisible();

  await ana.getByRole('link', { name: 'Ajustes do grupo' }).click();
  await ana.getByRole('button', { name: 'Leitura' }).click();
  await ana.getByRole('button', { name: 'Salvar para segunda' }).click();
  await expect(ana.getByText('Já existe uma mudança marcada')).toBeVisible();
  await expect(ana.getByText('3 de 4')).toBeVisible();
  await olhar(ana, 'gerir');
  await ana.getByRole('button', { name: 'Remover Bia' }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Remover' }).click();
  await expect(ana.getByText('1 participante')).toBeVisible();
  await bia.reload();
  await expect(bia.getByText('Você ainda não está em nenhum grupo')).toBeVisible();
  await ana.getByRole('button', { name: 'Trocar o código do convite' }).click();
  await ana.getByRole('button', { name: 'Trocar código', exact: true }).click();
  await expect(ana.getByRole('heading', { name: 'Convidar amigas' })).toBeVisible();
  await bia.goto(link);
  await expect(bia.getByText('Não achei nenhum grupo com esse código')).toBeVisible();
  await olhar(bia, 'codigo-invalido');
});

test('conta por e-mail: guarda, entra em outro celular e apaga tudo', async ({ browser }) => {
  const p = await celular(browser), novo = await celular(browser);
  const email = `lu${Date.now()}@teste.dev`;
  await criarGrupo(p, 'Lu', 'Da Lu');
  await p.goto('./#/conta');
  await p.getByLabel('Seu e-mail').fill(email);
  await p.getByLabel(/Sou mulher/).check();
  await olhar(p, 'conta');
  await p.getByRole('button', { name: 'Receber link por e-mail' }).click();
  await expect(p.getByText('Enviamos um link')).toBeVisible();
  await p.goto(await comEmail(email));
  await expect(p.getByText('Falta só um passo')).toBeVisible();
  await p.getByLabel(/Sou mulher/).check();
  await p.getByRole('button', { name: 'Guardar minha conta' }).click();
  await expect(p.getByRole('heading', { name: 'Sua constância' })).toBeVisible();

  await novo.goto('./');
  await novo.getByRole('link', { name: 'Já tenho conta' }).click();
  await novo.getByLabel('Seu e-mail').fill(email);
  await novo.getByRole('button', { name: 'Receber link por e-mail' }).click();
  await expect(novo.getByText('Enviamos um link')).toBeVisible();
  await novo.goto(await comEmail(email));
  await expect(novo.getByRole('heading', { name: 'Da Lu' })).toBeVisible();

  await novo.goto('./#/ajustes');
  await olhar(novo, 'ajustes');
  await novo.getByRole('button', { name: 'Apagar minha conta e meus dados' }).click();
  await novo.getByRole('button', { name: 'Apagar para sempre' }).click();
  await expect(novo.getByRole('button', { name: 'Criar meu grupo' })).toBeVisible();
  // o outro aparelho percebe que a conta sumiu
  await p.reload();
  await expect(p.getByRole('button', { name: 'Criar meu grupo' })).toBeVisible();
});

test('sem internet: avisa em português e volta ao tentar de novo', async ({ browser }) => {
  const p = await celular(browser);
  await criarGrupo(p, 'Rê', 'Offline');
  await p.getByRole('button', { name: 'Ir para o grupo' }).click();
  await expect(bloco(p, 'Água')).toBeVisible();
  await p.route('**/rest/v1/**', (r) => r.abort());
  await bloco(p, 'Água').getByRole('button', { name: 'Marcar feito' }).click();
  await expect(p.getByText('Sem internet agora')).toBeVisible();
  await p.getByRole('link', { name: 'Meus hábitos' }).click();
  await expect(p.getByRole('alert')).toContainText('Sem internet agora');
  await p.unroute('**/rest/v1/**');
  await p.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(p.getByText('de 2 hoje')).toBeVisible();
});

// ---- o que a revisão encontrou ----
const quem = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('girlies.sessao') ?? 'null')?.user?.id ?? null);
const vencer = (p: Page) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('girlies.sessao')!); s.expires_at = 1; localStorage.setItem('girlies.sessao', JSON.stringify(s)); });

for (const jeito of ['servidor com erro 503', 'rede caída'] as const) {
  test(`renovação da sessão falha (${jeito}): não troca a conta dela por outra`, async ({ browser }) => {
    const p = await celular(browser);
    const link = await criarGrupo(p, 'Bia', 'Da Bia');
    const antes = await quem(p);
    await vencer(p);
    await p.route('**/auth/v1/token**', (r) => (jeito === 'rede caída' ? r.abort() : r.fulfill({ status: 503, body: '{}' })));
    await p.goto('./#/grupo'); await p.reload();
    await expect(p.getByRole('button', { name: 'Tentar de novo' })).toBeVisible({ timeout: 40_000 });
    await expect(p.getByRole('button', { name: 'Criar meu grupo' })).toHaveCount(0);
    await p.goto(link);
    await expect(p.getByRole('button', { name: 'Tentar de novo' })).toBeVisible({ timeout: 40_000 });
    expect(await quem(p)).toBe(antes);
    await p.unroute('**/auth/v1/token**');
    await p.goto('./#/grupo'); await p.reload();
    await expect(p.getByRole('heading', { name: 'Da Bia' })).toBeVisible();
    expect(await quem(p)).toBe(antes);
  });
}

test('rede cai logo depois de criar o grupo: tenta ler de novo, sem criar outro', async ({ browser }) => {
  const p = await celular(browser);
  await p.goto('./#/criar');
  await p.getByLabel('Nome do grupo').fill('Único');
  await p.getByLabel('Como o grupo te chama?').fill('Ana');
  await p.route('**/rpc/meus_grupos', (r) => r.abort());
  await p.getByRole('button', { name: /e convidar$/ }).click();
  await p.getByRole('button', { name: 'Tentar de novo' }).waitFor();
  await p.unroute('**/rpc/meus_grupos');
  await p.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(p.getByRole('heading', { name: 'Convidar amigas' })).toBeVisible();
  await p.goto('./#/voce');
  await expect(p.getByRole('button', { name: 'Único' })).toHaveCount(1);
});

test('removida e recusada entendem o que houve; quem sai por vontade não recebe aviso', async ({ browser }) => {
  const ana = await celular(browser), bia = await celular(browser), cami = await celular(browser);
  const link = await criarGrupo(ana, 'Ana', 'Fechado');
  await abrirPorta(ana);
  await entrar(bia, link, 'Bia');
  await expect(bia.getByText('Seu grupo, 2 pessoas')).toBeVisible();
  await ana.getByRole('button', { name: /Só com a sua aprovação/ }).click();
  await expect(ana.getByRole('button', { name: /Só com a sua aprovação/ })).toHaveAttribute('aria-pressed', 'true');
  await entrar(cami, link, 'Cami');
  await expect(cami.getByText('Pedido enviado')).toBeVisible();
  await ana.getByRole('button', { name: 'Ir para o grupo' }).click();
  await ana.getByRole('button', { name: 'Recusar' }).click();
  await expect(ana.getByText('Cami quer entrar')).toHaveCount(0);
  await cami.getByRole('button', { name: 'Ver se já aprovaram' }).click();
  await expect(cami.getByText('Seu pedido para entrar em Fechado não foi aceito.')).toBeVisible();
  await ana.goto('./#/gerir');
  await ana.getByRole('button', { name: 'Remover Bia' }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Remover' }).click();
  await expect(ana.getByText('1 participante')).toBeVisible();
  await bia.reload();
  await expect(bia.getByText('Você não faz mais parte de Fechado.')).toBeVisible();
  await bia.getByRole('button', { name: 'Entendi' }).click();
  await expect(bia.getByText('Você não faz mais parte de Fechado.')).toHaveCount(0);
  await ana.getByRole('button', { name: 'Sair do grupo' }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Sair do grupo' }).click();
  await expect(ana.getByText('Você ainda não está em nenhum grupo')).toBeVisible();
  await expect(ana.getByText('Você não faz mais parte')).toHaveCount(0);
});

test('câmera negada: a página some e volta (app de câmera do Android) e a foto chega', async ({ browser }) => {
  const p = await celular(browser);
  await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => new Promise((_, no) => setTimeout(() => no(new DOMException('não', 'NotAllowedError')), 150)); });
  await criarGrupo(p, 'Ana', 'Fotos');
  await p.goto('./#/foto/treino');
  await expect(p.getByText('A câmera não abriu')).toBeVisible();
  const escolha = p.waitForEvent('filechooser');
  await p.getByText('Abrir a câmera do celular').click();
  const seletor = await escolha;
  const visivel = (v: string) => p.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await visivel('hidden'); await visivel('visible');
  await p.waitForTimeout(500);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await seletor.setFiles({ name: 'x.png', mimeType: 'image/png', buffer: png });
  await expect(p.getByAltText('A foto que você tirou')).toBeVisible();
});

test('a tela da foto não promete privacidade antes de saber se é de grupo', async ({ browser }) => {
  const p = await celular(browser);
  await criarGrupo(p, 'Ana', 'Lento');
  await p.route('**/rpc/meus_habitos', async (r) => { await new Promise((f) => setTimeout(f, 2500)); await r.continue(); });
  await p.goto('./#/foto/treino');
  await p.getByRole('button', { name: 'Tirar foto' }).click();
  await expect(p.getByAltText('A foto que você tirou')).toBeVisible();
  expect(await p.getByText('Só você vê esta foto').count()).toBe(0);
  expect(await p.getByRole('button', { name: 'Guardar' }).count()).toBe(0);
  await expect(p.getByRole('button', { name: 'Publicar no grupo' })).toBeEnabled();
});

test('código digitado: o voltar do celular sai do convite', async ({ browser }) => {
  const ana = await celular(browser), p = await celular(browser);
  const link = await criarGrupo(ana, 'Ana', 'Ida e volta');
  await p.goto('./');
  await p.getByRole('button', { name: 'Tenho um código' }).click();
  await p.getByLabel('Código do grupo').fill(link.slice(-6));
  await p.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(p.getByRole('heading', { name: 'Ida e volta' })).toBeVisible();
  await p.goBack();
  await expect(p.getByRole('button', { name: 'Criar meu grupo' })).toBeVisible();
});
