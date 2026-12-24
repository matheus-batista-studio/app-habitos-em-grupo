import { createClient, isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { baseDoApp, diaSP, ehFotoDe, foiRecusado, nomeArquivo, type Dia } from './regras';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_CHAVE_PUBLICA: chave } = import.meta.env;
export const contaPorEmail = import.meta.env.VITE_CONTA_POR_EMAIL === 'sim';

export const sb = createClient(url, chave, {
  // implícito: o link do e-mail funciona mesmo se abrir em outro navegador do celular
  auth: { flowType: 'implicit', storageKey: 'girlies.sessao', detectSessionInUrl: contaPorEmail },
});

export type Modo = 'toque' | 'foto';
export type Perfil = { id: string; apelido: string; declarou: boolean; admin: boolean };
export type Item = { chave?: string; nome: string; modo: Modo };
export type Habito = { chave: string; nome: string; modo: Modo; conta_em_grupo: boolean; feito: boolean; com_foto: boolean; habito_id: string | null };
export type Grupo = { sala_id: string; nome: string; estado: 'ativa' | 'pendente'; participantes: number | null; meta: number | null; pontos: number | null };
export type Resumo = {
  nome: string; codigo: string; entrada: 'aberta' | 'aprovacao'; dias_meta: number; participantes: number; meta: number; pontos: number; faltam: number;
  por_habito: { chave: string; nome: string; modo: Modo; pontos: number }[] | null; minha_posicao: number; sou_criadora: boolean;
};
export type Linha = { usuaria_id: string; apelido: string; pontos: number; posicao: number };
export type Post = { registro_id: string; usuaria_id: string; apelido: string; chave: string; habito: string; criado_em: string; foto_path: string | null; forcas: number; eu_dei: boolean };
export type Convite = { nome: string; entrada: 'aberta' | 'aprovacao'; participantes: number; iniciais: string[] | null; habitos: { nome: string; modo: Modo }[] };
export type Sugestao = { chave: string; nome: string; modo_padrao: Modo };

async function ok<T>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}
const rpc = <T>(nome: string, args: Record<string, unknown> = {}) => ok<T>(sb.rpc(nome, args));

/** Ainda há uma sessão guardada no aparelho, mesmo que não dê para renovar agora? */
const guardada = () => { try { return !!localStorage.getItem('girlies.sessao'); } catch { return false; } };
/**
 * Sessão do aparelho; nula só quando não existe nenhuma.
 * Se existe e não deu para renovar (rede, servidor fora), lança: tratar como "sem sessão" trocaria a conta dela por uma vazia.
 */
export async function sessaoAtual(): Promise<Session | null> {
  const { data, error } = await sb.auth.getSession();
  if (data.session) return data.session;
  if (guardada() || (error && isAuthRetryableFetchError(error))) throw new Error('sem_resposta');
  return null;
}
let abrindo: Promise<Session> | undefined;
/** Usa a sessão que existe ou abre uma anônima. Chamadas ao mesmo tempo dividem a mesma. */
export function garantirSessao(): Promise<Session> {
  abrindo ??= (async () => (await sessaoAtual()) ?? (await ok<{ session: Session }>(sb.auth.signInAnonymously())).session)().finally(() => { abrindo = undefined; });
  return abrindo;
}
/** O perfil sumiu: a conta foi apagada em outro aparelho, ou ela só ainda não escolheu o apelido? */
export async function contaExiste(): Promise<boolean> {
  const { error } = await sb.auth.getUser();
  if (!error) return true;
  if (error.status && error.status >= 400 && error.status < 500) return false;
  throw new Error(error.message);
}
export const sairDoAparelho = () => sb.auth.signOut({ scope: 'local' });

