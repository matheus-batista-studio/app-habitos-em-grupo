import { expect, test } from 'vitest';
import { conviteDaUrl, diaSP, diasDecorridos, lerCodigo, linkDoConvite, mensagemDeErro, mostrarCodigo, foiRecusado, nomeArquivo, periodo, semanas } from './regras';

test('período do dia no horário de Brasília', () => {
  expect(periodo('2026-12-23T09:10:00Z')).toBe('de manhã'); // 6h10
  expect(periodo('2026-12-23T15:00:00Z')).toBe('à tarde'); // 12h
  expect(periodo('2026-12-23T21:00:00Z')).toBe('à noite'); // 18h
  expect(periodo('2026-12-23T04:00:00Z')).toBe('de madrugada'); // 1h
});
test('dia vira à meia-noite de Brasília', () => {
  expect(diaSP(new Date('2026-12-24T02:59:00Z'))).toBe('2026-12-23');
  expect(diaSP(new Date('2026-12-24T03:00:00Z'))).toBe('2026-12-24');
});
test('dias decorridos na semana, segunda é 1 e domingo é 7', () => {
  expect(diasDecorridos('2026-12-21')).toBe(1);
  expect(diasDecorridos('2026-12-27')).toBe(7);
});
test('código: tira espaços, aceita minúsculas e link colado', () => {
  expect(lerCodigo(' t6h 482 ')).toBe('T6H482');
  expect(lerCodigo('https://x.io/app/?g=T6H482')).toBe('T6H482');
  expect(mostrarCodigo('T6H482')).toBe('T6H 482');
});
test('convite da URL e link do convite', () => {
  expect(conviteDaUrl('https://x.io/teste/?g=abc234#/')).toBe('ABC234');
  expect(conviteDaUrl('https://x.io/teste/')).toBeNull();
  expect(linkDoConvite('https://x.io/teste/index.html?g=a#/grupo', 'ABC234')).toBe('https://x.io/teste/?g=ABC234');
});
test('erros viram português; desconhecido não vaza texto técnico', () => {
  expect(mensagemDeErro('grupo_cheio')).toMatch(/cheio/);
  expect(mensagemDeErro('TypeError: Failed to fetch')).toMatch(/internet/i);
  expect(mensagemDeErro('TypeError: Load failed')).toMatch(/internet/i);
  expect(mensagemDeErro('duplicate key value violates')).not.toMatch(/duplicate/);
});
test('recusa do servidor é diferente de resposta perdida', () => {
  expect(foiRecusado('foto_invalida')).toBe(true);
  expect(foiRecusado('TypeError: Failed to fetch')).toBe(false);
});
test('semanas agrupa a constância, da mais nova para a mais antiga, com os dias que faltam', () => {
  const dias = Array.from({ length: 38 }, (_, k) => ({ dia: new Date(Date.UTC(2026, 10, 16 + k)).toISOString().slice(0, 10), pontos: k === 37 ? 2 : k === 0 ? 1 : 0 }));
  const s = semanas(dias);
  expect(s).toHaveLength(6);
  expect(s[0]).toMatchObject({ rotulo: 'Esta', ativos: 1, total: 2, dias: [0, 0, 2, null, null, null, null] });
  expect(s[5]).toMatchObject({ rotulo: '16 nov', ativos: 1, total: 1 });
});
test('nome de arquivo da foto não leva dois-pontos', () => {
  expect(nomeArquivo('livre:ab-1', 'z9')).toBe('livre_ab-1.z9.jpg');
});
