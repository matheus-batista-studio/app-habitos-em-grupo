# Girlies, back da fase 1: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Banco do Girlies no Supabase com todas as regras da seção 5 do desenho, acesso fechado por padrão e fotos privadas, testado sem depender do projeto real.

**Architecture:** As regras vivem em funções SQL no esquema `interno`, que recebem a usuária e o instante como parâmetros, e por isso são testáveis em qualquer data. O esquema `public` expõe só funções finas (`security definer`) que passam `auth.uid()` e `now()`. Tabelas com RLS ligada desde a criação; o app lê e escreve pelas funções.

**Tech Stack:** Postgres (Supabase), SQL e PL/pgSQL em `supabase/migrations/`, testes em TypeScript com Vitest e PGlite (Postgres em memória), GitHub Actions, Supabase CLI.

**Spec:** `docs/superpowers/specs/2026-12-23-girlies-app-design.md` (seções 5, 6.3, 7.3, 7.4 e 12).

**Este é o plano 1 de 3.** Plano 2: o app (telas). Plano 3: fase 2 (proteções da seção 6, lembretes, Google, domínio). Ficam fora deste plano, por precisarem de função agendada ou de função com chave de serviço: apagar a conta (5.9), limpar sessão anônima parada (5.9), denúncia por e-mail e remoção de registro pela criadora (5.11), apagar foto aos 30 dias (6.3). Vão para o plano 3.

## Global Constraints

- Dia e semana no fuso `America/Sao_Paulo`. Semana de segunda a domingo.
- No máximo um registro por usuária, por hábito, por dia.
- Grupo: até 4 hábitos, até 30 participantes. Meus hábitos: teto de 20 hábitos.
- Modos de registro: exatamente `'toque'` e `'foto'`.
- Sugestões, com chave e modo padrão: `treino` Treino (foto), `agua` Água, `leitura` Leitura, `suplementacao` Suplementação, `dormir-cedo` Dormir cedo, `alongamento` Alongamento, `meditacao` Meditação, `skincare` Skincare, `estudar` Estudar (as demais, toque).
- Mudança de hábitos de grupo vale a partir da segunda-feira seguinte. Em Meus hábitos vale no mesmo dia.
- Fotos no bucket privado `fotos`, só `image/jpeg`, até 1 MB, caminho `{usuaria_id}/{dia}/{arquivo}.jpg`.
- Nenhum segredo no repositório, que é público. Chaves só em segredos do GitHub, digitadas pelo Mateus.
- Erros de regra saem como `raise exception` com um código curto na mensagem (lista em cada tarefa).
- Nomes de tabelas, colunas e funções em português, sem acento.

## Review Focus

1. Registro perto da meia-noite e na virada de domingo para segunda, com o servidor em UTC: o dia e a semana têm de ser os de Brasília. Teste na tarefa 1 e na 6.
2. Apelido e nome de hábito vazios, só com espaços, longos demais, ou hábito livre escrito igual a uma sugestão ("agua", " Treino "): recusar o inválido e tratar o igual como a sugestão. Testes nas tarefas 3 e 4.
3. A mesma ação repetida: abrir o convite duas vezes, tocar duas vezes em registrar. Não pode duplicar nem dar erro. Testes nas tarefas 5 e 6.
4. Código de convite digitado em minúsculas, com espaço ou hífen ("t6h 482"): tem de entrar. Teste na tarefa 5.
5. Grupo com uma pessoa só, grupo de onde a criadora sai, semana sem nenhum ponto: sem divisão por zero, sem grupo órfão. Testes nas tarefas 5 e 7.

---

### Task 1: Base de testes e datas

**Files:**
- Create: `supabase/package.json`, `supabase/vitest.config.ts`, `supabase/.gitignore`
- Create: `supabase/tests/stubs.sql`, `supabase/tests/apoio.ts`, `supabase/tests/datas.test.ts`
- Create: `supabase/migrations/0001_base.sql`

**Interfaces:**
- Produces (`supabase/tests/apoio.ts`):
  - `novoBanco(): Promise<PGlite>`: banco novo com `stubs.sql` e todas as migrações em ordem de nome.
  - `sql<T>(b: PGlite, texto: string, params?: unknown[]): Promise<T[]>`
  - `i<T>(b: PGlite, funcao: string, args: unknown[]): Promise<T[]>`: `select * from interno.<funcao>($1, ...)`.
  - `usuaria(b: PGlite, apelido: string, anonima = false): Promise<string>`: insere em `auth.users`, chama `interno.criar_perfil` (a partir da tarefa 3) e devolve o id.
  - `como<T>(b: PGlite, uid: string | null, fn: () => Promise<T>, anonima = false): Promise<T>`: roda `fn` com `set role authenticated` e `request.jwt.claims` = `{"sub": uid, "is_anonymous": anonima}`; com `uid` nulo usa `set role anon`. Sempre faz `reset role` no fim.
  - `rpc<T>(b: PGlite, funcao: string, args?: Record<string, unknown>): Promise<T[]>`: `select * from public.<funcao>(nome => valor, ...)`.
- Produces (SQL): `interno.dia(p_agora timestamptz) returns date`, `interno.segunda(p_dia date) returns date`.

- [ ] **Step 1: Criar o projeto de testes**

`supabase/package.json` com `"type": "module"`, script `"test": "vitest run"` e devDependencies `vitest`, `@electric-sql/pglite`, `typescript`. `.gitignore` com `node_modules`.

