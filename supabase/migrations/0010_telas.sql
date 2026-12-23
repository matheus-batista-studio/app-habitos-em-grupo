-- O que as telas precisam e faltava na API.
create function public.meu_perfil() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', p.id, 'apelido', p.apelido, 'declarou', p.declarou,
    'admin', exists (select 1 from public.admins a where a.usuaria_id = p.id))
  from (select interno.eu() as id) e left join public.perfis p on p.id = e.id where p.id is not null
$$;

create function public.habitos_da_proxima_semana(p_sala uuid) returns table (chave text, nome text, modo text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform interno.exigir_participa(interno.eu(), p_sala);
  return query
  select h.chave, h.nome, h.modo from interno.habitos_validos(p_sala, interno.segunda(interno.dia(now())) + 7) h
  left join public.sugestoes g on g.chave = h.chave order by g.ordem, h.nome;
end $$;

-- O app apaga as fotos antes, pela API de arquivos. O resto cai em cascata.
create function public.apagar_conta() returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  delete from auth.users where id = interno.eu();
end $$;

revoke all on function public.meu_perfil(), public.habitos_da_proxima_semana(uuid), public.apagar_conta() from public, anon;
grant execute on function public.meu_perfil(), public.habitos_da_proxima_semana(uuid), public.apagar_conta() to authenticated;
