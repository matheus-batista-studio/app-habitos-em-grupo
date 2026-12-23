import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, test } from 'vitest';
import { entrar, grupo, i, novoBanco, registrar, usuaria, QUARTA } from './apoio';
let b: PGlite, ana: string, bia: string, cami: string;
const HOJE = '2026-12-23', SEG = '2026-12-21';
const DOIS = [{ chave: 'agua' }, { chave: 'leitura' }];
beforeEach(async () => { b = await novoBanco(); ana = await usuaria(b, 'Ana'); bia = await usuaria(b, 'Bia'); cami = await usuaria(b, 'Cami'); });
const meta = async (g: any, s: string) => (await i(b, 'meta', [g.id, s]))[0].meta;
const resumo = async (u: string, g: any, d = HOJE) => (await i(b, 'resumo', [u, g.id, d]))[0].resumo;

test('meta do exemplo: 6 pessoas, 4 dias, 2 hábitos = 48', async () => {
  const g = await grupo(b, ana, DOIS);
  for (const u of [bia, cami, await usuaria(b, 'D'), await usuaria(b, 'E'), await usuaria(b, 'F')]) await entrar(b, u, g);
  expect(await meta(g, '2026-12-28')).toBe(48);
});
test('quem entra na sexta soma só 3 dias', async () => {
  const g = await grupo(b, ana, DOIS, { agora: '2026-12-14T12:00:00-03' });
  await entrar(b, bia, g, '2026-12-25T12:00:00-03');
  expect(await meta(g, SEG)).toBe(14);
  expect((await i(b, 'meta', [(await i(b, 'sala_pessoal', [ana]))[0].sala_pessoal, SEG]))[0].meta).toBeNull();
});
test('ranking: empate divide a posição, quem tem zero aparece, filtro por hábito', async () => {
  const lu = await usuaria(b, 'Lu'); const g = await grupo(b, ana, DOIS, { agora: '2026-12-21T08:00:00-03' });
  for (const u of [bia, cami, lu]) await entrar(b, u, g, '2026-12-21T09:00:00-03');
  for (const u of [bia, ana]) { await registrar(b, u, 'agua'); await registrar(b, u, 'leitura'); await registrar(b, u, 'agua', '2026-12-22T12:00:00-03'); }
  await registrar(b, cami, 'leitura');
  const r = async (c: string | null) => (await i(b, 'ranking', [g.id, SEG, c])).map((l) => [l.apelido, l.pontos, l.posicao]);
  expect(await r(null)).toEqual([['Ana', 3, 1], ['Bia', 3, 1], ['Cami', 1, 3], ['Lu', 0, 4]]);
  expect(await r('leitura')).toEqual([['Ana', 1, 1], ['Bia', 1, 1], ['Cami', 1, 1], ['Lu', 0, 4]]);
  expect((await i(b, 'ranking', [g.id, '2026-12-28', null])).every((l) => l.pontos === 0)).toBe(true);
});
test('resumo: semana vazia e grupo de uma pessoa sem erro; faltam nunca negativo; mostra a troca agendada', async () => {
  const g = await grupo(b, ana, DOIS, { dias: 1 });
  const r = await resumo(ana, g);
  expect(r).toMatchObject({ participantes: 1, pontos: 0, minha_posicao: 1, meta: 2, faltam: 2, sou_criadora: true });
  for (const t of [QUARTA, '2026-12-24T12:00:00-03']) for (const c of ['agua', 'leitura']) await registrar(b, ana, c, t);
  await i(b, 'definir_habitos_do_grupo', [ana, g.id, [{ chave: 'treino' }], QUARTA]);
  const r2 = await resumo(ana, g, '2026-12-24');
  expect(r2).toMatchObject({ pontos: 4, faltam: 0 });
  expect(r2.por_habito.map((h: any) => [h.chave, h.pontos])).toEqual([['leitura', 2], ['agua', 2]]);
  expect(r2.proximos_habitos.map((h: any) => h.chave)).toEqual(['treino']);
});
test('feed e forças', async () => {
  const g = await grupo(b, ana, DOIS); await entrar(b, bia, g);
  const r = await registrar(b, bia, 'agua', '2026-12-23T13:00:00-03'); await registrar(b, ana, 'leitura');
  const forca = (u: string, sim: boolean) => i(b, 'dar_forca', [u, r.id, sim, QUARTA]);
  await forca(ana, true); await forca(ana, true);
  const f = await i(b, 'feed', [ana, g.id, HOJE]);
  expect(f.map((x) => x.apelido)).toEqual(['Bia', 'Ana']);
  expect(f[0]).toMatchObject({ habito: 'Água', forcas: 1, eu_dei: true });
  await expect(forca(bia, true)).rejects.toThrow('registro_proprio');
  await expect(forca(cami, true)).rejects.toThrow('nao_participa');
  await forca(ana, false);
  expect((await i(b, 'feed', [ana, g.id, HOJE]))[0]).toMatchObject({ forcas: 0, eu_dei: false });
});
test('constância tem uma linha por dia desde a segunda de 5 semanas atrás', async () => {
  const g = await grupo(b, ana, DOIS); await entrar(b, bia, g);
  await registrar(b, ana, 'agua'); await registrar(b, ana, 'leitura'); await registrar(b, bia, 'agua');
  const c = await i(b, 'constancia', [ana, null, HOJE]);
  expect(c).toHaveLength(38); expect(c[0]).toEqual({ dia: '2026-11-16', pontos: 0 }); expect(c[37]).toEqual({ dia: HOJE, pontos: 2 });
  expect((await i(b, 'constancia', [bia, g.id, HOJE]))[37].pontos).toBe(1);
  await expect(i(b, 'constancia', [cami, g.id, HOJE])).rejects.toThrow('nao_participa');
});
test('meus_habitos marca feito, com_foto e conta_em_grupo; meus_grupos inclui pendentes', async () => {
  const g = await grupo(b, ana, [{ chave: 'treino' }]); const g2 = await grupo(b, bia, DOIS, { entrada: 'aprovacao', nome: 'Outro' });
  await i(b, 'adicionar_habito_pessoal', [ana, { chave: 'agua' }, QUARTA]); await entrar(b, ana, g2);
  await registrar(b, ana, 'treino', QUARTA, `${ana}/2026-12-23/t.jpg`);
  const m = Object.fromEntries((await i(b, 'meus_habitos', [ana, HOJE])).map((h) => [h.chave, h]));
  expect(m.treino).toMatchObject({ feito: true, com_foto: true, conta_em_grupo: true, habito_id: null });
  expect(m.agua).toMatchObject({ feito: false, com_foto: false, conta_em_grupo: false });
  const gs = await i(b, 'meus_grupos', [ana, HOJE]);
  expect(gs.find((x) => x.sala_id === g.id)).toMatchObject({ estado: 'ativa', participantes: 1, meta: 4, pontos: 1 });
  expect(gs.find((x) => x.sala_id === g2.id)).toMatchObject({ estado: 'pendente', meta: null, pontos: null });
});
test('quem não participa não lê resumo nem feed', async () => {
  const g = await grupo(b, ana, DOIS);
  await expect(resumo(bia, g)).rejects.toThrow('nao_participa');
  await expect(i(b, 'feed', [bia, g.id, HOJE])).rejects.toThrow('nao_participa');
});