- [ ] **Step 2: Escrever `stubs.sql`, o que o Supabase já traz pronto**

Tem de reproduzir os padrões do Supabase, para os `revoke` da tarefa 8 serem testados de verdade:

```sql
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth; create schema storage;
create table auth.users (id uuid primary key default gen_random_uuid(), is_anonymous boolean not null default false);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
```

- [ ] **Step 3: Escrever o teste que falha**

```ts
// supabase/tests/datas.test.ts
test('dia de Brasília com servidor em UTC', async () => {
  const b = await novoBanco();
  expect(await dia(b, '2026-12-23T02:30:00Z')).toBe('2026-12-22'); // 23h30 do dia 22 em Brasília
  expect(await dia(b, '2026-12-23T03:00:00Z')).toBe('2026-12-23');
});
test('segunda da semana', async () => {
  const b = await novoBanco();
  expect(await segunda(b, '2026-12-21')).toBe('2026-12-21'); // segunda
  expect(await segunda(b, '2026-12-27')).toBe('2026-12-21'); // domingo
  expect(await segunda(b, '2026-12-28')).toBe('2026-12-28');
});
```

`dia` e `segunda` são auxiliares locais do teste que chamam `i()` e devolvem a data como texto `YYYY-MM-DD`.

- [ ] **Step 4: Rodar e ver falhar**

Run: `cd supabase && npm install && npm test`
Expected: FAIL, `schema "interno" does not exist`.

- [ ] **Step 5: Implementar `0001_base.sql`**

`create schema interno;` e as duas funções, `language sql immutable`. `interno.dia` usa `at time zone 'America/Sao_Paulo'`. `interno.segunda` usa `extract(isodow ...)`.

- [ ] **Step 6: Rodar e ver passar**

Run: `cd supabase && npm test`
Expected: PASS, 2 testes.

- [ ] **Step 7: Commit**

```bash
git add supabase && git commit -m "back: base de testes com PGlite e funções de data"
```

### Task 2: Tabelas e catálogo de sugestões

**Files:**
- Create: `supabase/migrations/0002_tabelas.sql`, `supabase/tests/tabelas.test.ts`

**Interfaces:**
- Produces (tabelas em `public`, todas com `enable row level security` e nenhuma policy nesta tarefa):
  - `perfis(id uuid pk references auth.users on delete cascade, apelido text not null, declarou boolean not null default false, aceitou_termos_em timestamptz, criado_em timestamptz not null)`
  - `salas(id uuid pk, tipo text check (tipo in ('pessoal','grupo')), nome text, dias_meta int check (dias_meta between 1 and 7), codigo text unique, entrada text check (entrada in ('aberta','aprovacao')), criadora uuid references perfis on delete cascade, criada_em timestamptz not null)`
  - `participacoes(id uuid pk, sala_id uuid references salas on delete cascade, usuaria_id uuid references perfis on delete cascade, estado text check (estado in ('ativa','pendente')), entrou_em timestamptz not null, saiu_em timestamptz)` com índice único em `(sala_id, usuaria_id) where saiu_em is null`
  - `habitos(id uuid pk, sala_id uuid references salas on delete cascade, chave text not null, nome text not null, modo text check (modo in ('toque','foto')), vale_desde date not null, vale_ate date)` com único em `(sala_id, chave, vale_desde)`
  - `registros(id uuid pk, usuaria_id uuid references perfis on delete cascade, dia date not null, chave text not null, foto_path text, criado_em timestamptz not null, unique (usuaria_id, dia, chave))`
  - `forcas(registro_id uuid references registros on delete cascade, de uuid references perfis on delete cascade, criado_em timestamptz not null, primary key (registro_id, de))`
  - `lembretes(usuaria_id uuid references perfis on delete cascade, chave text, hora int check (hora between 0 and 23), primary key (usuaria_id, chave))`
  - `admins(usuaria_id uuid primary key references perfis on delete cascade)`
  - `sugestoes(chave text primary key, nome text not null, modo_padrao text not null, ordem int not null, apelidos text[] not null)`
- Um hábito vale no dia `d` quando `vale_desde <= d and (vale_ate is null or d < vale_ate)`.
- Gatilho `interno.limite_de_habitos` em `habitos`: recusa com `limite_de_habitos` se a sala ficar com mais de 4 (grupo) ou 20 (pessoal) hábitos com `vale_ate is null`.

- [ ] **Step 1: Escrever os testes que falham**

```ts
test('catálogo tem as 9 sugestões, treino com foto', async () => {
  const r = await sql(b, 'select chave, modo_padrao from public.sugestoes order by ordem');
  expect(r.map((x) => x.chave)).toEqual(['treino','agua','leitura','suplementacao','dormir-cedo','alongamento','meditacao','skincare','estudar']);
  expect(r.filter((x) => x.modo_padrao === 'foto').map((x) => x.chave)).toEqual(['treino']);
});
test('um registro por usuária, hábito e dia', async () => { /* segundo insert igual rejeita com unique */ });
test('quinto hábito aberto em grupo é recusado', async () => { /* rejeita com limite_de_habitos */ });
test('toda tabela de public tem RLS ligada', async () => {
  const r = await sql(b, "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
  expect(r).toEqual([]);
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `cd supabase && npm test`. Expected: FAIL, `relation "public.sugestoes" does not exist`.
- [ ] **Step 3: Implementar `0002_tabelas.sql`** com as tabelas, o gatilho e o `insert` das 9 sugestões. `apelidos` leva o nome em minúsculas com e sem acento (`{agua,água}`, `{suplementacao,suplementação}`, e assim por diante).
- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "back: tabelas com RLS ligada e catálogo de sugestões"`

