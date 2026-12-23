import { i, novoBanco } from './apoio';

const dia = async (b: any, t: string) => (await i(b, 'dia', [t]))[0].dia;
const segunda = async (b: any, d: string) => (await i(b, 'segunda', [d]))[0].segunda;

test('dia de Brasília com servidor em UTC', async () => {
  const b = await novoBanco();
  expect(await dia(b, '2026-12-23T02:30:00Z')).toBe('2026-12-22');
  expect(await dia(b, '2026-12-23T03:00:00Z')).toBe('2026-12-23');
});

test('segunda da semana', async () => {
  const b = await novoBanco();
  expect(await segunda(b, '2026-12-21')).toBe('2026-12-21');
  expect(await segunda(b, '2026-12-27')).toBe('2026-12-21');
  expect(await segunda(b, '2026-12-28')).toBe('2026-12-28');
});
