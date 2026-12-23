# App de hábitos em grupo

Protótipo da primeira versão de um app em que grupos de amigas somam treinos e hábitos para bater uma meta semanal juntas. É uma comunidade feminina. Nome nas telas: **Girlies**.

Fase atual: versão de teste do app, ligada ao banco, em https://matheus-batista-studio.github.io/app-habitos-em-grupo/teste/ (código em `app/`, banco em `supabase/`). O protótipo continua na raiz.

## Ver o protótipo

**Link navegável, abre em qualquer celular ou computador:**
https://matheus-batista-studio.github.io/app-habitos-em-grupo/

Nesse link as telas conversam entre si: marcar a água ou registrar o treino muda a meta do grupo, o ranking e a constância. O botão "Telas" no topo pula para qualquer tela e recomeça do zero.

Para editar o desenho das telas, existe o canvas: https://claude.ai/artifact/39Tnub7cDypJvEBKA8eXSh (privado da conta que o criou).

## Como o link é montado

- `prototipo/` guarda a fonte de cada tela, no formato do canvas. Esses arquivos não abrem sozinhos no navegador.
- `ferramentas/build.py` junta as telas com `ferramentas/shell.html` e gera o `index.html` da raiz, que é o que o link mostra.
- Para atualizar: altere a tela em `prototipo/`, rode `python3 ferramentas/build.py` e envie o `index.html` novo.

## Telas, na ordem do app

O app tem duas portas de entrada. Quem recebe um convite já cai no grupo; quem chega sozinho começa pelas boas-vindas.

| Ordem | Arquivo | Tela |
|---|---|---|
| A1 | `Main.dc.html` | Convite para o grupo (só o apelido, sem senha) |
| A2 | `Home.dc.html` | Grupo, com a meta da semana |
| A3 | `CheckinTreino.dc.html` | Check-in de treino com foto (pede a câmera na primeira vez) |
| A4 | `Feito.dc.html` | Treino registrado |
| A5 | `CriarConta.dc.html` | Criar conta e escolher o lembrete, depois do primeiro check-in |
| B1 | `Entrada.dc.html` | Boas-vindas, para quem chega sem convite |
| B2 | `CriarGrupo.dc.html` | Criar grupo e escolher até 4 hábitos, cada um por toque ou foto |
| B3 | `Convidar.dc.html` | Convidar |
| Dia a dia | `MeusHabitos.dc.html` | Meus hábitos: a sala só da pessoa, sem ranking |
| Dia a dia | `NovoHabito.dc.html` | Novo hábito: sugestões ou hábito livre, toque ou foto, lembrete |
| Dia a dia | `Ranking.dc.html` | Ranking da semana (geral, treino, água) |
| Dia a dia | `Voce.dc.html` | Constância, alternando entre Meus hábitos e o grupo |
| Fora do app | `Painel.dc.html` | Painel de constância, só para os fundadores |
| | `canvas.json` | Posição das telas no canvas |

## Escopo da primeira versão

- Criar grupo e convidar por link
- Comunidade feminina de wellness: os hábitos vão além do treino
- Cada grupo escolhe até 4 hábitos, de uma lista de sugestões ou livres
- Cada hábito é registrado por um toque ou por foto, à escolha
- Meus hábitos: uma sala só da pessoa, com o mesmo motor do grupo, sem ranking e sem limite de 4
- Hábito que está nos dois lugares vale nos dois com um registro só
- 1 ponto por dia ativo em cada hábito, com teto diário
- Meta semanal do grupo em destaque, ranking em segundo plano
- Ranking que recomeça toda semana
- Painel de constância: quantas pessoas continuam ativas por semana

Fica para depois: salas abertas com desconhecidas, integração com relógio, pagamento, área para nutricionistas e personal.

## Decisões ainda em aberto

- Conferir se o nome Girlies está livre (lojas de app, domínio e registro de marca)
- Identidade visual: listras cherry `#670626` e blush `#E8B7C2`, Poppins nos textos e Playfair Display itálica nas palavras de destaque
- Entrada sem senha, com conta criada depois do primeiro check-in
- Fórmula da meta do grupo: pessoas × dias ativos × hábitos do grupo
- Regra de entrada da comunidade só de mulheres
- Se o hábito repetido em Meus hábitos e no grupo vale mesmo nos dois com um registro
- "Dar força" a outra pessoa, que entrou para deixar as telas mais divertidas
- Como o app ganha dinheiro

## Limites do protótipo

- Pessoas, grupos e números são de exemplo.
- No canvas, cada tela guarda o próprio estado; no link navegável as telas conversam entre si.
- A câmera e o envio pelo WhatsApp são simulados.

## Sucesso da primeira versão

Constância: pelo menos metade das pessoas ainda ativa na sexta semana de uso.
