-- Prijavljeni uređaji. Posle PIN-a telefon dobija dugotrajan ključ (ovde je samo njegov sha256),
-- kojim server izdaje kratkotrajne propusnice za bazu. Tako prijava ne zavisi od ograničenja
-- Supabase Auth servisa (30 prijava na 5 minuta sa iste mreže), što je cela firma na jednom Wi-Fi-ju.
create table public.devices (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_used timestamptz not null default now()
);
create index devices_user on public.devices(user_id);
alter table public.devices enable row level security;
revoke all on public.devices from anon, authenticated;
