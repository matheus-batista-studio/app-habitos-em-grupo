import { useState } from 'react';
import { ir, useAcao, useApp, useDados } from './app';
import * as banco from './banco';
import { lerCodigo, linkDoConvite, mostrarCodigo, plural } from './regras';
import { EditorDeHabitos, Escolha, Espera, Falha, Faixa, Topo } from './ui';

export function Entrada() {
  const { perfil } = useApp();
  const [aberto, setAberto] = useState(false);
  const [codigo, setCodigo] = useState('');
  return (
    <div className="tela sem-margem">
      <div className="listras capa"><div className="selo pop"><span className="marca">Girlies</span><span className="lema">comunidade feminina de wellness</span></div></div>
      <div className="folha">
        <h1 className="grande">Criar hábito é mais fácil <em>juntas</em></h1>
        <p className="apoio">Monte um grupo com as amigas, escolham os hábitos, do treino à leitura, e batam a meta da semana. Nenhuma fica para trás.</p>
        <div className="fim pilha">
          <button type="button" className="cheio" onClick={() => ir('/criar')}>Criar meu grupo</button>
          {aberto ? (
            <form className="pilha p8" onSubmit={(e) => { e.preventDefault(); const c = lerCodigo(codigo); if (c) ir(`/convite/${c}`); }}>
              <label htmlFor="codigo">Código do grupo</label>
              <div className="lado"><input id="codigo" autoFocus autoComplete="off" autoCapitalize="characters" placeholder="Ex.: ABC 234" value={codigo} onChange={(e) => setCodigo(e.target.value)} /><button className="cheio curto">Entrar</button></div>
            </form>
          ) : <button type="button" className="claro" onClick={() => setAberto(true)}>Tenho um código</button>}
          {perfil ? <a className="elo" href="#/meus">Voltar para Meus hábitos</a> : banco.contaPorEmail && <a className="elo" href="#/entrar">Já tenho conta</a>}
        </div>
      </div>
    </div>
  );
}

export function TelaConvite({ codigo }: { codigo: string }) {
  const { perfil, abrirConvite, recarregar, escolher } = useApp();
  const { dados: c, erro, recarregar: tentar } = useDados(async () => { await banco.garantirSessao(); return banco.verConvite(codigo); }, [codigo]);
  const [nome, setNome] = useState('');
  const [ocupada, rodar] = useAcao();
  const sair = () => { abrirConvite(null); ir('/'); };
  if (!c) return <div className="tela escura topo-faixa"><Faixa />{erro ? <><Falha texto={erro} tentar={tentar} /><button type="button" className="claro" onClick={sair}>Ir para o início</button></> : <Espera />}</div>;
  const entrar = () => rodar(async () => {
    if (!perfil) await banco.criarPerfil(nome);
    const r = await banco.entrar(codigo);
    escolher(r.sala_id);
    await recarregar(true);
    abrirConvite(null);
    ir('/grupo');
  });
  const mostra = nome.trim();
  return (
    <div className="tela escura sem-margem">
      <Faixa />
      <div className="convite">
        <div className="entre"><span className="marca">Girlies</span><button type="button" className="elo-claro" onClick={sair}>Agora não</button></div>
        <div><p className="claro-txt">Você foi chamada para</p><h1 className="enorme">{c.nome}</h1></div>
        <div className="lado centro">
          <div className="rostos" aria-hidden="true">{(c.iniciais ?? []).map((x, k) => <span key={k}>{x}</span>)}</div>
          <p className="claro-txt">{c.participantes === 1 ? '1 pessoa já está no grupo' : `${c.participantes} pessoas já estão no grupo`}</p>
        </div>
        <ul className="promessas">
          {c.habitos.map((h) => <li key={h.nome}><strong>{h.nome}</strong><span>{h.modo === 'foto' ? 'Uma foto tirada na hora. Vale 1 ponto por dia.' : 'Um toque. Vale 1 ponto por dia.'}</span></li>)}
          <li><strong>Os pontos de todas se somam.</strong><span>A meta da semana é do grupo, não só sua.</span></li>
        </ul>
      </div>
      <form className="folha" onSubmit={(e) => { e.preventDefault(); void entrar(); }}>
        {!perfil && <><label htmlFor="apelido">Como o grupo te chama?</label>
          <input id="apelido" autoComplete="nickname" maxLength={24} placeholder="Seu nome ou apelido" value={nome} onChange={(e) => setNome(e.target.value)} /></>}
        <button className="cheio" disabled={ocupada || (!perfil && !mostra)}>{ocupada ? 'Entrando…' : perfil ? `Entrar como ${perfil.apelido}` : mostra ? `Entrar como ${mostra.slice(0, 14)}` : 'Entrar no grupo'}</button>
        <p className="nota meio">{c.entrada === 'aprovacao' ? 'Quem criou o grupo aprova a sua entrada.' : 'Sem senha e sem cadastro.'}</p>
      </form>
    </div>
  );
}

