import { useCallback, useEffect, useRef, useState } from 'react';
import { ir, useAcao, useApp, useDados } from './app';
import * as banco from './banco';
import { refazer, refazerArquivo } from './foto';
import { periodo, plural } from './regras';
import { Confirmar, Escolha, Espera, Falha, Faixa, Icone, iconeDoHabito, Inicial, Janela, Topo } from './ui';

export const estaFeito = (h: banco.Habito) => h.feito && (h.modo === 'toque' || h.com_foto);
export const CORES = ['#FFFFFF', '#F08CA6', '#C9A0AB', '#D6336C'];
export const rotaDaFoto = (chave: string) => `/foto/${encodeURIComponent(chave)}`;

export function Meta({ r }: { r: banco.Resumo }) {
  const hs = r.por_habito ?? [];
  const base = Math.max(r.meta, r.pontos, 1);
  return (
    <section className="cartao">
      <Faixa />
      <div className="entre"><h2>Meta do grupo na semana</h2><span className="claro-txt mini junto">até domingo</span></div>
      <p className="numero"><span key={r.pontos} className="pop">{r.pontos}</span> <small>de {plural(r.meta, 'ponto', 'pontos')}</small></p>
      <div role="img" aria-label={`${r.pontos} de ${r.meta} pontos`} className="barra">{hs.map((h, k) => <div key={h.chave} style={{ width: `${(h.pontos / base) * 100}%`, background: CORES[k] }} />)}</div>
      <div className="legenda">{hs.map((h, k) => <span key={h.chave}><i style={{ background: CORES[k] }} />{h.nome} {h.pontos}</span>)}<span className="claro-txt direita">{r.faltam ? `Faltam ${r.faltam}` : 'Meta batida!'}</span></div>
    </section>
  );
}

export function SemGrupo({ titulo }: { titulo: string }) {
  return (
    <div className="tela com-abas"><h1>{titulo}</h1>
      <div className="vazio"><Icone n="grupo" t={44} g={1.6} /><h2>Você ainda não está em nenhum grupo</h2><p>Crie um com as amigas ou entre com o código de quem te chamou.</p>
        <button type="button" className="cheio" onClick={() => ir('/criar')}>Criar grupo</button><button type="button" className="claro" onClick={() => ir('/')}>Tenho um código</button></div>
    </div>
  );
}
export function TrocaDeGrupo() {
  const { grupos, grupo, escolher } = useApp();
  return grupos.length > 1 ? <Escolha classe="chips rola" nome="Trocar de grupo" valor={grupo!.sala_id} mudar={escolher} opcoes={grupos.map((g) => [g.sala_id, g.nome])} /> : null;
}
export function Pendente() {
  const { grupo, recarregar, esquecer } = useApp();
  // quem espera aprovação vê o grupo abrir sozinho
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible') void recarregar(); }, 15_000); return () => clearInterval(t); }, [recarregar]);
  const [sair, setSair] = useState(false);
  const [ocupada, rodar] = useAcao();
  return (
    <div className="tela com-abas"><TrocaDeGrupo /><h1>{grupo!.nome}</h1>
      <div className="vazio"><h2>Pedido enviado</h2><p>Quem criou o grupo precisa aprovar a sua entrada. Assim que aprovar, o grupo aparece aqui.</p>
        <button type="button" className="cheio" disabled={ocupada} onClick={() => rodar(() => recarregar())}>Ver se já aprovaram</button><button type="button" className="claro" onClick={() => setSair(true)}>Desistir do pedido</button></div>
      {sair && <Confirmar titulo="Desistir do pedido?" texto="Você pode pedir de novo com o mesmo link." sim="Desistir" ocupada={ocupada} fechar={() => setSair(false)} fazer={() => void rodar(async () => { await banco.sairDoGrupo(grupo!.sala_id); esquecer(grupo!.sala_id); setSair(false); await recarregar(true); })} />}
    </div>
  );
}

