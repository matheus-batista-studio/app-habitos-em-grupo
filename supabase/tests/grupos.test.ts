import type { PGlite } from '@electric-sql/pglite';
import { i, novoBanco, sql, usuaria } from './apoio';

const QUARTA = '2026-12-23T12:00:00-03';
const TREINO_E_AGUA = [{ chave: 'treino' }, { chave: 'agua' }];
let b: PGlite;
let ana: string;
let bia: string;
beforeEach(async () => { b = await novoBanco(); ana = await usuaria(b, 'Ana'); bia = await usuaria(b, 'Bia'); });

const criar = async (entrada = 'aberta', habitos: unknown = TREINO_E_AGUA) =>
  (await i(b, 'criar_grupo', [ana, 'Turma das 6h', 4, JSON.stringify(habitos), entrada, QUARTA]))[0];
const entrar = async (u: string, codigo: string, quando = QUARTA) =>
  (await i(b, 'entrar_por_codigo', [u, codigo, quando]))[0].entrar_por_codigo;
const definir = (u: string, sala: string, habitos: unknown, quando = QUARTA) =>
  i(b, 'definir_habitos_do_grupo', [u, sala, JSON.stringify(habitos), quando]);
const chaves = async (sala: string, dia: string) => (await i(b, 'habitos_validos', [sala, dia])).map((h) => h.chave).sort();
const abertas = (sala: string) => sql(b, 'select id, usuaria_id, estado from public.participacoes where sala_id = $1 and saiu_em is null order by entrou_em', [sala]);

test('criar grupo: criadora ativa, hábitos valem na semana, código de 6', async () => {
  const g = await criar();
  expect(g.codigo).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  expect(await chaves(g.id, '2026-12-21')).toEqual(['agua', 'treino']);
  expect(await abertas(g.id)).toMatchObject([{ usuaria_id: ana, estado: 'ativa' }]);
});

test.each([['', 'nome_invalido'], ['   ', 'nome_invalido'], ['x'.repeat(41), 'nome_invalido']])('nome de grupo inválido: "%s"', async (nome, erro) => {
  await expect(i(b, 'criar_grupo', [ana, nome, 4, JSON.stringify(TREINO_E_AGUA), 'aberta', QUARTA])).rejects.toThrow(erro);
});

test.each([[0, 'aberta', 'dias_invalidos'], [8, 'aberta', 'dias_invalidos'], [4, 'livre', 'entrada_invalida'], [4, null, 'entrada_invalida']])('dias %s e entrada %s', async (dias, entrada, erro) => {
  await expect(i(b, 'criar_grupo', [ana, 'Turma', dias, JSON.stringify(TREINO_E_AGUA), entrada, QUARTA])).rejects.toThrow(erro);
});

test.each([
  ['vazia', []],
  ['repetida', [{ chave: 'treino' }, { nome: ' Treino' }]],
  ['livre repetido', [{ nome: 'Yoga' }, { nome: 'yoga' }]],
  ['cinco', [0, 1, 2, 3, 4].map((k) => ({ nome: 'h' + k }))],
  ['não é lista', { chave: 'treino' }],
])('lista de hábitos inválida: %s', async (_, lista) => {
  await expect(criar('aberta', lista)).rejects.toThrow('habitos_invalidos');
});

test('código digitado de qualquer jeito entra', async () => {
  const g = await criar();
  const sujo = ' ' + g.codigo.slice(0, 3).toLowerCase() + ' -' + g.codigo.slice(3).toLowerCase();
  expect(await entrar(bia, sujo)).toEqual({ sala_id: g.id, estado: 'ativa' });
});

test('código que não existe', async () => {
  await expect(entrar(bia, 'ZZZZZZ')).rejects.toThrow('codigo_invalido');
  await expect(i(b, 'ver_convite', [''])).rejects.toThrow('codigo_invalido');
});

test('ver convite mostra o grupo sem expor apelidos', async () => {
  const g = await criar();
  await entrar(bia, g.codigo, '2026-12-23T13:00:00-03');
  expect((await i(b, 'ver_convite', [g.codigo]))[0].ver_convite).toEqual({
    nome: 'Turma das 6h', participantes: 2, iniciais: ['A', 'B'], entrada: 'aberta',
    habitos: [{ nome: 'Água', modo: 'toque' }, { nome: 'Treino', modo: 'foto' }],
  });
});

test('entrar duas vezes não duplica', async () => {
  const g = await criar();
  await entrar(bia, g.codigo);
  expect((await entrar(bia, g.codigo)).estado).toBe('ativa');
  expect((await abertas(g.id)).length).toBe(2);
});

