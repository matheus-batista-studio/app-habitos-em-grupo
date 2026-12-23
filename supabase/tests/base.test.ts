import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, test } from 'vitest';
import { i, novoBanco, sql, usuaria, QUARTA } from './apoio';
let b: PGlite;
beforeEach(async () => { b = await novoBanco(); });

test.each([['2026-12-23T02:30:00Z', '2026-12-22'], ['2026-12-23T03:00:00Z', '2026-12-23']])('dia de Brasília: %s', async (t, d) => {
  expect((await i(b, 'dia', [t]))[0].dia).toBe(d);
});
test.each([['2026-12-21', '2026-12-21'], ['2026-12-27', '2026-12-21'], ['2026-12-28', '2026-12-28']])('segunda de %s', async (d, s) => {
  expect((await i(b, 'segunda', [d]))[0].segunda).toBe(s);
});
test('catálogo tem as 9 sugestões, só treino com foto', async () => {
  const r = await sql(b, 'select chave, modo_padrao from public.sugestoes order by ordem');
  expect(r.map((x) => x.chave)).toEqual(['treino', 'agua', 'leitura', 'suplementacao', 'dormir-cedo', 'alongamento', 'meditacao', 'skincare', 'estudar']);
  expect(r.filter((x) => x.modo_padrao === 'foto').map((x) => x.chave)).toEqual(['treino']);
});
test('um registro por usuária, hábito e dia', async () => {
  const u = await usuaria(b, 'Ana');
  const ins = () => sql(b, "insert into public.registros (usuaria_id, dia, chave, criado_em) values ($1, '2026-12-23', 'agua', now())", [u]);
  await ins();
  await expect(ins()).rejects.toThrow(/unique/);
});
test('quinto hábito aberto em grupo e 21º pessoal são recusados pelo próprio banco', async () => {
  const u = await usuaria(b, 'Ana');
  const [g] = await i(b, 'criar_grupo', [u, 'G', 4, [{ nome: 'a' }, { nome: 'b' }, { nome: 'c' }, { nome: 'd' }], 'aberta', QUARTA]);
  await expect(sql(b, "insert into public.habitos (sala_id, chave, nome, modo, vale_desde) values ($1, 'agua', 'Água', 'toque', '2026-12-28')", [g.id])).rejects.toThrow('limite_de_habitos');
  for (let k = 0; k < 20; k++) await i(b, 'adicionar_habito_pessoal', [u, { nome: 'h' + k }, QUARTA]);
  await expect(i(b, 'adicionar_habito_pessoal', [u, { nome: 'mais um' }, QUARTA])).rejects.toThrow('limite_de_habitos');
});
test('toda tabela de public tem RLS ligada', async () => {
  expect(await sql(b, "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity")).toEqual([]);
  expect(await sql(b, "select 1 from pg_tables where schemaname = 'public'")).toHaveLength(9);
});
