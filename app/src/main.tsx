import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/poppins/latin-400.css';
import '@fontsource/poppins/latin-600.css';
import '@fontsource/poppins/latin-700.css';
import '@fontsource/poppins/latin-800.css';
import '@fontsource/playfair-display/latin-600-italic.css';
import '@fontsource/playfair-display/latin-700-italic.css';
import '@fontsource/great-vibes/latin-400.css';
import './estilo.css';
import { Contexto, useApp, useEstado, useRota } from './app';
import { contaPorEmail } from './banco';
import { lerCodigo } from './regras';
import { Conta, Convidar, CriarGrupo, Entrada, TelaConvite } from './telas-entrada';
import { Feito, Foto, Grupo, MeusHabitos, NovoHabito, Pendente, SemGrupo } from './telas-dia';
import { Ajustes, Gerir, Painel, Ranking, Voce } from './telas-voce';
import { Abas, Espera, Falha } from './ui';

function Tela({ rota }: { rota: string }) {
  const { perfil, grupo, convite, anonima } = useApp();
  const [, nome, param] = rota.split('/');
  if (convite) return <TelaConvite codigo={convite} key={convite} />;
  if (nome === 'convite' && param) return <TelaConvite codigo={lerCodigo(param)} key={param} />;
  if (!perfil) return nome === 'criar' ? <CriarGrupo /> : nome === 'entrar' && contaPorEmail ? <Conta entrada /> : <Entrada />;
  // confirmou o e-mail e ainda não fez a declaração
  if (contaPorEmail && !anonima && !perfil.declarou && nome !== 'ajustes') return <Conta entrada={false} />;
  const chave = decodeURIComponent(param ?? '');
  const aberto = grupo?.estado === 'ativa';
  switch (nome) {
    case 'meus': return <MeusHabitos />;
    case 'novo': return <NovoHabito />;
    case 'foto': return <Foto chave={chave} key={chave} />;
    case 'feito': return <Feito chave={chave} />;
    case 'voce': return <Voce />;
    case 'ajustes': return <Ajustes />;
    case 'criar': return <CriarGrupo />;
    case 'conta': return contaPorEmail ? <Conta entrada={false} /> : <Voce />;
    case 'painel': return perfil.admin ? <Painel /> : <Voce />;
    case '': return <Entrada />;
  }
  if (!grupo) return <SemGrupo titulo={nome === 'ranking' ? 'Ranking' : 'Grupo'} />;
  if (!aberto) return <Pendente />;
  const k = grupo.sala_id;
  return nome === 'ranking' ? <Ranking key={k} /> : nome === 'convidar' ? <Convidar key={k} /> : nome === 'gerir' ? <Gerir key={k} /> : <Grupo key={k} />;
}

function Raiz() {
  const { app, pronto, erro, saidas, limparSaidas } = useEstado();
  let rota = useRota();
  // abriu o app já com perfil: vai direto para o dia, não para as boas-vindas
  if (pronto && app.perfil && !location.hash.startsWith('#/')) rota = app.grupos.length ? '/grupo' : '/meus';
  const comAbas = !app.convite && !!app.perfil && (app.anonima || app.perfil.declarou || !contaPorEmail) && ['/grupo', '/meus', '/ranking', '/voce'].includes(rota);
  return (
    <Contexto value={app}>
      <p className="teste">Versão de teste</p>
      {pronto && saidas.length > 0 && <div className="pedido saida" role="status"><p>{saidas.join(' ')}</p><button type="button" className="claro curto" onClick={limparSaidas}>Entendi</button></div>}
      {pronto ? <Tela rota={rota} /> : <div className="tela">{erro ? <Falha texto={erro} tentar={() => void app.recarregar(true)} /> : <Espera />}</div>}
      {comAbas && <Abas rota={rota} />}
      <div className="aviso" role="status" aria-live="polite">{app.aviso && <p>{app.aviso}</p>}</div>
    </Contexto>
  );
}

class Rede extends Component<{ children: ReactNode }, { caiu: boolean }> {
  state = { caiu: false };
  static getDerivedStateFromError() { return { caiu: true }; }
  render() { return this.state.caiu ? <div className="tela"><Falha texto="Algo quebrou nesta tela." tentar={() => { location.hash = ''; location.reload(); }} /></div> : this.props.children; }
}
createRoot(document.getElementById('raiz')!).render(<StrictMode><Rede><Raiz /></Rede></StrictMode>);
