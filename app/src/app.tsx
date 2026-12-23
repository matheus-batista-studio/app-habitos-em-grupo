import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import * as banco from './banco';
import { conviteDaUrl, mensagemDeErro } from './regras';

export type App = {
  sessao: Session | null; anonima: boolean; perfil: banco.Perfil | null; grupos: banco.Grupo[]; grupo: banco.Grupo | null;
  convite: string | null; abrirConvite: (codigo: string | null) => void;
  escolher: (sala: string) => void; avisar: (texto: string) => void; aviso: string;
  /** Com `exigir`, se a leitura falhar o app para na tela de "Tentar de novo" em vez de mostrar o estado antigo. */
  recarregar: (exigir?: boolean) => Promise<void>;
  /** Ela mesma saiu: não avisar que o grupo sumiu. */
  esquecer: (sala: string) => void;
};
export const Contexto = createContext<App>(null!);
export const useApp = () => useContext(Contexto);

const guardado = {
  ler: () => { try { return localStorage.getItem('girlies.grupo'); } catch { return null; } },
  gravar: (v: string) => { try { localStorage.setItem('girlies.grupo', v); } catch { /* sem armazenamento: só não lembra */ } },
};

type Lembrado = { id: string; nome: string; estado: string };
const memoria = {
  ler: (): Lembrado[] => { try { return JSON.parse(localStorage.getItem('girlies.grupos') ?? '[]'); } catch { return []; } },
  gravar: (l: Lembrado[]) => { try { localStorage.setItem('girlies.grupos', JSON.stringify(l)); } catch { /* só não avisa */ } },
};

export const ir = (rota: string) => { location.hash = `#${rota}`; };
const lerRota = () => (location.hash.startsWith('#/') ? location.hash.slice(1) : '/');
export function useRota(): string {
  const [r, setR] = useState(lerRota);
  useEffect(() => {
    const f = () => { setR(lerRota()); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}

export function useEstado() {
  const [e, setE] = useState<{ sessao: Session | null; perfil: banco.Perfil | null; grupos: banco.Grupo[] } | null>(null);
  const [erro, setErro] = useState('');
  const [sala, setSala] = useState(guardado.ler);
  const [convite, setConvite] = useState(() => conviteDaUrl(location.href));
  const [aviso, setAviso] = useState('');
  const [saidas, setSaidas] = useState<string[]>([]);
  const [travado, setTravado] = useState(false);
  const relogio = useRef(0);

  const avisar = useCallback((t: string) => {
    setAviso(t);
    clearTimeout(relogio.current);
    relogio.current = window.setTimeout(() => setAviso(''), 4500);
  }, []);
  const recarregar = useCallback(async (exigir = false) => {
    const vazio = () => { memoria.gravar([]); setSaidas([]); setE({ sessao: null, perfil: null, grupos: [] }); setErro(''); setTravado(false); };
    try {
      const sessao = await banco.sessaoAtual();
      if (!sessao) return vazio();
      const [perfil, grupos] = await Promise.all([banco.meuPerfil(), banco.meusGrupos()]);
      if (!perfil && !(await banco.contaExiste())) {
        await banco.sairDoAparelho();
        return vazio();
      }
      const sumidos = memoria.ler().filter((m) => !grupos.some((g) => g.sala_id === m.id));
      if (sumidos.length) setSaidas((s) => [...s, ...sumidos.map((m) => (m.estado === 'pendente' ? `Seu pedido para entrar em ${m.nome} não foi aceito.` : `Você não faz mais parte de ${m.nome}.`))]);
      memoria.gravar(grupos.map((g) => ({ id: g.sala_id, nome: g.nome, estado: g.estado })));
      setE({ sessao: (await banco.sessaoAtual()) ?? sessao, perfil, grupos });
      setErro('');
      setTravado(false);
    } catch (x) {
      setErro(mensagemDeErro((x as Error).message));
      if (exigir) setTravado(true);
    }
  }, []);
  const esquecer = useCallback((sala: string) => memoria.gravar(memoria.ler().filter((m) => m.id !== sala)), []);

  useEffect(() => {
    void recarregar();
    const { data } = banco.sb.auth.onAuthStateChange((ev) => {
      if (ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') setTimeout(() => void recarregar(), 0);
    });
    // voltou do e-mail em outra aba: a conta desta também virou permanente
    const volta = () => {
      if (document.visibilityState !== 'visible') return;
      void (async () => {
        if (banco.contaPorEmail) {
          const s = (await banco.sb.auth.getSession()).data.session;
          if (s?.user.is_anonymous && s.user.new_email) await banco.sb.auth.refreshSession();
        }
        await recarregar();
      })();
    };
    document.addEventListener('visibilitychange', volta);
    return () => { data.subscription.unsubscribe(); document.removeEventListener('visibilitychange', volta); };
  }, [recarregar]);

  const abrirConvite = useCallback((codigo: string | null) => {
    if (!codigo && new URL(location.href).searchParams.has('g')) history.replaceState(null, '', location.pathname + location.hash);
    setConvite(codigo);
  }, []);
  const escolher = useCallback((s: string) => { guardado.gravar(s); setSala(s); }, []);
  const grupos = e?.grupos ?? [];
  const app: App = {
    sessao: e?.sessao ?? null, anonima: e?.sessao?.user.is_anonymous ?? true, perfil: e?.perfil ?? null, grupos,
    grupo: grupos.find((g) => g.sala_id === sala) ?? grupos[0] ?? null,
    convite, abrirConvite, escolher, recarregar, esquecer, avisar, aviso,
  };
  return { app, pronto: !!e && !travado, erro, saidas, limparSaidas: () => setSaidas([]) };
}

/** Busca, mantém o que já tinha se a atualização falhar, e atualiza ao voltar para a tela e a cada 30 s. */
export function useDados<T>(buscar: () => Promise<T>, deps: unknown[], vivo = false) {
  const { avisar, recarregar: recarregarApp } = useApp();
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState('');
  const vez = useRef(0);
  const atual = useRef(buscar);
  atual.current = buscar;
  const recarregar = useCallback(async () => {
    const n = ++vez.current;
    try {
      const d = await atual.current();
      if (n === vez.current) { setDados(d); setErro(''); }
    } catch (x) {
      if (n !== vez.current) return;
      const m = (x as Error).message;
      setErro(mensagemDeErro(m));
      if (m === 'nao_participa') { avisar(mensagemDeErro(m)); void recarregarApp(); }
    }
  }, [avisar, recarregarApp]);
  useEffect(() => {
    setDados(null);
    void recarregar();
    const f = () => { if (document.visibilityState === 'visible') void recarregar(); };
    document.addEventListener('visibilitychange', f);
    const t = vivo ? setInterval(f, 30_000) : 0;
    return () => { vez.current++; document.removeEventListener('visibilitychange', f); clearInterval(t); };
    // eslint-disable-next-line
  }, deps);
  return { dados, setDados, erro, recarregar };
}

/** Roda uma ação por vez: toque duplo não grava duas vezes. O erro vira aviso. */
export function useAcao(): [boolean, (fn: () => Promise<unknown>) => Promise<boolean>] {
  const { avisar } = useApp();
  const [ocupada, setOcupada] = useState(false);
  const trava = useRef(false);
  const rodar = useCallback(async (fn: () => Promise<unknown>) => {
    if (trava.current) return false;
    trava.current = true;
    setOcupada(true);
    try {
      await fn();
      return true;
    } catch (x) {
      avisar(mensagemDeErro((x as Error).message));
      return false;
    } finally {
      trava.current = false;
      setOcupada(false);
    }
  }, [avisar]);
  return [ocupada, rodar];
}
