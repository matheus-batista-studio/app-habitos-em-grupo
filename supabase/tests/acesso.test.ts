import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, test } from 'vitest';
import { como, novoBanco, rpc, sql, usuaria } from './apoio';
let b: PGlite, ana: string, bia: string, cami: string, g: any;
beforeEach(async () => {
  b = await novoBanco(); ana = await usuaria(b, 'Ana'); bia = await usuaria(b, 'Bia'); cami = await usuaria(b, 'Cami');
  [g] = await como(b, ana, () => rpc(b, 'criar_grupo', { p_nome: 'Turma', p_dias_meta: 4, p_habitos: [{ chave: 'agua' }, { chave: 'treino' }], p_entrada: 'aberta' }));
});
const entra = (u: string) => como(b, u, () => rpc(b, 'entrar_por_codigo', { p_codigo: g.codigo }));
const TABELAS = ['perfis', 'salas', 'participacoes', 'habitos', 'registros', 'forcas', 'lembretes', 'admins'];

test('sem sessão, nada funciona', async () => {
  await expect(como(b, null, () => rpc(b, 'meus_habitos'))).rejects.toThrow(/permission denied/);
  for (const t of [...TABELAS, 'sugestoes']) await expect(como(b, null, () => sql(b, `select * from public.${t}`))).rejects.toThrow(/permission denied/);
});
test('logada não lê nem escreve em tabela, nem chama o esquema interno', async () => {
  for (const t of TABELAS) {
    await expect(como(b, ana, () => sql(b, `select * from public.${t}`))).rejects.toThrow(/permission denied/);
    await expect(como(b, ana, () => sql(b, `delete from public.${t}`))).rejects.toThrow(/permission denied/);
  }
  await expect(como(b, ana, () => sql(b, 'insert into public.admins values ($1)', [ana]))).rejects.toThrow(/permission denied/);
  await expect(como(b, ana, () => sql(b, 'select interno.pontos($1, current_date, current_date, false)', [g.id]))).rejects.toThrow(/permission denied/);
  expect(await como(b, ana, () => sql(b, 'select * from public.sugestoes'))).toHaveLength(9);
  await expect(como(b, ana, () => sql(b, 'delete from public.sugestoes'))).rejects.toThrow(/permission denied/);
});
test('sessão sem identidade é recusada', async () => {
  await b.exec('set role authenticated');
  for (const [f, a] of [['meus_habitos', {}], ['ver_convite', { p_codigo: g.codigo }], ['ranking', { p_sala: g.id }]] as const) await expect(rpc(b, f, a)).rejects.toThrow('sem_sessao');
  await b.exec('reset role');
});
test('todas as funções públicas funcionam pela API', async () => {
  const [u] = await sql(b, 'insert into auth.users default values returning id');
  await como(b, u.id, () => rpc(b, 'criar_perfil', { p_apelido: 'Duda' }), true);
  await expect(como(b, u.id, () => rpc(b, 'confirmar_conta'), true)).rejects.toThrow('conta_anonima');
  await como(b, u.id, () => rpc(b, 'confirmar_conta'));
  await entra(bia); await entra(cami); await entra(u.id);
  const [r] = await como(b, bia, () => rpc(b, 'registrar', { p_chave: 'agua' }));
  await como(b, ana, async () => {
    expect((await rpc(b, 'resumo', { p_sala: g.id }))[0].resumo.pontos).toBe(1);
    expect((await rpc(b, 'ranking', { p_sala: g.id }))[0]).toMatchObject({ apelido: 'Bia', pontos: 1 });
    expect(await rpc(b, 'feed', { p_sala: g.id })).toHaveLength(1);
    await rpc(b, 'dar_forca', { p_registro: r.id, p_dar: true });
    const [h] = await rpc(b, 'adicionar_habito_pessoal', { p_item: { nome: 'Inglês' } });
    await rpc(b, 'definir_lembrete', { p_chave: h.chave, p_hora: 7 });
    expect(await rpc(b, 'meus_habitos')).toHaveLength(3);
    await rpc(b, 'remover_habito_pessoal', { p_habito: h.id });
    expect(await rpc(b, 'meus_grupos')).toHaveLength(1);
    expect((await rpc(b, 'constancia')).length).toBeGreaterThan(35);
    expect((await rpc(b, 'ver_convite', { p_codigo: g.codigo }))[0].ver_convite.participantes).toBe(4);
    await rpc(b, 'definir_habitos_do_grupo', { p_sala: g.id, p_habitos: [{ chave: 'agua' }] });
    await rpc(b, 'remover_participante', { p_sala: g.id, p_usuaria: cami });
    await rpc(b, 'definir_entrada', { p_sala: g.id, p_entrada: 'aprovacao' });
    g.codigo = (await rpc(b, 'trocar_codigo', { p_sala: g.id }))[0].trocar_codigo;
  });
  await entra(cami);
  const [p] = await como(b, ana, () => rpc(b, 'pedidos_pendentes', { p_sala: g.id }));
  await como(b, ana, () => rpc(b, 'responder_pedido', { p_participacao: p.participacao_id, p_aceitar: true }));
  await como(b, bia, () => rpc(b, 'desfazer', { p_chave: 'agua' }));
  await como(b, ana, () => rpc(b, 'sair_do_grupo', { p_sala: g.id }));
  expect((await como(b, bia, () => rpc(b, 'resumo', { p_sala: g.id })))[0].resumo).toMatchObject({ pontos: 0, sou_criadora: true });
});
test('quem é de fora, ou está pendente, não lê resumo, ranking, feed nem constância', async () => {
  const nega = async (u: string) => { for (const f of ['resumo', 'ranking', 'feed', 'constancia']) await expect(como(b, u, () => rpc(b, f, { p_sala: g.id }))).rejects.toThrow('nao_participa'); };
  await nega(cami);
  await como(b, ana, () => rpc(b, 'definir_entrada', { p_sala: g.id, p_entrada: 'aprovacao' }));
  await entra(cami); await nega(cami);
});
test('foto: dona e colega veem; de fora, pendente e ex-participante não', async () => {
  await entra(bia);
  const [{ d }] = await sql(b, 'select interno.dia(now()) as d');
  const caminho = `${ana}/${d}/treino.jpg`;
  await como(b, ana, async () => { await sql(b, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [caminho]); await rpc(b, 'registrar', { p_chave: 'treino', p_foto_path: caminho }); });
  const ve = async (u: string | null) => (await como(b, u, () => sql(b, "select name from storage.objects where bucket_id = 'fotos'")).catch(() => [])).length;
  expect([await ve(ana), await ve(bia), await ve(cami), await ve(null)]).toEqual([1, 1, 0, 0]);
  await como(b, ana, () => rpc(b, 'definir_entrada', { p_sala: g.id, p_entrada: 'aprovacao' })); await entra(cami);
  await como(b, ana, () => rpc(b, 'remover_participante', { p_sala: g.id, p_usuaria: bia }));
  expect([await ve(bia), await ve(cami)]).toEqual([0, 0]);
});
test('storage: só grava e apaga na própria pasta, e o bucket é privado', async () => {
  await expect(como(b, bia, () => sql(b, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [`${ana}/x.jpg`]))).rejects.toThrow(/row-level security/);
  await como(b, ana, () => sql(b, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [`${ana}/x.jpg`]));
  await como(b, bia, () => sql(b, 'delete from storage.objects'));
  expect(await sql(b, 'select 1 from storage.objects')).toHaveLength(1);
  expect(await sql(b, "select public, file_size_limit::int as t, allowed_mime_types as m from storage.buckets where id = 'fotos'")).toEqual([{ public: false, t: 1048576, m: ['image/jpeg'] }]);
});
test('nada em public é executável por anon, nem o que for criado depois', async () => {
  await b.exec("create function public.nova() returns int language sql as 'select 1'; create table public.nova_t (x int)");
  expect(await sql(b, "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','interno') and has_function_privilege('anon', p.oid, 'execute') and has_schema_privilege('anon', n.oid, 'usage')")).toEqual([]);
  expect(await sql(b, "select has_function_privilege('authenticated', 'public.nova()', 'execute') as f, has_table_privilege('authenticated', 'public.nova_t', 'select') as t")).toEqual([{ f: false, t: false }]);
});
test('toda função pública roda como dona e com search_path travado', async () => {
  expect(await sql(b, "select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (not prosecdef or proconfig is null)")).toEqual([]);
});
