create function interno.normalizar_codigo(p_codigo text) returns text
language sql immutable set search_path = ''
as $$ select upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g')) $$;

-- 6 caracteres sem I, O, 0 e 1, a partir de bytes aleatórios seguros.
create function interno.novo_codigo() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  c_letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_codigo text;
begin
  loop
    v_bytes := uuid_send(gen_random_uuid());
    select string_agg(substr(c_letras, get_byte(v_bytes, k) % 32 + 1, 1), '' order by k) into v_codigo from generate_series(0, 5) k;
    exit when not exists (select 1 from public.salas where codigo = v_codigo);
  end loop;
  return v_codigo;
end $$;

create function interno.participa(p_eu uuid, p_sala uuid) returns boolean
language sql stable set search_path = ''
as $$
  select exists (select 1 from public.participacoes
    where sala_id = p_sala and usuaria_id = p_eu and estado = 'ativa' and saiu_em is null)
$$;

create function interno.exigir_criadora(p_eu uuid, p_sala uuid) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not exists (select 1 from public.salas where id = p_sala and tipo = 'grupo' and criadora = p_eu) then
    raise exception 'nao_e_criadora';
  end if;
end $$;

-- Valida a lista (1 a 4, sem repetição). Hábito que já existe na sala mantém a chave e, sem modo informado, o modo.
create function interno.resolver_lista(p_sala uuid, p_habitos jsonb) returns table (chave text, nome text, modo text)
language plpgsql stable set search_path = ''
as $$
declare
  v_item jsonb;
  v_r record;
  v_existente public.habitos;
  v_vistos text[] := '{}';
  v_marca text;
begin
  if jsonb_typeof(p_habitos) is distinct from 'array' or jsonb_array_length(p_habitos) not between 1 and 4 then
    raise exception 'habitos_invalidos';
  end if;
  for v_item in select * from jsonb_array_elements(p_habitos) loop
    v_existente := null;
    if v_item ->> 'chave' like 'livre:%' then
      select * into v_existente from public.habitos h
      where h.sala_id = p_sala and h.chave = v_item ->> 'chave' and h.vale_ate is null;
      if not found then
        raise exception 'habito_desconhecido';
      end if;
      select * into v_r from interno.resolver_habito(jsonb_build_object('nome', v_existente.nome, 'modo', coalesce(v_item ->> 'modo', v_existente.modo)));
      v_r.chave := v_existente.chave;
    else
      select * into v_r from interno.resolver_habito(v_item);
      if v_r.chave is null then
        select h.chave into v_r.chave from public.habitos h
        where h.sala_id = p_sala and h.vale_ate is null and h.chave like 'livre:%' and lower(h.nome) = lower(v_r.nome);
      end if;
    end if;
    if v_item ->> 'modo' is null then
      select h.modo into v_existente.modo from public.habitos h
      where h.sala_id = p_sala and h.vale_ate is null and h.chave = v_r.chave;
      v_r.modo := coalesce(v_existente.modo, v_r.modo);
    end if;
    v_marca := coalesce(v_r.chave, lower(v_r.nome));
    if v_marca = any (v_vistos) then
      raise exception 'habitos_invalidos';
    end if;
    v_vistos := v_vistos || v_marca;
    chave := coalesce(v_r.chave, 'livre:' || gen_random_uuid());
    nome := v_r.nome;
    modo := v_r.modo;
    return next;
  end loop;
end $$;

create function interno.criar_grupo(p_eu uuid, p_nome text, p_dias_meta int, p_habitos jsonb, p_entrada text, p_agora timestamptz) returns public.salas
language plpgsql set search_path = ''
as $$
declare
  v_nome text := interno.limpar_texto(p_nome);
  v_sala public.salas;
begin
  if char_length(v_nome) not between 1 and 40 then
    raise exception 'nome_invalido';
  end if;
  if p_dias_meta is null or p_dias_meta not between 1 and 7 then
    raise exception 'dias_invalidos';
  end if;
  if p_entrada is null or p_entrada not in ('aberta', 'aprovacao') then
    raise exception 'entrada_invalida';
  end if;
  insert into public.salas (tipo, nome, dias_meta, codigo, entrada, criadora, criada_em)
  values ('grupo', v_nome, p_dias_meta, interno.novo_codigo(), p_entrada, p_eu, p_agora) returning * into v_sala;
  insert into public.habitos (sala_id, chave, nome, modo, vale_desde)
  select v_sala.id, l.chave, l.nome, l.modo, interno.segunda(interno.dia(p_agora)) from interno.resolver_lista(v_sala.id, p_habitos) l;
  insert into public.participacoes (sala_id, usuaria_id, estado, entrou_em) values (v_sala.id, p_eu, 'ativa', p_agora);
  return v_sala;
