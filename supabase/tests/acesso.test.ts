import type { PGlite } from '@electric-sql/pglite';
import { como, i, novoBanco, rpc, sql, usuaria } from './apoio';

let b: PGlite;
let ana: string;
let bia: string;
let cami: string;

const ze = <T,>(u: string | null, funcao: string, args: Record<string, unknown> = {}) => como(b, u, () => rpc<T>(b, funcao, args)) as Promise<any[]>;
const criar = async (chave = 'agua', entrada = 'aberta') =>
  (await ze(ana, 'criar_grupo', { p_nome: 'Turma', p_dias_meta: 4, p_habitos: JSON.stringify([{ chave }]), p_entrada: entrada }))[0];
const naoLe = async (u: string, sala: string) => {
  for (const f of ['resumo', 'ranking', 'feed', 'constancia']) await expect(ze(u, f, { p_sala: sala })).rejects.toThrow('nao_participa');
};

beforeEach(async () => {
  b = await novoBanco();
  [ana, bia, cami] = [await usuaria(b, 'Ana'), await usuaria(b, 'Bia'), await usuaria(b, 'Cami')];
});

test('sem sessão, nada funciona', async () => {
  await expect(ze(null, 'meus_habitos')).rejects.toThrow(/permission denied/);
  await expect(como(b, null, () => sql(b, 'select * from public.registros'))).rejects.toThrow(/permission denied/);
  await expect(como(b, null, () => sql(b, 'select * from public.sugestoes'))).rejects.toThrow(/permission denied/);
});

test('papel de logada sem identidade recebe sem_sessao', async () => {
  await b.exec('set role authenticated');
  await expect(rpc(b, 'meus_habitos')).rejects.toThrow('sem_sessao');
  await expect(rpc(b, 'ver_convite', { p_codigo: 'ABCDEF' })).rejects.toThrow('sem_sessao');
  await b.exec('reset role');
});

test('logada só lê sugestões direto; nenhuma outra tabela, nem o esquema interno', async () => {
  const tabelas = (await sql(b, "select tablename t from pg_tables where schemaname = 'public'")).map((x) => x.t);
  expect(tabelas.length).toBe(9);
  for (const t of tabelas.filter((x) => x !== 'sugestoes')) {
    await expect(como(b, ana, () => sql(b, `select * from public.${t}`))).rejects.toThrow(/permission denied/);
    await expect(como(b, ana, () => sql(b, `delete from public.${t}`))).rejects.toThrow(/permission denied/);
  }
  expect((await como(b, ana, () => sql(b, 'select * from public.sugestoes'))).length).toBe(9);
  await expect(como(b, ana, () => sql(b, 'delete from public.sugestoes'))).rejects.toThrow(/permission denied/);
  await expect(como(b, ana, () => i(b, 'meus_habitos', [bia, '2026-12-23']))).rejects.toThrow(/permission denied/);
});

test('fluxo pela API: perfil, grupo, entrada, registro, força, resumo', async () => {
  const [{ id }] = await sql(b, 'insert into auth.users (is_anonymous) values (true) returning id');
  expect((await ze(id, 'criar_perfil', { p_apelido: 'Duda' }))[0].apelido).toBe('Duda');
  const g = await criar();
  expect((await ze(id, 'ver_convite', { p_codigo: g.codigo }))[0].ver_convite.nome).toBe('Turma');
  await ze(id, 'entrar_por_codigo', { p_codigo: g.codigo });
  const [r] = await ze(id, 'registrar', { p_chave: 'agua' });
  await ze(ana, 'dar_forca', { p_registro: r.id, p_dar: true });
  expect((await ze(ana, 'resumo', { p_sala: g.id }))[0].resumo.pontos).toBe(1);
  expect(await ze(id, 'feed', { p_sala: g.id })).toMatchObject([{ apelido: 'Duda', forcas: 1, eu_dei: false }]);
  expect((await ze(ana, 'ranking', { p_sala: g.id })).map((x) => x.apelido)).toEqual(['Duda', 'Ana']);
  expect((await ze(id, 'meus_grupos')).length).toBe(1);
  expect((await ze(id, 'constancia')).length).toBeGreaterThanOrEqual(36);
  await ze(id, 'desfazer', { p_chave: 'agua' });
  expect(await ze(id, 'meus_habitos')).toMatchObject([{ chave: 'agua', feito: false }]);
});

test('sessão anônima não confirma conta; permanente confirma', async () => {
  await expect(como(b, bia, () => rpc(b, 'confirmar_conta'), true)).rejects.toThrow('conta_anonima');
  expect((await ze(bia, 'confirmar_conta'))[0].declarou).toBe(true);
});

test('quem é de fora não lê o grupo', async () => { await naoLe(cami, (await criar()).id); });

test('pendente não lê o grupo', async () => {
  const g = await criar('agua', 'aprovacao');
  await ze(bia, 'entrar_por_codigo', { p_codigo: g.codigo });
  await naoLe(bia, g.id);
});

test('foto: a dona e a colega de grupo veem; quem é de fora não', async () => {
  const g = await criar('treino');
  await ze(bia, 'entrar_por_codigo', { p_codigo: g.codigo });
  const caminho = `${ana}/2026-12-23/treino.jpg`;
  await como(b, ana, () => sql(b, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [caminho]));
  await ze(ana, 'registrar', { p_chave: 'treino', p_foto_path: caminho });
  const ve = async (u: string | null) => (await como(b, u, () => sql(b, "select name from storage.objects where bucket_id = 'fotos'"))).length;
  expect([await ve(ana), await ve(bia), await ve(cami), await ve(null)]).toEqual([1, 1, 0, 0]);
  await ze(bia, 'sair_do_grupo', { p_sala: g.id });
  expect(await ve(bia)).toBe(0);
});

test('fotos: só grava e apaga na própria pasta, e o bucket não é público', async () => {
  const por = (u: string, nome: string, bucket = 'fotos') => como(b, u, () => sql(b, 'insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, nome]));
  await expect(por(bia, `${ana}/x.jpg`)).rejects.toThrow(/row-level security/);
  await expect(por(bia, 'x.jpg')).rejects.toThrow(/row-level security/);
  await por(ana, `${ana}/x.jpg`);
  await como(b, bia, () => sql(b, 'delete from storage.objects'));
  expect((await sql(b, 'select 1 from storage.objects')).length).toBe(1);
  await como(b, ana, () => sql(b, 'delete from storage.objects'));
  expect((await sql(b, 'select 1 from storage.objects')).length).toBe(0);
  expect(await sql(b, "select public, file_size_limit::int, allowed_mime_types from storage.buckets where id = 'fotos'")).toEqual([{ public: false, file_size_limit: 1048576, allowed_mime_types: ['image/jpeg'] }]);
});

test('nenhuma função de public é executável por anon, e as novas também não nascem abertas', async () => {
  await b.exec('create function public.esquecida() returns int language sql as $$ select 1 $$; create table public.esquecida_t (x int);');
  const r = await sql(b, "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')");
  expect(r).toEqual([]);
  expect(await sql(b, "select has_function_privilege('authenticated', 'public.esquecida()', 'execute') f, has_table_privilege('authenticated', 'public.esquecida_t', 'select') t")).toEqual([{ f: false, t: false }]);
});

test('toda função security definer fixa o search_path', async () => {
  expect(await sql(b, "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'interno') and p.prosecdef and not coalesce(p.proconfig::text, '') like '%search_path%'")).toEqual([]);
});
