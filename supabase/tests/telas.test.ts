import { como, enviarFoto, i, novoBanco, rpc, sql, usuaria } from './apoio';

test('meu_perfil devolve apelido, declaração e se é fundadora; nulo sem perfil', async () => {
  const b = await novoBanco();
  const ana = await usuaria(b, 'Ana');
  await sql(b, 'insert into public.admins values ($1)', [ana]);
  const bia = await usuaria(b, 'Bia');
  const [nova] = await sql(b, 'insert into auth.users default values returning id');
  expect((await como(b, ana, () => rpc(b, 'meu_perfil')))[0].meu_perfil).toEqual({ id: ana, apelido: 'Ana', declarou: false, admin: true });
  expect((await como(b, bia, () => rpc(b, 'meu_perfil')))[0].meu_perfil.admin).toBe(false);
  expect((await como(b, nova.id, () => rpc(b, 'meu_perfil')))[0].meu_perfil).toBeNull();
  await expect(como(b, null, () => rpc(b, 'meu_perfil'))).rejects.toThrow();
});

test('habitos_da_proxima_semana mostra a mudança marcada, só para quem participa', async () => {
  const b = await novoBanco();
  const ana = await usuaria(b, 'Ana');
  const fora = await usuaria(b, 'Fora');
  const [g] = await como(b, ana, () => rpc(b, 'criar_grupo', { p_nome: 'G', p_dias_meta: 4, p_habitos: JSON.stringify([{ chave: 'agua' }]), p_entrada: 'aberta' }));
  await como(b, ana, () => rpc(b, 'definir_habitos_do_grupo', { p_sala: g.id, p_habitos: JSON.stringify([{ chave: 'treino' }, { chave: 'leitura' }]) }));
  const h = await como(b, ana, () => rpc(b, 'habitos_da_proxima_semana', { p_sala: g.id }));
  expect(h.map((x) => [x.chave, x.modo])).toEqual([['treino', 'foto'], ['leitura', 'toque']]);
  const [r] = await como(b, ana, () => rpc(b, 'resumo', { p_sala: g.id }));
  expect(r.resumo.por_habito.map((x: any) => x.chave)).toEqual(['agua']);
  await expect(como(b, fora, () => rpc(b, 'habitos_da_proxima_semana', { p_sala: g.id }))).rejects.toThrow('nao_participa');
});

test('apagar_conta apaga só quem chamou e passa o grupo adiante', async () => {
  const b = await novoBanco();
  const ana = await usuaria(b, 'Ana');
  const bia = await usuaria(b, 'Bia');
  const [g] = await como(b, ana, () => rpc(b, 'criar_grupo', { p_nome: 'G', p_dias_meta: 4, p_habitos: JSON.stringify([{ chave: 'agua' }]), p_entrada: 'aberta' }));
  await como(b, bia, () => rpc(b, 'entrar_por_codigo', { p_codigo: g.codigo }));
  await como(b, ana, () => rpc(b, 'registrar', { p_chave: 'agua' }));
  await como(b, ana, () => rpc(b, 'apagar_conta'));
  expect(await sql(b, 'select id from auth.users where id = $1', [ana])).toEqual([]);
  expect(await sql(b, 'select 1 from public.registros where usuaria_id = $1', [ana])).toEqual([]);
  expect(await sql(b, 'select criadora from public.salas where id = $1', [g.id])).toEqual([{ criadora: bia }]);
  await expect(como(b, null, () => rpc(b, 'apagar_conta'))).rejects.toThrow();
});