export function Grupo() {
  const { grupo, perfil } = useApp();
  const sala = grupo!.sala_id;
  const { dados, erro, recarregar, setDados } = useDados(async () => {
    const [r, meus, posts] = await Promise.all([banco.resumo(sala), banco.meusHabitos(), banco.feed(sala)]);
    const [links, pedidos] = await Promise.all([banco.linksDasFotos(posts.flatMap((p) => (p.foto_path ? [p.foto_path] : []))), r.sou_criadora ? banco.pedidos(sala) : []]);
    return { r, meus, posts, links, pedidos };
  }, [sala], true);
  const [ocupada, rodar] = useAcao();
  const [foto, setFoto] = useState<{ url: string; nome: string } | null>(null);
  if (!dados) return <div className="tela com-abas"><TrocaDeGrupo /><h1>{grupo!.nome}</h1>{erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />}</div>;
  const { r, meus, posts, links, pedidos } = dados;
  const agir = (fn: () => Promise<unknown>) => void rodar(async () => { try { await fn(); } finally { await recarregar(); } });
  const forca = (p: banco.Post) => {
    // responde na hora; a gravação confirma ou desfaz
    setDados({ ...dados, posts: posts.map((x) => (x === p ? { ...x, eu_dei: !p.eu_dei, forcas: p.forcas + (p.eu_dei ? -1 : 1) } : x)) });
    agir(() => banco.darForca(p.registro_id, !p.eu_dei));
  };
  return (
    <div className="tela com-abas">
      <TrocaDeGrupo />
      <header className="entre"><div className="cresce"><p className="nota forte">Seu grupo, {plural(r.participantes, 'pessoa', 'pessoas')}</p><h1>{r.nome}</h1></div>
        <a className="icone" href="#/convidar" aria-label="Convidar pessoas"><Icone n="convidar" /></a><a className="icone" href="#/gerir" aria-label="Ajustes do grupo"><Icone n="ajustes" /></a></header>
      {pedidos.map((p) => <section key={p.participacao_id} className="pedido"><p><strong>{p.apelido}</strong> quer entrar no grupo</p>
        <button type="button" className="cheio curto" disabled={ocupada} onClick={() => agir(() => banco.responderPedido(p.participacao_id, true))}>Aceitar</button>
        <button type="button" className="claro curto" disabled={ocupada} onClick={() => agir(() => banco.responderPedido(p.participacao_id, false))}>Recusar</button></section>)}
      <Meta r={r} />
      <section className="pilha p8"><h2>Seu dia</h2>
        <div className="dois">{(r.por_habito ?? []).map((g) => {
          const h = meus.find((x) => x.chave === g.chave) ?? { ...g, conta_em_grupo: true, feito: false, com_foto: false, habito_id: null };
          const feito = estaFeito(h);
          return <div key={g.chave} className="bloco">
            {feito && <><i className="bolha" /><i className="bolha b2" /><i className="bolha b3" /></>}
            <span className="simbolo"><Icone n={iconeDoHabito(g.chave)} t={20} /></span><strong>{g.nome}</strong>
            <span className={feito ? 'nota ganho' : 'nota'}>{feito ? 'Feito! +1 para o grupo' : h.modo === 'foto' ? 'Bora? Falta o de hoje' : 'Um toque e pronto'}</span>
            {feito ? <button type="button" className="claro curto" disabled={ocupada} onClick={() => agir(() => banco.desfazer(g.chave))}>Desfazer</button>
              : h.modo === 'foto' ? <button type="button" className="cheio curto" onClick={() => ir(rotaDaFoto(g.chave))}>Registrar com foto</button>
                : <button type="button" className="blush curto" disabled={ocupada} onClick={() => agir(() => banco.registrar(g.chave))}>Marcar feito</button>}
          </div>;
        })}</div>
      </section>
      <section className="pilha p8"><h2>Hoje no grupo</h2>
        {posts.length === 0 ? <p className="bloco nota">Ninguém registrou ainda. Que tal abrir o dia?</p> : <ul className="feed">{posts.map((p) => {
          const minha = p.usuaria_id === perfil!.id;
          const url = p.foto_path ? links[p.foto_path] : undefined;
          return <li key={p.registro_id}>
            {url ? <button type="button" className="mini-foto" aria-label={`Ver a foto de ${p.apelido}`} onClick={() => setFoto({ url, nome: `${p.apelido}, ${p.habito}` })}><img src={url} alt="" loading="lazy" /></button> : <Inicial nome={p.apelido} />}
            <span className="cresce"><span><strong>{minha ? 'Você' : p.apelido}</strong> · {p.habito}</span><span className="nota">{periodo(p.criado_em)}{p.forcas > 0 && ` · ${plural(p.forcas, 'força', 'forças')}`}</span></span>
            {!minha && <button type="button" className="forca" aria-pressed={p.eu_dei} disabled={ocupada} aria-label={`Dar força para ${p.apelido} em ${p.habito}`} onClick={() => forca(p)}>{p.eu_dei ? 'Força enviada' : 'Dar força'}</button>}
          </li>;
        })}</ul>}
      </section>
      <a className="linha-elo" href="#/ranking">Você está em {r.minha_posicao}º na semana<Icone n="segue" t={18} /></a>
      {foto && <Janela titulo={foto.nome} fechar={() => setFoto(null)}><img className="foto-grande" src={foto.url} alt={`Foto de ${foto.nome}`} /><button type="button" className="claro" onClick={() => setFoto(null)}>Fechar</button></Janela>}
    </div>
  );
}

