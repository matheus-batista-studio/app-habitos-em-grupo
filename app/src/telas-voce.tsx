import { useState } from 'react';
import { ir, useAcao, useApp, useDados } from './app';
import * as banco from './banco';
import { diaSP, diasDecorridos, plural, semanas } from './regras';
import { TrocaDeGrupo } from './telas-dia';
import { Confirmar, EditorDeHabitos, Escolha, Espera, Falha, Icone, Inicial, Topo } from './ui';

export function Ranking() {
  const { grupo, perfil } = useApp();
  const sala = grupo!.sala_id;
  const [filtro, setFiltro] = useState('');
  const { dados: r } = useDados(() => banco.resumo(sala), [sala]);
  const hs = r?.por_habito ?? [];
  const chave = hs.some((h) => h.chave === filtro) ? filtro : '';
  const { dados: linhas, erro, recarregar } = useDados(() => banco.ranking(sala, chave || null), [sala, chave], true);
  const teto = diasDecorridos(diaSP()) * (chave ? 1 : Math.max(hs.length, 1));
  return (
    <div className="tela com-abas">
      <TrocaDeGrupo />
      <header className="entre"><h1 className="cresce medio">Ranking da <em>semana</em></h1><span className="etiqueta escura">Zera na segunda</span></header>
      {r && <p className="nota">Quem está no grupo desde segunda pode ter até {plural(teto, 'ponto', 'pontos')} até hoje: 1 por hábito por dia.</p>}
      {hs.length > 1 && <Escolha classe="chips" nome="Hábito do ranking" valor={chave} mudar={setFiltro} opcoes={[['', 'Geral'], ...hs.map((h): [string, string] => [h.chave, h.nome])]} />}
      {!linhas ? (erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />) : <ol className="ranking">{linhas.map((p) => (
        <li key={p.usuaria_id} className={p.usuaria_id === perfil!.id ? 'eu' : ''}><b>{p.posicao}º</b><Inicial nome={p.apelido} />
          <span className="cresce"><span>{p.usuaria_id === perfil!.id ? 'Você' : p.apelido}</span><span className="trilho" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(2, (p.pontos / teto) * 100))}%` }} /></span></span><strong>{plural(p.pontos, 'ponto', 'pontos')}</strong></li>))}</ol>}
      <a className="linha-elo" href="#/voce">Na segunda todo mundo recomeça. Sua constância fica guardada.<Icone n="segue" t={18} /></a>
    </div>
  );
}

export function Voce() {
  const { grupos, perfil, anonima, grupo } = useApp();
  const ativos = grupos.filter((g) => g.estado === 'ativa');
  const [onde, setOnde] = useState('');
  const sala = ativos.some((g) => g.sala_id === onde) ? onde : '';
  const { dados, erro, recarregar } = useDados(() => banco.constancia(sala || null), [sala]);
  const s = dados ? semanas(dados) : [];
  const [sel, setSel] = useState(0);
  const max = Math.max(1, ...s.flatMap((w) => w.dias.map((d) => d ?? 0)));
  const total = s.reduce((t, w) => t + w.ativos, 0);
  return (
    <div className="tela com-abas">
      <header className="entre"><div className="cresce"><p className="nota forte">{perfil!.apelido}</p><h1>Sua <em>constância</em></h1></div><a className="icone" href="#/ajustes" aria-label="Seus ajustes"><Icone n="ajustes" /></a></header>
      {ativos.length > 0 && <Escolha classe="chips rola" nome="Ver a constância de" valor={sala} mudar={setOnde} opcoes={[['', 'Meus hábitos'], ...ativos.map((g): [string, string] => [g.sala_id, g.nome])]} />}
      {!dados ? (erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />) : <>
        <section className="cartao"><p className="numero">{total} <small>{total === 1 ? 'dia ativo' : 'dias ativos'}</small></p><p className="claro-txt mini">nas últimas 6 semanas. Dia ativo é dia com pelo menos um hábito {sala ? 'do grupo' : 'seu'}.</p></section>
        <section className="pilha p8"><div className="entre"><h2>Semana a semana</h2><span className="nota">hábitos por dia</span></div>
          <div className="calendario" role="img" aria-label={s.map((w) => `${w.rotulo}: ${plural(w.ativos, 'dia ativo', 'dias ativos')}`).join('; ')}>
            <div className="dias"><span />{['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, k) => <span key={k}>{d}</span>)}<span /></div>
            {s.map((w, k) => <div key={w.rotulo} className={k === sel ? 'dias sel' : 'dias'} onClick={() => setSel(k)}><span>{w.rotulo}</span>
              {w.dias.map((d, j) => <i key={j} className={d === null ? 'falta' : d === 0 ? '' : d >= max ? 'n3' : d * 2 >= max ? 'n2' : 'n1'}>{d || ''}</i>)}<b>{plural(w.ativos, 'dia', 'dias')}</b></div>)}
          </div>
          <div className="passo"><button type="button" className="icone nu" aria-label="Semana anterior" disabled={sel >= s.length - 1} onClick={() => setSel(sel + 1)}><Icone n="volta" t={20} /></button>
            <p aria-live="polite"><strong>{sel === 0 ? 'Esta semana' : `Semana de ${s[sel].rotulo}`}</strong><br />{plural(s[sel].total, 'hábito feito', 'hábitos feitos')}</p>
            <button type="button" className="icone nu" aria-label="Semana seguinte" disabled={sel === 0} onClick={() => setSel(sel - 1)}><Icone n="segue" t={20} /></button></div>
        </section>
      </>}
      <div className="fim pilha p8">
        {banco.contaPorEmail && (anonima || !perfil!.declarou) && <a className="linha-elo" href="#/conta">Guardar meus pontos com um e-mail<Icone n="segue" t={18} /></a>}
        {grupo?.estado === 'ativa' && <a className="linha-elo" href="#/convidar">Convidar para {grupo.nome}<Icone n="segue" t={18} /></a>}
        <a className="linha-elo" href="#/criar">{grupos.length ? 'Criar outro grupo' : 'Criar um grupo'}<Icone n="segue" t={18} /></a>
        {grupos.length > 0 && <a className="linha-elo" href="#/">Entrar com um código<Icone n="segue" t={18} /></a>}
        {perfil!.admin && <a className="linha-elo" href="#/painel">Painel de constância<Icone n="segue" t={18} /></a>}
      </div>
    </div>
  );
}

export function Ajustes() {
  const { perfil, sessao, anonima, recarregar, avisar } = useApp();
  const [apelido, setApelido] = useState(perfil!.apelido);
  const [janela, setJanela] = useState<'' | 'apagar' | 'sair'>('');
  const [ocupada, rodar] = useAcao();
  return (
    <div className="tela">
      <Topo voltar="/voce">Seus <em>ajustes</em></Topo>
      <form className="pilha p8" onSubmit={(e) => { e.preventDefault(); void rodar(async () => { await banco.criarPerfil(apelido); await recarregar(); avisar('Apelido trocado.'); }); }}>
        <label htmlFor="apelido">Seu apelido</label><div className="lado"><input id="apelido" maxLength={24} value={apelido} onChange={(e) => setApelido(e.target.value)} /><button className="cheio curto" disabled={ocupada || !apelido.trim() || apelido.trim() === perfil!.apelido}>Salvar</button></div>
      </form>
      <section className="bloco"><strong>Sua conta</strong><p className="nota">{anonima ? `Seus pontos estão guardados só neste navegador. Se você limpar os dados dele ou trocar de celular, eles se perdem. No iPhone, ficar vários dias sem abrir também pode apagar.${banco.contaPorEmail ? '' : ' Guardar com e-mail chega em breve.'}` : `Guardada com ${sessao?.user.email}.`}</p>{anonima && banco.contaPorEmail && <a className="botao claro" href="#/conta">Guardar com um e-mail</a>}</section>
      <div className="fim pilha p8">
        {!anonima && <button type="button" className="claro" onClick={() => setJanela('sair')}>Sair deste celular</button>}
        <button type="button" className="elo" onClick={() => setJanela('apagar')}>Apagar minha conta e meus dados</button>
      </div>
      {janela === 'sair' && <Confirmar titulo="Sair deste celular?" texto="Sua conta continua guardada. Para voltar, entre com o seu e-mail." sim="Sair" ocupada={ocupada} fechar={() => setJanela('')} fazer={() => void rodar(async () => { await banco.sairDoAparelho(); ir('/'); })} />}
      {janela === 'apagar' && <Confirmar titulo="Apagar tudo?" texto="Seus registros, fotos e pontos são apagados agora e não dá para recuperar. Os grupos que você criou passam para a participante mais antiga; se só tiver você, somem." sim="Apagar para sempre" ocupada={ocupada} fechar={() => setJanela('')} fazer={() => void rodar(async () => { await banco.apagarConta(); ir('/'); })} />}
    </div>
  );
}

export function Gerir() {
  const { grupo, perfil, recarregar: recarregarApp, avisar, esquecer } = useApp();
  const sala = grupo!.sala_id;
  const { dados, erro, recarregar } = useDados(async () => {
    const [r, gente, proximos, sugestoes] = await Promise.all([banco.resumo(sala), banco.ranking(sala, null), banco.habitosDaProxima(sala), banco.sugestoes()]);
    return { r, gente, proximos, sugestoes };
  }, [sala]);
  const [itens, setItens] = useState<banco.Item[] | null>(null);
  const [janela, setJanela] = useState<null | 'sair' | 'codigo' | banco.Linha>(null);
  const [ocupada, rodar] = useAcao();
  if (!dados) return <div className="tela"><Topo voltar="/grupo">Ajustes do <em>grupo</em></Topo>{erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />}</div>;
  const { r, gente, proximos, sugestoes } = dados;
  const lista = itens ?? proximos;
  const foto = (l: { chave?: string; modo: string }[]) => l.map((h) => `${h.chave}:${h.modo}`).sort().join();
  const marcada = foto(proximos) !== foto(r.por_habito ?? []);
  const fechar = () => setJanela(null);
  return (
    <div className="tela">
      <Topo voltar="/grupo">Ajustes do <em>grupo</em></Topo>
      {r.sou_criadora ? <>
        <EditorDeHabitos itens={lista} mudar={setItens} sugestoes={sugestoes} />
        <p className="nota">{marcada ? 'Já existe uma mudança marcada: esta é a lista que vale a partir de segunda.' : 'A mudança vale a partir da próxima segunda, para a meta desta semana não mudar no meio.'}</p>
        {itens && <button type="button" className="cheio" disabled={ocupada || !itens.length} onClick={() => rodar(async () => { await banco.definirHabitos(sala, itens); await recarregar(); setItens(null); avisar('Salvo. Vale a partir de segunda.'); })}>Salvar para segunda</button>}
        {itens && <button type="button" className="claro" onClick={() => setItens(null)}>Descartar</button>}
      </> : <section className="bloco"><strong>Hábitos do grupo</strong><p className="nota">{(r.por_habito ?? []).map((h) => h.nome).join(', ')}. Quem escolhe é quem criou o grupo.{marcada && ` A partir de segunda: ${proximos.map((h) => h.nome).join(', ')}.`}</p></section>}
      <section className="pilha p8"><h2>{plural(gente.length, 'participante', 'participantes')}</h2><ul className="habitos">{gente.map((p) => <li key={p.usuaria_id}><Inicial nome={p.apelido} /><strong className="cresce">{p.usuaria_id === perfil!.id ? `${p.apelido} (você)` : p.apelido}</strong>{r.sou_criadora && p.usuaria_id !== perfil!.id && <button type="button" className="claro curto" aria-label={`Remover ${p.apelido}`} onClick={() => setJanela(p)}>Remover</button>}</li>)}</ul></section>
      <div className="fim pilha p8">
        <a className="linha-elo" href="#/convidar">Convite e quem pode entrar<Icone n="segue" t={18} /></a>
        {r.sou_criadora && <button type="button" className="claro" onClick={() => setJanela('codigo')}>Trocar o código do convite</button>}
        <button type="button" className="elo" onClick={() => setJanela('sair')}>Sair do grupo</button>
      </div>
      {janela === 'codigo' && <Confirmar titulo="Trocar o código?" texto="O link e o código atuais param de funcionar. Quem já entrou continua no grupo." sim="Trocar código" ocupada={ocupada} fechar={fechar} fazer={() => void rodar(async () => { await banco.trocarCodigo(sala); fechar(); ir('/convidar'); })} />}
      {janela === 'sair' && <Confirmar titulo={`Sair de ${r.nome}?`} texto={r.participantes === 1 ? 'Só tem você no grupo, então ele será apagado.' : r.sou_criadora ? 'Seus pontos deixam de contar na meta. A participante mais antiga passa a cuidar do grupo.' : 'Seus pontos deixam de contar na meta do grupo.'} sim="Sair do grupo" ocupada={ocupada} fechar={fechar} fazer={() => void rodar(async () => { await banco.sairDoGrupo(sala); esquecer(sala); ir('/grupo'); await recarregarApp(true); })} />}
      {janela && typeof janela === 'object' && <Confirmar titulo={`Remover ${janela.apelido}?`} texto={`Ela deixa de ver o grupo e os pontos dela saem da meta. ${r.entrada === 'aberta' ? 'Com o link atual ela consegue entrar de novo na hora: troque o código depois de remover.' : 'Com o link atual ela pode pedir para entrar de novo, e você decide.'}`} sim="Remover" ocupada={ocupada} fechar={fechar} fazer={() => void rodar(async () => { await banco.remover(sala, janela.usuaria_id); fechar(); await recarregar(); })} />}
    </div>
  );
}

export function Painel() {
  const { dados, erro, recarregar } = useDados(banco.painel, []);
  if (!dados) return <div className="tela larga"><Topo voltar="/voce">Painel de constância</Topo>{erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />}</div>;
  const { resumo: r, semanas: ss, grupos } = dados;
  return (
    <div className="tela larga">
      <Topo voltar="/voce">Painel de constância</Topo>
      <p className="nota">Quem continua ativa, semana a semana. A meta é 50% ou mais na 6ª semana.</p>
      <div className="numeros">
        <section className="cartao"><p className="claro-txt">Ativas na 6ª semana</p><p className="numero">{r.pct_semana6 === null ? 'Sem dados' : `${r.pct_semana6}%`}</p></section>
        <section className="bloco"><p className="nota">Ativas nos últimos 7 dias</p><p className="numero">{r.ativas_7d} <small>de {r.participantes}</small></p></section>
        <section className="bloco"><p className="nota">Grupos esfriando</p><p className="numero">{r.esfriando} <small>de {r.grupos}</small></p></section>
      </div>
      <section className="bloco"><h2>Quantas continuam, por semana do grupo</h2><div className="colunas">{ss.map((s) => { const p = s.participantes ? Math.round((s.ativas / s.participantes) * 100) : null; return <div key={s.semana}><span>{p === null ? '–' : `${p}%`}</span><i style={{ height: `${(p ?? 0) * 1.4}px` }} /><small>sem {s.semana}</small></div>; })}</div></section>
      <section className="bloco rola-x"><h2>Grupos</h2><table><thead><tr><th>Grupo</th><th>Pessoas</th><th>Ativas</th><th>Meta</th><th>Semana</th><th>Sinal</th></tr></thead>
        <tbody>{grupos.map((g) => <tr key={g.sala_id}><th>{g.nome}</th><td>{g.participantes}</td><td>{g.ativas_7d}</td><td>{g.pontos} de {g.meta}</td><td>{g.semana_de_vida}</td><td>{g.esfriando ? <span className="etiqueta escura">Esfriando</span> : <span className="etiqueta">No ritmo</span>}</td></tr>)}</tbody></table></section>
    </div>
  );
}
