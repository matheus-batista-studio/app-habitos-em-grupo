-- Regras do Girlies ficam em "interno". O app só enxerga as funções de "public" (0008).
create schema interno;

-- O dia é sempre o de Brasília, qualquer que seja o fuso do servidor.
create function interno.dia(p_agora timestamptz) returns date
language sql immutable set search_path = '' as $$
  select (p_agora at time zone 'America/Sao_Paulo')::date
$$;

create function interno.segunda(p_dia date) returns date
language sql immutable set search_path = '' as $$
  select p_dia - (extract(isodow from p_dia)::int - 1)
$$;
