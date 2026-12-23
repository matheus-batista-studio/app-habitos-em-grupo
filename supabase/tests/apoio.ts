import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIGRACOES = join(import.meta.dirname, '..', 'migrations');
let base: Promise<PGlite> | undefined;
const abertos: PGlite[] = [];

afterEach(async () => { for (const b of abertos.splice(0)) await b.close(); });

async function montar(): Promise<PGlite> {
  // datas (tipo 1082) voltam como texto YYYY-MM-DD, sem fuso do JavaScript no meio
  const b = new PGlite({ parsers: { 1082: (v: string) => v } });
  await b.exec(readFileSync(join(import.meta.dirname, 'stubs.sql'), 'utf8'));
  for (const f of readdirSync(MIGRACOES).filter((n) => n.endsWith('.sql')).sort()) {
    await b.exec(readFileSync(join(MIGRACOES, f), 'utf8'));
  }
  return b;
}

/** Banco novo, em memória, com todas as migrações aplicadas. */
export async function novoBanco(): Promise<PGlite> {
  base ??= montar();
  const b = (await (await base).clone()) as PGlite;
  b.parsers[1082] = (v: string) => v;
  abertos.push(b);
  return b;
}

export async function sql<T = any>(b: PGlite, texto: string, params: unknown[] = []): Promise<T[]> {
  return (await b.query<T>(texto, params)).rows;
}

/** Chama uma função do esquema interno, com argumentos na ordem. */
export function i<T = any>(b: PGlite, funcao: string, args: unknown[]): Promise<T[]> {
  return sql<T>(b, `select * from interno.${funcao}(${args.map((_, k) => `$${k + 1}`).join(', ')})`, args);
}

/** Roda fn com a sessão de uma usuária; uid nulo é visitante sem sessão. */
export async function como<T>(b: PGlite, uid: string | null, fn: () => Promise<T>, anonima = false): Promise<T> {
  const claims = uid ? JSON.stringify({ sub: uid, is_anonymous: anonima }) : '';
  await b.query("select set_config('request.jwt.claims', $1, false)", [claims]);
  await b.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
  try {
    return await fn();
  } finally {
    await b.exec("reset role; select set_config('request.jwt.claims', '', false)");
  }
}

/** Chama uma função pública por nome de parâmetro, como o app faz. */
export function rpc<T = any>(b: PGlite, funcao: string, args: Record<string, unknown> = {}): Promise<T[]> {
  const nomes = Object.keys(args);
  return sql<T>(b, `select * from public.${funcao}(${nomes.map((n, k) => `${n} => $${k + 1}`).join(', ')})`, Object.values(args));
}

/** Cria a usuária e o perfil dela; devolve o id. */
export async function usuaria(b: PGlite, apelido: string, anonima = false): Promise<string> {
  const [u] = await sql(b, 'insert into auth.users (is_anonymous) values ($1) returning id', [anonima]);
  await i(b, 'criar_perfil', [u.id, apelido, '2026-11-01T12:00:00-03']);
  return u.id;
}

/** Simula o envio de uma foto para o armazenamento. */
export const enviarFoto = (b: PGlite, caminho: string) => sql(b, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [caminho]);
