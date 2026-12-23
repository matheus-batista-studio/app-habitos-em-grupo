-- Quem está pedindo. Sem sessão, nada anda.
create function interno.eu() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem_sessao'; end if;
  return auth.uid();
end $$;

create function interno.anonima() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

-- Fecha tudo, inclusive o que for criado depois. O Supabase abre por padrão.
revoke all on schema interno from public, anon, authenticated;
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

grant select on public.sugestoes to authenticated;
create policy "logadas leem as sugestões" on public.sugestoes for select to authenticated using (true);

-- API do app: funções finas que passam quem pede e a hora. As regras estão em "interno".
create function public.criar_perfil(p_apelido text) returns public.perfis
language sql security definer set search_path = '' as $$
  select * from interno.criar_perfil(interno.eu(), p_apelido, now())
$$;

create function public.confirmar_conta() returns public.perfis
language sql security definer set search_path = '' as $$
  select * from interno.confirmar_conta(interno.eu(), interno.anonima(), now())
$$;

create function public.adicionar_habito_pessoal(p_item jsonb) returns public.habitos
language sql security definer set search_path = '' as $$
  select * from interno.adicionar_habito_pessoal(interno.eu(), p_item, now())
$$;

create function public.remover_habito_pessoal(p_habito uuid) returns void
language sql security definer set search_path = '' as $$
  select interno.remover_habito_pessoal(interno.eu(), p_habito, now())
$$;

create function public.definir_lembrete(p_chave text, p_hora int) returns void
language sql security definer set search_path = '' as $$
  select interno.definir_lembrete(interno.eu(), p_chave, p_hora, now())
$$;

create function public.criar_grupo(p_nome text, p_dias_meta int, p_habitos jsonb, p_entrada text) returns public.salas
language sql security definer set search_path = '' as $$
  select * from interno.criar_grupo(interno.eu(), p_nome, p_dias_meta, p_habitos, p_entrada, now())
$$;

create function public.entrar_por_codigo(p_codigo text) returns jsonb
language sql security definer set search_path = '' as $$
  select interno.entrar_por_codigo(interno.eu(), p_codigo, now())
$$;

create function public.responder_pedido(p_participacao uuid, p_aceitar boolean) returns void
language sql security definer set search_path = '' as $$
  select interno.responder_pedido(interno.eu(), p_participacao, p_aceitar, now())
$$;

create function public.sair_do_grupo(p_sala uuid) returns void
language sql security definer set search_path = '' as $$
  select interno.sair_do_grupo(interno.eu(), p_sala, now())
$$;

create function public.remover_participante(p_sala uuid, p_usuaria uuid) returns void
language sql security definer set search_path = '' as $$
  select interno.remover_participante(interno.eu(), p_sala, p_usuaria, now())
$$;

create function public.definir_entrada(p_sala uuid, p_entrada text) returns void
language sql security definer set search_path = '' as $$
  select interno.definir_entrada(interno.eu(), p_sala, p_entrada)
$$;

create function public.trocar_codigo(p_sala uuid) returns text
language sql security definer set search_path = '' as $$
  select interno.trocar_codigo(interno.eu(), p_sala)
$$;

create function public.definir_habitos_do_grupo(p_sala uuid, p_habitos jsonb) returns void
language sql security definer set search_path = '' as $$
  select interno.definir_habitos_do_grupo(interno.eu(), p_sala, p_habitos, now())
$$;

create function public.registrar(p_chave text, p_foto_path text default null) returns public.registros
language sql security definer set search_path = '' as $$
  select * from interno.registrar(interno.eu(), p_chave, p_foto_path, now())
$$;

create function public.desfazer(p_chave text) returns void
language sql security definer set search_path = '' as $$
  select interno.desfazer(interno.eu(), p_chave, now())
$$;

create function public.dar_forca(p_registro uuid, p_dar boolean) returns void
language sql security definer set search_path = '' as $$
  select interno.dar_forca(interno.eu(), p_registro, p_dar, now())
$$;

create function public.resumo(p_sala uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select interno.resumo(interno.eu(), p_sala, interno.dia(now()))
$$;

create function public.feed(p_sala uuid) returns table (registro_id uuid, usuaria_id uuid, apelido text, chave text, habito text, criado_em timestamptz, foto_path text, forcas int, eu_dei boolean)
language sql stable security definer set search_path = '' as $$
  select * from interno.feed(interno.eu(), p_sala, interno.dia(now()))
$$;

create function public.constancia(p_sala uuid default null) returns table (dia date, pontos int)
language sql stable security definer set search_path = '' as $$
  select * from interno.constancia(interno.eu(), p_sala, interno.dia(now()))
$$;

create function public.meus_habitos() returns table (chave text, nome text, modo text, conta_em_grupo boolean, feito boolean, com_foto boolean, lembrete_hora int, habito_id uuid)
language sql stable security definer set search_path = '' as $$
  select * from interno.meus_habitos(interno.eu(), interno.dia(now()))
$$;

create function public.meus_grupos() returns table (sala_id uuid, nome text, estado text, participantes int, meta int, pontos int)
language sql stable security definer set search_path = '' as $$
  select * from interno.meus_grupos(interno.eu(), interno.dia(now()))
$$;

create function public.pedidos_pendentes(p_sala uuid) returns table (participacao_id uuid, apelido text, pediu_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from interno.pedidos_pendentes(interno.eu(), p_sala)
$$;

create function public.ver_convite(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select interno.ver_convite(p_codigo) where interno.eu() is not null
$$;

create function public.ranking(p_sala uuid, p_chave text default null)
returns table (usuaria_id uuid, apelido text, pontos int, posicao int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform interno.exige_participar(interno.eu(), p_sala);
  return query select * from interno.ranking(p_sala, interno.segunda(interno.dia(now())), p_chave);
end $$;

create function public.pode_ver_foto(p_caminho text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_caminho, '/', 1) = interno.eu()::text
    or exists (select 1 from public.registros r where r.foto_path = p_caminho and interno.ve_registro(interno.eu(), r.id))
$$;

grant execute on all functions in schema public to authenticated;

-- Fotos: bucket privado, cada uma grava só na própria pasta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fotos', 'fotos', false, 1048576, array['image/jpeg']);
create policy "fotos: grava na própria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: vê a própria e a das colegas de grupo" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.pode_ver_foto(name));
create policy "fotos: apaga as próprias" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