### Task 3: Perfil e Meus hábitos

**Files:**
- Create: `supabase/migrations/0003_perfil.sql`, `supabase/tests/perfil.test.ts`
- Modify: `supabase/tests/apoio.ts` (a `usuaria()` passa a chamar `interno.criar_perfil`)

**Interfaces:**
- Produces:
  - `interno.limpar_texto(p_texto text) returns text`: tira espaços das pontas e junta espaços repetidos.
  - `interno.criar_perfil(p_eu uuid, p_apelido text, p_agora timestamptz) returns public.perfis`: apelido de 1 a 24 caracteres depois de limpo, senão `apelido_invalido`. Cria ou atualiza o perfil. Na primeira vez cria a sala `pessoal` e a participação `ativa`. Chamar de novo só troca o apelido.
  - `interno.confirmar_conta(p_eu uuid, p_anonima boolean, p_agora timestamptz) returns public.perfis`: com `p_anonima` verdadeiro, `conta_anonima`. Senão marca `declarou` e `aceitou_termos_em`.
  - `interno.sala_pessoal(p_eu uuid) returns uuid`.

- [ ] **Step 1: Testes que falham**

```ts
test('criar perfil cria uma única sala pessoal', async () => {
  const u = await usuaria(b, '  Bia  ');
  await i(b, 'criar_perfil', [u, 'Bia Lima', AGORA]);
  expect(await sql(b, "select apelido from public.perfis where id = $1", [u])).toEqual([{ apelido: 'Bia Lima' }]);
  expect((await sql(b, "select 1 from public.salas where criadora = $1 and tipo = 'pessoal'", [u])).length).toBe(1);
});
test.each(['', '   ', 'x'.repeat(25)])('apelido inválido: "%s"', async (a) => {
  await expect(i(b, 'criar_perfil', [uid, a, AGORA])).rejects.toThrow('apelido_invalido');
});
test('sessão anônima não confirma conta', async () => {
  await expect(i(b, 'confirmar_conta', [u, true, AGORA])).rejects.toThrow('conta_anonima');
});
```

- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL, `function interno.criar_perfil ... does not exist`.
- [ ] **Step 3: Implementar `0003_perfil.sql`.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit.** `git commit -m "back: perfil e sala pessoal"`

### Task 4: Hábitos pessoais e resolução de sugestões

**Files:**
- Create: `supabase/migrations/0004_habitos.sql`, `supabase/tests/habitos.test.ts`

**Interfaces:**
- Consumes: `interno.sala_pessoal`, `interno.limpar_texto`, `interno.dia`.
- Produces:
  - `interno.resolver_habito(p_item jsonb) returns table(chave text, nome text, modo text)`. `p_item` é `{"chave": "treino"}` ou `{"nome": "Estudar inglês"}`, com `"modo"` opcional. Com `chave`, tem de existir em `sugestoes`, senão `habito_desconhecido`. Com `nome`, se o nome limpo em minúsculas está em `apelidos` de alguma sugestão, devolve a sugestão; senão devolve `chave` nula e o nome limpo, de 1 a 24 caracteres, senão `nome_invalido`. `modo` ausente vira o `modo_padrao` da sugestão, ou `toque` em hábito livre.
  - `interno.habitos_validos(p_sala uuid, p_dia date) returns setof public.habitos`
  - `interno.adicionar_habito_pessoal(p_eu uuid, p_item jsonb, p_agora timestamptz) returns public.habitos`: `vale_desde` = hoje. Hábito livre recebe `chave = 'livre:' || id`. Hábito que já vale hoje na sala pessoal: devolve o existente.
  - `interno.remover_habito_pessoal(p_eu uuid, p_habito uuid, p_agora timestamptz) returns void`: `vale_ate` = hoje. Hábito de outra pessoa: `nao_e_seu`.
  - `interno.definir_lembrete(p_eu uuid, p_chave text, p_hora int) returns void`: `p_hora` nulo apaga.

- [ ] **Step 1: Testes que falham**

```ts
test.each([[{ nome: 'agua' }, 'agua', 'toque'], [{ nome: ' Treino ' }, 'treino', 'foto'], [{ chave: 'leitura', modo: 'foto' }, 'leitura', 'foto']])
  ('resolve %j', async (item, chave, modo) => { /* resolver_habito devolve essa chave e esse modo */ });
test('hábito livre ganha chave própria e vale hoje', async () => {
  const [h] = await i(b, 'adicionar_habito_pessoal', [u, { nome: 'Estudar inglês' }, '2026-12-23T12:00:00-03']);
  expect(h.chave).toBe('livre:' + h.id); expect(h.modo).toBe('toque');
  expect((await i(b, 'habitos_validos', [pessoal, '2026-12-23'])).length).toBe(1);
});
test('removido deixa de valer hoje, mas valeu ontem', async () => { /* 0 válidos no dia da remoção, 1 no dia anterior */ });
test.each([{ nome: '' }, { nome: 'x'.repeat(25) }, { chave: 'nao-existe' }])('recusa %j', async (item) => { /* nome_invalido ou habito_desconhecido */ });
test('mesma sugestão duas vezes não duplica', async () => { /* segunda chamada devolve o mesmo id */ });
```

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar `0004_habitos.sql`.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit.** `git commit -m "back: hábitos pessoais e resolução de sugestões"`