export function MeusHabitos() {
  const { grupos } = useApp();
  const { dados: hs, erro, recarregar } = useDados(banco.meusHabitos, []);
  const [ocupada, rodar] = useAcao();
  const [tirar, setTirar] = useState<banco.Habito | null>(null);
  const [mexer, setMexer] = useState(false);
  const agir = (fn: () => Promise<unknown>) => void rodar(async () => { try { await fn(); } finally { await recarregar(); } });
  const feitos = hs?.filter(estaFeito).length ?? 0;
  const pessoais = hs?.some((h) => h.habito_id) ?? false;
  return (
    <div className="tela com-abas">
      <header className="entre"><div className="cresce"><p className="nota forte">Só você vê</p><h1>Meus <em>hábitos</em></h1></div><a className="icone" href="#/novo" aria-label="Novo hábito"><Icone n="mais" g={2.2} /></a></header>
      {!hs ? (erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />) : <>
        <section className="cartao"><Faixa /><p className="numero"><span key={feitos} className="pop">{feitos}</span> <small>de {hs.length} hoje</small></p>
          <div role="img" aria-label={`${feitos} de ${hs.length} hábitos feitos hoje`} className="barra"><div style={{ width: `${hs.length ? (feitos / hs.length) * 100 : 0}%`, background: '#FFFFFF' }} /></div>
          <p className="claro-txt mini">Aqui não tem ranking.{grupos.length > 0 && ' O que também é hábito de um grupo vale nos dois lugares.'}</p></section>
        {hs.length === 0 && <p className="bloco nota">Sua lista está vazia. Comece com um hábito pequeno, desses que cabem no dia.</p>}
        <ul className="habitos">{hs.map((h) => {
          const feito = estaFeito(h);
          return <li key={h.chave}><div className="cresce"><span className="lado centro"><strong>{h.nome}</strong>{h.conta_em_grupo && <span className="etiqueta">conta no grupo</span>}</span><span className="nota">{feito ? 'Feito hoje' : h.modo === 'foto' ? 'Com foto' : 'Um toque'}</span></div>
            {mexer ? h.habito_id && <button type="button" className="claro curto" aria-label={`Tirar ${h.nome}`} onClick={() => setTirar(h)}>Tirar</button>
              : <button type="button" className="check" aria-pressed={feito} disabled={ocupada} aria-label={feito ? `Desfazer ${h.nome}` : h.modo === 'foto' ? `Registrar ${h.nome} com foto` : `Marcar ${h.nome}`}
                onClick={() => (feito ? agir(() => banco.desfazer(h.chave)) : h.modo === 'foto' ? ir(rotaDaFoto(h.chave)) : agir(() => banco.registrar(h.chave)))}>{feito ? <Icone n="feito" g={2.6} /> : h.modo === 'foto' ? <Icone n="camera" /> : null}</button>}
          </li>;
        })}</ul>
        <a className="botao tracejado" href="#/novo">Novo hábito</a>
        {pessoais && <button type="button" className="elo" onClick={() => setMexer(!mexer)}>{mexer ? 'Pronto' : 'Tirar um hábito da lista'}</button>}
        {mexer && <p className="nota meio">Os hábitos de um grupo são escolhidos por quem criou o grupo.</p>}
      </>}
      {tirar && <Confirmar titulo={`Tirar ${tirar.nome}?`} texto={tirar.conta_em_grupo ? 'Ele sai da sua lista pessoal, mas continua aparecendo porque é hábito de um grupo seu.' : 'Ele sai da sua lista hoje. O que você já fez nos outros dias fica guardado.'} sim="Tirar da lista" ocupada={ocupada} fechar={() => setTirar(null)} fazer={() => { agir(() => banco.removerHabito(tirar.habito_id!)); setTirar(null); }} />}
    </div>
  );
}

