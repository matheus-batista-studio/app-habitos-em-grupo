create function interno.registrar(p_eu uuid, p_chave text, p_foto_path text, p_agora timestamptz) returns public.registros
language plpgsql set search_path = '' as $$
declare
  v_dia date := interno.dia(p_agora);
  v_registro public.registros;
begin
  if not exists (select 1 from interno.habitos_dela(p_eu, v_dia) h where h.chave = p_chave) then
    raise exception 'habito_desconhecido';
  end if;
  -- {usuaria}/{dia}/{arquivo}.jpg, sempre na pasta dela
  if p_foto_path is not null and p_foto_path !~ ('^' || p_eu || '/\d{4}-\d{2}-\d{2}/[A-Za-z0-9_-]+\.jpg$') then
    raise exception 'foto_invalida';
  end if;
  insert into public.registros (usuaria_id, dia, chave, foto_path, criado_em) values (p_eu, v_dia, p_chave, p_foto_path, p_agora)
    on conflict (usuaria_id, dia, chave) do update set foto_path = coalesce(excluded.foto_path, public.registros.foto_path)
    returning * into v_registro;
  return v_registro;
end $$;

create function interno.desfazer(p_eu uuid, p_chave text, p_agora timestamptz) returns void
language sql set search_path = '' as $$
  delete from public.registros where usuaria_id = p_eu and chave = p_chave and dia = interno.dia(p_agora)
$$;

-- Um ponto = registro de quem estava ativa na sala naquele dia, num hábito que valia, no modo que a sala pede.
create function interno.pontos(p_sala uuid, p_de date, p_ate date, p_com_saidas boolean)
returns table (usuaria_id uuid, dia date, chave text)
language sql stable set search_path = '' as $$
  select distinct r.usuaria_id, r.dia, r.chave
  from public.participacoes p
  join public.registros r on r.usuaria_id = p.usuaria_id and r.dia between p_de and p_ate
  join public.habitos h on h.sala_id = p.sala_id and h.chave = r.chave
    and h.vale_desde <= r.dia and (h.vale_ate is null or r.dia < h.vale_ate)
    and (h.modo = 'toque' or r.foto_path is not null)
  where p.sala_id = p_sala and p.estado = 'ativa'
    and interno.dia(p.entrou_em) <= r.dia
    and (p.saiu_em is null or (p_com_saidas and r.dia <= interno.dia(p.saiu_em)))
$$;

create function interno.pontos_dela(p_eu uuid, p_de date, p_ate date) returns table (dia date, chave text)
language sql stable set search_path = '' as $$
  select r.dia, r.chave from public.registros r
  where r.usuaria_id = p_eu and r.dia between p_de and p_ate
    and exists (select 1 from interno.habitos_dela(p_eu, r.dia) h where h.chave = r.chave)
$$;