### Task 5: Grupos

**Files:**
- Create: `supabase/migrations/0005_grupos.sql`, `supabase/tests/grupos.test.ts`

**Interfaces:**
- Consumes: `interno.resolver_habito`, `interno.habitos_validos`, `interno.segunda`, `interno.dia`.
- Produces:
  - `interno.normalizar_codigo(p_codigo text) returns text`: maiúsculas, só letras e números.
  - `interno.criar_grupo(p_eu uuid, p_nome text, p_dias_meta int, p_habitos jsonb, p_entrada text, p_agora timestamptz) returns public.salas`. Nome de 1 a 40 caracteres, senão `nome_invalido`. `p_habitos` é uma lista de 1 a 4 itens no formato de `resolver_habito`, sem chave repetida, senão `habitos_invalidos`. Os hábitos valem desde a segunda da semana corrente. Código de 6 caracteres do alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. A criadora entra como `ativa`.
  - `interno.ver_convite(p_codigo text) returns jsonb`: `{"nome", "participantes", "iniciais", "habitos": [{"nome", "modo"}], "entrada"}`. Código que não existe: `codigo_invalido`.
  - `interno.entrar_por_codigo(p_eu uuid, p_codigo text, p_agora timestamptz) returns jsonb`: `{"sala_id", "estado"}`. Grupo `aberta` entra `ativa`; `aprovacao` entra `pendente`. Quem já está: devolve o estado atual. Com 30 entre ativas e pendentes: `grupo_cheio`.
  - `interno.responder_pedido(p_eu uuid, p_participacao uuid, p_aceitar boolean, p_agora timestamptz) returns void`: só a criadora, senão `nao_e_criadora`. Aceitar vira `ativa` com `entrou_em = p_agora`. Recusar apaga a linha.
  - `interno.sair_do_grupo(p_eu uuid, p_sala uuid, p_agora timestamptz) returns void`: se era a criadora, a ativa mais antiga assume; sem ninguém, apaga a sala. Sala pessoal: `nao_e_grupo`.
  - `interno.remover_participante(p_eu uuid, p_sala uuid, p_usuaria uuid, p_agora timestamptz) returns void`: só a criadora, e não a si mesma.
  - `interno.definir_entrada(p_eu uuid, p_sala uuid, p_entrada text) returns void` e `interno.trocar_codigo(p_eu uuid, p_sala uuid) returns text`: só a criadora.
  - `interno.definir_habitos_do_grupo(p_eu uuid, p_sala uuid, p_habitos jsonb, p_agora timestamptz) returns void`: recebe a lista completa desejada. O que saiu ganha `vale_ate` = próxima segunda; o que entrou ou mudou de modo ganha linha nova com `vale_desde` = próxima segunda; o que ficou igual não é tocado.
  - `interno.habitos_dela(p_eu uuid, p_dia date) returns table(chave text, nome text, modo text, conta_em_grupo boolean)`: união dos hábitos válidos das salas em que ela está `ativa`, uma linha por chave, `modo = 'foto'` se alguma sala pede foto.
  - `interno.participa(p_eu uuid, p_sala uuid) returns boolean`: participação `ativa` e sem `saiu_em`.

- [ ] **Step 1: Testes que falham**

```ts
test('criar grupo: criadora ativa, hábitos valem na semana, código de 6', async () => {
  const [g] = await i(b, 'criar_grupo', [ana, 'Turma das 6h', 4, [{ chave: 'treino' }, { chave: 'agua' }], 'aberta', QUARTA]);
  expect(g.codigo).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  expect((await i(b, 'habitos_validos', [g.id, '2026-12-21'])).length).toBe(2); // a segunda dessa semana
});
test('código digitado de qualquer jeito entra', async () => {
  const sujo = g.codigo.slice(0, 3).toLowerCase() + ' -' + g.codigo.slice(3).toLowerCase();
  expect((await i(b, 'entrar_por_codigo', [bia, sujo, QUARTA]))[0].entrar_por_codigo.estado).toBe('ativa');
});
test('entrar duas vezes não duplica', async () => { /* uma só participação aberta */ });
test('grupo com aprovação: pendente até a criadora aceitar; outra pessoa não aceita', async () => { /* nao_e_criadora */ });
test('31ª pessoa recebe grupo_cheio', async () => {});
test('criadora sai: a mais antiga assume; última sai: grupo some', async () => {});
test('troca de hábitos só vale na segunda seguinte', async () => {
  await i(b, 'definir_habitos_do_grupo', [ana, g.id, [{ chave: 'treino' }, { chave: 'leitura' }], QUARTA]);
  expect(chaves(await i(b, 'habitos_validos', [g.id, '2026-12-27']))).toEqual(['agua', 'treino']);
  expect(chaves(await i(b, 'habitos_validos', [g.id, '2026-12-28']))).toEqual(['leitura', 'treino']);
});
test('habitos_dela junta pessoal e grupos e pede o modo mais exigente', async () => {
  // treino "toque" em Meus hábitos e "foto" no grupo => uma linha, modo foto, conta_em_grupo true
});
test.each([[[]], [[{ chave: 'treino' }, { chave: 'treino' }]], [Array(5).fill(0).map((_, k) => ({ nome: 'h' + k }))]])('lista de hábitos inválida %#', async (lista) => { /* habitos_invalidos */ });
```

