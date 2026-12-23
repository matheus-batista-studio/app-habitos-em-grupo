# Banco do Girlies

Postgres no Supabase. As regras ficam no esquema `interno`; o app só enxerga as funções de `public` abaixo. Nenhuma tabela é lida ou escrita direto, exceto `sugestoes`, só para leitura.

Testar, sem tocar no projeto real: `npm ci && npm test` (Postgres em memória, com PGlite).

## Funções públicas

Todas exigem sessão, que pode ser anônima.

| Função | Parâmetros | Devolve |
|---|---|---|
| `criar_perfil` | `p_apelido` | perfil |
| `confirmar_conta` | | perfil; recusa sessão anônima |
| `meus_habitos` | | hábitos de hoje: `chave, nome, modo, conta_em_grupo, feito, com_foto, lembrete_hora, habito_id` |
| `adicionar_habito_pessoal` | `p_item` | hábito |
| `remover_habito_pessoal` | `p_habito` (o `habito_id`) | |
| `definir_lembrete` | `p_chave, p_hora` (nulo apaga) | |
| `registrar` | `p_chave, p_foto_path?` | registro |
| `desfazer` | `p_chave` | apaga o de hoje |
| `constancia` | `p_sala?` (nulo = Meus hábitos) | `dia, pontos`, 6 semanas |
| `criar_grupo` | `p_nome, p_dias_meta, p_habitos, p_entrada` | sala, com `codigo` |
| `ver_convite` | `p_codigo` | json |
| `entrar_por_codigo` | `p_codigo` | json `sala_id, estado` |
| `meus_grupos` | | `sala_id, nome, estado, participantes, meta, pontos` |
| `resumo` | `p_sala` | json da semana, com `por_habito` e `proximos_habitos` |
| `ranking` | `p_sala, p_chave?` | `usuaria_id, apelido, pontos, posicao` |
| `feed` | `p_sala` | registros de hoje |
| `dar_forca` | `p_registro, p_dar` | |
| `sair_do_grupo` | `p_sala` | |
| `pedidos_pendentes` | `p_sala` | só criadora |
| `responder_pedido` | `p_participacao, p_aceitar` | só criadora |
| `remover_participante` | `p_sala, p_usuaria` | só criadora |
| `definir_entrada` | `p_sala, p_entrada` (`aberta`, `aprovacao`) | só criadora |
| `trocar_codigo` | `p_sala` | código novo, só criadora |
| `definir_habitos_do_grupo` | `p_sala, p_habitos` (lista completa) | só criadora; vale na próxima segunda |
| `painel_semanas`, `painel_grupos`, `painel_resumo` | | só quem está em `admins` |
| `pode_ver_foto` | `p_caminho` | usada pela regra do armazenamento |

Um hábito é `{"chave": "treino"}` ou `{"nome": "Estudar inglês"}`, com `"modo": "toque" | "foto"` opcional.
Fotos: bucket privado `fotos`, JPEG de até 1 MB, em `{usuaria_id}/{AAAA-MM-DD}/{arquivo}.jpg`.

## Códigos de erro

`sem_sessao`, `sem_perfil`, `apelido_invalido`, `conta_anonima`, `nome_invalido`, `modo_invalido`, `dias_invalidos`, `entrada_invalida`, `hora_invalida`, `habito_desconhecido`, `habitos_invalidos`, `limite_de_habitos`, `nao_e_seu`, `codigo_invalido`, `grupo_cheio`, `nao_e_criadora`, `nao_a_si_mesma`, `nao_e_grupo`, `nao_participa`, `foto_invalida`, `registro_proprio`, `nao_e_admin`.