export function NovoHabito() {
  const { dados, erro, recarregar } = useDados(async () => { const [s, m] = await Promise.all([banco.sugestoes(), banco.meusHabitos()]); return s.filter((x) => !m.some((h) => h.chave === x.chave && h.habito_id)); }, []);
  const [texto, setTexto] = useState('');
  const [sug, setSug] = useState('');
  const [modo, setModo] = useState<banco.Modo>('toque');
  const [ocupada, rodar] = useAcao();
  const escolhida = texto.trim() ? undefined : dados?.find((s) => s.chave === sug);
  const nome = texto.trim() || escolhida?.nome || '';
  return (
    <div className="tela">
      <Topo voltar="/meus">Novo <em>hábito</em></Topo>
      {!dados ? (erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />) : <>
        <section className="pilha p8"><h2>Sugestões</h2><Escolha nome="Sugestões de hábito" valor={escolhida?.chave ?? ''} opcoes={dados.map((s) => [s.chave, s.nome])} mudar={(c) => { setTexto(''); setSug(c === sug ? '' : c); setModo(dados.find((s) => s.chave === c)!.modo_padrao); }} /></section>
        <div className="pilha p8"><label htmlFor="habito">Ou escreva o seu</label><input id="habito" maxLength={24} autoComplete="off" placeholder="Ex.: Estudar inglês" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        <section className="pilha p8"><h2>Como você registra</h2><Escolha classe="dois opcoes" nome="Como registrar" valor={modo} mudar={(m) => setModo(m as banco.Modo)} opcoes={[['toque', <><strong>Um toque</strong><span>Marcou, contou</span></>], ['foto', <><strong>Com foto</strong><span>Tirada na hora</span></>]]} /></section>
        <p className="nota">Este hábito fica só em Meus hábitos. Os hábitos de um grupo são escolhidos por quem cria o grupo.</p>
        <button type="button" className="cheio fim" disabled={!nome || ocupada} onClick={() => rodar(async () => { await banco.adicionarHabito({ chave: escolhida?.chave, nome, modo }); ir('/meus'); })}>{nome ? `Adicionar ${nome}` : 'Adicionar hábito'}</button>
      </>}
    </div>
  );
}

export function Foto({ chave }: { chave: string }) {
  const { avisar } = useApp();
  const { dados: h, erro } = useDados(async () => { const x = (await banco.meusHabitos()).find((y) => y.chave === chave); if (!x) throw new Error('habito_desconhecido'); return x; }, [chave]);
  const video = useRef<HTMLVideoElement>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const negada = useRef(false);
  const [lado, setLado] = useState<'user' | 'environment'>('environment');
  const [estado, setEstado] = useState<'abrindo' | 'aberta' | 'negada'>('abrindo');
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [ocupada, rodar] = useAcao();
  const voltar = h?.conta_em_grupo ? '/grupo' : '/meus';

  const parar = useCallback(() => { fluxo.current?.getTracks().forEach((t) => t.stop()); fluxo.current = null; }, []);
  useEffect(() => {
    if (foto) return;
    let vale = true;
    const abrir = async () => {
      setEstado('abrindo');
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: lado, width: { ideal: 1920 }, height: { ideal: 1440 } } });
        if (!vale || document.visibilityState === 'hidden') return s.getTracks().forEach((t) => t.stop());
        parar();
        fluxo.current = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); }
        if (vale) setEstado('aberta');
      } catch { if (vale) { negada.current = true; setEstado('negada'); } }
    };
    void abrir();
    const visto = () => { if (document.visibilityState === 'hidden') parar(); else if (!fluxo.current && !negada.current) void abrir(); };
    document.addEventListener('visibilitychange', visto);
    return () => { vale = false; document.removeEventListener('visibilitychange', visto); parar(); };
  }, [lado, foto, parar]);
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

  const guardar = (blob: Blob) => setFoto({ blob, url: URL.createObjectURL(blob) });
  const tirar = () => rodar(async () => guardar(await refazer(video.current!)));
  const publicar = () => rodar(async () => {
    await banco.registrarComFoto(chave, foto!.blob);
    location.replace(`#/feito/${encodeURIComponent(chave)}`);
  });
  if (erro && !h) return <div className="tela"><Topo voltar="/meus">Registrar</Topo><Falha texto={erro} tentar={() => ir('/meus')} /></div>;
  return (
    <div className="tela">
      <Topo voltar={voltar}>Registrar <em>{h?.nome.toLowerCase() ?? ''}</em></Topo>
      <div className="camera">
        {foto ? <img src={foto.url} alt="A foto que você tirou" /> : <video ref={video} playsInline muted aria-label="Câmera" className={lado === 'user' ? 'espelho' : ''} />}
        {!foto && estado === 'abrindo' && <p>Abrindo a câmera…</p>}
        {!foto && estado === 'negada' && <div className="negada"><Icone n="camera" t={40} g={1.6} /><p><strong>A câmera não abriu</strong></p><p>Libere o acesso à câmera para este site nas permissões do navegador, ou use a câmera do celular por aqui:</p>
          <button type="button" className="claro" onClick={() => arquivo.current!.click()}>Abrir a câmera do celular</button></div>}
        <input ref={arquivo} hidden type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; if (f) void rodar(async () => guardar(await refazerArquivo(f))); e.target.value = ''; }} />
        <span className="canto e" aria-hidden="true" /><span className="canto d" aria-hidden="true" />
        {!foto && estado === 'aberta' && <div className="controles"><span /><button type="button" className="disparo" aria-label="Tirar foto" disabled={ocupada} onClick={tirar} /><button type="button" className="icone" aria-label="Trocar de câmera" onClick={() => setLado(lado === 'user' ? 'environment' : 'user')}><Icone n="girar" /></button></div>}
        {foto && <div className="controles"><span /><button type="button" className="claro curto" disabled={ocupada} onClick={() => setFoto(null)}>Tirar outra</button><span /></div>}
      </div>
      <p className="nota">{!h ? '' : h.conta_em_grupo ? 'Quem está no grupo pode ver e guardar esta foto. Ela vai sem a sua localização.' : 'Só você vê esta foto. Ela vai sem a sua localização. Se você entrar num grupo depois, ela não aparece lá.'} Vale 1 ponto por dia.</p>
      {foto ? <button type="button" className="cheio fim" disabled={ocupada || !h} onClick={() => { if (!navigator.onLine) avisar('Sem internet agora. Confira a conexão e tente de novo.'); else void publicar(); }}>{ocupada ? 'Enviando…' : !h ? 'Só um instante…' : h.conta_em_grupo ? 'Publicar no grupo' : 'Guardar'}</button>
        : <span className="tracejado botao fim">Tire a foto para publicar</span>}
    </div>
  );
}

