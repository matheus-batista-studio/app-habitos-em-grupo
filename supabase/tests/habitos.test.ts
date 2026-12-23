import type { PGlite } from '@electric-sql/pglite';
import { i, novoBanco, sql, usuaria } from './apoio';

const QUARTA = '2026-12-23T12:00:00-03';
let b: PGlite;
let u: string;
let pessoal: string;
beforeEach(async () => {
  b = await novoBanco();
  u = await usuaria(b, 'Bia');
  pessoal = (await i(b, 'sala_pessoal', [u]))[0].sala_pessoal;
});

test.each([
  [{ nome: 'agua' }, 'agua', 'Água', 'toque'],
  [{ nome: ' Treino ' }, 'treino', 'Treino', 'foto'],
  [{ nome: 'ÁGUA' }, 'agua', 'Água', 'toque'],
  [{ nome: 'Dormir  cedo' }, 'dormir-cedo', 'Dormir cedo', 'toque'],
  [{ chave: 'leitura', modo: 'foto' }, 'leitura', 'Leitura', 'foto'],
  [{ nome: ' Estudar  inglês ' }, null, 'Estudar inglês', 'toque'],
])('resolve %j', async (item, chave, nome, modo) => {
  expect(await i(b, 'resolver_habito', [item])).toEqual([{ chave, nome, modo }]);
});

test.each([
  [{ nome: '' }, 'nome_invalido'],
  [{ nome: '   ' }, 'nome_invalido'],
  [{ nome: 'x'.repeat(25) }, 'nome_invalido'],
  [{}, 'nome_invalido'],
  [{ chave: 'nao-existe' }, 'habito_desconhecido'],
  [{ nome: 'Yoga', modo: 'video' }, 'modo_invalido'],
])('recusa %j', async (item, erro) => {
  await expect(i(b, 'adicionar_habito_pessoal', [u, item, QUARTA])).rejects.toThrow(erro);
});

test('hábito livre ganha chave própria e vale hoje', async () => {
  const [h] = await i(b, 'adicionar_habito_pessoal', [u, { nome: 'Estudar inglês' }, QUARTA]);
  expect(h.chave).toBe('livre:' + h.id);
  expect(h.modo).toBe('toque');
  expect((await i(b, 'habitos_validos', [pessoal, '2026-12-23'])).length).toBe(1);
  expect((await i(b, 'habitos_validos', [pessoal, '2026-12-22'])).length).toBe(0);
});

test('removido deixa de valer hoje, mas valeu ontem', async () => {
  const [h] = await i(b, 'adicionar_habito_pessoal', [u, { chave: 'agua' }, '2026-12-20T12:00:00-03']);
  await i(b, 'remover_habito_pessoal', [u, h.id, QUARTA]);
  expect((await i(b, 'habitos_validos', [pessoal, '2026-12-23'])).length).toBe(0);
  expect((await i(b, 'habitos_validos', [pessoal, '2026-12-22'])).length).toBe(1);
});

test('adicionar, remover e adicionar de novo no mesmo dia funciona', async () => {
  const [h] = await i(b, 'adicionar_habito_pessoal', [u, { chave: 'agua' }, QUARTA]);
  await i(b, 'remover_habito_pessoal', [u, h.id, QUARTA]);
  await i(b, 'adicionar_habito_pessoal', [u, { chave: 'agua' }, QUARTA]);
  expect((await i(b, 'habitos_validos', [pessoal, '2026-12-23'])).length).toBe(1);
});

test('mesmo hábito duas vezes não duplica, sugestão ou livre', async () => {
  const [h1] = await i(b, 'adicionar_habito_pessoal', [u, { chave: 'agua' }, QUARTA]);
  const [h2] = await i(b, 'adicionar_habito_pessoal', [u, { nome: 'Água' }, QUARTA]);
  expect(h2.id).toBe(h1.id);
  const [l1] = await i(b, 'adicionar_habito_pessoal', [u, { nome: 'Yoga' }, QUARTA]);
  const [l2] = await i(b, 'adicionar_habito_pessoal', [u, { nome: 'yoga' }, QUARTA]);
  expect(l2.id).toBe(l1.id);
});

test('hábito de outra pessoa não é removido', async () => {
  const [h] = await i(b, 'adicionar_habito_pessoal', [u, { chave: 'agua' }, QUARTA]);
  const outra = await usuaria(b, 'Cami');
  await expect(i(b, 'remover_habito_pessoal', [outra, h.id, QUARTA])).rejects.toThrow('nao_e_seu');
});

test('lembrete é definido, trocado e apagado', async () => {
  const horas = async () => (await sql(b, 'select hora from public.lembretes where usuaria_id = $1', [u])).map((x) => x.hora);
  await i(b, 'definir_lembrete', [u, 'agua', 8]);
  await i(b, 'definir_lembrete', [u, 'agua', 21]);
  expect(await horas()).toEqual([21]);
  await i(b, 'definir_lembrete', [u, 'agua', null]);
  expect(await horas()).toEqual([]);
});
