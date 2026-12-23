import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, test } from 'vitest';
import { como, entrar, grupo, i, novoBanco, registrar, rpc, sql, usuaria } from './apoio';
let b: PGlite, us: string[], g: any;
const INICIO = '2026-11-16T12:00:00-03', HOJE = '2026-12-27';
beforeEach(async () => {
  b = await novoBanco();
  us = []; for (const n of ['Ana', 'Bia', 'Cami', 'Duda']) us.push(await usuaria(b, n, false, '2026-11-10T12:00:00-03'));
  g = await grupo(b, us[0], [{ chave: 'agua' }], { agora: INICIO });
  for (const u of us.slice(1)) await entrar(b, u, g, INICIO);
});
const semana = async (n: number, d = HOJE) => (await i(b, 'painel_semanas', [d])).find((s) => s.semana === n);
const resumo = async (d = HOJE) => (await i(b, 'painel_resumo', [d]))[0].painel_resumo;

test('semana 6: 4 participantes, 2 ativas, 50%', async () => {
  for (const u of us.slice(0, 2)) await registrar(b, u, 'agua', '2026-12-23T12:00:00-03');
  expect(await semana(6)).toMatchObject({ participantes: 4, ativas: 2 });
  expect(await resumo()).toMatchObject({ grupos: 1, participantes: 4, ativas_7d: 2, pct_semana6: 50, esfriando: 0 });
});
test('quem saiu conta como participante e como não ativa', async () => {
  await i(b, 'sair_do_grupo', [us[3], g.id, '2026-12-01T12:00:00-03']);
  await registrar(b, us[0], 'agua', '2026-12-23T12:00:00-03');
  expect(await semana(6)).toMatchObject({ participantes: 4, ativas: 1 });
});
test('grupo novo não esfria; antigo com 1 de 4 ativa esfria', async () => {
  await registrar(b, us[0], 'agua', '2026-12-23T12:00:00-03');
  await grupo(b, us[0], [{ chave: 'leitura' }], { agora: '2026-12-26T12:00:00-03', nome: 'Novo' });
  const p = await i(b, 'painel_grupos', [HOJE]);
  expect(p.find((x) => x.nome === 'Novo')).toMatchObject({ esfriando: false, semana_de_vida: 1 });
  expect(p.find((x) => x.sala_id === g.id)).toMatchObject({ esfriando: true, semana_de_vida: 6, participantes: 4, ativas_7d: 1 });
});
test('sem grupo na semana 6, pct é nulo', async () => {
  expect((await resumo('2026-12-20')).pct_semana6).toBeNull();
});
test('só admin lê o painel', async () => {
  for (const f of ['painel_resumo', 'painel_grupos', 'painel_semanas']) {
    await expect(como(b, us[0], () => rpc(b, f))).rejects.toThrow('nao_e_admin');
    await expect(como(b, null, () => rpc(b, f))).rejects.toThrow(/permission denied/);
  }
  await sql(b, 'insert into public.admins values ($1)', [us[0]]);
  expect(await como(b, us[0], () => rpc(b, 'painel_semanas'))).toHaveLength(6);
});
