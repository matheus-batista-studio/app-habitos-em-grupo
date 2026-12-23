-- Regras do produto. Nada daqui é acessível pelo app (ver 0008).
create schema interno;

create function interno.dia(p_agora timestamptz) returns date
language sql immutable set search_path = ''
as $$ select (p_agora at time zone 'America/Sao_Paulo')::date $$;

create function interno.segunda(p_dia date) returns date
language sql immutable set search_path = ''
as $$ select p_dia - (extract(isodow from p_dia)::int - 1) $$;
