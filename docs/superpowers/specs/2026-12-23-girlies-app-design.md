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

Mostra os registros do dia das participantes nos hábitos do grupo, com o período do dia, a foto quando houver, e o botão de dar força. Quem vê as fotos está na seção 6.2.

### 5.7 Constância

- Tela "Sua constância" com um seletor: Meus hábitos ou um dos grupos dela.
- Mostra as últimas 6 semanas, dia a dia. Dia ativo é dia com pelo menos um ponto naquela sala.

### 5.8 Convite e entrada

- Cada grupo tem um código e um link. O padrão é entrar só com aprovação da criadora; ela pode trocar para "qualquer pessoa com o link". Detalhes na seção 6.2.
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
- As camadas contra perfil falso estão na seção 6.2.

### 5.12 Grupo sem dona

- Qualquer uma pode sair de um grupo.
- Se quem criou sai, a participante mais antiga assume.
- Grupo sem participantes é apagado.
- Limite de 30 participantes por grupo.

### 5.13 Painel de constância

- Página separada do app, só para os fundadores.
- Mostra: participantes ativas por semana de vida do grupo, percentual ativo na sexta semana, grupos esfriando (menos da metade ativa na semana) e a lista de grupos.
- Ativa na semana é quem teve pelo menos um ponto no grupo naquela semana.

## 6. Proteção

Seção acrescentada em 23/12/2026, a pedido do Mateus, depois da aprovação do restante.

### 6.1 O que está sendo protegido

1. As fotos das participantes, que são o dado mais sensível do app.
2. A rotina delas: a que horas treinam, com que frequência.
3. Os hábitos, que podem revelar algo de saúde.
4. A experiência de estar só entre mulheres.

### 6.2 Homem se passando por mulher

Nenhuma medida sozinha resolve. O desenho usa camadas, da mais barata para a mais cara.

1. **Estrutura.** Sem salas abertas, sem busca de pessoas e sem mensagem privada. Um impostor só chega a um grupo se alguém lhe entregar o link.
2. **Entrada com aprovação como padrão.** A criadora pode abrir o grupo para "qualquer pessoa com o link", mas precisa escolher isso.
3. **Link de convite com validade.** Expira em 7 dias e a criadora pode trocar o código a qualquer momento. Quem já entrou não é afetada.
4. **Recém-chegada não vê fotos.** Quem entra por link aberto fica marcada como nova. As fotos aparecem borradas para ela até que uma participante confirme que a conhece. Em grupo com aprovação, a aprovação já vale como confirmação.
5. **Sem conta, sem fotos.** Sessão anônima registra, vê a meta, o ranking e o feed em texto, mas só vê fotos das outras depois de criar a conta e fazer a declaração.
6. **Cadeia de convite.** O app guarda quem aprovou ou confirmou quem. Quando alguém é removido por perfil falso, os fundadores veem quem confirmou.
7. **Denúncia e banimento.** Denúncia com um toque. A criadora remove do grupo. Os fundadores banem a conta do app inteiro.

**O que não entra na primeira versão: verificação por selfie ou documento.** Motivos:

- Guardar selfie e documento cria um alvo. Em 2025, o app Tea, voltado a mulheres, teve expostas cerca de 72 mil imagens, entre elas 13 mil selfies e documentos de verificação.
- Verificação por aparência erra. O app Giggle usava reconhecimento facial para aprovar mulheres e a própria empresa avisava que mulheres trans teriam dificuldade em ser aprovadas.
- Imagem de rosto usada para identificar é dado biométrico, o tipo mais protegido pela LGPD.
- Custa por verificação.

Reavaliar quando existirem salas abertas com desconhecidas. Se entrar, usar um fornecedor que confirma e não guarda a imagem.

**Limite honesto:** nada disso impede um homem convidado por uma participante que o confirma como conhecida. As camadas reduzem a chance e o estrago, e deixam rastro de quem confirmou.

### 6.3 Fotos

