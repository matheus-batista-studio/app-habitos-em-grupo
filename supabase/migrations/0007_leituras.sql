create function interno.exigir_participa(p_eu uuid, p_sala uuid) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not interno.participa(p_eu, p_sala) then
    raise exception 'nao_participa';
  end if;
end $$;

-- Soma, entre as participantes, de dias da meta (ou os que restam para quem entrou na semana) x hábitos.
create function interno.meta(p_sala uuid, p_segunda date) returns int
language sql stable set search_path = ''
as $$
  select case when s.tipo = 'grupo' then coalesce((
    select sum(least(s.dias_meta, p_segunda + 7 - greatest(interno.dia(p.entrou_em), p_segunda)))
    from public.participacoes p
    where p.sala_id = s.id and p.estado = 'ativa' and p.saiu_em is null and interno.dia(p.entrou_em) < p_segunda + 7
  ), 0)::int * (select count(*)::int from interno.habitos_validos(s.id, p_segunda)) end
  from public.salas s where s.id = p_sala
$$;

create function interno.ranking(p_sala uuid, p_segunda date, p_chave text) returns table (usuaria_id uuid, apelido text, pontos int, posicao int)
language sql stable set search_path = ''
as $$
  with soma as (
    select x.usuaria_id, count(*)::int as n from interno.pontos(p_sala, p_segunda, p_segunda + 6, false) x
    where p_chave is null or x.chave = p_chave group by x.usuaria_id
  )
  select f.id, f.apelido, coalesce(soma.n, 0), rank() over (order by coalesce(soma.n, 0) desc)::int
  from public.participacoes p
  join public.perfis f on f.id = p.usuaria_id
  left join soma on soma.usuaria_id = p.usuaria_id
  where p.sala_id = p_sala and p.estado = 'ativa' and p.saiu_em is null
  order by 4, 2, 1
$$;

create function interno.resumo(p_eu uuid, p_sala uuid, p_hoje date) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  v_seg date := interno.segunda(p_hoje);
  v_sala public.salas;
  v_meta int;
  v_pontos int;
begin
  perform interno.exigir_participa(p_eu, p_sala);
  select * into v_sala from public.salas where id = p_sala;
  v_meta := interno.meta(p_sala, v_seg);
  select count(*) into v_pontos from interno.pontos(p_sala, v_seg, v_seg + 6, false);
  return jsonb_build_object(
    'nome', v_sala.nome, 'codigo', v_sala.codigo, 'entrada', v_sala.entrada, 'dias_meta', v_sala.dias_meta,
    'participantes', (select count(*) from public.participacoes where sala_id = p_sala and estado = 'ativa' and saiu_em is null),
    'meta', v_meta, 'pontos', v_pontos, 'faltam', greatest(v_meta - v_pontos, 0),
    'por_habito', (
      select jsonb_agg(jsonb_build_object('chave', h.chave, 'nome', h.nome, 'modo', h.modo, 'pontos',
        (select count(*) from interno.pontos(p_sala, v_seg, v_seg + 6, false) x where x.chave = h.chave)) order by g.ordem, h.nome)
      from interno.habitos_validos(p_sala, p_hoje) h left join public.sugestoes g on g.chave = h.chave),
    'minha_posicao', (select r.posicao from interno.ranking(p_sala, v_seg, null) r where r.usuaria_id = p_eu),
    'sou_criadora', v_sala.criadora = p_eu);
end $$;

-- É dela, ou é um ponto, desde que ela entrou, em algum grupo em que ela participa.
create function interno.ve_registro(p_eu uuid, p_registro uuid) returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.registros r where r.id = p_registro and (r.usuaria_id = p_eu or exists (
      select 1 from public.participacoes p join public.salas s on s.id = p.sala_id and s.tipo = 'grupo'
      cross join lateral interno.pontos(s.id, r.dia, r.dia, false) x
      where p.usuaria_id = p_eu and p.estado = 'ativa' and p.saiu_em is null and interno.dia(p.entrou_em) <= r.dia
        and x.usuaria_id = r.usuaria_id and x.chave = r.chave)))
$$;

