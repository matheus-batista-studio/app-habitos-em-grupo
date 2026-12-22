import re, json, io
import os
AQUI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(AQUI, '..', 'prototipo', '')
GRUPOS = [('Entrada A: quem recebe um convite', ['Main','Home','CheckinTreino','Feito','CriarConta']),
          ('Entrada B: quem organiza', ['Entrada','CriarGrupo','Convidar']),
          ('Dia a dia', ['Ranking','Voce']),
          ('Só para vocês, fora do app', ['Painel'])]
NAMES = [n for _, ns in GRUPOS for n in ns]
LABEL = {'Main':'Convite','Home':'Grupo','CheckinTreino':'Check-in de treino','Feito':'Treino registrado','Ranking':'Ranking da semana','Voce':'Sua constância','CriarGrupo':'Criar grupo','Convidar':'Convidar','Painel':'Painel de constância','Entrada':'Boas-vindas','CriarConta':'Criar conta e lembrete'}
HASH = {'Main':'convite','Home':'grupo','CheckinTreino':'checkin','Feito':'feito','Ranking':'ranking','Voce':'voce','CriarGrupo':'criar','Convidar':'convidar','Painel':'painel','Entrada':'boas-vindas','CriarConta':'conta'}

def rep(s, a, b, n=1):
    assert s.count(a) >= 1, ('faltou', a[:60])
    return s.replace(a, b) if n == 0 else s.replace(a, b, n)

HOME_JS = r'''comps.Home = new (class extends DCLogic {
state = { forcas: {} };
renderVals() {
const forcas = (this.state && this.state.forcas) || {};
const t = 16 + (app.treino ? 1 : 0);
const a = 13 + (app.agua ? 1 : 0);
const meus = 4 + (app.treino ? 1 : 0) + (app.agua ? 1 : 0);
const pos = 1 + [8, 7, 6, 2, 2].filter((p) => p > meus).length;
const feed = [['Bia', 'treinou', 'Musculação, 06:10', '#FDE7D8'], ['Rafa', 'bebeu água', 'Hoje, 07:42', '#DCE7FD']];
return {
total: t + a, treinoPts: t, aguaPts: a, faltam: 48 - t - a,
treinoW: (t / 48 * 100).toFixed(1) + '%', aguaW: (a / 48 * 100).toFixed(1) + '%',
treinoMsg: app.treino ? 'Feito hoje, +1 no grupo' : 'Bora? Falta o de hoje',
posMsg: 'Você está em ' + pos + 'º na semana',
done: !!app.agua, pending: !app.agua,
beber: () => { app.agua = true; draw(); },
desfazer: () => { app.agua = false; draw(); },
feed: feed.map((f, i) => {
const on = !!forcas[f[0]];
return { nome: f[0], inicial: f[0].charAt(0), verbo: f[1], detalhe: f[2], cor: f[3],
linha: i === feed.length - 1 ? '0' : '1px solid #E3E7EF', on: on,
rotulo: on ? 'Força enviada' : 'Dar força', bg: on ? '#16203A' : '#FFFFFF', fg: on ? '#FFFFFF' : '#16203A', bd: on ? '#16203A' : '#C5CCDA',
forca: () => this.setState({ forcas: Object.assign({}, forcas, { [f[0]]: !on }) }) };
})
};
}
})();'''

FEITO_JS = r'''comps.Feito = new (class extends DCLogic {
renderVals() {
const a = 13 + (app.agua ? 1 : 0);
return { total: 17 + a, aguaPts: a, faltam: 48 - 17 - a, aguaW: (a / 48 * 100).toFixed(1) + '%',
ir1: app.conta ? 'Home.dc.html' : 'CriarConta.dc.html', rot1: app.conta ? 'Voltar ao grupo' : 'Guardar meus pontos',
ir2: app.conta ? 'Ranking.dc.html' : 'Home.dc.html', rot2: app.conta ? 'Ver ranking da semana' : 'Agora não, voltar ao grupo' };
}
})();'''

