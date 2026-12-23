create table public.perfis (
  id uuid primary key references auth.users on delete cascade,
  apelido text not null,
  declarou boolean not null default false,
  aceitou_termos_em timestamptz,
  criado_em timestamptz not null
);

create table public.salas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('pessoal', 'grupo')),
  nome text,
  dias_meta int check (dias_meta between 1 and 7),
  codigo text unique,
  entrada text check (entrada in ('aberta', 'aprovacao')),
  criadora uuid not null references public.perfis on delete cascade,
  criada_em timestamptz not null
);
create unique index uma_sala_pessoal on public.salas (criadora) where tipo = 'pessoal';

create table public.participacoes (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas on delete cascade,
  usuaria_id uuid not null references public.perfis on delete cascade,
  estado text not null check (estado in ('ativa', 'pendente')),
  entrou_em timestamptz not null,
  saiu_em timestamptz
);
create unique index uma_participacao_aberta on public.participacoes (sala_id, usuaria_id) where saiu_em is null;
create index participacoes_da_usuaria on public.participacoes (usuaria_id);

-- Um hábito vale no dia d quando vale_desde <= d e (vale_ate é nulo ou d < vale_ate).
create table public.habitos (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas on delete cascade,
  chave text not null,
  nome text not null,
  modo text not null check (modo in ('toque', 'foto')),
  vale_desde date not null,
  vale_ate date,
  unique (sala_id, chave, vale_desde)
);

create table public.registros (
  id uuid primary key default gen_random_uuid(),
  usuaria_id uuid not null references public.perfis on delete cascade,
  dia date not null,
  chave text not null,
  foto_path text,
  criado_em timestamptz not null,
  unique (usuaria_id, dia, chave)
);
create index registros_por_foto on public.registros (foto_path) where foto_path is not null;

create table public.forcas (
  registro_id uuid not null references public.registros on delete cascade,
  de uuid not null references public.perfis on delete cascade,
  criado_em timestamptz not null,
  primary key (registro_id, de)
);

create table public.lembretes (
  usuaria_id uuid not null references public.perfis on delete cascade,
  chave text not null,
  hora int not null check (hora between 0 and 23),
  primary key (usuaria_id, chave)
);

create table public.admins (
  usuaria_id uuid primary key references public.perfis on delete cascade
);

create table public.sugestoes (
  chave text primary key,
  nome text not null,
  modo_padrao text not null check (modo_padrao in ('toque', 'foto')),
  ordem int not null,
  apelidos text[] not null
);

alter table public.perfis enable row level security;
alter table public.salas enable row level security;
alter table public.participacoes enable row level security;
alter table public.habitos enable row level security;
alter table public.registros enable row level security;
alter table public.forcas enable row level security;
alter table public.lembretes enable row level security;
alter table public.admins enable row level security;
alter table public.sugestoes enable row level security;

create function interno.limite_de_habitos() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_tipo text;
  v_abertos int;
begin
  -- trava a sala para duas inclusões ao mesmo tempo não passarem juntas do limite
  select tipo into v_tipo from public.salas where id = new.sala_id for update;
  select count(*) into v_abertos from public.habitos where sala_id = new.sala_id and vale_ate is null;
  if v_abertos > (case v_tipo when 'grupo' then 4 else 20 end) then
    raise exception 'limite_de_habitos';
  end if;
  return null;
end $$;

create trigger limite_de_habitos after insert or update on public.habitos
for each row execute function interno.limite_de_habitos();

insert into public.sugestoes (chave, nome, modo_padrao, ordem, apelidos) values
  ('treino', 'Treino', 'foto', 1, '{treino}'),
  ('agua', 'Água', 'toque', 2, '{agua,água}'),
  ('leitura', 'Leitura', 'toque', 3, '{leitura}'),
  ('suplementacao', 'Suplementação', 'toque', 4, '{suplementacao,suplementação}'),
  ('dormir-cedo', 'Dormir cedo', 'toque', 5, '{dormir cedo}'),
  ('alongamento', 'Alongamento', 'toque', 6, '{alongamento}'),
  ('meditacao', 'Meditação', 'toque', 7, '{meditacao,meditação}'),
  ('skincare', 'Skincare', 'toque', 8, '{skincare}'),
  ('estudar', 'Estudar', 'toque', 9, '{estudar}');
