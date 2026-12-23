// Teste contra um projeto Supabase de verdade. Cria três sessões anônimas e um grupo de teste.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.GIRLIES_URL;
const chave = process.env.GIRLIES_CHAVE_PUBLICA;
if (!url || !chave) throw new Error('Defina GIRLIES_URL e GIRLIES_CHAVE_PUBLICA.');

const novo = () => createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = async (p: PromiseLike<{ data: any; error: any }>) => {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
};
const recusado = async (p: PromiseLike<{ data: any; error: any }>, oque: string) => {
  const { error } = await p;
  if (!error) throw new Error(`${oque} deveria ser recusado`);
};
async function sessao(apelido: string): Promise<{ c: SupabaseClient; id: string }> {
  const c = novo();
  const id = (await ok(c.auth.signInAnonymously())).user.id;
  await ok(c.rpc('criar_perfil', { p_apelido: apelido }));
  return { c, id };
}

let passou = 0;
const total = 7;
async function confere(nome: string, fn: () => Promise<void>) {
  try {
    await fn();
    passou++;
    console.log('ok     ', nome);
  } catch (e) {
    console.log('FALHOU ', nome, '-', (e as Error).message);
  }
}

const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const [ana, bia, cami] = [await sessao('Ana teste'), await sessao('Bia teste'), await sessao('Cami teste')];
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const caminho = `${ana.id}/${hoje}/treino.jpg`;
let sala = '';

await confere('sem sessão, a API recusa', async () => {
  await recusado(novo().rpc('meus_habitos'), 'meus_habitos sem sessão');
});
await confere('grupo, entrada por código, registro e pontos', async () => {
  const g = await ok(ana.c.rpc('criar_grupo', { p_nome: 'Teste automático', p_dias_meta: 4, p_habitos: [{ chave: 'agua' }, { chave: 'treino' }], p_entrada: 'aberta' }));
  sala = g.id;
  await ok(bia.c.rpc('entrar_por_codigo', { p_codigo: g.codigo }));
  await ok(bia.c.rpc('registrar', { p_chave: 'agua' }));
  const r = await ok(ana.c.rpc('resumo', { p_sala: sala }));
  if (r.pontos !== 1 || r.participantes !== 2) throw new Error(`resumo inesperado: ${JSON.stringify(r)}`);
});
await confere('foto enviada para a própria pasta e recusada em pasta alheia', async () => {
  await ok(ana.c.storage.from('fotos').upload(caminho, JPEG, { contentType: 'image/jpeg' }));
  await ok(ana.c.rpc('registrar', { p_chave: 'treino', p_foto_path: caminho }));
  await recusado(bia.c.storage.from('fotos').upload(`${ana.id}/${hoje}/outra.jpg`, JPEG, { contentType: 'image/jpeg' }), 'upload em pasta alheia');
});
await confere('colega de grupo abre a foto; quem é de fora não', async () => {
  await ok(bia.c.storage.from('fotos').download(caminho));
  await recusado(cami.c.storage.from('fotos').download(caminho), 'download de fora do grupo');
  await recusado(cami.c.storage.from('fotos').createSignedUrl(caminho, 60), 'link temporário de fora do grupo');
  await recusado(cami.c.rpc('resumo', { p_sala: sala }), 'resumo de fora do grupo');
});
await confere('o endereço público da foto não devolve a imagem', async () => {
  const r = await fetch(ana.c.storage.from('fotos').getPublicUrl(caminho).data.publicUrl);
  if (r.ok) throw new Error('a foto abriu sem sessão');
});
await confere('toque duplo ao mesmo tempo não duplica hábito', async () => {
  for (let k = 0; k < 10; k++) {
    const [h1, h2] = await Promise.all([0, 1].map(() => ok(cami.c.rpc('adicionar_habito_pessoal', { p_item: { nome: `Yoga ${k}` } }))));
    if (h1.id !== h2.id) throw new Error('criou dois hábitos iguais');
  }
});
await confere('ninguém lê a tabela de registros direto', async () => {
  for (const u of [ana, bia, cami]) await recusado(u.c.from('registros').select(), 'select em registros');
});

// limpeza do que dá para limpar pela API
await ana.c.storage.from('fotos').remove([caminho]);
if (sala) {
  await bia.c.rpc('sair_do_grupo', { p_sala: sala });
  await ana.c.rpc('sair_do_grupo', { p_sala: sala });
}
console.log(`${passou} de ${total} conferências passaram`);
process.exit(passou === total ? 0 : 1);
