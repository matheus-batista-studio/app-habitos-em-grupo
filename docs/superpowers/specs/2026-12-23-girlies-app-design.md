# Girlies: desenho da primeira versão do app

Data: 23 de dezembro de 2026
Situação: aguardando aprovação do Mateus
Protótipo de referência: https://matheus-batista-studio.github.io/app-habitos-em-grupo/ (telas em `prototipo/`)

## 1. Intenção e porquê

Girlies é uma comunidade feminina de wellness. Mulheres montam um grupo com as amigas, escolhem os hábitos que querem manter (treino, água, leitura, o que fizer sentido) e batem juntas uma meta semanal. Cada uma também tem uma sala só sua, "Meus hábitos".

O porquê: quem está começando desanima sozinha. Os apps que existem ou são de treino com ranking que premia quem já é disciplinada, ou são de hábitos individuais. A aposta é que a meta somada do grupo, com ranking em segundo plano e que zera toda semana, segura mais gente por mais tempo.

A primeira versão existe para responder uma pergunta: os grupos continuam ativos? A régua é pelo menos metade das participantes ainda ativa na sexta semana do grupo.

Quem decide: Mateus (desenvolvimento, operação, jurídico) e Nicolle (marca, marketing, financeiro).

## 2. Objetivos, não objetivos e o que seria fracasso

**Objetivos**

- Entrar num grupo por link em menos de um minuto, sem criar conta antes.
- Registrar um hábito com um toque ou com uma foto tirada na hora.
- Ver a meta semanal do grupo em destaque e o ranking da semana em segundo plano.
- Ter a sala "Meus hábitos", com os hábitos pessoais e os dos grupos na mesma lista.
- Dar aos fundadores um painel que mostra a constância semana a semana.

**Fora da primeira versão**

- Publicação nas lojas (App Store e Play Store).
- Pagamento e qualquer forma de cobrança.
- Salas abertas com desconhecidas e busca de grupos.
- Integração com relógio e apps de saúde.
- Área para nutricionista ou personal, e qualquer prescrição.
- Chat dentro do grupo.
- Entrar com Apple (exige conta paga de desenvolvedor na Apple).
- Outros idiomas e outros países.

**Seria fracasso, mesmo funcionando**

- Ranking que humilha quem começou depois ou faltou uma semana.
- Foto de alguém aparecer para quem não é do grupo.
- O app sugerir suplemento, dose ou dieta.
- Exigir conta antes de a pessoa sentir o valor.
- Notificação insistente: no máximo um lembrete por hábito por dia, só se ela pediu.

## 3. Restrições

- Só Brasil, só português.
- Mateus não programa: quem constrói é o Claude, com Mateus criando contas e aprovando.
- Custo perto de zero até haver grupos reais.
- Nada de servidor para manter: sem VPS.
- Projeto pessoal, separado da Wertx: contas próprias de Cloudflare e Supabase, repositório na organização `matheus-batista-studio`.
- O link do protótipo precisa continuar no ar enquanto o app não tiver domínio.

## 4. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **A. App web instalável + Supabase + Cloudflare (escolhida)** | Entra por link, sem loja. Banco, login e fotos prontos. Sem servidor para manter. | No iPhone o lembrete só funciona depois de adicionar o app à tela de início. |
| B. App web instalável + servidor próprio na VPS | Controle total, usa infraestrutura existente. | Login, banco, fotos e backup por conta do Mateus. A VPS está sem folga de memória, em conta de terceiro e é da Wertx. |
| C. App nativo nas lojas + Supabase | Lembrete e câmera sem atrito, presença nas lojas. | Contas de desenvolvedor, revisão a cada versão, e o convite deixa de ser "toque e entre". |

Mateus escolheu a A em 23/12/2026. Motivo: a primeira versão precisa medir constância com grupos reais o quanto antes, e o convite por link é o centro do produto. Se a constância aparecer, a mesma base de dados serve a um app nativo depois.

## 5. Como o produto funciona

### 5.1 Salas

- **Meus hábitos** é a sala pessoal. Toda usuária tem uma, criada automaticamente. Só ela vê. Não tem ranking, convite nem limite de 4 hábitos (teto técnico de 20).
- **Grupo** é a sala com mais gente. Tem nome, até 4 hábitos, meta de dias por semana, link de convite, ranking e feed.
- Uma usuária pode estar em vários grupos.

Nas telas, a palavra é "grupo" para a sala compartilhada e "Meus hábitos" para a pessoal.

### 5.2 Hábitos

- Um hábito tem nome, modo de registro (**toque** ou **foto**) e, opcionalmente, um horário de lembrete.
- Ao criar, a pessoa escolhe uma **sugestão** ou escreve um **hábito livre**.
- Sugestões iniciais: Treino, Água, Leitura, Suplementação, Dormir cedo, Alongamento, Meditação, Skincare, Estudar. Cada sugestão tem uma chave fixa (por exemplo `treino`).
- Treino vem com modo foto por padrão; os outros, toque. Quem cria pode trocar.
- Suplementação é um hábito como os outros. O app não recomenda produto nem dose.
- No grupo, só quem criou o grupo escolhe e muda os hábitos. A mudança vale a partir da segunda-feira seguinte, para a meta da semana não mudar no meio.