export function CriarGrupo() {
  const { perfil, recarregar, escolher } = useApp();
  const { dados: sugestoes, erro, recarregar: tentar } = useDados(async () => { await banco.garantirSessao(); return banco.sugestoes(); }, []);
  const [apelido, setApelido] = useState('');
  const [nome, setNome] = useState('');
  const [itens, setItens] = useState<banco.Item[]>([{ chave: 'treino', nome: 'Treino', modo: 'foto' }, { chave: 'agua', nome: 'Água', modo: 'toque' }]);
  const [dias, setDias] = useState('4');
  const [ocupada, rodar] = useAcao();
  const voltar = perfil ? '/grupo' : '/';
  if (!sugestoes) return <div className="tela"><Topo voltar={voltar}>Criar <em>grupo</em></Topo>{erro ? <Falha texto={erro} tentar={tentar} /> : <Espera />}</div>;
  const criar = () => rodar(async () => {
    if (!perfil) await banco.criarPerfil(apelido);
    const g = await banco.criarGrupo(nome, Number(dias), itens);
    escolher(g.id);
    await recarregar(true);
    ir('/convidar');
  });
  const falta = !nome.trim() ? 'Dê um nome ao grupo' : !perfil && !apelido.trim() ? 'Diga como te chamam' : !itens.length ? 'Escolha um hábito' : '';
  return (
    <div className="tela">
      <Topo voltar={voltar}>Criar <em>grupo</em></Topo>
      <div className="pilha p8"><label htmlFor="nome-grupo">Nome do grupo</label><input id="nome-grupo" maxLength={40} autoComplete="off" placeholder="Ex.: Turma das 6h" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
      {!perfil && <div className="pilha p8"><label htmlFor="apelido">Como o grupo te chama?</label><input id="apelido" maxLength={24} autoComplete="nickname" placeholder="Seu nome ou apelido" value={apelido} onChange={(e) => setApelido(e.target.value)} /></div>}
      <EditorDeHabitos itens={itens} mudar={setItens} sugestoes={sugestoes} />
      <section className="pilha p8">
        <h2>Meta: dias ativos por pessoa na semana</h2>
        <Escolha classe="quatro" nome="Dias ativos por pessoa" opcoes={['3', '4', '5', '6'].map((n) => [n, n])} valor={dias} mudar={setDias} />
        <p className="nota">Com 6 pessoas, a meta do grupo fica em <strong>{plural(6 * Number(dias) * itens.length, 'ponto', 'pontos')}</strong> por semana. Ela se ajusta sozinha quando alguém entra ou sai.</p>
      </section>
      <button type="button" className="cheio fim" disabled={ocupada || !!falta} onClick={criar}>{ocupada ? 'Criando…' : falta || `Criar ${nome.trim().slice(0, 18)} e convidar`}</button>
    </div>
  );
}

