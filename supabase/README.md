# Back do Girlies

Banco Postgres no Supabase. As regras ficam em funções no esquema `interno`, que o app não acessa. O app usa só as funções públicas abaixo, sempre com uma sessão (anônima ou permanente).

## Rodar

- `npm ci && npm test`: testes das regras e do acesso, com um Postgres em memória.
- `npx supabase start` e depois `npm run fumaca`: teste de ponta a ponta. Precisa de `GIRLIES_URL` e `GIRLIES_CHAVE_PUBLICA` no ambiente. Serve também para o projeto publicado.
- Publicação: automática quando uma migração chega na `main`, depois dos testes (`.github/workflows/back-publicar.yml`). Usa os segredos `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD`. No painel do projeto precisam estar ligados "Allow anonymous sign-ins" e "Allow manual linking".
- Para liberar o painel a uma fundadora, no editor SQL do Supabase: `insert into public.admins values ('<id da usuária>');`

## Funções públicas

`habito` é `{"chave": "treino"}` ou `{"nome": "Estudar inglês"}`, com `"modo": "toque" | "foto"` opcional.

| Função | Parâmetros | Devolve |
|---|---|---|
| `criar_perfil` | `p_apelido` | perfil; chamar de novo troca o apelido |
| `meu_perfil` | | `id, apelido, declarou, admin`; nulo antes de `criar_perfil` |
| `apagar_conta` | | apaga a usuária e tudo dela; apagar as fotos antes |
| `confirmar_conta` | | perfil com a declaração e o aceite dos termos |
| `meus_habitos` | | hábitos de hoje: `chave, nome, modo, conta_em_grupo, feito, com_foto, lembrete_hora, habito_id` (`habito_id` só no que é pessoal) |
| `adicionar_habito_pessoal` | `p_item` (habito) | hábito |
| `remover_habito_pessoal` | `p_habito` | |
| `definir_lembrete` | `p_chave, p_hora` (0 a 23; nulo apaga) | |
| `criar_grupo` | `p_nome, p_dias_meta, p_habitos` (1 a 4), `p_entrada` (`aberta`, `aprovacao`) | sala, com `id` e `codigo` |
| `ver_convite` | `p_codigo` | `nome, entrada, participantes, iniciais, habitos` |
| `entrar_por_codigo` | `p_codigo` | `sala_id, estado` (`ativa`, `pendente`) |
| `pedidos_pendentes` | `p_sala` | `participacao_id, apelido, pediu_em` |
| `responder_pedido` | `p_participacao, p_aceitar` | |
| `sair_do_grupo` | `p_sala` | |
| `remover_participante` | `p_sala, p_usuaria` | |
| `definir_entrada` | `p_sala, p_entrada` | |
| `trocar_codigo` | `p_sala` | código novo |
| `definir_habitos_do_grupo` | `p_sala, p_habitos` (a lista completa) | vale na próxima segunda |
| `habitos_da_proxima_semana` | `p_sala` | `chave, nome, modo`, já com a troca marcada |
| `registrar` | `p_chave, p_foto_path` (opcional) | registro de hoje |
| `desfazer` | `p_chave` | |
| `dar_forca` | `p_registro, p_dar` | |
| `meus_grupos` | | `sala_id, nome, estado, participantes, meta, pontos` |
| `resumo` | `p_sala` | `nome, codigo, entrada, dias_meta, participantes, meta, pontos, faltam, por_habito, minha_posicao, sou_criadora` |
| `ranking` | `p_sala, p_chave` (opcional) | `usuaria_id, apelido, pontos, posicao` da semana |
| `feed` | `p_sala` | pontos de hoje: `registro_id, usuaria_id, apelido, chave, habito, criado_em, foto_path, forcas, eu_dei` |
| `constancia` | `p_sala` (nulo é Meus hábitos) | `dia, pontos`, um por dia, 6 semanas |
| `painel_resumo`, `painel_semanas`, `painel_grupos` | | só para quem está em `admins` |

A tabela `sugestoes` pode ser lida direto.

## Fotos

Bucket privado `fotos`, só JPEG, até 1 MB, no caminho `{id da usuária}/{dia}/{arquivo}.jpg`. Enviar a foto primeiro e chamar `registrar` com o caminho depois. O app precisa refazer a imagem antes do envio, para tirar a localização: o banco não confere isso.

Quem é do grupo vê as fotos dos dias em que já participava, e só as registradas depois que a autora entrou no grupo. Limite conhecido da fase 1: o link temporário de uma foto é gerado pelo app, com a duração que o app pedir, e continua abrindo até vencer mesmo que a pessoa saia do grupo. Na fase 2 ele passa a ser emitido pelo servidor, com poucos minutos fixos.

## Códigos de erro

Vêm na mensagem do erro: `sem_sessao`, `apelido_invalido`, `conta_anonima`, `nome_invalido`, `modo_invalido`, `dias_invalidos`, `entrada_invalida`, `habito_desconhecido`, `habitos_invalidos`, `limite_de_habitos`, `nao_e_seu`, `codigo_invalido`, `grupo_cheio`, `nao_e_criadora`, `nao_e_grupo`, `nao_participa`, `foto_invalida`, `registro_proprio`, `registro_desfeito`, `nao_e_admin`.
