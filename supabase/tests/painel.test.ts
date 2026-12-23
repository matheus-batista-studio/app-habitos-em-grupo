import type { PGlite } from '@electric-sql/pglite';
import { como, i, novoBanco, rpc, sql, usuaria } from './apoio';

const HOJE = '2026-12-27';
let b: PGlite;
let ana: string;
beforeEach(async () => { b = await novoBanco(); ana = await usuaria(b, 'Ana'); });

/** Grupo com água, criado em `quando`, com a Ana e mais `n` pessoas; devolve a sala e as ids. */
async function grupo(quando: string, n: number) {
  const [g] = await i(b, 'criar_grupo', [ana, 'Turma', 4, JSON.stringify([{ chave: 'agua' }]), 'aberta', `${quando}T08:00:00-03`]);
  const ids = [ana];
  for (let k = 0; k < n; k++) {
    ids.push(await usuaria(b, 'P' + k));
    await i(b, 'entrar_por_codigo', [ids[k + 1], g.codigo, `${quando}T09:00:00-03`]);
  }
  return { g, ids };
}
const beber = (u: string, dia: string) => i(b, 'registrar', [u, 'agua', null, `${dia}T12:00:00-03`]);
const semana = async (n: number) => (await i(b, 'painel_semanas', [HOJE])).find((s) => s.semana === n);
const resumo = async () => (await i(b, 'painel_resumo', [HOJE]))[0].painel_resumo;

test('semana 6: 4 participantes, 2 ativas, 50%', async () => {
  const { ids } = await grupo('2026-11-16', 3);
  await beber(ids[0], '2026-12-21');
  await beber(ids[1], '2026-12-27');
  await beber(ids[2], '2026-12-20'); // semana 5
  expect(await semana(6)).toEqual({ semana: 6, participantes: 4, ativas: 2 });
  expect(await semana(5)).toEqual({ semana: 5, participantes: 4, ativas: 1 });
  expect((await resumo()).pct_semana6).toBe(50);
});

test('quem saiu conta como participante e como não ativa', async () => {
  const { g, ids } = await grupo('2026-11-16', 1);
  await beber(ids[1], '2026-11-17');
  await i(b, 'sair_do_grupo', [ids[1], g.id, '2026-11-18T12:00:00-03']);
  await beber(ana, '2026-12-22');
  expect(await semana(1)).toEqual({ semana: 1, participantes: 2, ativas: 1 });
  expect(await semana(6)).toEqual({ semana: 6, participantes: 2, ativas: 1 });
});

test('grupo novo não esfria; grupo antigo com 1 de 4 ativa esfria; com metade não', async () => {
  const novo = await grupo('2026-12-22', 3);
  const antigo = await grupo('2026-12-01', 3);
  await beber(ana, '2026-12-26');
  const de = async (id: string) => (await i(b, 'painel_grupos', [HOJE])).find((x) => x.sala_id === id);
  expect(await de(novo.g.id)).toMatchObject({ semana_de_vida: 1, participantes: 4, ativas_7d: 1, esfriando: false });
  expect(await de(antigo.g.id)).toMatchObject({ criada_em: '2026-12-01', semana_de_vida: 4, participantes: 4, ativas_7d: 1, meta: 16, pontos: 1, esfriando: true });
  expect(await resumo()).toMatchObject({ grupos: 2, participantes: 7, ativas_7d: 1, esfriando: 1 });
  await beber(antigo.ids[1], '2026-12-26');
  expect((await de(antigo.g.id)).esfriando).toBe(false);
});

test('sem grupo na semana 6, pct é nulo; sem grupo nenhum, tudo zero', async () => {
  expect(await resumo()).toEqual({ grupos: 0, participantes: 0, ativas_7d: 0, pct_semana6: null, esfriando: 0 });
  await grupo('2026-11-23', 1);
  expect((await resumo()).pct_semana6).toBeNull();
});

test('só admin lê o painel', async () => {
  for (const f of ['painel_resumo', 'painel_semanas', 'painel_grupos']) {
    await expect(como(b, ana, () => rpc(b, f))).rejects.toThrow('nao_e_admin');
    await expect(como(b, null, () => rpc(b, f))).rejects.toThrow(/permission denied/);
  }
  await sql(b, 'insert into public.admins values ($1)', [ana]);
  expect((await como(b, ana, () => rpc(b, 'painel_resumo')))[0].painel_resumo.grupos).toBe(0);
  expect(await como(b, ana, () => rpc(b, 'painel_grupos'))).toEqual([]);
});