- Só pela câmera do app. Antes do envio, a foto é refeita no aparelho, o que remove a localização e os outros dados embutidos no arquivo, e reduz o tamanho.
- Armazenamento privado, entregue por link que vale poucos minutos, só a participantes confirmadas de salas onde o registro conta.
- Apagada depois de 30 dias. A autora pode apagar antes, a qualquer momento.
- Quem sai de um grupo deixa de ter as fotos visíveis nele.
- Sem botão de baixar ou compartilhar. Captura de tela não dá para impedir, então o app avisa na primeira foto: quem está no grupo pode ver e guardar.
- Foto nunca aparece dentro de notificação.
- Foto com duas denúncias fica escondida para todas até um fundador revisar.

### 6.4 Rotina e perseguição

- O app nunca pede nem guarda localização.
- O feed mostra o período do registro ("de manhã", "à noite"), não a hora exata.
- As outras veem apenas apelido e inicial. Nunca e-mail, sobrenome ou telefone.
- Não há bloqueio individual na primeira versão, porque não há mensagem privada. A saída é remover a pessoa ou sair do grupo.

### 6.5 Bem-estar

Comunidade feminina de wellness pode empurrar para o extremo sem querer.

- O app não tem peso, medidas, calorias nem jejum, nem nas sugestões nem em recurso nenhum.
- Não há recurso de foto de antes e depois.
- A meta é de dias na semana, não de sequência diária. Faltar um dia não zera nada.
- Os textos do app não falam de corpo nem de emagrecer.
- A lista de sugestões de hábito e os textos passam pela revisão da Nicolle antes de ir ao ar.

### 6.6 Menores

- 18 anos ou mais, por declaração.
- Denúncia de menor de idade leva à remoção da conta.

### 6.7 Dados

- Coletar o mínimo: apelido, e-mail ou conta Google, registros e fotos. Sem telefone, sem data de nascimento, sem documento.
- Consentimento claro na criação da conta. Sem anúncios e sem repasse de dados a terceiros.
- Apagar a conta apaga fotos e registros. Exportação dos dados a pedido.
- O painel dos fundadores mostra só números. Eles não navegam fotos. Veem apenas a foto que foi denunciada.
- Verificação em duas etapas ligada nas contas de GitHub, Cloudflare, Supabase e Google do projeto.
- Varredura de segredos ligada no repositório, que é público.
- Cópia de segurança do banco e um roteiro curto do que fazer se houver vazamento: quem avisa quem, e em quanto tempo.

### 6.8 Poder da criadora do grupo

- A criadora remove pessoas e registros do grupo dela.
- Quem foi removida é avisada e pode contestar por e-mail com os fundadores.

### 6.9 Ponto para advogado

- Restringir a entrada a mulheres: confirmar com advogado a redação da regra e dos termos.
- Quem a regra inclui (por exemplo, mulheres trans) é decisão do Mateus e da Nicolle, com essa orientação. O desenho funciona com qualquer das respostas, porque usa declaração e remoção por comportamento, não por aparência ou documento.

## 7. Como é construído

Estas escolhas são do Claude, não foram discutidas item a item com o Mateus.

### 7.1 Peças

- **GitHub** (`matheus-batista-studio/app-habitos-em-grupo`): código e histórico.
- **Cloudflare**, em conta própria do projeto: domínio e hospedagem das telas, publicadas a partir do GitHub. Usar o modo que a Cloudflare recomenda hoje para projetos novos (Workers com arquivos estáticos).
- **Supabase**, projeto novo na região de São Paulo: banco Postgres, login, armazenamento de fotos, funções agendadas.

### 7.2 App

- App web instalável (PWA) em TypeScript, com React e Vite.
- Visual do protótipo: listras cherry `#670626` e blush `#E8B7C2`, Poppins nos textos, Playfair Display itálica nas palavras de destaque.
- Pensado para celular. No computador, mostra a mesma tela centralizada.
- Precisa de internet para registrar. Sem modo offline na primeira versão.

### 7.3 Dados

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

### 7.4 Segurança e privacidade

- Regras de acesso no próprio banco (RLS): cada uma lê e escreve só o que é dela e o que é dos grupos em que está.
- Sessões anônimas usam o mesmo papel das contas, então as regras precisam distinguir as duas onde importa.
- Fotos conforme a seção 6.3. O ponto fica depois que a foto é apagada.
- Nenhuma chave secreta no código do app nem no repositório, que é público.

### 7.5 Lembretes

- Notificação web padrão, com o service worker do app.
- Uma função agendada de hora em hora no Supabase envia os lembretes daquela hora para quem ainda não registrou o hábito no dia.

