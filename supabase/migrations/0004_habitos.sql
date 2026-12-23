-- p_item: {"chave": "treino"} ou {"nome": "Estudar inglês"}, com "modo" opcional.
create function interno.resolver_habito(p_item jsonb) returns table (chave text, nome text, modo text)
language plpgsql stable set search_path = ''
as $$
declare
  v_nome text := interno.limpar_texto(p_item ->> 'nome');
  v_modo text := p_item ->> 'modo';
  v_sugestao public.sugestoes;
begin
  if v_modo is not null and v_modo not in ('toque', 'foto') then
    raise exception 'modo_invalido';
  end if;

  if p_item ->> 'chave' is not null then
    select * into v_sugestao from public.sugestoes s where s.chave = p_item ->> 'chave';
    if not found then
      raise exception 'habito_desconhecido';
    end if;
  else
    -- escrito à mão igual a uma sugestão vira a sugestão
    select * into v_sugestao from public.sugestoes s where lower(v_nome) = any (s.apelidos);
    if not found then
      if char_length(v_nome) not between 1 and 24 then
        raise exception 'nome_invalido';
      end if;
      return query select null::text, v_nome, coalesce(v_modo, 'toque');
      return;
    end if;
  end if;
  return query select v_sugestao.chave, v_sugestao.nome, coalesce(v_modo, v_sugestao.modo_padrao);
end $$;

create function interno.habitos_validos(p_sala uuid, p_dia date) returns setof public.habitos
language sql stable set search_path = ''
as $$
  select * from public.habitos
  where sala_id = p_sala and vale_desde <= p_dia and (vale_ate is null or p_dia < vale_ate)
$$;

create function interno.adicionar_habito_pessoal(p_eu uuid, p_item jsonb, p_agora timestamptz) returns public.habitos
language plpgsql set search_path = ''
as $$
declare
  v_sala uuid := interno.sala_pessoal(p_eu);
  v_hoje date := interno.dia(p_agora);
  v_item record;
  v_habito public.habitos;
  v_id uuid := gen_random_uuid();
begin
  -- trava a sala antes de procurar: toque duplo simultâneo não cria dois
  perform 1 from public.salas where id = v_sala for update;
  select * into v_item from interno.resolver_habito(p_item);

  select * into v_habito from interno.habitos_validos(v_sala, v_hoje) h
  where h.chave = v_item.chave or (v_item.chave is null and lower(h.nome) = lower(v_item.nome));
  if found then
    return v_habito;
  end if;

  insert into public.habitos (id, sala_id, chave, nome, modo, vale_desde)
  values (v_id, v_sala, coalesce(v_item.chave, 'livre:' || v_id), v_item.nome, v_item.modo, v_hoje)
  -- removido e recolocado no mesmo dia: reabre a mesma linha
  on conflict (sala_id, chave, vale_desde) do update set vale_ate = null, modo = excluded.modo
  returning * into v_habito;
  return v_habito;
end $$;

create function interno.remover_habito_pessoal(p_eu uuid, p_habito uuid, p_agora timestamptz) returns void
language plpgsql set search_path = ''
as $$
begin
  if not exists (select 1 from public.habitos where id = p_habito and sala_id = interno.sala_pessoal(p_eu)) then
    raise exception 'nao_e_seu';
  end if;
  update public.habitos set vale_ate = interno.dia(p_agora) where id = p_habito and vale_ate is null;
end $$;

create function interno.definir_lembrete(p_eu uuid, p_chave text, p_hora int) returns void
language plpgsql set search_path = ''
as $$
begin
  if p_hora is null then
    delete from public.lembretes where usuaria_id = p_eu and chave = p_chave;
  else
    insert into public.lembretes (usuaria_id, chave, hora) values (p_eu, p_chave, p_hora)
    on conflict (usuaria_id, chave) do update set hora = excluded.hora;
  end if;
end $$;