`QUARTA` = `'2026-12-23T12:00:00-03'`.

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar `0005_grupos.sql`.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit.** `git commit -m "back: grupos, convite, entrada e troca de hábitos"`

### Task 6: Registro e pontos

**Files:**
- Create: `supabase/migrations/0006_registros.sql`, `supabase/tests/registros.test.ts`

**Interfaces:**
- Consumes: `interno.habitos_dela`, `interno.habitos_validos`, `interno.dia`.
- Produces:
  - `interno.registrar(p_eu uuid, p_chave text, p_foto_path text, p_agora timestamptz) returns public.registros`: `dia` = dia de Brasília de `p_agora`. Chave fora de `habitos_dela` nesse dia: `habito_desconhecido`. `p_foto_path` que não começa com `p_eu || '/'`: `foto_invalida`. Já existe registro do dia: mantém, e preenche a foto se veio uma.
  - `interno.desfazer(p_eu uuid, p_chave text, p_agora timestamptz) returns void`: apaga o registro de hoje. Sem registro: não faz nada.
  - `interno.pontos(p_sala uuid, p_de date, p_ate date, p_com_saidas boolean) returns table(usuaria_id uuid, dia date, chave text)`. Um ponto por registro que satisfaz tudo: a usuária tem participação `ativa` na sala com `interno.dia(entrou_em) <= dia`; o hábito da chave vale na sala naquele dia; o modo do hábito na sala é `toque`, ou o registro tem foto. Com `p_com_saidas` falso, só participações sem `saiu_em`; com verdadeiro, vale também quem saiu, até o dia da saída.
  - `interno.pontos_dela(p_eu uuid, p_de date, p_ate date) returns table(dia date, chave text)`: registros dela cuja chave está em `habitos_dela` do próprio dia.

- [ ] **Step 1: Testes que falham**

```ts
test('toque duplo não duplica', async () => {
  await i(b, 'registrar', [ana, 'agua', null, QUARTA]); await i(b, 'registrar', [ana, 'agua', null, QUARTA]);
  expect((await sql(b, 'select 1 from public.registros where usuaria_id = $1', [ana])).length).toBe(1);
});
test('23h59 de domingo é da semana que acaba; 00h00 é da nova', async () => {
  const [r1] = await i(b, 'registrar', [ana, 'agua', null, '2026-12-27T23:59:00-03']);
  const [r2] = await i(b, 'registrar', [ana, 'agua', null, '2026-12-28T00:00:00-03']);
  expect([texto(r1.dia), texto(r2.dia)]).toEqual(['2026-12-27', '2026-12-28']);
});
test('um registro conta em todas as salas que têm o hábito', async () => { /* treino com foto: 1 ponto no grupo A, 1 no B, 1 em pontos_dela */ });
test('treino só com toque não pontua no grupo que pede foto, mas aparece em pontos_dela', async () => {});
test('registro anterior à entrada no grupo não conta nele', async () => {});
test('quem saiu não aparece em pontos, mas aparece com p_com_saidas', async () => {});
test('desfazer apaga só o de hoje', async () => {});
test('chave que ela não tem e foto em pasta alheia são recusadas', async () => { /* habito_desconhecido, foto_invalida */ });
```

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar `0006_registros.sql`.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit.** `git commit -m "back: registro e cálculo de pontos"`

### Task 7: Meta, ranking, feed, constância e forças

**Files:**
- Create: `supabase/migrations/0007_leituras.sql`, `supabase/tests/leituras.test.ts`

**Interfaces:**
- Consumes: `interno.pontos`, `interno.pontos_dela`, `interno.habitos_validos`, `interno.habitos_dela`, `interno.participa`, `interno.segunda`.
- Produces:
  - `interno.meta(p_sala uuid, p_segunda date) returns int`: soma, entre as ativas sem `saiu_em` que entraram até o domingo, de `least(dias_meta, dias_restantes) * n`, onde `n` = hábitos válidos na segunda e `dias_restantes` = 7 para quem entrou antes da segunda, senão `p_segunda + 7 - dia_de_entrada`. Sala pessoal: nulo.
  - `interno.ranking(p_sala uuid, p_segunda date, p_chave text) returns table(usuaria_id uuid, apelido text, pontos int, posicao int)`: todas as ativas, inclusive com zero. `posicao` por `rank()` em pontos decrescentes. `p_chave` nulo soma todos os hábitos. Ordem: posição, depois apelido.
  - `interno.resumo(p_eu uuid, p_sala uuid, p_hoje date) returns jsonb`: `{"nome", "codigo", "entrada", "dias_meta", "participantes", "meta", "pontos", "faltam", "por_habito": [{"chave", "nome", "modo", "pontos"}], "minha_posicao", "sou_criadora"}`. `faltam` = `greatest(meta - pontos, 0)`. Quem não participa: `nao_participa`.
  - `interno.ve_registro(p_eu uuid, p_registro uuid) returns boolean`: é dela, ou o registro é um ponto em algum grupo em que `p_eu` participa.
  - `interno.feed(p_eu uuid, p_sala uuid, p_hoje date) returns table(registro_id uuid, usuaria_id uuid, apelido text, chave text, habito text, criado_em timestamptz, foto_path text, forcas int, eu_dei boolean)`: os pontos de hoje na sala, do mais novo para o mais antigo.
  - `interno.dar_forca(p_eu uuid, p_registro uuid, p_dar boolean) returns void`: precisa de `ve_registro`, senão `nao_participa`. No próprio registro: `registro_proprio`. Repetir não duplica.
  - `interno.constancia(p_eu uuid, p_sala uuid, p_hoje date) returns table(dia date, pontos int)`: uma linha por dia, de `segunda(p_hoje) - 35` até `p_hoje`, com zeros. `p_sala` nulo usa `pontos_dela`.
  - `interno.meus_habitos(p_eu uuid, p_hoje date) returns table(chave text, nome text, modo text, conta_em_grupo boolean, feito boolean, com_foto boolean, lembrete_hora int)`
  - `interno.meus_grupos(p_eu uuid, p_hoje date) returns table(sala_id uuid, nome text, estado text, participantes int, meta int, pontos int)`: inclui os pendentes, com meta e pontos nulos.
  - `interno.pedidos_pendentes(p_eu uuid, p_sala uuid) returns table(participacao_id uuid, apelido text, pediu_em timestamptz)`: só a criadora.

