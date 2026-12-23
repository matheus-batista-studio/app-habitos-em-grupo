-- Foto particular continua particular: o grupo só vê a que foi registrada depois que ela entrou.
create function interno.grupo_ve_foto(p_sala uuid, p_usuaria uuid, p_criado_em timestamptz) returns boolean
language sql stable set search_path = ''
as $$
  select exists (select 1 from public.participacoes p
    where p.sala_id = p_sala and p.usuaria_id = p_usuaria and p.estado = 'ativa' and p.saiu_em is null and p.entrou_em <= p_criado_em)
$$;

create or replace function interno.feed(p_eu uuid, p_sala uuid, p_hoje date)
returns table (registro_id uuid, usuaria_id uuid, apelido text, chave text, habito text, criado_em timestamptz, foto_path text, forcas int, eu_dei boolean)
language plpgsql stable set search_path = ''
as $$
begin
  perform interno.exigir_participa(p_eu, p_sala);
  return query
  select r.id, r.usuaria_id, f.apelido, r.chave, h.nome, r.criado_em,
    case when r.usuaria_id = p_eu or interno.grupo_ve_foto(p_sala, r.usuaria_id, r.criado_em) then r.foto_path end,
    (select count(*)::int from public.forcas k where k.registro_id = r.id),
    exists (select 1 from public.forcas k where k.registro_id = r.id and k.de = p_eu)
  from interno.pontos(p_sala, p_hoje, p_hoje, false) x
  join public.registros r on r.usuaria_id = x.usuaria_id and r.dia = x.dia and r.chave = x.chave
  join public.perfis f on f.id = r.usuaria_id
  join interno.habitos_validos(p_sala, p_hoje) h on h.chave = r.chave
  order by r.criado_em desc, r.id;
end $$;

create or replace function public.pode_ver_foto(p_caminho text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select starts_with(p_caminho, interno.eu() || '/') or exists (
    select 1 from public.registros r
    cross join lateral (select interno.eu() as id) e
    join public.participacoes p on p.usuaria_id = e.id and p.estado = 'ativa' and p.saiu_em is null and interno.dia(p.entrou_em) <= r.dia
    join public.salas s on s.id = p.sala_id and s.tipo = 'grupo'
    cross join lateral interno.pontos(s.id, r.dia, r.dia, false) x
    where r.foto_path = p_caminho and x.usuaria_id = r.usuaria_id and x.chave = r.chave
      and interno.grupo_ve_foto(s.id, r.usuaria_id, r.criado_em))
$$;

-- Foto nova no mesmo dia renova a hora: vale como publicada agora.
create or replace function interno.registrar(p_eu uuid, p_chave text, p_foto_path text, p_agora timestamptz) returns public.registros
language plpgsql set search_path = ''
as $$
declare
  v_dia date := interno.dia(p_agora);
  v_registro public.registros;
begin
  if not exists (select 1 from interno.habitos_dela(p_eu, v_dia) h where h.chave = p_chave) then
    raise exception 'habito_desconhecido';
  end if;
  if p_foto_path is not null and not (starts_with(p_foto_path, p_eu || '/')
    and exists (select 1 from storage.objects o where o.bucket_id = 'fotos' and o.name = p_foto_path)) then
    raise exception 'foto_invalida';
  end if;
  insert into public.registros (usuaria_id, dia, chave, foto_path, criado_em)
  values (p_eu, v_dia, p_chave, p_foto_path, p_agora)
  on conflict (usuaria_id, dia, chave) do update set
    foto_path = coalesce(excluded.foto_path, public.registros.foto_path),
    criado_em = case when excluded.foto_path is null then public.registros.criado_em else excluded.criado_em end
  returning * into v_registro;
  return v_registro;
end $$;

create or replace function interno.definir_habitos_do_grupo(p_eu uuid, p_sala uuid, p_habitos jsonb, p_agora timestamptz) returns void
language plpgsql set search_path = ''
as $$
declare
  v_proxima date := interno.segunda(interno.dia(p_agora)) + 7;
  v_lista jsonb := p_habitos;
  v_nova jsonb;
begin
  perform interno.exigir_criadora(p_eu, p_sala);
  perform 1 from public.salas where id = p_sala for update;
  -- hábito livre que só existe na troca já marcada volta a ser descrito pelo nome, porque a troca é refeita
  if jsonb_typeof(p_habitos) = 'array' then
    select jsonb_agg(case when m.nome is null then i.item
      else jsonb_build_object('nome', m.nome, 'modo', coalesce(i.item ->> 'modo', m.modo)) end order by i.ordem) into v_lista
    from jsonb_array_elements(p_habitos) with ordinality i(item, ordem)
    left join public.habitos m on m.sala_id = p_sala and m.vale_desde = v_proxima and m.chave = i.item ->> 'chave' and m.chave like 'livre:%'
      and not exists (select 1 from public.habitos a where a.sala_id = p_sala and a.chave = m.chave and a.vale_desde < v_proxima);
  end if;
  -- desfaz a troca já marcada para a próxima segunda e recomeça do que vale hoje
  delete from public.habitos where sala_id = p_sala and vale_desde = v_proxima;
  update public.habitos set vale_ate = null where sala_id = p_sala and vale_ate = v_proxima;
  select jsonb_agg(to_jsonb(l)) into v_nova from interno.resolver_lista(p_sala, v_lista) l;

  update public.habitos h set vale_ate = v_proxima
  where h.sala_id = p_sala and h.vale_ate is null
    and not exists (select 1 from jsonb_to_recordset(v_nova) as n(chave text, modo text) where n.chave = h.chave and n.modo = h.modo);
  insert into public.habitos (sala_id, chave, nome, modo, vale_desde)
  select p_sala, n.chave, n.nome, n.modo, v_proxima from jsonb_to_recordset(v_nova) as n(chave text, nome text, modo text)
  where not exists (select 1 from public.habitos h where h.sala_id = p_sala and h.vale_ate is null and h.chave = n.chave);
end $$;

create or replace function interno.dar_forca(p_eu uuid, p_registro uuid, p_dar boolean) returns void
language plpgsql set search_path = ''
as $$
begin
  if not exists (select 1 from public.registros where id = p_registro) then
    raise exception 'registro_desfeito';
  end if;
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

revoke all on function interno.grupo_ve_foto(uuid, uuid, timestamptz) from public, anon, authenticated;
