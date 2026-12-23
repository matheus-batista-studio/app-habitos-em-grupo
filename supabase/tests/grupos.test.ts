import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, test } from 'vitest';
import { chaves, entrar, grupo, i, novoBanco, sql, usuaria, QUARTA } from './apoio';
let b: PGlite, ana: string, bia: string, cami: string;
const TA = [{ chave: 'treino' }, { chave: 'agua' }];
beforeEach(async () => { b = await novoBanco(); ana = await usuaria(b, 'Ana'); bia = await usuaria(b, 'Bia'); cami = await usuaria(b, 'Cami'); });
const abertas = (g: any) => sql(b, 'select * from public.participacoes where sala_id = $1 and saiu_em is null', [g.id]);
const validos = async (g: any, d: string) => chaves(await i(b, 'habitos_validos', [g.id, d]));
const mudar = (g: any, l: unknown[], quem = ana, agora = QUARTA) => i(b, 'definir_habitos_do_grupo', [quem, g.id, l, agora]);

test('criar: criadora ativa, hábitos valem na semana, código de 6', async () => {
  const g = await grupo(b, ana, TA);
  expect(g.codigo).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  expect(await abertas(g)).toMatchObject([{ usuaria_id: ana, estado: 'ativa' }]);
  expect(await validos(g, '2026-12-21')).toEqual(['agua', 'treino']);
});
test.each([[[]], [[{ chave: 'treino' }, { nome: 'treino' }]], [[{ nome: 'Ler' }, { nome: 'ler' }]], [[1, 2, 3, 4, 5].map((k) => ({ nome: 'h' + k }))], [{}]])('lista de hábitos inválida %#', async (l) => {
  await expect(i(b, 'criar_grupo', [ana, 'G', 4, l, 'aberta', QUARTA])).rejects.toThrow('habitos_invalidos');
});
test.each([['', 4, 'aberta', 'nome_invalido'], ['x'.repeat(41), 4, 'aberta', 'nome_invalido'], ['G', 0, 'aberta', 'dias_invalidos'], ['G', 8, 'aberta', 'dias_invalidos'], ['G', 4, 'x', 'entrada_invalida']])('grupo inválido %#', async (n, d, e, erro) => {
  await expect(i(b, 'criar_grupo', [ana, n, d, TA, e, QUARTA])).rejects.toThrow(erro);
});
test('sem perfil não cria nem entra', async () => {
  const [{ id }] = await sql(b, 'insert into auth.users default values returning id');
  const g = await grupo(b, ana, TA);
  await expect(grupo(b, id, TA)).rejects.toThrow('sem_perfil');
  await expect(entrar(b, id, g)).rejects.toThrow('sem_perfil');
});
test('código digitado de qualquer jeito entra, e duas vezes não duplica', async () => {
  const g = await grupo(b, ana, TA);
  const sujo = g.codigo.slice(0, 3).toLowerCase() + ' -' + g.codigo.slice(3).toLowerCase();
  expect(await entrar(b, bia, { codigo: sujo })).toEqual({ sala_id: g.id, estado: 'ativa' });
  await entrar(b, bia, g);
  expect(await abertas(g)).toHaveLength(2);
  for (const c of ['XXXXXX', '', null]) await expect(entrar(b, bia, { codigo: c as string })).rejects.toThrow('codigo_invalido');
});
test('ver convite mostra o básico', async () => {
  const g = await grupo(b, ana, TA); await entrar(b, bia, g);
  const v = (await i(b, 'ver_convite', [g.codigo.toLowerCase()]))[0].ver_convite;
  expect(v).toMatchObject({ nome: 'Turma das 6h', participantes: 2, iniciais: ['A', 'B'], entrada: 'aberta' });
  expect(v.habitos).toHaveLength(2);
});
test('aprovação: pendente até a criadora aceitar; outra não aceita; recusar não derruba ativa', async () => {
  const g = await grupo(b, ana, TA, { entrada: 'aprovacao' });
  expect((await entrar(b, bia, g)).estado).toBe('pendente');
  const [p] = await i(b, 'pedidos_pendentes', [ana, g.id]);
  expect(p.apelido).toBe('Bia');
  await expect(i(b, 'pedidos_pendentes', [bia, g.id])).rejects.toThrow('nao_e_criadora');
  const resp = (quem: string, sim: boolean) => i(b, 'responder_pedido', [quem, p.participacao_id, sim, QUARTA]);
  await expect(resp(cami, true)).rejects.toThrow('nao_e_criadora');
  await resp(ana, true); await resp(ana, false);
  expect((await abertas(g)).map((x) => x.estado)).toEqual(['ativa', 'ativa']);
  await entrar(b, cami, g);
  await i(b, 'responder_pedido', [ana, (await i(b, 'pedidos_pendentes', [ana, g.id]))[0].participacao_id, false, QUARTA]);
  expect(await abertas(g)).toHaveLength(2);
});
test('31ª pessoa recebe grupo_cheio', async () => {
  const g = await grupo(b, ana, TA);
  for (let k = 0; k < 29; k++) await entrar(b, await usuaria(b, 'P' + k), g);
  await expect(entrar(b, bia, g)).rejects.toThrow('grupo_cheio');
});
test('criadora sai: a mais antiga assume; última sai: grupo some', async () => {
  const g = await grupo(b, ana, TA);
  await entrar(b, cami, g, '2026-12-23T13:00:00-03'); await entrar(b, bia, g, '2026-12-23T14:00:00-03');
  const sair = (q: string) => i(b, 'sair_do_grupo', [q, g.id, QUARTA]);
  await sair(ana);
  expect(await sql(b, 'select criadora from public.salas where id = $1', [g.id])).toEqual([{ criadora: cami }]);
  await expect(sair(ana)).rejects.toThrow('nao_participa');
  await sair(cami); await sair(bia);
  expect(await sql(b, 'select 1 from public.salas where id = $1', [g.id])).toEqual([]);
  await expect(i(b, 'sair_do_grupo', [ana, (await i(b, 'sala_pessoal', [ana]))[0].sala_pessoal, QUARTA])).rejects.toThrow('nao_e_grupo');
});
test('AJUSTE 1: apagar a conta da criadora passa o grupo adiante e apaga só o que é dela', async () => {
  const g = await grupo(b, ana, TA); await entrar(b, bia, g);
  const so_dela = await grupo(b, ana, TA, { nome: 'Sozinha' });
  await i(b, 'registrar', [bia, 'agua', null, QUARTA]);
  await sql(b, 'delete from auth.users where id = $1', [ana]);
  expect(await sql(b, 'select criadora from public.salas where id = $1', [g.id])).toEqual([{ criadora: bia }]);
  expect(await abertas(g)).toMatchObject([{ usuaria_id: bia }]);
  expect(await sql(b, 'select 1 from public.registros')).toHaveLength(1);
  expect(await sql(b, 'select 1 from public.salas where id = $1 or criadora = $2', [so_dela.id, ana])).toEqual([]);
});
test('só a criadora remove, troca código e entrada; não remove a si mesma', async () => {
  const g = await grupo(b, ana, TA); await entrar(b, bia, g);
  await expect(i(b, 'remover_participante', [bia, g.id, ana, QUARTA])).rejects.toThrow('nao_e_criadora');
  await expect(i(b, 'remover_participante', [ana, g.id, ana, QUARTA])).rejects.toThrow('nao_a_si_mesma');
  await expect(i(b, 'trocar_codigo', [bia, g.id])).rejects.toThrow('nao_e_criadora');
  await expect(i(b, 'definir_entrada', [bia, g.id, 'aprovacao'])).rejects.toThrow('nao_e_criadora');
  await i(b, 'remover_participante', [ana, g.id, bia, QUARTA]);
  expect(await abertas(g)).toHaveLength(1);
  const [{ trocar_codigo: novo }] = await i(b, 'trocar_codigo', [ana, g.id]);
  await expect(entrar(b, bia, g)).rejects.toThrow('codigo_invalido');
  await i(b, 'definir_entrada', [ana, g.id, 'aprovacao']);
  expect((await entrar(b, bia, { codigo: novo })).estado).toBe('pendente');
});
test('troca de hábitos só vale na segunda seguinte', async () => {
  const g = await grupo(b, ana, TA);
  await expect(mudar(g, TA, bia)).rejects.toThrow('nao_e_criadora');
  await mudar(g, [{ chave: 'treino' }, { chave: 'leitura' }]);
  expect(await validos(g, '2026-12-27')).toEqual(['agua', 'treino']);
  expect(await validos(g, '2026-12-28')).toEqual(['leitura', 'treino']);
});
test('AJUSTE 2 no grupo: mudar de ideia várias vezes na semana, inclusive com 4 hábitos', async () => {
  const quatro = [...TA, { nome: 'Inglês' }, { chave: 'skincare' }];
  const g = await grupo(b, ana, quatro);
  const antes = await i(b, 'habitos_validos', [g.id, '2026-12-28']);
  await mudar(g, [{ chave: 'treino', modo: 'toque' }, { chave: 'leitura' }, { chave: 'estudar' }, { nome: 'Piano' }]);
  await mudar(g, [{ chave: 'treino', modo: 'toque' }, { nome: 'Piano' }]);
  await mudar(g, quatro);
  const depois = await i(b, 'habitos_validos', [g.id, '2026-12-28']);
  expect(chaves(depois)).toEqual(chaves(antes));
  expect(await sql(b, 'select 1 from public.habitos where sala_id = $1', [g.id])).toHaveLength(4);
  await mudar(g, [{ chave: 'treino', modo: 'toque' }]);
  expect((await i(b, 'habitos_validos', [g.id, '2026-12-28']))).toMatchObject([{ chave: 'treino', modo: 'toque' }]);
  expect((await i(b, 'habitos_validos', [g.id, '2026-12-27'])).find((h) => h.chave === 'treino').modo).toBe('foto');
});
test('habitos_dela junta pessoal e grupos e pede o modo mais exigente', async () => {
  await i(b, 'adicionar_habito_pessoal', [ana, { chave: 'treino', modo: 'toque' }, QUARTA]);
  await grupo(b, ana, [{ chave: 'treino' }]);
  expect(await i(b, 'habitos_dela', [ana, '2026-12-23'])).toMatchObject([{ chave: 'treino', modo: 'foto', conta_em_grupo: true }]);
});