export function Feito({ chave }: { chave: string }) {
  const { grupo, anonima } = useApp();
  const { dados, erro, recarregar } = useDados(async () => {
    const [hs, dias] = await Promise.all([banco.meusHabitos(), banco.constancia(null)]);
    const h = hs.find((x) => x.chave === chave);
    const r = grupo?.estado === 'ativa' ? await banco.resumo(grupo.sala_id) : null;
    return { h, r: r?.por_habito?.some((x) => x.chave === chave) ? r : null, semana: dias.slice(35) };
  }, [chave]);
  const guardar = anonima && banco.contaPorEmail;
  const volta = dados?.h?.conta_em_grupo ? '/grupo' : '/meus';
  const ativos = dados?.semana.filter((d) => d.pontos > 0).length ?? 0;
  return (
    <div className="tela festa">
      <div aria-hidden="true" className="listras tarja" />
      {Array.from({ length: 9 }, (_, k) => <i key={k} aria-hidden="true" className="confete" style={{ left: `${36 + k * 6.5}%`, top: 34 + ((k * 47) % 100), background: ['#670626', '#FFFFFF', '#C2255C'][k % 3], rotate: `${k * 41}deg`, animationDelay: `${(k * 0.07) % 0.3}s` }} />)}
      <span className="certo pop"><Icone n="feito" t={36} g={2.6} /></span>
      {!dados ? (erro ? <Falha texto={`Seu registro foi salvo. ${erro}`} tentar={recarregar} /> : <Espera />) : <>
        <div><h1 className="enorme">{dados.h?.nome ?? 'Hábito'} <em>feito</em></h1><p className="apoio forte">{dados.r ? 'Boa! +1 ponto para o grupo.' : 'Boa! Mais um dia na conta.'}</p></div>
        {dados.r && <Meta r={dados.r} />}
        <section className="pilha p8"><h2>{plural(ativos, 'dia ativo', 'dias ativos')} nesta semana</h2>
          <ol className="semana" aria-label="Dias da semana">{['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d, k) => {
            const p = dados.semana[k]; const hoje = k === dados.semana.length - 1;
            return <li key={d}><span className={!p ? 'futuro' : p.pontos ? (hoje ? 'ativo hoje' : 'ativo') : ''}>{p && p.pontos > 0 && <Icone n="feito" t={18} g={3} />}</span>{hoje ? 'hoje' : d}</li>;
          })}</ol></section>
      </>}
      <div className="fim pilha">{guardar && <button type="button" className="cheio" onClick={() => ir('/conta')}>Guardar meus pontos</button>}
        <button type="button" className={guardar ? 'claro' : 'cheio'} onClick={() => ir(volta)}>{volta === '/grupo' ? 'Voltar ao grupo' : 'Voltar aos meus hábitos'}</button></div>
    </div>
  );
}
