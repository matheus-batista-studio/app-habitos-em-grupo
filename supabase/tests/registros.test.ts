import type { PGlite } from '@electric-sql/pglite';
import { enviarFoto, i, novoBanco, sql, usuaria } from './apoio';

const QUARTA = '2026-12-23T12:00:00-03';
const SEMANA = ['2026-12-21', '2026-12-27'];
let b: PGlite;
let ana: string;
let bia: string;
let g: any;

const criar = async (habitos: unknown, quando = '2026-12-21T08:00:00-03') =>
  (await i(b, 'criar_grupo', [ana, 'Turma', 4, JSON.stringify(habitos), 'aberta', quando]))[0];
const entrar = (u: string, sala: any, quando = '2026-12-21T09:00:00-03') => i(b, 'entrar_por_codigo', [u, sala.codigo, quando]);
const registrar = async (u: string, chave: string, foto: string | null = null, quando = QUARTA) => {
  if (foto) await enviarFoto(b, foto);
  return (await i(b, 'registrar', [u, chave, foto, quando]))[0];
};
const foto = (u: string) => `${u}/2026-12-23/treino.jpg`;
const pontos = (sala: any, comSaidas = false) => i(b, 'pontos', [sala.id, ...SEMANA, comSaidas]);
const dela = (u: string) => i(b, 'pontos_dela', [u, ...SEMANA]);

beforeEach(async () => {
  b = await novoBanco();
  ana = await usuaria(b, 'Ana');
  bia = await usuaria(b, 'Bia');
  g = await criar([{ chave: 'treino' }, { chave: 'agua' }]);
  await entrar(bia, g);
});

test('toque duplo não duplica', async () => {
  await registrar(ana, 'agua');
  await registrar(ana, 'agua');
  expect((await sql(b, 'select 1 from public.registros where usuaria_id = $1', [ana])).length).toBe(1);
});

test('foto enviada depois completa o registro, e toque depois não apaga a foto', async () => {
  await registrar(ana, 'treino');
  expect((await registrar(ana, 'treino', foto(ana))).foto_path).toBe(foto(ana));
  expect((await registrar(ana, 'treino')).foto_path).toBe(foto(ana));
});

test('23h59 de domingo é da semana que acaba; 00h00 é da nova', async () => {
  const r1 = await registrar(ana, 'agua', null, '2026-12-27T23:59:00-03');
  const r2 = await registrar(ana, 'agua', null, '2026-12-28T00:00:00-03');
  expect([r1.dia, r2.dia]).toEqual(['2026-12-27', '2026-12-28']);
  expect((await pontos(g)).map((p) => p.dia)).toEqual(['2026-12-27']);
});

test('um registro conta em todas as salas que têm o hábito', async () => {
  const g2 = await criar([{ chave: 'treino' }]);
  await registrar(ana, 'treino', foto(ana));
  const ponto = { usuaria_id: ana, dia: '2026-12-23', chave: 'treino' };
  expect(await pontos(g)).toEqual([ponto]);
  expect(await pontos(g2)).toEqual([ponto]);
  expect(await dela(ana)).toEqual([{ dia: '2026-12-23', chave: 'treino' }]);
});

test('treino só com toque não pontua no grupo que pede foto, mas aparece em pontos_dela', async () => {
  await registrar(ana, 'treino');
  expect(await pontos(g)).toEqual([]);
  expect((await dela(ana)).length).toBe(1);
});

test('registro anterior à entrada no grupo não conta nele', async () => {
  const cami = await usuaria(b, 'Cami');
  await i(b, 'adicionar_habito_pessoal', [cami, { chave: 'agua' }, '2026-12-21T12:00:00-03']);
  await registrar(cami, 'agua', null, '2026-12-22T12:00:00-03');
  await entrar(cami, g, QUARTA);
  await registrar(cami, 'agua', null, QUARTA);
  expect((await pontos(g)).map((p) => p.dia)).toEqual(['2026-12-23']);
});

test('quem saiu não aparece em pontos, mas aparece com p_com_saidas', async () => {
  await registrar(bia, 'agua', null, '2026-12-22T12:00:00-03');
  await i(b, 'sair_do_grupo', [bia, g.id, QUARTA]);
  expect(await pontos(g)).toEqual([]);
  expect((await pontos(g, true)).length).toBe(1);
  expect((await dela(bia)).length).toBe(1);
});

test('sair e voltar não duplica pontos', async () => {
  await registrar(bia, 'agua');
  await i(b, 'sair_do_grupo', [bia, g.id, QUARTA]);
  await entrar(bia, g, QUARTA);
  expect((await pontos(g, true)).length).toBe(1);
});

test('desfazer apaga só o de hoje, e repetir não dá erro', async () => {
  await registrar(ana, 'agua', null, '2026-12-22T12:00:00-03');
  await registrar(ana, 'agua');
  await i(b, 'desfazer', [ana, 'agua', QUARTA]);
  await i(b, 'desfazer', [ana, 'agua', QUARTA]);
  expect((await dela(ana)).map((p) => p.dia)).toEqual(['2026-12-22']);
});

test('foto que não chegou ao armazenamento é recusada', async () => {
  await expect(i(b, 'registrar', [ana, 'treino', `${ana}/2026-12-23/nao-existe.jpg`, QUARTA])).rejects.toThrow('foto_invalida');
});

test('chave que ela não tem e foto em pasta alheia são recusadas', async () => {
  await expect(registrar(ana, 'leitura')).rejects.toThrow('habito_desconhecido');
  await expect(registrar(ana, 'treino', foto(bia))).rejects.toThrow('foto_invalida');
});
