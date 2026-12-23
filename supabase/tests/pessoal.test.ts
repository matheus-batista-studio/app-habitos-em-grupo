import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, test } from 'vitest';
import { chaves, i, novoBanco, registrar, sql, usuaria, ANTES, QUARTA } from './apoio';
let b: PGlite, u: string, pessoal: string;
beforeEach(async () => { b = await novoBanco(); u = await usuaria(b, '  Bia  '); pessoal = (await i(b, 'sala_pessoal', [u]))[0].sala_pessoal; });
const add = async (item: unknown, agora = QUARTA) => (await i(b, 'adicionar_habito_pessoal', [u, item, agora]))[0];
const validos = (d: string) => i(b, 'habitos_validos', [pessoal, d]);

test('criar perfil duas vezes troca o apelido e mantém uma sala pessoal', async () => {
  expect(await sql(b, 'select apelido from public.perfis where id = $1', [u])).toEqual([{ apelido: 'Bia' }]);
  await i(b, 'criar_perfil', [u, 'Bia  Lima', ANTES]);
  expect(await sql(b, 'select apelido from public.perfis where id = $1', [u])).toEqual([{ apelido: 'Bia Lima' }]);
  expect(await sql(b, "select 1 from public.salas where criadora = $1 and tipo = 'pessoal'", [u])).toHaveLength(1);
});
test.each(['', '   ', 'x'.repeat(25), null])('apelido inválido: "%s"', async (a) => {
  await expect(i(b, 'criar_perfil', [u, a, ANTES])).rejects.toThrow('apelido_invalido');
});
test('sessão anônima não confirma conta; conta confirma', async () => {
  await expect(i(b, 'confirmar_conta', [u, true, QUARTA])).rejects.toThrow('conta_anonima');
  const [p] = await i(b, 'confirmar_conta', [u, false, QUARTA]);
  expect(p.declarou).toBe(true); expect(p.aceitou_termos_em).not.toBeNull();
});
test.each([
  [{ nome: 'agua' }, 'agua', 'toque'], [{ nome: 'ÁGUA' }, 'agua', 'toque'], [{ nome: ' Treino ' }, 'treino', 'foto'],
  [{ nome: 'Meditação' }, 'meditacao', 'toque'], [{ nome: 'dormir  cedo' }, 'dormir-cedo', 'toque'],
  [{ chave: 'leitura', modo: 'foto' }, 'leitura', 'foto'], [{ nome: 'Inglês' }, null, 'toque'],
])('resolve %j', async (item, chave, modo) => {
  expect((await i(b, 'resolver_habito', [item]))[0]).toMatchObject({ chave, modo });
});
test.each([[{ nome: '' }, 'nome_invalido'], [{ nome: 'x'.repeat(25) }, 'nome_invalido'], [{ chave: 'nao-existe' }, 'habito_desconhecido'], [{ nome: 'x', modo: 'video' }, 'modo_invalido'], ['texto', 'nome_invalido']])('recusa %j', async (item, erro) => {
  await expect(i(b, 'resolver_habito', [JSON.stringify(item)])).rejects.toThrow(erro);
});
test('hábito livre ganha chave própria e vale hoje', async () => {
  const h = await add({ nome: 'Estudar inglês' });
  expect(h.chave).toBe('livre:' + h.id); expect(h.modo).toBe('toque');
  expect(await validos('2026-12-23')).toHaveLength(1);
});
test('repetido devolve o mesmo, sugestão ou livre', async () => {
  expect((await add({ chave: 'agua' })).id).toBe((await add({ nome: 'Água' })).id);
  expect((await add({ nome: 'Inglês' })).id).toBe((await add({ nome: 'ingles' })).id);
});
test('removido deixa de valer hoje, mas valeu ontem', async () => {
  const h = await add({ chave: 'agua' }, '2026-12-20T12:00:00-03');
  await i(b, 'remover_habito_pessoal', [u, h.id, QUARTA]);
  expect(await validos('2026-12-23')).toHaveLength(0);
  expect(await validos('2026-12-22')).toHaveLength(1);
});
test('AJUSTE 2: removido e recolocado no mesmo dia volta sem erro e com o registro do dia', async () => {
  for (const item of [{ chave: 'agua' }, { nome: 'Inglês' }]) {
    const h = await add(item);
    await registrar(b, u, h.chave);
    await i(b, 'remover_habito_pessoal', [u, h.id, QUARTA]);
    const de_novo = await add({ ...item, modo: 'foto' });
    expect(de_novo).toMatchObject({ id: h.id, chave: h.chave, modo: 'foto', vale_ate: null });
  }
  expect((await i(b, 'pontos_dela', [u, '2026-12-23', '2026-12-23']))).toHaveLength(2);
});
test('não remove hábito de outra pessoa', async () => {
  const h = await add({ chave: 'agua' });
  await expect(i(b, 'remover_habito_pessoal', [await usuaria(b, 'Eva'), h.id, QUARTA])).rejects.toThrow('nao_e_seu');
});
test('lembrete: define, troca, apaga e recusa hora ou hábito errados', async () => {
  await add({ chave: 'agua' });
  const def = (c: string, h: number | null) => i(b, 'definir_lembrete', [u, c, h, QUARTA]);
  await def('agua', 8); await def('agua', 9);
  const [m] = await i(b, 'meus_habitos', [u, '2026-12-23']);
  expect(m).toMatchObject({ chave: 'agua', lembrete_hora: 9, feito: false, conta_em_grupo: false });
  expect(m.habito_id).toBeTruthy();
  await def('agua', null);
  expect((await i(b, 'meus_habitos', [u, '2026-12-23']))[0].lembrete_hora).toBeNull();
  await expect(def('agua', 24)).rejects.toThrow('hora_invalida');
  await expect(def('treino', 8)).rejects.toThrow('habito_desconhecido');
});