create function interno.feed(p_eu uuid, p_sala uuid, p_hoje date)
returns table (registro_id uuid, usuaria_id uuid, apelido text, chave text, habito text, criado_em timestamptz, foto_path text, forcas int, eu_dei boolean)
language plpgsql stable set search_path = ''
as $$
begin
  perform interno.exigir_participa(p_eu, p_sala);
  return query
  select r.id, r.usuaria_id, f.apelido, r.chave, h.nome, r.criado_em, r.foto_path,
    (select count(*)::int from public.forcas k where k.registro_id = r.id),
    exists (select 1 from public.forcas k where k.registro_id = r.id and k.de = p_eu)
  from interno.pontos(p_sala, p_hoje, p_hoje, false) x
  join public.registros r on r.usuaria_id = x.usuaria_id and r.dia = x.dia and r.chave = x.chave
  join public.perfis f on f.id = r.usuaria_id
  join interno.habitos_validos(p_sala, p_hoje) h on h.chave = r.chave
  order by r.criado_em desc, r.id;
end $$;

create function interno.dar_forca(p_eu uuid, p_registro uuid, p_dar boolean) returns void
language plpgsql set search_path = ''
as $$
begin
  if not interno.ve_registro(p_eu, p_registro) then
    raise exception 'nao_participa';
  end if;
  if exists (select 1 from public.registros where id = p_registro and usuaria_id = p_eu) then
    raise exception 'registro_proprio';
  end if;
  if p_dar then
    insert into public.forcas (registro_id, de, criado_em) values (p_registro, p_eu, now()) on conflict do nothing;
  else
    delete from public.forcas where registro_id = p_registro and de = p_eu;
  end if;
end $$;

create function interno.constancia(p_eu uuid, p_sala uuid, p_hoje date) returns table (dia date, pontos int)
language plpgsql stable set search_path = ''
as $$
declare
  v_de date := interno.segunda(p_hoje) - 35;
begin
  if p_sala is not null then
    perform interno.exigir_participa(p_eu, p_sala);
  end if;
  return query
  with meus as (
    select x.dia as d from interno.pontos_dela(p_eu, v_de, p_hoje) x where p_sala is null
    union all
    select x.dia from interno.pontos(p_sala, v_de, p_hoje, true) x where p_sala is not null and x.usuaria_id = p_eu
  )
  select v_de + n, (select count(*)::int from meus where meus.d = v_de + n)
  from generate_series(0, p_hoje - v_de) n order by n;
end $$;

create function interno.meus_habitos(p_eu uuid, p_hoje date)
returns table (chave text, nome text, modo text, conta_em_grupo boolean, feito boolean, com_foto boolean, lembrete_hora int, habito_id uuid)
language sql stable set search_path = ''
as $$
  select h.chave, h.nome, h.modo, h.conta_em_grupo, r.id is not null, r.foto_path is not null, l.hora, meu.id
  from interno.habitos_dela(p_eu, p_hoje) h
  left join public.registros r on r.usuaria_id = p_eu and r.dia = p_hoje and r.chave = h.chave
  left join public.lembretes l on l.usuaria_id = p_eu and l.chave = h.chave
  left join interno.habitos_validos(interno.sala_pessoal(p_eu), p_hoje) meu on meu.chave = h.chave
  left join public.sugestoes g on g.chave = h.chave
  order by h.conta_em_grupo desc, g.ordem, h.nome, h.chave
$$;

create function interno.meus_grupos(p_eu uuid, p_hoje date)
returns table (sala_id uuid, nome text, estado text, participantes int, meta int, pontos int)
language sql stable set search_path = ''
as $$
  select s.id, s.nome, p.estado,
    case when p.estado = 'ativa' then (select count(*)::int from public.participacoes o where o.sala_id = s.id and o.estado = 'ativa' and o.saiu_em is null) end,
    case when p.estado = 'ativa' then interno.meta(s.id, interno.segunda(p_hoje)) end,
    case when p.estado = 'ativa' then (select count(*)::int from interno.pontos(s.id, interno.segunda(p_hoje), interno.segunda(p_hoje) + 6, false)) end
  from public.participacoes p join public.salas s on s.id = p.sala_id
  where p.usuaria_id = p_eu and p.saiu_em is null and s.tipo = 'grupo'
  order by p.estado, p.entrou_em, s.id
$$;

create function interno.pedidos_pendentes(p_eu uuid, p_sala uuid) returns table (participacao_id uuid, apelido text, pediu_em timestamptz)
language plpgsql stable set search_path = ''
as $$
begin
  perform interno.exigir_criadora(p_eu, p_sala);
  return query select p.id, f.apelido, p.entrou_em from public.participacoes p join public.perfis f on f.id = p.usuaria_id
  where p.sala_id = p_sala and p.estado = 'pendente' and p.saiu_em is null order by p.entrou_em, p.id;
end $$;
