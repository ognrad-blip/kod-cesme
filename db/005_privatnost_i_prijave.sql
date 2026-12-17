-- 005: napomena o firmi samo za restoran, zaposleni ne čita ceo red firme, ograničenje pogrešnih prijava po mreži.

-- ---------- 1) Napomena restorana o firmi ----------
-- Do sada je bila kolona firms.note, a red firme čita svaki njen član, pa je "vidi samo restoran" bilo netačno.
create table public.firm_private (
  firm_id uuid primary key references public.firms(id) on delete cascade,
  note text,
  updated_at timestamptz not null default now()
);
insert into public.firm_private (firm_id, note)
  select id, note from public.firms where note is not null and btrim(note) <> '';
alter table public.firms drop column note;

alter table public.firm_private enable row level security;
create policy firm_private_rest on public.firm_private for all to authenticated
  using (my_role() = 'restaurant') with check (my_role() = 'restaurant');
revoke all on public.firm_private from anon, authenticated;
grant select, insert, update, delete on public.firm_private to authenticated;

-- ---------- 2) Zaposleni ne čita red firme ----------
-- Red firme (popust, kontakt, link za prijavu) sada čitaju samo restoran i administrator te firme.
-- Zaposleni dobija samo ono što mu treba za prikaz: naziv, ko poručuje, da li je firma aktivna, uobičajeni termin.
drop policy firms_read on public.firms;
create policy firms_read on public.firms for select to authenticated
  using (my_role() = 'restaurant' or (my_role() = 'admin' and id = my_firm()));

create function public.my_firm_info()
returns table (id uuid, name text, mode text, active boolean, default_slot text)
language sql stable security definer set search_path = public as
$$ select f.id, f.name, f.mode, f.active, f.default_slot
   from firms f
   where f.id = (select p.firm_id from profiles p where p.id = auth.uid() and p.active) $$;
revoke all on function public.my_firm_info() from public, anon;
grant execute on function public.my_firm_info() to authenticated;

-- ---------- 3) Pogrešne prijave po mreži (samo server sme da čita) ----------
-- Čuva se otisak adrese i vreme. Server odbija prijavu posle 20 pogrešnih pokušaja u 15 minuta sa iste adrese.
create table public.login_tries (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index login_tries_ip on public.login_tries(ip_hash, at);
alter table public.login_tries enable row level security;
revoke all on public.login_tries from anon, authenticated;