- [ ] **Step 1: Testes que falham**

```ts
test('meta do exemplo: 6 pessoas, 4 dias, 2 hábitos = 48', async () => {
  expect(await meta(b, g.id, '2026-12-28')).toBe(48); // todas entraram na semana anterior
});
test('quem entra na sexta soma só 3 dias', async () => {
  // grupo de 4 dias e 2 hábitos, com 1 pessoa antiga e 1 que entra na sexta 25/12: 4*2 + 3*2 = 14
  expect(await meta(b, g2.id, '2026-12-21')).toBe(14);
});
test('ranking: empate divide a posição e quem tem zero aparece', async () => {
  expect(linhas.map((l) => [l.apelido, l.pontos, l.posicao])).toEqual([['Ana', 3, 1], ['Bia', 3, 1], ['Cami', 1, 3], ['Lu', 0, 4]]);
});
test('ranking por hábito soma só aquele hábito', async () => {});
test('semana sem ponto e grupo de uma pessoa: resumo sem erro', async () => {
  expect(r).toMatchObject({ participantes: 1, pontos: 0, minha_posicao: 1 }); expect(r.faltam).toBe(r.meta);
});
test('faltam nunca fica negativo', async () => {});
test('feed mostra os pontos de hoje com contagem de forças; força repetida não duplica; no próprio registro é recusada', async () => {});
test('constância tem uma linha por dia desde a segunda de 5 semanas atrás', async () => {
  const c = await i(b, 'constancia', [ana, null, '2026-12-23']);
  expect(c.length).toBe(38); expect(texto(c[0].dia)).toBe('2026-11-16'); // 35 dias + seg, ter, qua
});
test('meus_habitos marca feito, com_foto e conta_em_grupo', async () => {});
test('quem não participa não lê resumo nem feed', async () => { /* nao_participa */ });
```

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar `0007_leituras.sql`.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit.** `git commit -m "back: meta, ranking, feed, constância e forças"`

### Task 8: API pública, regras de acesso e fotos

**Files:**
- Create: `supabase/migrations/0008_api_e_acesso.sql`, `supabase/tests/acesso.test.ts`

**Interfaces:**
- Consumes: todas as funções `interno.*` das tarefas 3 a 7.
- Produces (funções em `public`, `security definer`, `set search_path = ''`, todas começando por `interno.eu()`):
  - `interno.eu() returns uuid`: `auth.uid()`, ou `sem_sessao`. `interno.anonima() returns boolean`: lê `is_anonymous` de `auth.jwt()`.
  - Uma função pública para cada `interno.*` abaixo, com o mesmo nome e os mesmos parâmetros, menos `p_eu`, `p_agora`, `p_hoje` e `p_anonima`, que ela preenche com `interno.eu()`, `now()`, `interno.dia(now())` e `interno.anonima()`: `criar_perfil`, `confirmar_conta`, `adicionar_habito_pessoal`, `remover_habito_pessoal`, `definir_lembrete`, `criar_grupo`, `ver_convite`, `entrar_por_codigo`, `responder_pedido`, `sair_do_grupo`, `remover_participante`, `definir_entrada`, `trocar_codigo`, `definir_habitos_do_grupo`, `registrar`, `desfazer`, `dar_forca`, `resumo`, `feed`, `constancia`, `meus_habitos`, `meus_grupos`, `pedidos_pendentes`.
  - `public.ranking(p_sala uuid, p_chave text default null)`: usa a segunda da semana corrente e exige `interno.participa`.
  - `public.pode_ver_foto(p_caminho text) returns boolean`: a primeira pasta é o id dela, ou existe registro com esse `foto_path` e `interno.ve_registro`.
- Permissões:
  - `revoke all on schema interno from public, anon, authenticated`.
  - Em `public`: `revoke all` de todas as tabelas e funções para `public` e `anon`; `authenticated` recebe `execute` nas funções desta tarefa e `select` em `sugestoes`. Nenhuma outra tabela recebe `grant`: o app lê e escreve só pelas funções. `alter default privileges` para que funções e tabelas novas não nasçam abertas.
  - `sugestoes`: policy de `select` para `authenticated`.
