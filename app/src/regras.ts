const FUSO = 'America/Sao_Paulo';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const diaSP = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export function periodo(iso: string): string {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: FUSO, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)));
  return h < 5 ? 'de madrugada' : h < 12 ? 'de manhã' : h < 18 ? 'à tarde' : 'à noite';
}

const diaSemana = (dia: string) => (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7;
/** Segunda é 1, domingo é 7. */
export const diasDecorridos = (dia: string) => diaSemana(dia) + 1;

export function lerCodigo(texto: string): string {
  const doLink = /[?&]g=([A-Za-z0-9]+)/.exec(texto);
  return (doLink ? doLink[1] : texto).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}
export const mostrarCodigo = (c: string) => `${c.slice(0, 3)} ${c.slice(3)}`;

export const conviteDaUrl = (url: string): string | null => {
  const g = new URL(url).searchParams.get('g');
  return g ? lerCodigo(g) || null : null;
};
export const baseDoApp = (url: string) => {
  const u = new URL(url);
  return u.origin + u.pathname.replace(/index\.html$/, '');
};
export const linkDoConvite = (url: string, codigo: string) => `${baseDoApp(url)}?g=${codigo}`;

const ERROS: Record<string, string> = {
  apelido_invalido: 'Escolha um apelido de até 24 letras.',
  nome_invalido: 'Esse nome precisa ter entre 1 letra e o limite do campo.',
  codigo_invalido: 'Não achei nenhum grupo com esse código. Confira com quem te chamou.',
  grupo_cheio: 'Esse grupo está cheio: já tem 30 pessoas.',
  nao_participa: 'Você não faz mais parte deste grupo.',
  nao_e_criadora: 'Só quem criou o grupo pode mudar isso.',
  limite_de_habitos: 'Você chegou ao limite de hábitos desta lista.',
  habitos_invalidos: 'Escolha de 1 a 4 hábitos, sem repetir.',
  habito_desconhecido: 'Esse hábito não está mais na sua lista.',
  foto_invalida: 'A foto não chegou direito. Tire outra.',
  conta_anonima: 'Falta confirmar o e-mail para guardar a conta.',
  registro_desfeito: 'Ela desfez esse registro.',
  sem_resposta: 'Não consegui falar com o Girlies agora. Espere um pouco e tente de novo.',
  sem_sessao: 'Sua sessão terminou. Entre de novo.',
};
export function mensagemDeErro(msg: string): string {
  if (ERROS[msg]) return ERROS[msg];
  if (/failed to fetch|load failed|networkerror|network request/i.test(msg)) return 'Sem internet agora. Confira a conexão e tente de novo.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.';
  if (/already.*registered|already been registered/i.test(msg)) return 'Esse e-mail já tem conta. Use "Já tenho conta" na tela de entrada.';
  if (/email.*invalid|validate email/i.test(msg)) return 'Confira o e-mail: parece que tem algo errado nele.';
  return 'Algo deu errado aqui do nosso lado. Tente de novo.';
}

export type Dia = { dia: string; pontos: number };
export type Semana = { rotulo: string; dias: (number | null)[]; ativos: number; total: number };
/** Recebe um item por dia, a partir de uma segunda. Devolve da semana atual para a mais antiga. */
export function semanas(dias: Dia[]): Semana[] {
  const r: Semana[] = [];
  for (let k = 0; k < dias.length; k += 7) {
    const parte = dias.slice(k, k + 7);
    const [, mes, d] = parte[0].dia.split('-').map(Number);
    r.unshift({
      rotulo: k + 7 >= dias.length ? 'Esta' : `${d} ${MESES[mes - 1]}`,
      dias: Array.from({ length: 7 }, (_, n) => parte[n]?.pontos ?? null),
      ativos: parte.filter((x) => x.pontos > 0).length,
      total: parte.reduce((t, x) => t + x.pontos, 0),
    });
  }
  return r;
}

const prefixo = (chave: string) => `${chave.replace(/:/g, '_')}.`;
export const nomeArquivo = (chave: string, sorteio: string) => `${prefixo(chave)}${sorteio}.jpg`;
export const ehFotoDe = (arquivo: string, chave: string) => arquivo.startsWith(prefixo(chave));
/** O servidor recusou (o erro tem código nosso), em vez de a resposta ter se perdido no caminho. */
export const foiRecusado = (msg: string) => msg in ERROS;
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
