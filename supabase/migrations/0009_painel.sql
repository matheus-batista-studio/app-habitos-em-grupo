-- Painel dos fundadores: só números. Semana de vida 1 é a semana em que o grupo foi criado.
create function interno.painel_semanas(p_hoje date) returns table (semana int, participantes int, ativas int)
language sql stable set search_path = '' as $$
  select n, coalesce(sum(c.participantes), 0)::int, coalesce(sum(c.ativas), 0)::int
  from generate_series(1, 6) n
  left join lateral (
    select
      (select count(distinct p.usuaria_id) from public.participacoes p
        where p.sala_id = s.id and p.estado = 'ativa' and interno.dia(p.entrou_em) <= w.seg + 6) as participantes,
      (select count(distinct x.usuaria_id) from interno.pontos(s.id, w.seg, w.seg + 6, true) x) as ativas
    from public.salas s
    cross join lateral (select interno.segunda(interno.dia(s.criada_em)) + 7 * (n - 1) as seg) w
    where s.tipo = 'grupo' and w.seg <= p_hoje
  ) c on true
  group by n order by n
$$;

create function interno.painel_grupos(p_hoje date)
returns table (sala_id uuid, nome text, criada_em date, semana_de_vida int, participantes int, ativas_7d int, meta int, pontos int, esfriando boolean)
language sql stable set search_path = '' as $$
  select s.id, s.nome, d.criada, (interno.segunda(p_hoje) - interno.segunda(d.criada)) / 7 + 1,
    c.participantes, c.ativas, interno.meta(s.id, interno.segunda(p_hoje)),
    (select count(*)::int from interno.pontos(s.id, interno.segunda(p_hoje), interno.segunda(p_hoje) + 6, false)),
    d.criada <= p_hoje - 7 and c.ativas * 2 < c.participantes
  from public.salas s
  cross join lateral (select interno.dia(s.criada_em) as criada) d
  cross join lateral (select
    (select count(*)::int from public.participacoes p where p.sala_id = s.id and p.estado = 'ativa' and p.saiu_em is null) as participantes,
    (select count(distinct x.usuaria_id)::int from interno.pontos(s.id, p_hoje - 6, p_hoje, false) x) as ativas) c
  where s.tipo = 'grupo'
  order by d.criada, s.nome
$$;

create function interno.painel_resumo(p_hoje date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'grupos', (select count(*) from public.salas where tipo = 'grupo'),
    'participantes', (select count(distinct p.usuaria_id) from public.participacoes p join public.salas s on s.id = p.sala_id
      where s.tipo = 'grupo' and p.estado = 'ativa' and p.saiu_em is null),
    'ativas_7d', (select count(distinct x.usuaria_id) from public.salas s
      cross join lateral interno.pontos(s.id, p_hoje - 6, p_hoje, false) x where s.tipo = 'grupo'),
    'pct_semana6', (select round(100.0 * ativas / nullif(participantes, 0))::int from interno.painel_semanas(p_hoje) where semana = 6),
    'esfriando', (select count(*) from interno.painel_grupos(p_hoje) where esfriando))
$$;

create function interno.exige_admin() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.admins where usuaria_id = interno.eu()) then raise exception 'nao_e_admin'; end if;
end $$;

create function public.painel_semanas() returns table (semana int, participantes int, ativas int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform interno.exige_admin();
  return query select * from interno.painel_semanas(interno.dia(now()));
end $$;

create function public.painel_grupos()
returns table (sala_id uuid, nome text, criada_em date, semana_de_vida int, participantes int, ativas_7d int, meta int, pontos int, esfriando boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform interno.exige_admin();
  return query select * from interno.painel_grupos(interno.dia(now()));
end $$;

create function public.painel_resumo() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform interno.exige_admin();
  return interno.painel_resumo(interno.dia(now()));
end $$;

grant execute on function public.painel_semanas(), public.painel_grupos(), public.painel_resumo() to authenticated;