- Fotos: `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('fotos', 'fotos', false, 1048576, array['image/jpeg'])`. Policies em `storage.objects` para `authenticated`: `insert` com `bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text`; `select` com `bucket_id = 'fotos' and public.pode_ver_foto(name)`; `delete` com a mesma condição do `insert`.

- [ ] **Step 1: Testes que falham**

```ts
test('sem sessão, nada funciona', async () => {
  await expect(como(b, null, () => rpc(b, 'meus_habitos'))).rejects.toThrow(/permission denied/);
  await expect(como(b, null, () => sql(b, 'select * from public.registros'))).rejects.toThrow(/permission denied/);
});
test('logada não lê tabela direto nem chama o esquema interno', async () => {
  await expect(como(b, ana, () => sql(b, 'select * from public.registros'))).rejects.toThrow(/permission denied/);
  await expect(como(b, ana, () => sql(b, "select interno.pontos($1, current_date, current_date, false)", [g.id]))).rejects.toThrow(/permission denied/);
});
test('fluxo pela API: perfil, grupo, entrada, registro, resumo', async () => {
  const [g] = await como(b, ana, () => rpc(b, 'criar_grupo', { p_nome: 'Turma', p_dias_meta: 4, p_habitos: [{ chave: 'agua' }], p_entrada: 'aberta' }));
  await como(b, bia, () => rpc(b, 'entrar_por_codigo', { p_codigo: g.codigo }));
  await como(b, bia, () => rpc(b, 'registrar', { p_chave: 'agua' }));
  expect((await como(b, ana, () => rpc(b, 'resumo', { p_sala: g.id })))[0].resumo.pontos).toBe(1);
});
test('quem é de fora não lê resumo, ranking nem feed do grupo', async () => { /* nao_participa nas três */ });
test('pendente não lê o grupo', async () => { /* nao_participa */ });
test('foto: a dona e a colega de grupo veem; quem é de fora não', async () => {
  // registro de treino com foto_path `${ana}/2026-12-23/treino.jpg` num grupo com Bia; Cami fora
  expect(await como(b, bia, () => pode(b, caminho))).toBe(true);
  expect(await como(b, cami, () => pode(b, caminho))).toBe(false);
});
test('storage: só grava na própria pasta, e o bucket não é público', async () => {
  await expect(como(b, bia, () => sql(b, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [`${ana}/x.jpg`]))).rejects.toThrow(/row-level security/);
  expect(await sql(b, "select public from storage.buckets where id = 'fotos'")).toEqual([{ public: false }]);
});
test('nenhuma função de public é executável por anon', async () => {
  const r = await sql(b, "select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')");
  expect(r).toEqual([]);
});
```

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar `0008_api_e_acesso.sql`.**
- [ ] **Step 4: Rodar e ver passar.** Run: `cd supabase && npm test`. Expected: PASS em todos os arquivos.
- [ ] **Step 5: Commit.** `git commit -m "back: API pública, permissões fechadas e fotos privadas"`

### Task 9: Painel de constância

**Files:**
- Create: `supabase/migrations/0009_painel.sql`, `supabase/tests/painel.test.ts`

**Interfaces:**
- Consumes: `interno.pontos` com `p_com_saidas` verdadeiro, `interno.meta`, `interno.segunda`, `interno.eu`.
- Definições: semana de vida 1 é a semana da `criada_em` do grupo. Ativa numa semana é quem teve pelo menos um ponto no grupo nela. Só entram salas `grupo`.
- Produces:
  - `interno.painel_semanas(p_hoje date) returns table(semana int, participantes int, ativas int)`: para as semanas de vida 1 a 6, somando os grupos que já chegaram àquela semana. `participantes` = quem teve participação `ativa` em algum dia até o fim daquela semana, incluindo quem saiu.
  - `interno.painel_grupos(p_hoje date) returns table(sala_id uuid, nome text, criada_em date, semana_de_vida int, participantes int, ativas_7d int, meta int, pontos int, esfriando boolean)`: `ativas_7d` conta de `p_hoje - 6` a `p_hoje`. `esfriando` = grupo criado há 7 dias ou mais com `ativas_7d * 2 < participantes`.
  - `interno.painel_resumo(p_hoje date) returns jsonb`: `{"grupos", "participantes", "ativas_7d", "pct_semana6", "esfriando"}`. `pct_semana6` é nulo enquanto nenhum grupo chegou à semana 6.
  - `public.painel_semanas()`, `public.painel_grupos()`, `public.painel_resumo()`: exigem linha em `admins` para `interno.eu()`, senão `nao_e_admin`. `execute` para `authenticated`.

- [ ] **Step 1: Testes que falham**

```ts
test('semana 6: 4 participantes, 2 ativas, 50%', async () => {
  // grupo criado em 16/11/2026 com 4 pessoas; na semana de 21/12 só duas registram; hoje = 27/12
  expect((await i(b, 'painel_semanas', ['2026-12-27'])).find((s) => s.semana === 6)).toMatchObject({ participantes: 4, ativas: 2 });
  expect((await i(b, 'painel_resumo', ['2026-12-27']))[0].painel_resumo.pct_semana6).toBe(50);
});
test('quem saiu conta como participante e como não ativa', async () => {});
test('grupo novo não esfria; grupo antigo com 1 de 4 ativa esfria', async () => {});
test('sem grupo na semana 6, pct é nulo', async () => {});
test('só admin lê o painel', async () => {
  await expect(como(b, ana, () => rpc(b, 'painel_resumo'))).rejects.toThrow('nao_e_admin');
});
```

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar `0009_painel.sql`.**
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit.** `git commit -m "back: painel de constância"`

