import type { PGlite } from '@electric-sql/pglite';
import { i, novoBanco, sql, usuaria } from './apoio';

const AGORA = '2026-12-23T12:00:00-03';
let b: PGlite;
beforeEach(async () => { b = await novoBanco(); });

test('criar perfil de novo troca o apelido e mantém uma única sala pessoal', async () => {
  const u = await usuaria(b, '  Bia  ');
  expect(await sql(b, 'select apelido from public.perfis where id = $1', [u])).toEqual([{ apelido: 'Bia' }]);
  await i(b, 'criar_perfil', [u, 'Bia   Lima', AGORA]);
  expect(await sql(b, 'select apelido from public.perfis where id = $1', [u])).toEqual([{ apelido: 'Bia Lima' }]);
  const salas = await sql(b, "select s.id, p.estado from public.salas s join public.participacoes p on p.sala_id = s.id where s.criadora = $1 and s.tipo = 'pessoal'", [u]);
  expect(salas.length).toBe(1);
  expect(salas[0].estado).toBe('ativa');
  expect((await i(b, 'sala_pessoal', [u]))[0].sala_pessoal).toBe(salas[0].id);
});

test.each(['', '   ', '\t\n', 'x'.repeat(25), null])('apelido inválido: %j', async (a) => {
  const [u] = await sql(b, 'insert into auth.users default values returning id');
  await expect(i(b, 'criar_perfil', [u.id, a, AGORA])).rejects.toThrow('apelido_invalido');
});

test('sessão anônima não confirma conta', async () => {
  const u = await usuaria(b, 'Bia', true);
  await expect(i(b, 'confirmar_conta', [u, true, AGORA])).rejects.toThrow('conta_anonima');
});

test('conta permanente confirma declaração e termos', async () => {
  const u = await usuaria(b, 'Bia');
  const [p] = await i(b, 'confirmar_conta', [u, false, AGORA]);
  expect(p.declarou).toBe(true);
  expect(new Date(p.aceitou_termos_em)).toEqual(new Date('2026-12-23T15:00:00Z'));
});