end $$;

create function interno.ver_convite(p_codigo text) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  v_sala public.salas;
begin
  select * into v_sala from public.salas where codigo = interno.normalizar_codigo(p_codigo);
  if not found then
    raise exception 'codigo_invalido';
  end if;
  return jsonb_build_object(
    'nome', v_sala.nome,
    'entrada', v_sala.entrada,
    'participantes', (select count(*) from public.participacoes where sala_id = v_sala.id and estado = 'ativa' and saiu_em is null),
    'iniciais', (select jsonb_agg(x.inicial) from (
      select upper(left(f.apelido, 1)) as inicial from public.participacoes p join public.perfis f on f.id = p.usuaria_id
      where p.sala_id = v_sala.id and p.estado = 'ativa' and p.saiu_em is null order by p.entrou_em, p.id limit 5) x),
    'habitos', (select jsonb_agg(jsonb_build_object('nome', h.nome, 'modo', h.modo) order by h.chave)
      from public.habitos h where h.sala_id = v_sala.id and h.vale_ate is null));
end $$;

create function interno.entrar_por_codigo(p_eu uuid, p_codigo text, p_agora timestamptz) returns jsonb
language plpgsql set search_path = ''
as $$
declare
  v_sala public.salas;
  v_estado text;
begin
  -- trava a sala: duas entradas ao mesmo tempo não furam o limite de 30
  select * into v_sala from public.salas where codigo = interno.normalizar_codigo(p_codigo) for update;
  if not found then
    raise exception 'codigo_invalido';
  end if;
  select estado into v_estado from public.participacoes where sala_id = v_sala.id and usuaria_id = p_eu and saiu_em is null;
  if not found then
    if (select count(*) from public.participacoes where sala_id = v_sala.id and saiu_em is null) >= 30 then
      raise exception 'grupo_cheio';
    end if;
    v_estado := case v_sala.entrada when 'aberta' then 'ativa' else 'pendente' end;
    insert into public.participacoes (sala_id, usuaria_id, estado, entrou_em) values (v_sala.id, p_eu, v_estado, p_agora);
  end if;
  return jsonb_build_object('sala_id', v_sala.id, 'estado', v_estado);
end $$;

create function interno.responder_pedido(p_eu uuid, p_participacao uuid, p_aceitar boolean, p_agora timestamptz) returns void
language plpgsql set search_path = ''
as $$
begin
  perform interno.exigir_criadora(p_eu, (select sala_id from public.participacoes where id = p_participacao));
  if p_aceitar then
    update public.participacoes set estado = 'ativa', entrou_em = p_agora where id = p_participacao and estado = 'pendente';
  else
    delete from public.participacoes where id = p_participacao and estado = 'pendente';
  end if;
end $$;

create function interno.sucessora(p_sala uuid, p_eu uuid) returns uuid
language sql stable set search_path = ''
as $$
  select usuaria_id from public.participacoes
  where sala_id = p_sala and usuaria_id <> p_eu and estado = 'ativa' and saiu_em is null order by entrou_em, id limit 1
$$;

-- Conta apagada: os grupos dela passam adiante; sem sucessora, somem junto com ela.
create function interno.passar_grupos_adiante() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.salas s set criadora = interno.sucessora(s.id, old.id)
  where s.criadora = old.id and s.tipo = 'grupo' and interno.sucessora(s.id, old.id) is not null;
  return old;
end $$;

create trigger passar_grupos_adiante before delete on public.perfis
for each row execute function interno.passar_grupos_adiante();

create function interno.sair_do_grupo(p_eu uuid, p_sala uuid, p_agora timestamptz) returns void
language plpgsql set search_path = ''
as $$
declare
  v_sala public.salas;
  v_estado text;
  v_nova uuid;