### 7.6 Repositório

- O protótipo continua na raiz (`index.html`, `prototipo/`, `ferramentas/`) enquanto o link dele estiver em uso.
- O app novo fica em `app/` e o banco em `supabase/` (migrações e funções).

### 7.7 Testes

- As regras da seção 5 (pontos, meta, entrada no meio da semana, registro que vale em várias salas, modo mais exigente, ranking com empate) têm testes automáticos escritos antes do código.
- As regras de acesso têm testes: uma usuária de fora não lê fotos nem registros de um grupo; sessão anônima e recém-chegada não recebem fotos; o armazenamento não responde a acesso público; link de convite vencido não entra.
- Um teste confere que a foto enviada não carrega localização.
- Um teste de ponta a ponta cobre: abrir convite, entrar com apelido, registrar, criar conta, ver ranking.
- O banco de testes roda localmente, sem tocar no projeto real.

## 8. O que o Mateus precisa fazer

O Claude não cria contas, não digita senhas e não aceita termos por ele.

1. Criar a conta de Cloudflare do projeto, separada da Wertx.
2. Criar a conta e o projeto no Supabase, região São Paulo.
3. Escolher e registrar o domínio.
4. Criar as credenciais de login com Google no Google Cloud.
5. Autorizar a ligação da Cloudflare com o repositório no GitHub.
6. Criar a conta de um serviço de envio de e-mail, para o link de login e as denúncias. O envio embutido do Supabase só serve para testes.
7. Providenciar termos de uso e política de privacidade, com advogado (seção 6.9).
8. Ligar a verificação em duas etapas nas contas do projeto.

O plano gratuito do Supabase pausa o projeto depois de uma semana sem uso. Antes de abrir para grupos reais, passar para o plano pago.

## 9. Decisões do Claude para o Mateus conferir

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
11. Entrada com aprovação como padrão do grupo.
12. Recém-chegada e sessão sem conta não veem fotos.
13. Link de convite vale 7 dias.
14. Feed mostra o período do dia, não a hora exata.
15. Sem verificação por selfie ou documento na primeira versão.
16. Foto com duas denúncias fica escondida até revisão.

## 10. Em aberto

- Como o app ganha dinheiro.
- Conferir se o nome Girlies está livre nas lojas, como domínio e como marca.
- Divisão societária entre Mateus e Nicolle.
- Texto dos termos de uso e da política de privacidade.
- Quem a regra "só mulheres" inclui, e a redação dela, com advogado.

## 11. O que fica a critério de quem constrói

Estrutura de pastas e componentes, biblioteca de estado e de rotas, nomes de tabelas e colunas, formato das funções do banco, ferramenta de teste, e detalhes de animação, desde que o comportamento da seção 5 e o visual do protótipo sejam respeitados.

## 12. Fases de entrega

Pedido do Mateus em 23/12/2026: colocar o app no ar para mexer nas funcionalidades, com a proteção vindo depois.

**Fase 1: versão de teste**

- Para o Mateus, a Nicolle e quem eles chamarem sabendo que é teste.
- Entra tudo da seção 5: grupos, hábitos, registro por toque ou foto, meta, ranking, feed, Meus hábitos, constância, convite, conta e painel.
- Endereço de teste, sem domínio próprio. Login por sessão anônima e por link no e-mail.
- Quatro proteções entram já, porque são estrutura e não recurso, e colocar depois é arriscado:
  1. regras de acesso no banco (cada uma só lê o que é dela e dos grupos dela);
  2. fotos em armazenamento privado;
  3. foto sem localização embutida;
  4. nenhum segredo no repositório.

**Fase 2: antes de qualquer grupo real**

- O restante da seção 6 (aprovação como padrão já entrou em 24/12/2026, a pedido da Nicolle): recém-chegada sem fotos, validade do link, cadeia de convite, denúncia e banimento, período do dia no feed, regras de bem-estar revisadas pela Nicolle, verificação em duas etapas nas contas.
- Lembretes por notificação, login com Google, domínio na Cloudflare, termos de uso e política de privacidade, plano pago do Supabase.

**Regra entre as fases:** enquanto a fase 2 não estiver pronta, o endereço não é divulgado e nenhum grupo real é convidado.
