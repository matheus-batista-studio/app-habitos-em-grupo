create function interno.exige_participar(p_eu uuid, p_sala uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not interno.participa(p_eu, p_sala) then raise exception 'nao_participa'; end if;
end $$;

create function interno.meta(p_sala uuid, p_segunda date) returns int
language sql stable set search_path = '' as $$
  select (coalesce(sum(least(s.dias_meta, 7, p_segunda + 7 - interno.dia(p.entrou_em))), 0)
          * (select count(*) from interno.habitos_validos(p_sala, p_segunda)))::int
  from public.salas s
  left join public.participacoes p on p.sala_id = s.id and p.estado = 'ativa' and p.saiu_em is null
    and interno.dia(p.entrou_em) < p_segunda + 7
  where s.id = p_sala and s.tipo = 'grupo'
  group by s.id
$$;

create function interno.ranking(p_sala uuid, p_segunda date, p_chave text)
returns table (usuaria_id uuid, apelido text, pontos int, posicao int)
language sql stable set search_path = '' as $$
  select f.id, f.apelido, count(x.dia)::int, (rank() over (order by count(x.dia) desc))::int
  from public.participacoes p
  join public.perfis f on f.id = p.usuaria_id
  left join interno.pontos(p_sala, p_segunda, p_segunda + 6, false) x
    on x.usuaria_id = f.id and (p_chave is null or x.chave = p_chave)
  where p.sala_id = p_sala and p.estado = 'ativa' and p.saiu_em is null
  group by f.id, f.apelido
  order by 4, 2, 1
$$;

create function interno.resumo(p_eu uuid, p_sala uuid, p_hoje date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_segunda date := interno.segunda(p_hoje);
  v_sala public.salas;
  v_meta int := interno.meta(p_sala, v_segunda);
  v_pontos int;
begin
  perform interno.exige_participar(p_eu, p_sala);
  select * into v_sala from public.salas where id = p_sala;
  select count(*) into v_pontos from interno.pontos(p_sala, v_segunda, v_segunda + 6, false);
  return jsonb_build_object(
    'nome', v_sala.nome, 'codigo', v_sala.codigo, 'entrada', v_sala.entrada, 'dias_meta', v_sala.dias_meta,
    'participantes', (select count(*) from public.participacoes where sala_id = p_sala and estado = 'ativa' and saiu_em is null),
    'meta', v_meta, 'pontos', v_pontos, 'faltam', greatest(v_meta - v_pontos, 0),
    'por_habito', (select coalesce(jsonb_agg(jsonb_build_object('chave', h.chave, 'nome', h.nome, 'modo', h.modo, 'pontos',
        (select count(*) from interno.pontos(p_sala, v_segunda, v_segunda + 6, false) x where x.chave = h.chave)) order by h.nome), '[]')
      from interno.habitos_validos(p_sala, p_hoje) h),
    'proximos_habitos', (select coalesce(jsonb_agg(jsonb_build_object('chave', h.chave, 'nome', h.nome, 'modo', h.modo) order by h.nome), '[]')
      from interno.habitos_validos(p_sala, v_segunda + 7) h),
    'minha_posicao', (select r.posicao from interno.ranking(p_sala, v_segunda, null) r where r.usuaria_id = p_eu),
    'sou_criadora', v_sala.criadora = p_eu);
end $$;

create function interno.ve_registro(p_eu uuid, p_registro uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.registros r where r.id = p_registro and (
      r.usuaria_id = p_eu
      or exists (
        select 1 from public.participacoes m
        join public.salas s on s.id = m.sala_id and s.tipo = 'grupo'
        cross join lateral interno.pontos(s.id, r.dia, r.dia, false) x
        where m.usuaria_id = p_eu and m.estado = 'ativa' and m.saiu_em is null
          and x.usuaria_id = r.usuaria_id and x.chave = r.chave)))
$$;

create function interno.feed(p_eu uuid, p_sala uuid, p_hoje date)
returns table (registro_id uuid, usuaria_id uuid, apelido text, chave text, habito text, criado_em timestamptz, foto_path text, forcas int, eu_dei boolean)
language plpgsql stable set search_path = '' as $$
begin
  perform interno.exige_participar(p_eu, p_sala);
  return query
    select r.id, r.usuaria_id, f.apelido, r.chave, h.nome, r.criado_em, r.foto_path,
      (select count(*)::int from public.forcas a where a.registro_id = r.id),
      exists (select 1 from public.forcas a where a.registro_id = r.id and a.de = p_eu)
    from interno.pontos(p_sala, p_hoje, p_hoje, false) x
    join public.registros r on r.usuaria_id = x.usuaria_id and r.dia = x.dia and r.chave = x.chave
    join public.perfis f on f.id = r.usuaria_id
    join interno.habitos_validos(p_sala, p_hoje) h on h.chave = r.chave
    order by r.criado_em desc, r.id;
end $$;

create function interno.dar_forca(p_eu uuid, p_registro uuid, p_dar boolean, p_agora timestamptz) returns void
language plpgsql set search_path = '' as $$
begin
  if not interno.ve_registro(p_eu, p_registro) then raise exception 'nao_participa'; end if;
  if exists (select 1 from public.registros where id = p_registro and usuaria_id = p_eu) then raise exception 'registro_proprio'; end if;
  if p_dar then
    insert into public.forcas (registro_id, de, criado_em) values (p_registro, p_eu, p_agora) on conflict do nothing;
  else
    delete from public.forcas where registro_id = p_registro and de = p_eu;
  end if;
end $$;

-- 6 semanas, dia a dia, com zeros. p_sala nulo = Meus hábitos.
create function interno.constancia(p_eu uuid, p_sala uuid, p_hoje date) returns table (dia date, pontos int)
language plpgsql stable set search_path = '' as $$
declare
  v_de date := interno.segunda(p_hoje) - 35;
begin
  if p_sala is not null then perform interno.exige_participar(p_eu, p_sala); end if;
  return query
    with feitos as (
      select x.dia as d from interno.pontos_dela(p_eu, v_de, p_hoje) x where p_sala is null
      union all
      select x.dia from interno.pontos(p_sala, v_de, p_hoje, false) x where p_sala is not null and x.usuaria_id = p_eu
    )
    select v_de + k, (select count(*)::int from feitos where d = v_de + k)
    from generate_series(0, p_hoje - v_de) k order by k;
end $$;

-- habito_id só vem preenchido quando o hábito é da sala pessoal: é o que ela pode remover.
create function interno.meus_habitos(p_eu uuid, p_hoje date)
returns table (chave text, nome text, modo text, conta_em_grupo boolean, feito boolean, com_foto boolean, lembrete_hora int, habito_id uuid)
language sql stable set search_path = '' as $$
  select h.chave, h.nome, h.modo, h.conta_em_grupo, r.id is not null, r.foto_path is not null, l.hora, m.id
  from interno.habitos_dela(p_eu, p_hoje) h
  left join public.registros r on r.usuaria_id = p_eu and r.dia = p_hoje and r.chave = h.chave
  left join public.lembretes l on l.usuaria_id = p_eu and l.chave = h.chave
  left join interno.habitos_validos(interno.sala_pessoal(p_eu), p_hoje) m on m.chave = h.chave
  order by h.nome
$$;

create function interno.meus_grupos(p_eu uuid, p_hoje date)
returns table (sala_id uuid, nome text, estado text, participantes int, meta int, pontos int)
language sql stable set search_path = '' as $$
  select s.id, s.nome, p.estado,
    (select count(*)::int from public.participacoes o where o.sala_id = s.id and o.estado = 'ativa' and o.saiu_em is null),
    case when p.estado = 'ativa' then interno.meta(s.id, interno.segunda(p_hoje)) end,
    case when p.estado = 'ativa' then
      (select count(*)::int from interno.pontos(s.id, interno.segunda(p_hoje), interno.segunda(p_hoje) + 6, false)) end
  from public.participacoes p join public.salas s on s.id = p.sala_id
  where p.usuaria_id = p_eu and p.saiu_em is null and s.tipo = 'grupo'
  order by p.entrou_em, s.id
$$;
