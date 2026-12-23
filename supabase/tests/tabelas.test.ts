import type { PGlite } from '@electric-sql/pglite';
import { novoBanco, sql } from './apoio';

let b: PGlite;
beforeEach(async () => { b = await novoBanco(); });

async function perfilCru(): Promise<string> {
  const [u] = await sql(b, 'insert into auth.users default values returning id');
  await sql(b, "insert into public.perfis (id, apelido, criado_em) values ($1, 'Ana', now())", [u.id]);
  return u.id;
}
async function salaCom(tipo: string, n: number) {
  const u = await perfilCru();
  const [s] = await sql(b, 'insert into public.salas (tipo, criadora, criada_em) values ($1, $2, now()) returning id', [tipo, u]);
  const por = (k: number) => sql(b, "insert into public.habitos (sala_id, chave, nome, modo, vale_desde) values ($1, $2, 'x', 'toque', '2026-12-21')", [s.id, 'h' + k]);
  for (let k = 0; k < n; k++) await por(k);
  return () => por(n);
}

test('catálogo tem as 9 sugestões, treino com foto', async () => {
  const r = await sql(b, 'select chave, modo_padrao from public.sugestoes order by ordem');
  expect(r.map((x) => x.chave)).toEqual(['treino', 'agua', 'leitura', 'suplementacao', 'dormir-cedo', 'alongamento', 'meditacao', 'skincare', 'estudar']);
  expect(r.filter((x) => x.modo_padrao === 'foto').map((x) => x.chave)).toEqual(['treino']);
});

test('um registro por usuária, hábito e dia', async () => {
  const u = await perfilCru();
  const por = () => sql(b, "insert into public.registros (usuaria_id, dia, chave, criado_em) values ($1, '2026-12-23', 'agua', now())", [u]);
  await por();
  await expect(por()).rejects.toThrow(/unique/);
});

test('quinto hábito aberto em grupo é recusado', async () => {
  const mais = await salaCom('grupo', 4);
  await expect(mais()).rejects.toThrow('limite_de_habitos');
});

test('sala pessoal aceita 20 hábitos e recusa o 21º', async () => {
  const mais = await salaCom('pessoal', 20);
  await expect(mais()).rejects.toThrow('limite_de_habitos');
});

test('toda tabela de public tem RLS ligada', async () => {
  const r = await sql(b, "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
  expect(r).toEqual([]);
});