begin
  select * into v_sala from public.salas where id = p_sala for update;
  if v_sala.tipo = 'pessoal' then
    raise exception 'nao_e_grupo';
  end if;
  select estado into v_estado from public.participacoes where sala_id = p_sala and usuaria_id = p_eu and saiu_em is null;
  if not found then
    raise exception 'nao_participa';
  end if;
  if v_estado = 'pendente' then
    delete from public.participacoes where sala_id = p_sala and usuaria_id = p_eu and saiu_em is null;
    return;
  end if;
  update public.participacoes set saiu_em = p_agora where sala_id = p_sala and usuaria_id = p_eu and saiu_em is null;
  if v_sala.criadora = p_eu then
    v_nova := interno.sucessora(p_sala, p_eu);
    if v_nova is null then
      delete from public.salas where id = p_sala;
    else
      update public.salas set criadora = v_nova where id = p_sala;
    end if;
  end if;
end $$;

create function interno.remover_participante(p_eu uuid, p_sala uuid, p_usuaria uuid, p_agora timestamptz) returns void
language plpgsql set search_path = ''
as $$
begin
  perform interno.exigir_criadora(p_eu, p_sala);
  if p_usuaria <> p_eu then
    update public.participacoes set saiu_em = p_agora
    where sala_id = p_sala and usuaria_id = p_usuaria and estado = 'ativa' and saiu_em is null;
  end if;
end $$;

create function interno.definir_entrada(p_eu uuid, p_sala uuid, p_entrada text) returns void
language plpgsql set search_path = ''
as $$
begin
  perform interno.exigir_criadora(p_eu, p_sala);
  if p_entrada is null or p_entrada not in ('aberta', 'aprovacao') then
    raise exception 'entrada_invalida';
  end if;
  update public.salas set entrada = p_entrada where id = p_sala;
end $$;

create function interno.trocar_codigo(p_eu uuid, p_sala uuid) returns text
language plpgsql set search_path = ''
as $$
declare
  v_codigo text;
begin
  perform interno.exigir_criadora(p_eu, p_sala);
  update public.salas set codigo = interno.novo_codigo() where id = p_sala returning codigo into v_codigo;
  return v_codigo;
end $$;

create function interno.definir_habitos_do_grupo(p_eu uuid, p_sala uuid, p_habitos jsonb, p_agora timestamptz) returns void
language plpgsql set search_path = ''
as $$
declare
  v_proxima date := interno.segunda(interno.dia(p_agora)) + 7;
  v_nova jsonb;
begin
  perform interno.exigir_criadora(p_eu, p_sala);
  perform 1 from public.salas where id = p_sala for update;
  -- desfaz a troca já marcada para a próxima segunda e recomeça do que vale hoje
  delete from public.habitos where sala_id = p_sala and vale_desde = v_proxima;
  update public.habitos set vale_ate = null where sala_id = p_sala and vale_ate = v_proxima;
  select jsonb_agg(to_jsonb(l)) into v_nova from interno.resolver_lista(p_sala, p_habitos) l;

  update public.habitos h set vale_ate = v_proxima
  where h.sala_id = p_sala and h.vale_ate is null
    and not exists (select 1 from jsonb_to_recordset(v_nova) as n(chave text, modo text) where n.chave = h.chave and n.modo = h.modo);
  insert into public.habitos (sala_id, chave, nome, modo, vale_desde)
  select p_sala, n.chave, n.nome, n.modo, v_proxima from jsonb_to_recordset(v_nova) as n(chave text, nome text, modo text)
  where not exists (select 1 from public.habitos h where h.sala_id = p_sala and h.vale_ate is null and h.chave = n.chave);
end $$;

-- Hábitos de todas as salas em que ela estava ativa naquele dia, um por chave.
create function interno.habitos_dela(p_eu uuid, p_dia date) returns table (chave text, nome text, modo text, conta_em_grupo boolean)
language sql stable set search_path = ''
as $$
  select h.chave, min(h.nome), case when bool_or(h.modo = 'foto') then 'foto' else 'toque' end, bool_or(s.tipo = 'grupo')
  from public.participacoes p
  join public.salas s on s.id = p.sala_id
  cross join lateral interno.habitos_validos(s.id, p_dia) h
  where p.usuaria_id = p_eu and p.estado = 'ativa'
    and (p.saiu_em is null or (interno.dia(p.entrou_em) <= p_dia and p_dia < interno.dia(p.saiu_em)))
  group by h.chave
$$;