### 5.3 Registro

- Um registro é: usuária, dia, hábito, e foto quando houver.
- No máximo um registro por usuária, por hábito, por dia.
- O registro pode ser desfeito no mesmo dia.
- A foto é tirada pela câmera dentro do app. A tela não oferece escolher da galeria.
- O dia é contado no horário de Brasília.

### 5.4 Um registro vale em todas as salas

- Hábito vindo de sugestão é o mesmo hábito em qualquer sala. Se "Treino" está em Meus hábitos e em dois grupos, um registro de treino conta nos três.
- Se as salas pedem modos diferentes, o app pede o mais exigente. Um treino registrado só com toque não conta no grupo que pede foto.
- Hábito livre pertence à sala onde foi criado e conta só nela.
- A lista de Meus hábitos mostra os hábitos pessoais e os hábitos dos grupos dela, sem repetir. Os que contam em grupo levam a marca "conta no grupo".

### 5.5 Pontos, meta e ranking

- 1 ponto por usuária, por hábito do grupo, por dia com registro válido.
- A semana vai de segunda a domingo.
- **Meta do grupo** = soma, entre as participantes, de (dias da meta × número de hábitos do grupo). Exemplo: 6 pessoas, 4 dias, 2 hábitos = 48 pontos.
- Quem entra no meio da semana soma à meta só os dias que ainda dá para cumprir. No grupo só contam os registros feitos a partir do dia da entrada.
- Quem sai ou é removida deixa de contar na meta e no ranking da semana.
- A barra da meta para em 100%, mas os pontos continuam contando.
- **Ranking** é por grupo e por semana: total de pontos, com filtro por hábito. Empate divide a posição. Zera toda segunda.
- **Dar força** é uma reação de uma participante ao registro de outra, uma por registro.

### 5.6 Feed do grupo

Mostra os registros do dia das participantes nos hábitos do grupo, com a foto quando houver, e o botão de dar força.

### 5.7 Constância

- Tela "Sua constância" com um seletor: Meus hábitos ou um dos grupos dela.
- Mostra as últimas 6 semanas, dia a dia. Dia ativo é dia com pelo menos um ponto naquela sala.

### 5.8 Convite e entrada

- Cada grupo tem um código e um link. Quem cria escolhe: entra qualquer pessoa com o link, ou só com aprovação dela.
- Quem abre o link informa um apelido e já está no grupo, com uma sessão anônima.
- Quem chega sem convite vê as boas-vindas e pode criar um grupo ou digitar um código. Quem cria um grupo também começa com sessão anônima e informa o apelido.
- "Já tenho conta" leva ao login por Google ou link no e-mail.
- No modo com aprovação, a pessoa fica pendente e não vê o grupo até ser aceita.

### 5.9 Conta

- Depois do primeiro registro, o app convida a guardar os pontos criando a conta: Google ou link enviado por e-mail. Sem senha.
- A sessão anônima vira conta permanente sem perder nada.
- Ao criar a conta, ela confirma que é mulher e que tem 18 anos ou mais, e aceita os termos.
- Sessão anônima sem atividade por 30 dias é apagada com os dados.
- A usuária pode apagar a conta e os dados nas configurações.

### 5.10 Lembretes

- Cada hábito pode ter um horário de lembrete, em hora cheia.
- O lembrete chega como notificação do app. O celular pede a permissão no momento em que ela ativa o primeiro lembrete.
- No iPhone, a notificação só funciona com o app adicionado à tela de início. O app explica esse passo quando ela ativa um lembrete.
- Sem lembrete por e-mail.

### 5.11 Comunidade só de mulheres

- Entra-se por convite de alguém ou criando um grupo. Não há salas abertas.
- Na criação da conta, a pessoa declara ser mulher. Não há verificação de documento.
- Quem criou o grupo pode remover participantes e registros.
- Qualquer participante pode denunciar um registro ou uma pessoa. A denúncia chega por e-mail aos fundadores.

### 5.12 Grupo sem dona

- Qualquer uma pode sair de um grupo.
- Se quem criou sai, a participante mais antiga assume.
- Grupo sem participantes é apagado.
- Limite de 30 participantes por grupo.

### 5.13 Painel de constância

- Página separada do app, só para os fundadores.
- Mostra: participantes ativas por semana de vida do grupo, percentual ativo na sexta semana, grupos esfriando (menos da metade ativa na semana) e a lista de grupos.
- Ativa na semana é quem teve pelo menos um ponto no grupo naquela semana.

## 6. Como é construído

Estas escolhas são do Claude, não foram discutidas item a item com o Mateus.

### 6.1 Peças