tpls, styles, logic = [], {}, []
for n in NAMES:
    s = io.open(SRC + n + '.dc.html', encoding='utf-8').read()
    css = re.search(r'<helmet>.*?<style>(.*?)</style>', s, re.S).group(1).strip()
    body = re.search(r'</helmet>(.*?)</x-dc>', s, re.S).group(1).strip()
    js = re.search(r'<script type="text/x-dc"[^>]*>(.*?)</script>', s, re.S).group(1).strip()
    if n == 'Home':
        body = rep(body, '<div style="width: 33.3%; background: #FF8A3D"></div>', '<div style="width: {{treinoW}}; background: #FF8A3D"></div>')
        body = rep(body, 'Treino 16 pontos', 'Treino {{treinoPts}} pontos')
        body = rep(body, '</span>Treino 16</span>', '</span>Treino {{treinoPts}}</span>')
        body = rep(body, 'Bora? Falta o de hoje', '{{treinoMsg}}')
        body = rep(body, 'Você está em 4º na semana', '{{posMsg}}')
        js = HOME_JS
    elif n == 'Feito':
        body = rep(body, '">30 <span', '">{{total}} <span')
        body = rep(body, 'Treino 17 pontos, água 13 pontos', 'Treino 17 pontos, água {{aguaPts}} pontos')
        body = rep(body, '<div style="width: 27.1%; background: #7FB0FF"></div>', '<div style="width: {{aguaW}}; background: #7FB0FF"></div>')
        body = rep(body, 'Faltam 18 pontos', 'Faltam {{faltam}} pontos')
        body = rep(body, '<a href="CriarConta.dc.html"', '<a href="{{ ir1 }}"')
        body = rep(body, '>Guardar meus pontos</a>', '>{{ rot1 }}</a>')
        body = rep(body, '<a href="Home.dc.html"', '<a href="{{ ir2 }}"')
        body = rep(body, '>Agora não, voltar ao grupo</a>', '>{{ rot2 }}</a>')
        js = FEITO_JS
    else:
        assert js.startswith('class Component extends DCLogic {') and js.endswith('}')
        js = 'comps.%s = new (class extends DCLogic {' % n + js[len('class Component extends DCLogic {'):] + ')();'
        if n == 'CriarConta':
            js = rep(js, 'seguir: () => this.setState({ passo: 2 }),', 'seguir: () => { app.conta = true; this.setState({ passo: 2 }); },')
        if n == 'Ranking':
            js = rep(js, "['Você', 2, 2]", "['Você', 2 + (app.treino ? 1 : 0), 2 + (app.agua ? 1 : 0)]")
        if n == 'Voce':
            js = rep(js, "['Esta', 'bb-....']", "['Esta', 'bb-' + (app.treino && app.agua ? 'b' : app.treino ? 't' : app.agua ? 'a' : '.') + '...']")
            js = rep(js, "return {\nsel: {", "return {\ndiasAtivos: 20 + (app.treino || app.agua ? 1 : 0),\nsel: {")
            body = rep(body, '">20 <span', '">{{ diasAtivos }} <span')
    assert '</template>' not in body and '</script>' not in js
    tpls.append('<template id="t-%s">\n%s\n</template>' % (n, body))
    styles[n] = css
    logic.append(js)

menu = '\n'.join('<h2>%s</h2>\n' % g + '\n'.join('<button type="button" data-tela="%s">%s</button>' % (n, LABEL[n]) for n in ns) for g, ns in GRUPOS)
shell = io.open(os.path.join(AQUI, 'shell.html'), encoding='utf-8').read()
out = (shell.replace('/*MENU*/', menu).replace('<!--TEMPLATES-->', '\n'.join(tpls))
       .replace('/*STYLES*/', json.dumps(styles, ensure_ascii=False)).replace('/*HASH*/', json.dumps(HASH))
       .replace('/*LOGIC*/', '\n'.join(logic)))
io.open(os.path.join(AQUI, '..', 'index.html'), 'w', encoding='utf-8').write(out)
print('ok', len(out))
