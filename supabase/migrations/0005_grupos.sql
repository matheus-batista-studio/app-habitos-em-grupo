create function interno.normalizar_codigo(p_codigo text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(upper(coalesce(p_codigo, '')), '[^A-Z0-9]', '', 'g')
$$;

-- 6 caracteres de um alfabeto de 32, sem I, O, 0 e 1. Sorteio pelo gerador seguro do Postgres.
create function interno.codigo_novo() returns text
language plpgsql set search_path = '' as $$
declare
  v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_codigo text;
begin
  loop
    v_bytes := uuid_send(gen_random_uuid());
    select string_agg(substr(v_alfabeto, get_byte(v_bytes, k) % 32 + 1, 1), '' order by k)
      into v_codigo from generate_series(0, 5) k;
    exit when not exists (select 1 from public.salas where codigo = v_codigo);
  end loop;
  return v_codigo;
end $$;

-- Lista de 1 a 4 hábitos sem repetição. Os livres voltam com chave nula.
create function interno.resolver_lista(p_habitos jsonb) returns table (chave text, nome text, modo text)
language plpgsql stable set search_path = '' as $$
begin
  if p_habitos is null or jsonb_typeof(p_habitos) <> 'array' then raise exception 'habitos_invalidos'; end if;
  if jsonb_array_length(p_habitos) not between 1 and 4 then raise exception 'habitos_invalidos'; end if;
  if exists (select 1 from jsonb_array_elements(p_habitos) e cross join lateral interno.resolver_habito(e) r
             group by coalesce(r.chave, 'livre:' || interno.sem_acento(r.nome)) having count(*) > 1) then
    raise exception 'habitos_invalidos';
  end if;
  return query select r.chave, r.nome, r.modo
    from jsonb_array_elements(p_habitos) with ordinality e(item, n)
    cross join lateral interno.resolver_habito(e.item) r order by e.n;
end $$;

-- Trava a sala e confere que quem pede é a criadora do grupo.
create function interno.exige_criadora(p_eu uuid, p_sala uuid) returns public.salas
language plpgsql set search_path = '' as $$
declare
  v_sala public.salas;
begin
  select * into v_sala from public.salas where id = p_sala and tipo = 'grupo' and criadora = p_eu for update;
  if not found then raise exception 'nao_e_criadora'; end if;
  return v_sala;
end $$;

create function interno.criar_grupo(p_eu uuid, p_nome text, p_dias_meta int, p_habitos jsonb, p_entrada text, p_agora timestamptz)
returns public.salas
language plpgsql set search_path = '' as $$
declare
  v_nome text := interno.limpar_texto(p_nome);
  v_sala public.salas;
begin
  perform interno.exige_perfil(p_eu);
  if length(v_nome) not between 1 and 40 then raise exception 'nome_invalido'; end if;
  if p_dias_meta is null or p_dias_meta not between 1 and 7 then raise exception 'dias_invalidos'; end if;
  if p_entrada is null or p_entrada not in ('aberta', 'aprovacao') then raise exception 'entrada_invalida'; end if;
  insert into public.salas (tipo, nome, dias_meta, codigo, entrada, criadora, criada_em)
    values ('grupo', v_nome, p_dias_meta, interno.codigo_novo(), p_entrada, p_eu, p_agora) returning * into v_sala;
  insert into public.participacoes (sala_id, usuaria_id, estado, entrou_em) values (v_sala.id, p_eu, 'ativa', p_agora);
  insert into public.habitos (id, sala_id, chave, nome, modo, vale_desde)
    select n.id, v_sala.id, coalesce(n.chave, 'livre:' || n.id), n.nome, n.modo, interno.segunda(interno.dia(p_agora))
    from (select gen_random_uuid() as id, r.* from interno.resolver_lista(p_habitos) r) n;
  return v_sala;
end $$;

create function interno.ver_convite(p_codigo text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_sala public.salas;
begin
  select * into v_sala from public.salas where codigo = interno.normalizar_codigo(p_codigo);
  if not found then raise exception 'codigo_invalido'; end if;
  return jsonb_build_object(
    'nome', v_sala.nome,
    'entrada', v_sala.entrada,
    'participantes', (select count(*) from public.participacoes where sala_id = v_sala.id and estado = 'ativa' and saiu_em is null),
    'iniciais', (select jsonb_agg(x.inicial order by x.entrou_em, x.inicial) from (
        select upper(left(f.apelido, 1)) as inicial, p.entrou_em
        from public.participacoes p join public.perfis f on f.id = p.usuaria_id
        where p.sala_id = v_sala.id and p.estado = 'ativa' and p.saiu_em is null
        order by p.entrou_em, 1 limit 5) x),
    'habitos', (select jsonb_agg(jsonb_build_object('nome', h.nome, 'modo', h.modo) order by h.nome)
        from public.habitos h where h.sala_id = v_sala.id and h.vale_ate is null));
end $$;

create function interno.entrar_por_codigo(p_eu uuid, p_codigo text, p_agora timestamptz) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_sala public.salas;
  v_estado text;
begin
  perform interno.exige_perfil(p_eu);
  select * into v_sala from public.salas where codigo = interno.normalizar_codigo(p_codigo) for update;
  if not found then raise exception 'codigo_invalido'; end if;
  select estado into v_estado from public.participacoes
    where sala_id = v_sala.id and usuaria_id = p_eu and saiu_em is null;
  if not found then
    if (select count(*) from public.participacoes where sala_id = v_sala.id and saiu_em is null) >= 30 then
      raise exception 'grupo_cheio';
    end if;
    v_estado := case v_sala.entrada when 'aberta' then 'ativa' else 'pendente' end;
    insert into public.participacoes (sala_id, usuaria_id, estado, entrou_em) values (v_sala.id, p_eu, v_estado, p_agora);
  end if;
  return jsonb_build_object('sala_id', v_sala.id, 'estado', v_estado);
end $$;

create function interno.pedidos_pendentes(p_eu uuid, p_sala uuid)
returns table (participacao_id uuid, apelido text, pediu_em timestamptz)
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.salas where id = p_sala and tipo = 'grupo' and criadora = p_eu) then
    raise exception 'nao_e_criadora';
  end if;
  return query select p.id, f.apelido, p.entrou_em
    from public.participacoes p join public.perfis f on f.id = p.usuaria_id
    where p.sala_id = p_sala and p.estado = 'pendente' and p.saiu_em is null order by p.entrou_em;
end $$;

create function interno.responder_pedido(p_eu uuid, p_participacao uuid, p_aceitar boolean, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  perform interno.exige_criadora(p_eu, (select sala_id from public.participacoes where id = p_participacao));
  if p_aceitar then
    update public.participacoes set estado = 'ativa', entrou_em = p_agora where id = p_participacao and estado = 'pendente';
  else
    delete from public.participacoes where id = p_participacao and estado = 'pendente';
  end if;
end $$;

-- Tira alguém do grupo. Se era a criadora, a ativa mais antiga assume; sem ninguém ativo, o grupo é apagado.
create function interno.deixar_grupo(p_usuaria uuid, p_sala uuid, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  v_sala public.salas;
  v_nova uuid;
begin
  select * into v_sala from public.salas where id = p_sala and tipo = 'grupo' for update;
  if not found then return; end if;
  delete from public.participacoes where sala_id = p_sala and usuaria_id = p_usuaria and estado = 'pendente';
  update public.participacoes set saiu_em = p_agora where sala_id = p_sala and usuaria_id = p_usuaria and saiu_em is null;
  if v_sala.criadora <> p_usuaria then return; end if;
  select usuaria_id into v_nova from public.participacoes
    where sala_id = p_sala and estado = 'ativa' and saiu_em is null order by entrou_em, id limit 1;
  if v_nova is null then
    delete from public.salas where id = p_sala;
  else
    update public.salas set criadora = v_nova where id = p_sala;
  end if;
end $$;

create function interno.sair_do_grupo(p_eu uuid, p_sala uuid, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.salas where id = p_sala and tipo = 'pessoal') then raise exception 'nao_e_grupo'; end if;
  if not exists (select 1 from public.participacoes where sala_id = p_sala and usuaria_id = p_eu and saiu_em is null) then
    raise exception 'nao_participa';
  end if;
  perform interno.deixar_grupo(p_eu, p_sala, p_agora);
end $$;

-- Conta apagada: os grupos dela passam adiante antes de o cascade apagar o resto.
create function interno.antes_de_apagar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_sala uuid;
begin
  for v_sala in select id from public.salas where criadora = old.id and tipo = 'grupo' order by id loop
    perform interno.deixar_grupo(old.id, v_sala, now());
  end loop;
  return old;
end $$;
create trigger antes_de_apagar_perfil before delete on public.perfis
  for each row execute function interno.antes_de_apagar_perfil();

create function interno.remover_participante(p_eu uuid, p_sala uuid, p_usuaria uuid, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  perform interno.exige_criadora(p_eu, p_sala);
  if p_usuaria = p_eu then raise exception 'nao_a_si_mesma'; end if;
  perform interno.deixar_grupo(p_usuaria, p_sala, p_agora);
end $$;

create function interno.definir_entrada(p_eu uuid, p_sala uuid, p_entrada text) returns void
language plpgsql set search_path = '' as $$
begin
  perform interno.exige_criadora(p_eu, p_sala);
  if p_entrada is null or p_entrada not in ('aberta', 'aprovacao') then raise exception 'entrada_invalida'; end if;
  update public.salas set entrada = p_entrada where id = p_sala;
end $$;

create function interno.trocar_codigo(p_eu uuid, p_sala uuid) returns text
language plpgsql set search_path = '' as $$
declare
  v_codigo text;
begin
  perform interno.exige_criadora(p_eu, p_sala);
  update public.salas set codigo = interno.codigo_novo() where id = p_sala returning codigo into v_codigo;
  return v_codigo;
end $$;

-- Recebe a lista completa desejada. Tudo muda só na próxima segunda, e dá para mudar de ideia até lá.
create function interno.definir_habitos_do_grupo(p_eu uuid, p_sala uuid, p_habitos jsonb, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
declare
  v_proxima date := interno.segunda(interno.dia(p_agora)) + 7;
  v_chaves text[];
  v_modos text[];
  v_nomes text[];
begin
  perform interno.exige_criadora(p_eu, p_sala);
  -- Hábito livre com o mesmo nome de um atual do grupo continua sendo o mesmo.
  select array_agg(coalesce(r.chave, antigo.chave, 'livre:' || gen_random_uuid())), array_agg(r.modo), array_agg(r.nome)
    into v_chaves, v_modos, v_nomes
    from interno.resolver_lista(p_habitos) r
    left join lateral (
      select h.chave from public.habitos h
      where r.chave is null and h.sala_id = p_sala and h.chave like 'livre:%'
        and (h.vale_ate is null or h.vale_ate = v_proxima) and interno.sem_acento(h.nome) = interno.sem_acento(r.nome)
      order by h.vale_desde limit 1) antigo on true;

  -- 1. some o que estava agendado e não é mais desejado
  delete from public.habitos h where h.sala_id = p_sala and h.vale_desde = v_proxima
    and not exists (select 1 from unnest(v_chaves, v_modos) d(chave, modo) where d.chave = h.chave and d.modo = h.modo);
  -- 2. encerra na segunda o que saiu ou mudou de modo
  update public.habitos h set vale_ate = v_proxima where h.sala_id = p_sala and h.vale_ate is null and h.vale_desde < v_proxima
    and not exists (select 1 from unnest(v_chaves, v_modos) d(chave, modo) where d.chave = h.chave and d.modo = h.modo);
  -- 3. reabre o que ia encerrar e voltou
  update public.habitos h set vale_ate = null where h.sala_id = p_sala and h.vale_ate = v_proxima
    and exists (select 1 from unnest(v_chaves, v_modos) d(chave, modo) where d.chave = h.chave and d.modo = h.modo);
  -- 4. agenda o que é novo
  insert into public.habitos (sala_id, chave, nome, modo, vale_desde)
    select p_sala, d.chave, d.nome, d.modo, v_proxima from unnest(v_chaves, v_modos, v_nomes) d(chave, modo, nome)
    where not exists (select 1 from public.habitos h where h.sala_id = p_sala and h.chave = d.chave and h.modo = d.modo and h.vale_ate is null);
end $$;
