import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ir, useApp } from './app';
import type { Item, Modo, Sugestao } from './banco';

const DESENHOS = {
  volta: 'M15 5l-7 7 7 7', segue: 'M9 5l7 7-7 7', mais: 'M12 5v14M5 12h14', fecha: 'M6 6l12 12M18 6L6 18', feito: 'M5 12.5l4.5 4.5L19 7.500',
  camera: 'M4 8h3l1.500-2h7L17 8h3v11H4z M12 9.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7',
  grupo: 'M9 4.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7 M2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6 M16 5a3.500 3.500 0 0 1 0 6.500 M18 14.500c2.200.7 3.500 2.600 3.500 5.500',
  lista: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M8 12.500l3 3 5-6', barras: 'M5 20V11M12 20V4M19 20v-6',
  pessoa: 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8 M4 21c0-4 3.600-7 8-7s8 3 8 7',
  convidar: 'M10 4.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7 M3 20c0-3.600 3-6 7-6 1.500 0 2.800.3 3.900.9 M18 14v6M15 17h6',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9 M15 5a2 2 0 1 0 0 4 2 2 0 1 0 0-4 M9 15a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  treino: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12', agua: 'M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z',
  girar: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
} as const;
export type NomeIcone = keyof typeof DESENHOS;
export const Icone = ({ n, t = 22, g = 2 }: { n: NomeIcone; t?: number; g?: number }) => (
  <svg aria-hidden="true" width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={g} strokeLinecap="round" strokeLinejoin="round"><path d={DESENHOS[n]} /></svg>
);
export const iconeDoHabito = (chave: string): NomeIcone => (chave === 'treino' ? 'treino' : chave === 'agua' ? 'agua' : 'lista');

export const Topo = ({ voltar, children }: { voltar: string | (() => void); children: ReactNode }) => (
  <header className="topo">
    <button type="button" className="icone nu" aria-label="Voltar" onClick={() => (typeof voltar === 'string' ? ir(voltar) : voltar())}><Icone n="volta" t={24} g={2.2} /></button>
    <h1>{children}</h1>
  </header>
);
export const Faixa = () => <div aria-hidden="true" className="listras faixa" />;
export const Inicial = ({ nome }: { nome: string }) => <span aria-hidden="true" className="inicial">{[...nome][0]?.toUpperCase()}</span>;

const ABAS: [string, string, NomeIcone][] = [['/grupo', 'Grupo', 'grupo'], ['/meus', 'Meus hábitos', 'lista'], ['/ranking', 'Ranking', 'barras'], ['/voce', 'Você', 'pessoa']];
export const Abas = ({ rota }: { rota: string }) => (
  <nav className="abas" aria-label="Principal">
    {ABAS.map(([r, nome, i]) => <a key={r} href={`#${r}`} aria-current={rota === r ? 'page' : undefined}><Icone n={i} t={24} g={rota === r ? 2.4 : 2} />{nome}</a>)}
  </nav>
);

export const Falha = ({ texto, tentar }: { texto: string; tentar: () => void }) => (
  <div className="vazio" role="alert"><p>{texto}</p><button type="button" className="claro" onClick={tentar}>Tentar de novo</button></div>
);
export const Espera = () => <div className="vazio" role="status"><span className="giro" aria-hidden="true" /><span className="so-leitor">Carregando</span></div>;

export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={titulo} onCancel={(e) => { e.preventDefault(); fechar(); }} onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="janela">{children}</div>
    </dialog>
  );
}
/** O aviso geral fica atrás da janela aberta; aqui ele aparece dentro dela. */
const Erro = () => { const { aviso } = useApp(); return <div role="alert">{aviso && <p className="ganho">{aviso}</p>}</div>; };
export const Confirmar = ({ titulo, texto, sim, ocupada, fazer, fechar }: { titulo: string; texto: string; sim: string; ocupada: boolean; fazer: () => void; fechar: () => void }) => (
  <Janela titulo={titulo} fechar={fechar}>
    <h2>{titulo}</h2><p>{texto}</p><Erro />
    <button type="button" className="cheio" disabled={ocupada} onClick={fazer}>{sim}</button>
    <button type="button" className="claro" onClick={fechar}>Voltar</button>
  </Janela>
);

export const Escolha = ({ nome, opcoes, valor, mudar, classe = 'chips' }: { nome: string; opcoes: [string, ReactNode][]; valor: string; mudar: (v: string) => void; classe?: string }) => (
  <div role="group" aria-label={nome} className={classe}>
    {opcoes.map(([v, r]) => <button key={v} type="button" aria-pressed={v === valor} onClick={() => mudar(v)}>{r}</button>)}
  </div>
);

/** Lista de 1 a 4 hábitos do grupo, com o modo de cada um. */
export function EditorDeHabitos({ itens, mudar, sugestoes }: { itens: Item[]; mudar: (l: Item[]) => void; sugestoes: Sugestao[] }) {
  const [texto, setTexto] = useState('');
  const cheio = itens.length >= 4;
  const tem = (n: string) => itens.some((h) => h.nome.toLowerCase() === n.toLowerCase());
  const incluir = (i: Item) => { if (!cheio && i.nome && !tem(i.nome)) mudar([...itens, i]); };
  const livre = () => {
    const n = texto.trim().replace(/\s+/g, ' ');
    const s = sugestoes.find((x) => x.nome.toLowerCase() === n.toLowerCase());
    incluir(s ? { chave: s.chave, nome: s.nome, modo: s.modo_padrao } : { nome: n, modo: 'toque' });
    setTexto('');
  };
  return (
    <section className="pilha p8">
      <div className="entre"><h2>Hábitos do grupo</h2><span className="nota forte">{itens.length} de 4</span></div>
      {itens.map((h, k) => (
        <div key={h.chave ?? h.nome} className="habito-editavel">
          <strong>{h.nome}</strong>
          <Escolha classe="modo" nome={`Como registrar ${h.nome}`} opcoes={[['toque', 'Toque'], ['foto', 'Foto']]} valor={h.modo} mudar={(m) => mudar(itens.map((x, j) => (j === k ? { ...x, modo: m as Modo } : x)))} />
          <button type="button" className="icone nu" aria-label={`Tirar ${h.nome}`} onClick={() => mudar(itens.filter((_, j) => j !== k))}><Icone n="fecha" t={18} /></button>
        </div>
      ))}
      {!cheio && <>
        <div role="group" aria-label="Sugestões de hábito" className="chips">
          {sugestoes.filter((s) => !tem(s.nome)).map((s) => <button key={s.chave} type="button" onClick={() => incluir({ chave: s.chave, nome: s.nome, modo: s.modo_padrao })}>{s.nome}</button>)}
        </div>
        <form className="lado" onSubmit={(e) => { e.preventDefault(); livre(); }}>
          <input aria-label="Outro hábito" maxLength={24} autoComplete="off" placeholder="Outro hábito" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <button className="blush" disabled={!texto.trim()}>Incluir</button>
        </form>
      </>}
      <p className="nota">Até 4 hábitos por grupo, para a meta continuar simples.</p>
    </section>
  );
}