- **GitHub** (`matheus-batista-studio/app-habitos-em-grupo`): código e histórico.
- **Cloudflare**, em conta própria do projeto: domínio e hospedagem das telas, publicadas a partir do GitHub. Usar o modo que a Cloudflare recomenda hoje para projetos novos (Workers com arquivos estáticos).
- **Supabase**, projeto novo na região de São Paulo: banco Postgres, login, armazenamento de fotos, funções agendadas.

### 6.2 App

- App web instalável (PWA) em TypeScript, com React e Vite.
- Visual do protótipo: listras cherry `#670626` e blush `#E8B7C2`, Poppins nos textos, Playfair Display itálica nas palavras de destaque.
- Pensado para celular. No computador, mostra a mesma tela centralizada.
- Precisa de internet para registrar. Sem modo offline na primeira versão.

### 6.3 Dados

Tabelas principais (nomes a critério de quem constrói):

- perfis: usuária, apelido, se é anônima, aceite dos termos.
- salas: tipo (pessoal ou grupo), nome, dias da meta, código de convite, modo de entrada, criadora.
- participações: usuária, sala, data de entrada, data de saída.
- hábitos: sala, chave, nome, modo, vigência (desde qual segunda).
- lembretes: usuária, chave do hábito, hora.
- registros: usuária, dia, chave do hábito, caminho da foto. Único por usuária, dia e chave.
- forças: quem deu, em qual registro.
- inscrições de notificação: usuária, dados do aparelho.
- denúncias e administradoras.

Pontos, meta, ranking e constância são calculados no banco a partir dos registros, não gravados. Assim desfazer um registro corrige tudo sozinho.

### 6.4 Segurança e privacidade

- Regras de acesso no próprio banco (RLS): cada uma lê e escreve só o que é dela e o que é dos grupos em que está.
- Sessões anônimas usam o mesmo papel das contas, então as regras precisam distinguir as duas onde importa.
- Fotos em armazenamento privado, entregues por link temporário, só a participantes de salas onde aquele registro conta.
- Foto apagada 30 dias depois do registro. O ponto fica.
- Nenhuma chave secreta no código do app nem no repositório, que é público.

### 6.5 Lembretes

- Notificação web padrão, com o service worker do app.
- Uma função agendada de hora em hora no Supabase envia os lembretes daquela hora para quem ainda não registrou o hábito no dia.

### 6.6 Repositório

- O protótipo continua na raiz (`index.html`, `prototipo/`, `ferramentas/`) enquanto o link dele estiver em uso.
- O app novo fica em `app/` e o banco em `supabase/` (migrações e funções).

### 6.7 Testes

- As regras da seção 5 (pontos, meta, entrada no meio da semana, registro que vale em várias salas, modo mais exigente, ranking com empate) têm testes automáticos escritos antes do código.
- As regras de acesso têm testes: uma usuária de fora não lê fotos nem registros de um grupo.
- Um teste de ponta a ponta cobre: abrir convite, entrar com apelido, registrar, criar conta, ver ranking.
- O banco de testes roda localmente, sem tocar no projeto real.

## 7. O que o Mateus precisa fazer

O Claude não cria contas, não digita senhas e não aceita termos por ele.

1. Criar a conta de Cloudflare do projeto, separada da Wertx.
2. Criar a conta e o projeto no Supabase, região São Paulo.
3. Escolher e registrar o domínio.
4. Criar as credenciais de login com Google no Google Cloud.
5. Autorizar a ligação da Cloudflare com o repositório no GitHub.
6. Criar a conta de um serviço de envio de e-mail, para o link de login e as denúncias. O envio embutido do Supabase só serve para testes.
7. Providenciar termos de uso e política de privacidade.

O plano gratuito do Supabase pausa o projeto depois de uma semana sem uso. Antes de abrir para grupos reais, passar para o plano pago.

## 8. Decisões do Claude para o Mateus conferir

Nenhuma destas foi pedida por ele. Qualquer uma pode ser trocada antes de começar.

1. Idade mínima de 18 anos.
2. "Só mulheres" por declaração e convite, sem verificação de documento.
3. Foto visível só para o grupo e apagada depois de 30 dias.
4. Login por Google ou link no e-mail. Apple fica para depois.
5. Limite de 30 participantes por grupo.
6. Mudança de hábitos do grupo só vale na segunda seguinte.
7. Dia e semana contados no horário de Brasília para todas.
8. Sem modo offline.
9. Sessão anônima parada por 30 dias é apagada.
10. Se as salas pedem modos diferentes para o mesmo hábito, vale o mais exigente.

## 9. Em aberto

- Como o app ganha dinheiro.
- Conferir se o nome Girlies está livre nas lojas, como domínio e como marca.
- Divisão societária entre Mateus e Nicolle.
- Texto dos termos de uso e da política de privacidade.

## 10. O que fica a critério de quem constrói

Estrutura de pastas e componentes, biblioteca de estado e de rotas, nomes de tabelas e colunas, formato das funções do banco, ferramenta de teste, e detalhes de animação, desde que o comportamento da seção 5 e o visual do protótipo sejam respeitados.
