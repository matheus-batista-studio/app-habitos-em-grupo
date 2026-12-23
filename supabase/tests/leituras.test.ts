import type { PGlite } from '@electric-sql/pglite';
import { enviarFoto, i, novoBanco, sql, usuaria } from './apoio';

const QUARTA = '2026-12-23T12:00:00-03';
const HOJE = '2026-12-23';
const SEG = '2026-12-21';
let b: PGlite;
let ana: string;
let bia: string;

const criar = async (chaves: string[], quando = '2026-12-14T08:00:00-03', entrada = 'aberta') =>
  (await i(b, 'criar_grupo', [ana, 'Turma', 4, JSON.stringify(chaves.map((chave) => ({ chave }))), entrada, quando]))[0];
const entrar = (u: string, sala: any, quando = '2026-12-14T09:00:00-03') => i(b, 'entrar_por_codigo', [u, sala.codigo, quando]);
const registrar = async (u: string, chave: string, quando = QUARTA, foto: string | null = null) => {
  if (foto) await enviarFoto(b, foto);
  return (await i(b, 'registrar', [u, chave, foto, quando]))[0];
};
const meta = async (sala: any, seg: string) => (await i(b, 'meta', [sala.id, seg]))[0].meta;
const resumo = async (u: string, sala: any) => (await i(b, 'resumo', [u, sala.id, HOJE]))[0].resumo;
const ranking = async (sala: any, chave: string | null = null) =>
  (await i(b, 'ranking', [sala.id, SEG, chave])).map((l) => [l.apelido, l.pontos, l.posicao]);

beforeEach(async () => { b = await novoBanco(); ana = await usuaria(b, 'Ana'); bia = await usuaria(b, 'Bia'); });

test('meta do exemplo: 6 pessoas, 4 dias, 2 hábitos = 48', async () => {
  const g = await criar(['treino', 'agua']);
  await entrar(bia, g);
  for (const n of ['Cami', 'Duda', 'Eva', 'Fe']) await entrar(await usuaria(b, n), g);
  expect(await meta(g, SEG)).toBe(48);
});

test('quem entra na sexta soma só 3 dias, e quem entra depois ainda não soma', async () => {
  const g = await criar(['treino', 'agua']);
  await entrar(bia, g, '2026-12-25T12:00:00-03');
  expect(await meta(g, SEG)).toBe(14);
  expect(await meta(g, '2026-12-14')).toBe(8);
});

test('grupo criado no meio da semana já tem meta dos dias que restam', async () => {
  expect(await meta(await criar(['agua'], '2026-12-26T10:00:00-03'), SEG)).toBe(2);
});

test('pendente e quem saiu não somam na meta', async () => {
  const g = await criar(['agua'], undefined, 'aprovacao');
  await entrar(bia, g);
  expect(await meta(g, SEG)).toBe(4);
});

test('ranking: empate divide a posição e quem tem zero aparece', async () => {
  const g = await criar(['agua', 'leitura', 'estudar']);
  const cami = await usuaria(b, 'Cami');
  const lu = await usuaria(b, 'Lu');
  for (const u of [bia, cami, lu]) await entrar(u, g);
  for (const u of [ana, bia]) for (const c of ['agua', 'leitura', 'estudar']) await registrar(u, c);
  await registrar(cami, 'agua');
  await registrar(lu, 'agua', '2026-12-20T12:00:00-03'); // semana passada não conta
  expect(await ranking(g)).toEqual([['Ana', 3, 1], ['Bia', 3, 1], ['Cami', 1, 3], ['Lu', 0, 4]]);
  expect(await ranking(g, 'agua')).toEqual([['Ana', 1, 1], ['Bia', 1, 1], ['Cami', 1, 1], ['Lu', 0, 4]]);
});

test('semana sem ponto e grupo de uma pessoa: resumo sem erro', async () => {
  const g = await criar(['agua']);
  const r = await resumo(ana, g);
  expect(r).toMatchObject({ nome: 'Turma', codigo: g.codigo, entrada: 'aberta', dias_meta: 4, participantes: 1, meta: 4, pontos: 0, faltam: 4, minha_posicao: 1, sou_criadora: true });
  expect(r.por_habito).toEqual([{ chave: 'agua', nome: 'Água', modo: 'toque', pontos: 0 }]);
});

test('faltam nunca fica negativo', async () => {
  const g = await criar(['agua']);
  for (const d of ['21', '22', '23', '24', '25']) await registrar(ana, 'agua', `2026-12-${d}T12:00:00-03`);
  expect(await resumo(ana, g)).toMatchObject({ meta: 4, pontos: 5, faltam: 0 });
});

