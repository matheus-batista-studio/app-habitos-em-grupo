-- p_item: {"chave": "treino"} ou {"nome": "Estudar inglês"}, com "modo" opcional.
-- Hábito livre volta com chave nula: quem grava decide a chave.
create function interno.resolver_habito(p_item jsonb) returns table (chave text, nome text, modo text)
language plpgsql stable set search_path = '' as $$
declare
  v_sugestao public.sugestoes;
  v_modo text := p_item ->> 'modo';
  v_nome text;
begin
  if v_modo is not null and v_modo not in ('toque', 'foto') then raise exception 'modo_invalido'; end if;
  if p_item ->> 'chave' is not null then
    select * into v_sugestao from public.sugestoes s where s.chave = p_item ->> 'chave';
    if not found then raise exception 'habito_desconhecido'; end if;
  else
    v_nome := interno.limpar_texto(p_item ->> 'nome');
    if length(v_nome) not between 1 and 24 then raise exception 'nome_invalido'; end if;
    select * into v_sugestao from public.sugestoes s where interno.sem_acento(v_nome) = any (s.apelidos);
  end if;
  chave := v_sugestao.chave;
  nome := coalesce(v_sugestao.nome, v_nome);
  modo := coalesce(v_modo, v_sugestao.modo_padrao, 'toque');
  return next;
end $$;

create function interno.habitos_validos(p_sala uuid, p_dia date) returns setof public.habitos
language sql stable set search_path = '' as $$
  select * from public.habitos
  where sala_id = p_sala and vale_desde <= p_dia and (vale_ate is null or p_dia < vale_ate)
  order by vale_desde, nome
$$;

create function interno.participa(p_eu uuid, p_sala uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.participacoes
    where sala_id = p_sala and usuaria_id = p_eu and estado = 'ativa' and saiu_em is null)
$$;

-- Hábitos dela num dia, somando Meus hábitos e os grupos em que estava naquele dia.
-- Quem saiu de um grupo mantém os dias passados na própria constância.
create function interno.habitos_dela(p_eu uuid, p_dia date)
returns table (chave text, nome text, modo text, conta_em_grupo boolean)
language sql stable set search_path = '' as $$
  select h.chave, max(h.nome), min(h.modo), bool_or(s.tipo = 'grupo') -- 'foto' < 'toque': vale o mais exigente
  from public.participacoes p
  join public.salas s on s.id = p.sala_id
  cross join lateral interno.habitos_validos(s.id, p_dia) h
  where p.usuaria_id = p_eu and p.estado = 'ativa'
    and interno.dia(p.entrou_em) <= p_dia
    and (p.saiu_em is null or p_dia < interno.dia(p.saiu_em))
  group by h.chave
$$;

create function interno.adicionar_habito_pessoal(p_eu uuid, p_item jsonb, p_agora timestamptz) returns public.habitos
language plpgsql set search_path = '' as $$
declare
  v_hoje date := interno.dia(p_agora);
  v_sala uuid := interno.sala_pessoal(p_eu);
  v_novo record;
  v_habito public.habitos;
  v_id uuid := gen_random_uuid();
begin
  perform interno.exige_perfil(p_eu);
  select * into v_novo from interno.resolver_habito(p_item);
  perform 1 from public.salas where id = v_sala for update;
  -- Já existe aberto, ou foi removido hoje: é o mesmo hábito.
  select * into v_habito from public.habitos h
    where h.sala_id = v_sala and (h.vale_ate is null or h.vale_ate = v_hoje)
      and (h.chave = v_novo.chave
        or (v_novo.chave is null and h.chave like 'livre:%' and interno.sem_acento(h.nome) = interno.sem_acento(v_novo.nome)))
    order by h.vale_ate nulls first, h.vale_desde desc limit 1;
  if found then
    if v_habito.vale_ate is not null then
      update public.habitos set vale_ate = null, modo = v_novo.modo where id = v_habito.id returning * into v_habito;
    end if;
    return v_habito;
  end if;
  insert into public.habitos (id, sala_id, chave, nome, modo, vale_desde)
    values (v_id, v_sala, coalesce(v_novo.chave, 'livre:' || v_id), v_novo.nome, v_novo.modo, v_hoje)
    returning * into v_habito;
  return v_habito;
end $$;

create function interno.remover_habito_pessoal(p_eu uuid, p_habito uuid, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.habitos where id = p_habito and sala_id = interno.sala_pessoal(p_eu)) then
    raise exception 'nao_e_seu';
  end if;
  update public.habitos set vale_ate = interno.dia(p_agora) where id = p_habito and vale_ate is null;
end $$;

create function interno.definir_lembrete(p_eu uuid, p_chave text, p_hora int, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  if p_hora is null then
    delete from public.lembretes where usuaria_id = p_eu and chave = p_chave;
    return;
  end if;
  if p_hora not between 0 and 23 then raise exception 'hora_invalida'; end if;
  if not exists (select 1 from interno.habitos_dela(p_eu, interno.dia(p_agora)) h where h.chave = p_chave) then
    raise exception 'habito_desconhecido';
  end if;
  insert into public.lembretes (usuaria_id, chave, hora) values (p_eu, p_chave, p_hora)
    on conflict (usuaria_id, chave) do update set hora = excluded.hora;
end $$;