export function Convidar() {
  const { grupo, avisar } = useApp();
  const { dados: r, erro, recarregar } = useDados(() => banco.resumo(grupo!.sala_id), [grupo?.sala_id]);
  const [copiado, setCopiado] = useState(false);
  const [ocupada, rodar] = useAcao();
  if (!r) return <div className="tela"><Topo voltar="/grupo">Convidar <em>amigas</em></Topo>{erro ? <Falha texto={erro} tentar={recarregar} /> : <Espera />}</div>;
  const link = linkDoConvite(location.href, r.codigo);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { avisar('Não consegui copiar. Segure o dedo no link para copiar.'); }
  };
  const zap = `https://wa.me/?text=${encodeURIComponent(`Bora juntas? Entra no grupo ${r.nome}, é rapidinho: ${link}`)}`;
  return (
    <div className="tela">
      <Topo voltar="/grupo">Convidar <em>amigas</em></Topo>
      <section className="cartao"><p className="claro-txt">Código de {r.nome}</p><p className="codigo">{mostrarCodigo(r.codigo)}</p><p className="claro-txt quebra">{link}</p></section>
      <button type="button" className="cheio" onClick={copiar}>{copiado ? 'Link copiado' : 'Copiar link do convite'}</button>
      <a className="botao claro" href={zap} target="_blank" rel="noopener noreferrer">Enviar pelo WhatsApp</a>
      {r.sou_criadora && <section className="pilha p8"><h2>Quem pode entrar</h2>
        <Escolha classe="opcoes" nome="Quem pode entrar" valor={r.entrada} mudar={(v) => { if (!ocupada) void rodar(async () => { await banco.definirEntrada(grupo!.sala_id, v); await recarregar(); }); }}
          opcoes={[['aprovacao', <><strong>Só com a sua aprovação</strong><span>O pedido aparece na tela do grupo e você aceita</span></>], ['aberta', <><strong>Qualquer pessoa com o link</strong><span>Entra na hora</span></>]]} />
      </section>}
      <p className="nota">Versão de teste: convide só quem sabe que é teste.</p>
      <button type="button" className="cheio fim" onClick={() => ir('/grupo')}>Ir para o grupo</button>
    </div>
  );
}

export function Conta({ entrada }: { entrada: boolean }) {
  const { anonima, perfil, recarregar } = useApp();
  const [email, setEmail] = useState('');
  const [mulher, setMulher] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [ocupada, rodar] = useAcao();
  const voltar = entrada ? '/' : '/voce';
  const caixa = <label className="marcar"><input type="checkbox" checked={mulher} onChange={(e) => setMulher(e.target.checked)} />Sou mulher e tenho 18 anos ou mais.</label>;
  if (!entrada && !anonima) return (
    <div className="tela">
      <Topo voltar={voltar}>Sua <em>conta</em></Topo>
      {perfil?.declarou ? <p className="apoio">Sua conta está guardada. Se trocar de celular, entre com o seu e-mail.</p> : <>
        <p className="apoio">E-mail confirmado. Falta só um passo para guardar a conta.</p>{caixa}
        <button type="button" className="cheio" disabled={!mulher || ocupada} onClick={() => rodar(async () => { await banco.confirmarConta(); await recarregar(); ir('/voce'); })}>Guardar minha conta</button></>}
    </div>
  );
  return (
    <div className="tela">
      <Topo voltar={voltar}>{entrada ? <>Já tenho <em>conta</em></> : <>Guarde seus <em>pontos</em></>}</Topo>
      {enviado ? <div className="pilha"><p className="apoio">Enviamos um link para <strong>{email.trim()}</strong>. Abra o e-mail neste celular e toque no link.</p><button type="button" className="claro" onClick={() => setEnviado(false)}>Usar outro e-mail</button></div> : (
        <form className="pilha" onSubmit={(e) => { e.preventDefault(); void rodar(async () => { await (entrada ? banco.entrarComEmail(email.trim()) : banco.guardarComEmail(email.trim())); setEnviado(true); }); }}>
          <p className="apoio">{entrada ? 'Digite o e-mail da sua conta. A gente manda um link para entrar, sem senha.' : 'Por enquanto seus pontos estão só neste celular. Com um e-mail você não perde nada se trocar de aparelho. Sem senha para decorar.'}</p>
          <label htmlFor="email">Seu e-mail</label>
          <input id="email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {!entrada && caixa}
          <button className="cheio" disabled={ocupada || !email.trim() || (!entrada && !mulher)}>{ocupada ? 'Enviando…' : 'Receber link por e-mail'}</button>
        </form>)}
    </div>
  );
}
