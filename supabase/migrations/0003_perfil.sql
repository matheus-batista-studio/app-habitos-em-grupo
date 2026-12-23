create function interno.limpar_texto(p_texto text) returns text
language sql immutable set search_path = ''
as $$ select btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')) $$;

create function interno.criar_perfil(p_eu uuid, p_apelido text, p_agora timestamptz) returns public.perfis
language plpgsql set search_path = ''
as $$
declare
  v_apelido text := interno.limpar_texto(p_apelido);
  v_perfil public.perfis;
  v_sala uuid;
begin
  if char_length(v_apelido) not between 1 and 24 then
    raise exception 'apelido_invalido';
  end if;

  insert into public.perfis (id, apelido, criado_em) values (p_eu, v_apelido, p_agora)
  on conflict (id) do update set apelido = excluded.apelido
  returning * into v_perfil;

  insert into public.salas (tipo, criadora, criada_em) values ('pessoal', p_eu, p_agora)
  on conflict (criadora) where tipo = 'pessoal' do nothing
  returning id into v_sala;
  if v_sala is not null then
    insert into public.participacoes (sala_id, usuaria_id, estado, entrou_em) values (v_sala, p_eu, 'ativa', p_agora);
  end if;
  return v_perfil;
end $$;

create function interno.sala_pessoal(p_eu uuid) returns uuid
language sql stable set search_path = ''
as $$ select id from public.salas where criadora = p_eu and tipo = 'pessoal' $$;

create function interno.confirmar_conta(p_eu uuid, p_anonima boolean, p_agora timestamptz) returns public.perfis
language plpgsql set search_path = ''
as $$
declare
  v_perfil public.perfis;
begin
  if p_anonima then
    raise exception 'conta_anonima';
  end if;
  update public.perfis set declarou = true, aceitou_termos_em = coalesce(aceitou_termos_em, p_agora)
  where id = p_eu returning * into v_perfil;
  return v_perfil;
end $$;
