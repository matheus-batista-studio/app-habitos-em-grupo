create function interno.limpar_texto(p_texto text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(normalize(coalesce(p_texto, ''), nfc), '\s+', ' ', 'g'))
$$;

-- Para comparar nomes: "Água", "agua" e " ÁGUA " são o mesmo hábito.
create function interno.sem_acento(p_texto text) returns text
language sql immutable set search_path = '' as $$
  select lower(translate(interno.limpar_texto(p_texto), 'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç', 'AAAAEEIOOOUCaaaaeeiooouc'))
$$;

create function interno.exige_perfil(p_eu uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.perfis where id = p_eu) then raise exception 'sem_perfil'; end if;
end $$;

create function interno.sala_pessoal(p_eu uuid) returns uuid
language sql stable set search_path = '' as $$
  select id from public.salas where criadora = p_eu and tipo = 'pessoal'
$$;

create function interno.criar_perfil(p_eu uuid, p_apelido text, p_agora timestamptz) returns public.perfis
language plpgsql set search_path = '' as $$
declare
  v_apelido text := interno.limpar_texto(p_apelido);
  v_perfil public.perfis;
  v_sala uuid;
begin
  if length(v_apelido) not between 1 and 24 then raise exception 'apelido_invalido'; end if;
  insert into public.perfis (id, apelido, criado_em) values (p_eu, v_apelido, p_agora)
    on conflict (id) do update set apelido = excluded.apelido
    returning * into v_perfil;
  if interno.sala_pessoal(p_eu) is null then
    insert into public.salas (tipo, nome, criadora, criada_em) values ('pessoal', 'Meus hábitos', p_eu, p_agora)
      returning id into v_sala;
    insert into public.participacoes (sala_id, usuaria_id, estado, entrou_em) values (v_sala, p_eu, 'ativa', p_agora);
  end if;
  return v_perfil;
end $$;

create function interno.confirmar_conta(p_eu uuid, p_anonima boolean, p_agora timestamptz) returns public.perfis
language plpgsql set search_path = '' as $$
declare
  v_perfil public.perfis;
begin
  if p_anonima then raise exception 'conta_anonima'; end if;
  perform interno.exige_perfil(p_eu);
  update public.perfis set declarou = true, aceitou_termos_em = coalesce(aceitou_termos_em, p_agora)
    where id = p_eu returning * into v_perfil;
  return v_perfil;
end $$;
