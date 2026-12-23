import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const raiz = new URL('..', import.meta.url);
const parsers = { 1082: (v: string) => v }; // date como texto YYYY-MM-DD
let modelo: Promise<Blob> | undefined;

async function criarModelo() {
  const b = new PGlite();
  await b.exec(readFileSync(new URL('tests/stubs.sql', raiz), 'utf8'));
  const pasta = new URL('migrations/', raiz);
  for (const f of readdirSync(pasta).filter((f) => f.endsWith('.sql')).sort()) {
    try { await b.exec(readFileSync(new URL(f, pasta), 'utf8')); }
    catch (e) { throw new Error(`${f}: ${(e as Error).message}`); }
  }
  const d = await b.dumpDataDir('none');
  await b.close();
  return d;
}
export async function novoBanco() {
  modelo ??= criarModelo();
  return PGlite.create({ loadDataDir: await modelo, parsers });
}
export async function sql<T = any>(b: PGlite, texto: string, params: unknown[] = []): Promise<T[]> {
  return (await b.query<T>(texto, params as any[])).rows;
}
export const i = <T = any>(b: PGlite, funcao: string, args: unknown[]) =>
  sql<T>(b, `select * from interno.${funcao}(${args.map((_, k) => `$${k + 1}`).join(', ')})`, args);

export const ANTES = '2026-12-01T12:00:00-03';
export const QUARTA = '2026-12-23T12:00:00-03';

export async function usuaria(b: PGlite, apelido: string, anonima = false, agora = ANTES): Promise<string> {
  const [{ id }] = await sql(b, 'insert into auth.users (is_anonymous) values ($1) returning id', [anonima]);
  await i(b, 'criar_perfil', [id, apelido, agora]);
  return id;
}
export async function como<T>(b: PGlite, uid: string | null, fn: () => Promise<T>, anonima = false): Promise<T> {
  await sql(b, "select set_config('request.jwt.claims', $1, false)", [uid ? JSON.stringify({ sub: uid, is_anonymous: anonima }) : '']);
  await b.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
  try { return await fn(); }
  finally { await b.exec("reset role; select set_config('request.jwt.claims', '', false)"); }
}
export const rpc = <T = any>(b: PGlite, funcao: string, args: Record<string, unknown> = {}) =>
  sql<T>(b, `select * from public.${funcao}(${Object.keys(args).map((n, k) => `${n} => $${k + 1}`).join(', ')})`, Object.values(args));

export async function grupo(b: PGlite, dona: string, habitos: unknown[], { dias = 4, entrada = 'aberta', agora = QUARTA, nome = 'Turma das 6h' } = {}) {
  return (await i(b, 'criar_grupo', [dona, nome, dias, habitos, entrada, agora]))[0];
}
export const entrar = async (b: PGlite, quem: string, g: { codigo: string }, agora = QUARTA) =>
  (await i(b, 'entrar_por_codigo', [quem, g.codigo, agora]))[0].entrar_por_codigo;
export const registrar = async (b: PGlite, quem: string, chave: string, agora = QUARTA, foto: string | null = null) =>
  (await i(b, 'registrar', [quem, chave, foto, agora]))[0];
export const chaves = (l: { chave: string }[]) => l.map((x) => x.chave).sort();