test('grupo com aprovação: pendente até a criadora aceitar; outra pessoa não aceita', async () => {
  const g = await criar('aprovacao');
  const cami = await usuaria(b, 'Cami');
  expect((await entrar(bia, g.codigo)).estado).toBe('pendente');
  await entrar(cami, g.codigo);
  const id = async (u: string) => (await abertas(g.id)).find((p) => p.usuaria_id === u)?.id;
  expect((await i(b, 'participa', [bia, g.id]))[0].participa).toBe(false);
  await expect(i(b, 'responder_pedido', [bia, await id(bia), true, QUARTA])).rejects.toThrow('nao_e_criadora');
  await i(b, 'responder_pedido', [ana, await id(bia), true, QUARTA]);
  await i(b, 'responder_pedido', [ana, await id(cami), false, QUARTA]);
  expect((await i(b, 'participa', [bia, g.id]))[0].participa).toBe(true);
  expect(await id(cami)).toBeUndefined();
});

test('recusar não expulsa quem já está ativa', async () => {
  const g = await criar();
  await entrar(bia, g.codigo);
  const p = (await abertas(g.id)).find((x) => x.usuaria_id === bia);
  await i(b, 'responder_pedido', [ana, p!.id, false, QUARTA]);
  expect((await abertas(g.id)).length).toBe(2);
});

test('31ª pessoa recebe grupo_cheio', async () => {
  const g = await criar();
  for (let k = 0; k < 29; k++) await entrar(await usuaria(b, 'P' + k), g.codigo);
  await expect(entrar(bia, g.codigo)).rejects.toThrow('grupo_cheio');
});

test('criadora sai: a mais antiga assume; última sai: grupo some', async () => {
  const g = await criar();
  const cami = await usuaria(b, 'Cami');
  await entrar(cami, g.codigo, '2026-12-23T13:00:00-03');
  await entrar(bia, g.codigo, '2026-12-23T14:00:00-03');
  await i(b, 'sair_do_grupo', [ana, g.id, '2026-12-24T12:00:00-03']);
  expect((await sql(b, 'select criadora from public.salas where id = $1', [g.id]))[0].criadora).toBe(cami);
  await i(b, 'sair_do_grupo', [bia, g.id, '2026-12-24T12:00:00-03']);
  await i(b, 'sair_do_grupo', [cami, g.id, '2026-12-24T12:00:00-03']);
  expect(await sql(b, 'select 1 from public.salas where id = $1', [g.id])).toEqual([]);
});

test('não se sai da sala pessoal nem de grupo alheio', async () => {
  const g = await criar();
  const [{ sala_pessoal }] = await i(b, 'sala_pessoal', [ana]);
  await expect(i(b, 'sair_do_grupo', [ana, sala_pessoal, QUARTA])).rejects.toThrow('nao_e_grupo');
  await expect(i(b, 'sair_do_grupo', [bia, g.id, QUARTA])).rejects.toThrow('nao_participa');
});

test('só a criadora remove, muda a entrada e troca o código', async () => {
  const g = await criar();
  await entrar(bia, g.codigo);
  await expect(i(b, 'remover_participante', [bia, g.id, ana, QUARTA])).rejects.toThrow('nao_e_criadora');
  await expect(i(b, 'definir_entrada', [bia, g.id, 'aprovacao'])).rejects.toThrow('nao_e_criadora');
  await expect(i(b, 'trocar_codigo', [bia, g.id])).rejects.toThrow('nao_e_criadora');
  await i(b, 'remover_participante', [ana, g.id, ana, QUARTA]); // a si mesma: não faz nada
  await i(b, 'remover_participante', [ana, g.id, bia, QUARTA]);
  expect(await abertas(g.id)).toMatchObject([{ usuaria_id: ana }]);
  const [{ trocar_codigo: novo }] = await i(b, 'trocar_codigo', [ana, g.id]);
  await i(b, 'definir_entrada', [ana, g.id, 'aprovacao']);
  await expect(entrar(bia, g.codigo)).rejects.toThrow('codigo_invalido');
  expect((await entrar(bia, novo)).estado).toBe('pendente');
});

test('troca de hábitos só vale na segunda seguinte', async () => {
  const g = await criar();
  await definir(ana, g.id, [{ chave: 'treino' }, { chave: 'leitura' }]);
  expect(await chaves(g.id, '2026-12-27')).toEqual(['agua', 'treino']);
  expect(await chaves(g.id, '2026-12-28')).toEqual(['leitura', 'treino']);
  await expect(definir(bia, g.id, TREINO_E_AGUA)).rejects.toThrow('nao_e_criadora');
});

test('voltar atrás na mesma semana desfaz a troca', async () => {
  const g = await criar();
  await definir(ana, g.id, [{ chave: 'leitura' }, { nome: 'Yoga' }]);
  await definir(ana, g.id, TREINO_E_AGUA);
  expect(await chaves(g.id, '2026-12-28')).toEqual(['agua', 'treino']);
});

