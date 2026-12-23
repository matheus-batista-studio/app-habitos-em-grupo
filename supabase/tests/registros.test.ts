import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, test } from 'vitest';
import { entrar, grupo, i, novoBanco, registrar, sql, usuaria, ANTES, QUARTA } from './apoio';
let b: PGlite, ana: string, bia: string, cami: string;
beforeEach(async () => { b = await novoBanco(); ana = await usuaria(b, 'Ana'); bia = await usuaria(b, 'Bia'); cami = await usuaria(b, 'Cami'); });
const foto = (u: string, n = 'treino') => `${u}/2026-12-23/${n}.jpg`;
const add = (u: string, item: unknown, agora = ANTES) => i(b, 'adicionar_habito_pessoal', [u, item, agora]);
const pontos = (g: any, saidas = false, de = '2026-12-21', ate = '2026-12-28') => i(b, 'pontos', [g.id, de, ate, saidas]);
const dela = (u: string) => i(b, 'pontos_dela', [u, '2026-12-01', '2026-12-31']);

test('toque duplo não duplica, e a foto pode vir depois', async () => {
  await add(ana, { chave: 'agua' });
  await registrar(b, ana, 'agua'); await registrar(b, ana, 'agua', QUARTA, foto(ana)); await registrar(b, ana, 'agua');
  expect(await sql(b, 'select foto_path from public.registros')).toEqual([{ foto_path: foto(ana) }]);
});
test('23h59 de domingo é da semana que acaba; 00h00 é da nova', async () => {
  await add(ana, { chave: 'agua' });
  expect((await registrar(b, ana, 'agua', '2026-12-27T23:59:00-03')).dia).toBe('2026-12-27');
  expect((await registrar(b, ana, 'agua', '2026-12-28T00:00:00-03')).dia).toBe('2026-12-28');
});
test('um registro conta em todas as salas que têm o hábito', async () => {
  const g1 = await grupo(b, ana, [{ chave: 'treino' }]); const g2 = await grupo(b, ana, [{ chave: 'treino' }]);
  await add(ana, { chave: 'treino' });
  await registrar(b, ana, 'treino', QUARTA, foto(ana));
  expect([await pontos(g1), await pontos(g2), await dela(ana)].map((l) => l.length)).toEqual([1, 1, 1]);
});
test('hábito livre de um grupo não conta em outro com o mesmo nome', async () => {
  const g1 = await grupo(b, ana, [{ nome: 'Piano' }]); const g2 = await grupo(b, ana, [{ nome: 'Piano' }]);
  await registrar(b, ana, (await i(b, 'habitos_validos', [g1.id, '2026-12-23']))[0].chave);
  expect([(await pontos(g1)).length, (await pontos(g2)).length]).toEqual([1, 0]);
});
test('treino só com toque não pontua no grupo que pede foto, mas aparece em pontos_dela', async () => {
  const g = await grupo(b, ana, [{ chave: 'treino' }]);
  await registrar(b, ana, 'treino');
  expect(await pontos(g)).toHaveLength(0); expect(await dela(ana)).toHaveLength(1);
});
test('registro anterior à entrada no grupo não conta nele', async () => {
  const g = await grupo(b, ana, [{ chave: 'agua' }]); await add(bia, { chave: 'agua' });
  await registrar(b, bia, 'agua', '2026-12-22T12:00:00-03'); await entrar(b, bia, g); await registrar(b, bia, 'agua');
  expect(await pontos(g)).toEqual([{ usuaria_id: bia, dia: '2026-12-23', chave: 'agua' }]);
});
test('quem saiu some do grupo, segue no histórico do painel e na própria constância; reentrar no dia não duplica', async () => {
  const g = await grupo(b, ana, [{ chave: 'agua' }]); await entrar(b, bia, g); await registrar(b, bia, 'agua');
  await i(b, 'sair_do_grupo', [bia, g.id, '2026-12-24T12:00:00-03']);
  expect(await pontos(g)).toHaveLength(0); expect(await pontos(g, true)).toHaveLength(1); expect(await dela(bia)).toHaveLength(1);
  await expect(registrar(b, bia, 'agua', '2026-12-24T13:00:00-03')).rejects.toThrow('habito_desconhecido');
});
test('sair e voltar no mesmo dia não conta em dobro', async () => {
  const g = await grupo(b, ana, [{ chave: 'agua' }]); await entrar(b, bia, g);
  await i(b, 'sair_do_grupo', [bia, g.id, QUARTA]); await entrar(b, bia, g); await registrar(b, bia, 'agua');
  expect(await pontos(g, true)).toHaveLength(1);
});
test('desfazer apaga só o de hoje', async () => {
  await add(ana, { chave: 'agua' });
  await registrar(b, ana, 'agua', '2026-12-22T12:00:00-03'); await registrar(b, ana, 'agua');
  await i(b, 'desfazer', [ana, 'agua', QUARTA]); await i(b, 'desfazer', [ana, 'agua', QUARTA]);
  expect(await sql(b, 'select dia from public.registros')).toEqual([{ dia: '2026-12-22' }]);
});
test('chave que ela não tem e foto fora da pasta dela são recusadas', async () => {
  await add(ana, { chave: 'agua' });
  await expect(registrar(b, ana, 'treino')).rejects.toThrow('habito_desconhecido');
  for (const f of [foto(cami), `${ana}/x.png`, `${ana}/../${cami}/2026-12-23/a.jpg`, '']) await expect(registrar(b, ana, 'agua', QUARTA, f)).rejects.toThrow('foto_invalida');
});