export const meuPerfil = () => rpc<Perfil | null>('meu_perfil');
export const criarPerfil = (p_apelido: string) => rpc<unknown>('criar_perfil', { p_apelido });
export const confirmarConta = () => rpc<unknown>('confirmar_conta');
export const meusHabitos = () => rpc<Habito[]>('meus_habitos');
export const adicionarHabito = (i: Item) => rpc<unknown>('adicionar_habito_pessoal', { p_item: i.chave ? { chave: i.chave, modo: i.modo } : { nome: i.nome, modo: i.modo } });
export const removerHabito = (p_habito: string) => rpc<void>('remover_habito_pessoal', { p_habito });
const paraEnvio = (l: Item[]) => l.map((i) => (i.chave ? { chave: i.chave, modo: i.modo } : { nome: i.nome, modo: i.modo }));
export const criarGrupo = (p_nome: string, p_dias_meta: number, l: Item[]) => rpc<{ id: string; codigo: string }>('criar_grupo', { p_nome, p_dias_meta, p_habitos: paraEnvio(l), p_entrada: 'aprovacao' });
export const definirHabitos = (p_sala: string, l: Item[]) => rpc<void>('definir_habitos_do_grupo', { p_sala, p_habitos: paraEnvio(l) });
export const habitosDaProxima = (p_sala: string) => rpc<Item[]>('habitos_da_proxima_semana', { p_sala });
export const verConvite = (p_codigo: string) => rpc<Convite>('ver_convite', { p_codigo });
export const entrar = (p_codigo: string) => rpc<{ sala_id: string; estado: 'ativa' | 'pendente' }>('entrar_por_codigo', { p_codigo });
export const pedidos = (p_sala: string) => rpc<{ participacao_id: string; apelido: string }[]>('pedidos_pendentes', { p_sala });
export const responderPedido = (p_participacao: string, p_aceitar: boolean) => rpc<void>('responder_pedido', { p_participacao, p_aceitar });
export const sairDoGrupo = (p_sala: string) => rpc<void>('sair_do_grupo', { p_sala });
export const remover = (p_sala: string, p_usuaria: string) => rpc<void>('remover_participante', { p_sala, p_usuaria });
export const definirEntrada = (p_sala: string, p_entrada: string) => rpc<void>('definir_entrada', { p_sala, p_entrada });
export const trocarCodigo = (p_sala: string) => rpc<string>('trocar_codigo', { p_sala });
export const meusGrupos = () => rpc<Grupo[]>('meus_grupos');
export const resumo = (p_sala: string) => rpc<Resumo>('resumo', { p_sala });
export const ranking = (p_sala: string, p_chave: string | null) => rpc<Linha[]>('ranking', { p_sala, p_chave });
export const feed = (p_sala: string) => rpc<Post[]>('feed', { p_sala });
export const constancia = (p_sala: string | null) => rpc<Dia[]>('constancia', { p_sala });
export const darForca = (p_registro: string, p_dar: boolean) => rpc<void>('dar_forca', { p_registro, p_dar });
export const sugestoes = () => ok<Sugestao[]>(sb.from('sugestoes').select('chave, nome, modo_padrao').order('ordem'));
export const painel = async () => {
  const [resumo, semanas, grupos] = await Promise.all([
    rpc<{ grupos: number; participantes: number; ativas_7d: number; pct_semana6: number | null; esfriando: number }>('painel_resumo'),
    rpc<{ semana: number; participantes: number; ativas: number }[]>('painel_semanas'),
    rpc<{ sala_id: string; nome: string; semana_de_vida: number; participantes: number; ativas_7d: number; meta: number; pontos: number; esfriando: boolean }[]>('painel_grupos'),
  ]);
  return { resumo, semanas, grupos };
};

const fotos = () => sb.storage.from('fotos');
async function limparFotos(chave: string, menos?: string) {
  const { user } = await garantirSessao();
  const pasta = `${user.id}/${diaSP()}`;
  const { data } = await fotos().list(pasta, { limit: 1000 });
  const sobras = (data ?? []).filter((f) => ehFotoDe(f.name, chave) && f.name !== menos).map((f) => `${pasta}/${f.name}`);
  if (sobras.length) await fotos().remove(sobras);
}
export const registrar = (p_chave: string) => rpc<unknown>('registrar', { p_chave });
export async function registrarComFoto(chave: string, imagem: Blob) {
  const { user } = await garantirSessao();
  const nome = nomeArquivo(chave, crypto.randomUUID().slice(0, 8));
  const caminho = `${user.id}/${diaSP()}/${nome}`;
  await ok(fotos().upload(caminho, imagem, { contentType: 'image/jpeg', cacheControl: '300' }));
  try {
    await rpc('registrar', { p_chave: chave, p_foto_path: caminho });
  } catch (e) {
    // resposta perdida: o registro pode ter sido gravado, então a foto fica
    if (foiRecusado((e as Error).message)) await fotos().remove([caminho]).catch(() => {});
    throw e;
  }
  await limparFotos(chave, nome).catch(() => {});
}
export async function desfazer(chave: string) {
  await rpc('desfazer', { p_chave: chave });
  await limparFotos(chave).catch(() => {});
}

const links = new Map<string, { url: string; ate: number }>();
/** Links temporários das fotos, de 5 minutos, reaproveitados por 4. */
export async function linksDasFotos(caminhos: string[]): Promise<Record<string, string>> {
  const agora = Date.now();
  const faltam = caminhos.filter((c) => (links.get(c)?.ate ?? 0) < agora);
  if (faltam.length) {
    const { data } = await fotos().createSignedUrls(faltam, 300);
    for (const d of data ?? []) if (d.signedUrl && d.path) links.set(d.path, { url: d.signedUrl, ate: agora + 240_000 });
  }
  return Object.fromEntries(caminhos.flatMap((c) => (links.has(c) ? [[c, links.get(c)!.url]] : [])));
}

export async function apagarConta() {
  const { user } = await garantirSessao();
  const dias = await ok<{ name: string }[]>(fotos().list(user.id, { limit: 1000 }));
  for (const d of dias) {
    const arqs = await ok<{ name: string }[]>(fotos().list(`${user.id}/${d.name}`, { limit: 1000 }));
    if (arqs.length) await ok(fotos().remove(arqs.map((a) => `${user.id}/${d.name}/${a.name}`)));
  }
  await rpc('apagar_conta');
  await sairDoAparelho();
}

const volta = () => baseDoApp(location.href);
export const guardarComEmail = (email: string) => ok(sb.auth.updateUser({ email }, { emailRedirectTo: volta() }));
export const entrarComEmail = (email: string) => ok(sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: volta() } }));
