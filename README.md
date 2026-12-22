# App de hábitos em grupo

Protótipo da primeira versão de um app em que grupos de amigos somam treinos e hábitos para bater uma meta semanal juntos. Nome provisório nas telas: **junto**.

Fase atual: protótipo navegável, sem código de app ainda.

## Ver o protótipo

**Link navegável, abre em qualquer celular ou computador:**
https://matheus-batista-studio.github.io/app-habitos-em-grupo/

Nesse link as telas conversam entre si: marcar a água ou registrar o treino muda a meta do grupo, o ranking e a constância. O botão "Telas" no topo pula para qualquer tela e recomeça do zero.

Para editar o desenho das telas, existe o canvas: https://claude.ai/artifact/39Tnub7cDypJvEBKA8eXSh (privado da conta que o criou).

## Como o link é montado

- `prototipo/` guarda a fonte de cada tela, no formato do canvas. Esses arquivos não abrem sozinhos no navegador.
- `ferramentas/build.py` junta as telas com `ferramentas/shell.html` e gera o `index.html` da raiz, que é o que o link mostra.
- Para atualizar: altere a tela em `prototipo/`, rode `python3 ferramentas/build.py` e envie o `index.html` novo.

## Telas

| Arquivo | Tela |
|---|---|
| `Main.dc.html` | Convite para o grupo |
| `Home.dc.html` | Grupo, com a meta da semana |
| `CheckinTreino.dc.html` | Check-in de treino com foto |
| `Feito.dc.html` | Treino registrado |
| `Ranking.dc.html` | Ranking da semana (geral, treino, água) |
| `Voce.dc.html` | Constância pessoal |
| `CriarGrupo.dc.html` | Criar grupo |
| `Convidar.dc.html` | Convidar |
| `Painel.dc.html` | Painel de constância (para os fundadores) |
| `canvas.json` | Posição das telas no canvas |

## Escopo da primeira versão

- Criar grupo e convidar por link
- Duas categorias separadas: treino e água
- Check-in com foto no treino e um toque na água
- 1 ponto por dia ativo em cada categoria, com teto diário
- Meta semanal do grupo em destaque, ranking em segundo plano
- Ranking que recomeça toda semana
- Painel de constância: quantas pessoas continuam ativas por semana

Fica para depois: salas abertas com desconhecidos, alimentação e sono, integração com relógio, pagamento, área para nutricionistas e personal.

## Decisões ainda em aberto

- Nome e identidade visual (o visual atual é uma primeira proposta)
- Entrada sem senha, com conta criada depois do primeiro check-in
- Fórmula da meta do grupo: pessoas × dias ativos × categorias
- "Dar força" a outra pessoa, que entrou para deixar as telas mais divertidas
- Como o app ganha dinheiro

## Limites do protótipo

- Pessoas, grupos e números são de exemplo.
- Cada tela guarda o próprio estado: o que se faz em uma não aparece nas outras.
- A câmera e o envio pelo WhatsApp são simulados.

## Sucesso da primeira versão

Constância: pelo menos metade das pessoas ainda ativa na sexta semana de uso.
