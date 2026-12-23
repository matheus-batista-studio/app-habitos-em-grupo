# Telas do Girlies, fase 1: plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:executing-plans. Execução direta aprovada pelo Mateus em 23/12/2026 ("Sim"), com revisão independente no fim e publicação do link de teste.

**Objetivo:** o app do Girlies no navegador do celular, ligado ao banco real, para o Mateus e a Nicolle testarem.

**Arquitetura:** React + Vite + TypeScript em `app/`, falando só com as funções públicas do banco (`supabase/README.md`). Rotas por hash (`#/grupo`), porque a hospedagem de teste é estática. O resultado compilado vai para `teste/`, servido pelo GitHub Pages que já existe; o protótipo continua na raiz.

**Spec:** `docs/superpowers/specs/2026-12-23-girlies-app-design.md` (seções 5, 6 e 12)

## Regras gerais

- Visual do protótipo: cherry `#670626`, blush `#E8B7C2`, fundo `#FCF3F4`, listras, Poppins e Playfair Display itálica. Fontes servidas pelo próprio app.
- Textos em português do Brasil, sem falar de corpo, peso ou dieta. Botões com 44 px ou mais.
- Só a chave pública do Supabase no código. Nenhum segredo.
- Foto só pela câmera, refeita em canvas antes de enviar (JPEG, até 1 MB, maior lado 1280 px), aberta por link de 5 minutos.
- Feed mostra o período do dia, nunca a hora.
- Dia e semana no fuso `America/Sao_Paulo`.
- Página com `noindex`. Faixa "versão de teste" visível.
- Testes de ponta a ponta rodam no Supabase local, nunca no real.

## Atenção na revisão

- Sessão perdida ou conta apagada em outro aparelho: volta às boas-vindas, sem tela em branco.
- Sem internet ou erro do banco: mensagem em português e botão de tentar de novo.
- Toque duplo em qualquer botão que grava: grava uma vez.
- Virada do dia com o app aberto: a lista recarrega ao voltar para a tela.
- Câmera negada: explica o que fazer e oferece a câmera do próprio celular.
- Pendente de aprovação e removida do grupo: não vê o grupo e entende por quê.

## Tarefas

### 1. Banco: o que faltava para as telas (`0010_telas.sql`)
- `meu_perfil()` → `{id, apelido, declarou, admin}` ou nulo.
- `habitos_da_proxima_semana(p_sala)` → `[{chave, nome, modo}]`, para a tela de edição mostrar a mudança já marcada. Só participantes.
- `apagar_conta()` apaga a usuária e tudo dela; os grupos passam adiante.
- Testes em `supabase/tests/telas.test.ts`, escritos antes.

### 2. Base do app
- `app/src/regras.ts`: `periodo(iso)`, `diaSP(data)`, `diasDecorridos(dia)`, `semanas(dias)`, `mensagemDeErro(msg)`, `conviteDaUrl(url)`, `lerCodigo(texto)`, com testes em `regras.test.ts` antes do código.
- `app/src/banco.ts`: cliente, sessão anônima sob demanda e uma função por chamada.
- `app/src/foto.ts`: `refazer(fonte)` → JPEG até 1 MB; envio e remoção.

### 3. Telas
| Rota | Tela | Protótipo |
|---|---|---|
| `#/` | Boas-vindas, com código e "Já tenho conta" | Entrada |
| `?g=CODIGO` | Convite | Main |
| `#/criar` | Criar grupo (com apelido, se ainda não tem) | CriarGrupo |
| `#/convidar` | Código, link, WhatsApp e quem pode entrar | Convidar |
| `#/grupo` | Meta, seu dia, feed e pedidos de entrada | Home |
| `#/foto/:chave` | Câmera | CheckinTreino |
| `#/feito/:chave` | Comemoração | Feito |
| `#/meus`, `#/novo` | Meus hábitos e novo hábito | MeusHabitos, NovoHabito |
| `#/ranking` | Ranking com filtro por hábito | Ranking |
| `#/voce` | Constância de 6 semanas | Voce |
| `#/conta` | Guardar pontos por link no e-mail | CriarConta |
| `#/ajustes` | Apelido, sair, apagar conta | |
| `#/gerir` | Hábitos, participantes, código e saída do grupo | |
| `#/painel` | Painel dos fundadores | Painel |

### 4. Ponta a ponta (`app/e2e/`)
Playwright em tela de celular com câmera simulada, duas usuárias em navegadores separados: criar grupo, entrar pelo link, registrar por toque e por foto, pontos e feed dos dois lados, força, ranking, desfazer, hábito pessoal, aprovação, remoção, conta por e-mail, apagar conta. Confere também que a foto enviada não tem EXIF.

### 5. Publicação
Compilar para `teste/`, revisar com agente independente, corrigir, juntar à `main` e conferir o link real no navegador.

## Diferenças do protótipo, por decisão
- Sem "Que treino foi?": o banco não guarda o tipo.
- "Dar força" fica no feed, que é onde existe o registro; o ranking mostra só a posição.
- Sem Google e Apple nesta fase (spec, seção 12). O lembrete entra na fase 2, então o horário não aparece ainda.
- O convite não diz quem chamou: o banco não informa.