test('trocar os 4 hábitos de uma vez cabe no limite', async () => {
  const g = await criar('aberta', ['treino', 'agua', 'leitura', 'estudar'].map((chave) => ({ chave })));
  await definir(ana, g.id, ['skincare', 'meditacao', 'alongamento', 'dormir-cedo'].map((chave) => ({ chave })));
  expect((await chaves(g.id, '2026-12-28')).length).toBe(4);
  expect(await chaves(g.id, '2026-12-27')).toContain('treino');
});

test('hábito livre do grupo é mantido pela chave ou pelo nome', async () => {
  const g = await criar('aberta', [{ nome: 'Yoga' }]);
  const [yoga] = await chaves(g.id, '2026-12-23');
  await definir(ana, g.id, [{ chave: yoga }, { chave: 'agua' }]);
  await definir(ana, g.id, [{ nome: 'yoga' }, { chave: 'agua', modo: 'foto' }]);
  expect(await chaves(g.id, '2026-12-28')).toEqual(['agua', yoga]);
});

test('mudar o modo cria a versão nova na segunda', async () => {
  const g = await criar();
  await definir(ana, g.id, [{ chave: 'treino', modo: 'toque' }, { chave: 'agua' }]);
  const modo = async (d: string) => (await i(b, 'habitos_validos', [g.id, d])).find((h) => h.chave === 'treino').modo;
  expect([await modo('2026-12-27'), await modo('2026-12-28')]).toEqual(['foto', 'toque']);
});

test('habitos_dela junta pessoal e grupos e pede o modo mais exigente', async () => {
  await i(b, 'adicionar_habito_pessoal', [ana, { chave: 'treino', modo: 'toque' }, QUARTA]);
  await i(b, 'adicionar_habito_pessoal', [ana, { chave: 'leitura' }, QUARTA]);
  await criar('aberta', [{ chave: 'treino' }]);
  const r = await i(b, 'habitos_dela', [ana, '2026-12-23']);
  expect(r.sort((x, y) => x.chave.localeCompare(y.chave))).toEqual([
    { chave: 'leitura', nome: 'Leitura', modo: 'toque', conta_em_grupo: false },
    { chave: 'treino', nome: 'Treino', modo: 'foto', conta_em_grupo: true },
  ]);
});

test('hábito de grupo pendente ou de onde ela saiu não é dela', async () => {
  const g = await criar('aprovacao', [{ chave: 'treino' }]);
  await entrar(bia, g.codigo);
  expect(await i(b, 'habitos_dela', [bia, '2026-12-23'])).toEqual([]);
  await i(b, 'responder_pedido', [ana, (await abertas(g.id)).find((p) => p.usuaria_id === bia)!.id, true, QUARTA]);
  expect((await i(b, 'habitos_dela', [bia, '2026-12-23'])).length).toBe(1);
  await i(b, 'sair_do_grupo', [bia, g.id, '2026-12-24T12:00:00-03']);
  expect(await i(b, 'habitos_dela', [bia, '2026-12-24'])).toEqual([]);
});

test.each(['chave', 'nome'])('voltar atrás na retirada de um hábito livre, pela %s, mantém o mesmo hábito e o modo', async (por) => {
  const g = await criar('aberta', [{ nome: 'Yoga', modo: 'foto' }, { chave: 'agua' }]);
  const [yoga] = (await i(b, 'habitos_validos', [g.id, '2026-12-23'])).filter((h) => h.nome === 'Yoga');
  await definir(ana, g.id, [{ chave: 'agua' }]);
  await definir(ana, g.id, [{ chave: 'agua' }, por === 'chave' ? { chave: yoga.chave } : { nome: 'yoga' }]);
  const depois = (await i(b, 'habitos_validos', [g.id, '2026-12-28'])).filter((h) => h.nome === 'Yoga');
  expect(depois).toEqual([yoga]);
});

test('sugestão sem modo informado mantém o modo que o grupo já usa', async () => {
  const g = await criar('aberta', [{ chave: 'treino', modo: 'toque' }]);
  await definir(ana, g.id, [{ chave: 'treino' }, { chave: 'agua' }]);
  expect((await i(b, 'habitos_validos', [g.id, '2026-12-28'])).find((h) => h.chave === 'treino').modo).toBe('toque');
});

test('apagar a conta da criadora passa o grupo adiante; sozinha, o grupo some', async () => {
  const g = await criar();
  await entrar(bia, g.codigo, '2026-12-23T13:00:00-03');
  await sql(b, 'delete from auth.users where id = $1', [ana]);
  expect(await sql(b, 'select criadora from public.salas where id = $1', [g.id])).toEqual([{ criadora: bia }]);
  expect(await abertas(g.id)).toMatchObject([{ usuaria_id: bia }]);
  await sql(b, 'delete from auth.users where id = $1', [bia]);
  expect(await sql(b, "select 1 from public.salas where tipo = 'grupo'")).toEqual([]);
});