test('feed mostra os pontos de hoje, do mais novo para o mais antigo, com forças', async () => {
  const g = await criar(['agua', 'leitura']);
  await entrar(bia, g);
  await registrar(bia, 'agua', '2026-12-22T12:00:00-03');
  const r = await registrar(bia, 'agua', '2026-12-23T07:00:00-03');
  await registrar(ana, 'leitura', '2026-12-23T09:00:00-03');
  await i(b, 'dar_forca', [ana, r.id, true]);
  await i(b, 'dar_forca', [ana, r.id, true]);
  const f = await i(b, 'feed', [ana, g.id, HOJE]);
  expect(f.map((x) => [x.apelido, x.habito, x.forcas, x.eu_dei])).toEqual([['Ana', 'Leitura', 0, false], ['Bia', 'Água', 1, true]]);
  await i(b, 'dar_forca', [ana, r.id, false]);
  expect((await i(b, 'feed', [ana, g.id, HOJE]))[1]).toMatchObject({ forcas: 0, eu_dei: false });
});

test('força no próprio registro e em registro de fora do grupo são recusadas', async () => {
  await criar(['agua']);
  const r = await registrar(ana, 'agua');
  await expect(i(b, 'dar_forca', [ana, r.id, true])).rejects.toThrow('registro_proprio');
  await expect(i(b, 'dar_forca', [bia, r.id, true])).rejects.toThrow('nao_participa');
});

test('constância tem uma linha por dia desde a segunda de 5 semanas atrás', async () => {
  const g = await criar(['agua']);
  await i(b, 'adicionar_habito_pessoal', [ana, { chave: 'leitura' }, QUARTA]);
  await registrar(ana, 'agua');
  await registrar(ana, 'leitura');
  const c = await i(b, 'constancia', [ana, null, HOJE]);
  expect(c.length).toBe(38);
  expect(c[0]).toEqual({ dia: '2026-11-16', pontos: 0 });
  expect(c[37]).toEqual({ dia: HOJE, pontos: 2 });
  expect((await i(b, 'constancia', [ana, g.id, HOJE]))[37]).toEqual({ dia: HOJE, pontos: 1 });
});

test('meus_habitos marca feito, com_foto, grupo, lembrete e o id do que é pessoal', async () => {
  await criar(['treino']);
  const [p] = await i(b, 'adicionar_habito_pessoal', [ana, { chave: 'leitura' }, QUARTA]);
  await i(b, 'definir_lembrete', [ana, 'leitura', 21]);
  await registrar(ana, 'treino', QUARTA, `${ana}/${HOJE}/treino.jpg`);
  expect(await i(b, 'meus_habitos', [ana, HOJE])).toEqual([
    { chave: 'treino', nome: 'Treino', modo: 'foto', conta_em_grupo: true, feito: true, com_foto: true, lembrete_hora: null, habito_id: null },
    { chave: 'leitura', nome: 'Leitura', modo: 'toque', conta_em_grupo: false, feito: false, com_foto: false, lembrete_hora: 21, habito_id: p.id },
  ]);
});

test('meus_grupos traz ativos e pendentes; pedidos só para a criadora', async () => {
  const g = await criar(['agua'], undefined, 'aprovacao');
  await entrar(bia, g);
  await registrar(ana, 'agua');
  expect(await i(b, 'meus_grupos', [ana, HOJE])).toEqual([{ sala_id: g.id, nome: 'Turma', estado: 'ativa', participantes: 1, meta: 4, pontos: 1 }]);
  expect(await i(b, 'meus_grupos', [bia, HOJE])).toEqual([{ sala_id: g.id, nome: 'Turma', estado: 'pendente', participantes: null, meta: null, pontos: null }]);
  expect(await i(b, 'pedidos_pendentes', [ana, g.id])).toMatchObject([{ apelido: 'Bia' }]);
  await expect(i(b, 'pedidos_pendentes', [bia, g.id])).rejects.toThrow('nao_e_criadora');
});

test('quem não participa não lê resumo, feed nem constância do grupo', async () => {
  const g = await criar(['agua'], undefined, 'aprovacao');
  await entrar(bia, g); // pendente
  for (const f of ['resumo', 'feed', 'constancia']) await expect(i(b, f, [bia, g.id, HOJE])).rejects.toThrow('nao_participa');
});

test('ve_registro: a dona e a colega de grupo veem; de fora e ex-participante não', async () => {
  const g = await criar(['treino']);
  const cami = await usuaria(b, 'Cami');
  await entrar(bia, g);
  const r = await registrar(ana, 'treino', QUARTA, `${ana}/${HOJE}/treino.jpg`);
  const ve = async (u: string) => (await i(b, 've_registro', [u, r.id]))[0].ve_registro;
  expect([await ve(ana), await ve(bia), await ve(cami)]).toEqual([true, true, false]);
  await i(b, 'sair_do_grupo', [bia, g.id, QUARTA]);
  expect(await ve(bia)).toBe(false);
});

test('ve_registro: quem entra depois não vê os registros antigos do grupo', async () => {
  const g = await criar(['agua']);
  const antigo = await registrar(ana, 'agua', '2026-12-22T12:00:00-03');
  await entrar(bia, g, QUARTA);
  const novo = await registrar(ana, 'agua', QUARTA);
  const ve = async (id: string) => (await i(b, 've_registro', [bia, id]))[0].ve_registro;
  expect([await ve(antigo.id), await ve(novo.id)]).toEqual([false, true]);
});