### Task 10: Testes automáticos no GitHub, publicação e teste no projeto real

**Files:**
- Create: `.github/workflows/back-testes.yml`, `.github/workflows/back-publicar.yml`
- Create: `supabase/config.toml`, `supabase/fumaca/fumaca.ts`, `supabase/README.md`
- Modify: `supabase/package.json` (script `fumaca`, dependência `@supabase/supabase-js`)

**Interfaces:**
- Consumes: as migrações 0001 a 0009 e a API pública da tarefa 8.
- Produces: banco publicado no projeto real, e `supabase/README.md` com a lista das funções públicas e dos códigos de erro, que é o contrato do plano 2.
- Depende do Mateus (o Claude não cria conta, não digita senha nem chave):
  1. Criar a conta e um projeto no Supabase, região São Paulo, guardando a senha do banco no gerenciador de senhas.
  2. No painel do Supabase, ligar "Allow anonymous sign-ins" e "Allow manual linking" em Authentication.
  3. Criar um token de acesso no Supabase e cadastrar três segredos no repositório do GitHub: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`.
  4. Informar no chat a URL do projeto e a chave pública (publishable), que não são segredo.

- [ ] **Step 1: `back-testes.yml`.** Em todo push e pull request que toque `supabase/**`: Node 22, `npm ci` e `npm test` dentro de `supabase/`.
- [ ] **Step 2: Conferir na documentação atual do Supabase** o comando de publicar migrações pelo GitHub Actions (`supabase link` e `supabase db push`) antes de escrever o próximo passo. Run: abrir `https://supabase.com/docs/guides/deployment/managing-environments`. Expected: os nomes das variáveis de ambiente e a ação `supabase/setup-cli` conferem com o passo 3; se mudaram, usar os da documentação.
- [ ] **Step 3: `back-publicar.yml`.** Em push na `main` que toque `supabase/migrations/**`, depois dos testes passarem: `supabase link --project-ref "$SUPABASE_PROJECT_REF"` e `supabase db push`, com os três segredos como variáveis de ambiente. Nunca imprimir os segredos.
- [ ] **Step 4: Escrever `fumaca.ts`, o teste contra o projeto real.** Lê `GIRLIES_URL` e `GIRLIES_CHAVE_PUBLICA` do ambiente. Cria três sessões anônimas (Ana, Bia, Cami) e confere, falhando com mensagem clara em cada item:
  - sem sessão, `rpc('meus_habitos')` é recusado;
  - Ana cria grupo com `agua` e `treino`, Bia entra pelo código, Bia registra `agua`, e o `resumo` da Ana mostra 1 ponto;
  - Ana envia um JPEG de teste para `fotos/{ana}/{dia}/treino.jpg` e registra `treino` com esse caminho;
  - Bia consegue baixar a foto; Cami, que não está no grupo, recebe erro;
  - a URL pública do arquivo, sem sessão, não devolve a imagem;
  - `from('registros').select()` é recusado para as três.
- [ ] **Step 5: Publicar e rodar.** Push na `main`. Expected: os dois workflows verdes. Depois Run: `cd supabase && GIRLIES_URL=... GIRLIES_CHAVE_PUBLICA=... npm run fumaca`. Expected: `6 de 6 conferências passaram`.
- [ ] **Step 6: Escrever `supabase/README.md`** com a tabela de funções públicas (nome, parâmetros, retorno) e a lista de códigos de erro: `sem_sessao`, `apelido_invalido`, `conta_anonima`, `nome_invalido`, `habito_desconhecido`, `habitos_invalidos`, `limite_de_habitos`, `nao_e_seu`, `codigo_invalido`, `grupo_cheio`, `nao_e_criadora`, `nao_e_grupo`, `nao_participa`, `foto_invalida`, `registro_proprio`, `nao_e_admin`.
- [ ] **Step 7: Commit.** `git commit -m "back: testes no GitHub, publicação e teste no projeto real"`

## Execução: o que mudou em relação ao plano (23/12/2026)

Aprovados pelo Mateus:

1. Apagar a conta da criadora passa o grupo para a ativa mais antiga, em vez de apagar o grupo.
2. Hábito removido e recolocado no mesmo dia (ou, no grupo, antes da troca de segunda) reativa o mesmo hábito.

Decididos na construção:

3. `meus_habitos` devolve `habito_id`, sem o qual o app não teria como pedir a remoção.
4. `resumo` devolve `proximos_habitos`, a troca já agendada para a segunda.
5. Quem sai de um grupo mantém os dias passados em "Meus hábitos".
6. `definir_lembrete` só aceita hábito que ela tem.
7. Códigos novos: `sem_perfil`, `modo_invalido`, `dias_invalidos`, `entrada_invalida`, `hora_invalida`, `nao_a_si_mesma`.
8. Testes agrupados em sete arquivos por assunto, não um por migração.

Da tarefa 10 foram feitos os testes no GitHub e o README. Publicação e teste no projeto real esperam a aprovação do Mateus.

Em aberto: grupo que esvazia é apagado (5.12 do desenho) e some do painel, o que infla o percentual da sexta semana.
