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

const HAB = (l: object[]) => JSON.stringify(l);
test('foto tirada antes de entrar no grupo não aparece para ele; o ponto conta', async () => {
  const b = await novoBanco();
  const ana = await usuaria(b, 'Ana'), bia = await usuaria(b, 'Bia');
  const t = (h: number) => `2026-12-02T${h}:00:00-03`;
  const [g] = await i(b, 'criar_grupo', [ana, 'G', 4, HAB([{ chave: 'treino' }]), 'aberta', '2026-12-01T10:00:00-03']);
  await i(b, 'adicionar_habito_pessoal', [bia, HAB({ chave: 'treino' } as any), t(10)]);
  const antes = `${bia}/2026-12-02/a.jpg`, depois = `${bia}/2026-12-02/b.jpg`;
  await enviarFoto(b, antes);
  await i(b, 'registrar', [bia, 'treino', antes, t(11)]);
  await i(b, 'entrar_por_codigo', [bia, g.codigo, t(12)]);
  expect((await i(b, 'feed', [ana, g.id, '2026-12-02'])).map((x) => x.foto_path)).toEqual([null]);
  expect((await como(b, ana, () => rpc(b, 'pode_ver_foto', { p_caminho: antes })))[0].pode_ver_foto).toBe(false);
  expect((await como(b, bia, () => rpc(b, 'pode_ver_foto', { p_caminho: antes })))[0].pode_ver_foto).toBe(true);
  // foto nova, tirada já no grupo, aparece
  await enviarFoto(b, depois);
  await i(b, 'registrar', [bia, 'treino', depois, t(13)]);
  expect((await i(b, 'feed', [ana, g.id, '2026-12-02'])).map((x) => x.foto_path)).toEqual([depois]);
  expect((await como(b, ana, () => rpc(b, 'pode_ver_foto', { p_caminho: depois })))[0].pode_ver_foto).toBe(true);
});

test('a troca marcada para segunda pode ser editada de novo com hábito escrito à mão', async () => {
  const b = await novoBanco();
  const ana = await usuaria(b, 'Ana');
  const [g] = await como(b, ana, () => rpc(b, 'criar_grupo', { p_nome: 'G', p_dias_meta: 4, p_habitos: HAB([{ chave: 'agua' }]), p_entrada: 'aberta' }));
  const definir = (l: object[]) => como(b, ana, () => rpc(b, 'definir_habitos_do_grupo', { p_sala: g.id, p_habitos: HAB(l) }));
  const proximos = () => como(b, ana, () => rpc(b, 'habitos_da_proxima_semana', { p_sala: g.id }));
  await definir([{ chave: 'agua', modo: 'toque' }, { nome: 'Estudar inglês', modo: 'foto' }]);
  const livre = (await proximos()).find((h) => h.nome === 'Estudar inglês');
  await definir([{ chave: 'agua', modo: 'toque' }, { chave: livre.chave, modo: 'foto' }, { chave: 'leitura', modo: 'toque' }]);
  expect((await proximos()).map((h) => [h.nome, h.modo])).toEqual([['Água', 'toque'], ['Leitura', 'toque'], ['Estudar inglês', 'foto']]);
  await expect(definir([{ chave: 'livre:00000000-0000-0000-0000-000000000000' }])).rejects.toThrow('habito_desconhecido');
});

test('dar força em registro desfeito tem erro próprio', async () => {
  const b = await novoBanco();
  const ana = await usuaria(b, 'Ana');
  await expect(como(b, ana, () => rpc(b, 'dar_forca', { p_registro: '00000000-0000-0000-0000-000000000000', p_dar: true }))).rejects.toThrow('registro_desfeito');
});
