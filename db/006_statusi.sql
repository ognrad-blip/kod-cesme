-- 006: status porudžbina (Poslata → Prihvaćena → U pripremi → Na putu → Dostavljena, uz Otkazana i Problem).
-- Status se vodi po firmi i danu, jer jedna firma dobija jednu dostavu dnevno. Restoran pomera korake,
-- administrator firme potvrđuje prijem ili prijavljuje problem. Otkazani obroci se pamte posebno.

create table public.day_status (
  firm_id uuid not null references public.firms(id) on delete cascade,
  day date not null,
  accepted_at timestamptz,      -- restoran prihvatio (posle roka od 10h prikazuje se kao prihvaćeno i bez klika)
  prep_at timestamptz,          -- u pripremi
  sent_at timestamptz,          -- na putu
  delivered_at timestamptz,     -- dostavljeno
  delivered_by text,            -- ko je potvrdio dostavu (ime)
  problem text,                 -- šta firma prijavljuje
  problem_at timestamptz,
  problem_by text,
  resolved_at timestamptz,      -- restoran rešio problem
  updated_at timestamptz not null default now(),
  primary key (firm_id, day)
);

-- Obrok koji je neko imao pa ga više nema (bez obroka, smanjena količina na nulu, ugašen nalog).
-- Bez stranih ključeva: red ostaje i kad se osoba ili jelo kasnije obriše.
create table public.order_cancels (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null,
  employee_id uuid,
  person_name text,
  day date not null,
  dish_id uuid,
  dish_name text,
  qty int not null default 1,
  at timestamptz not null default now()
);
create index order_cancels_day on public.order_cancels(day);

create function public.log_order_cancel() returns trigger language plpgsql security definer set search_path = public as $$
declare pn text; dn text;
begin
  if old.day < (local_now())::date then return old; end if;               -- prošli dani se ne beleže (obračun, brisanje naloga)
  if not exists (select 1 from firms where id = old.firm_id) then return old; end if;   -- brisanje cele firme
  if old.employee_id is not null then
    select full_name into pn from profiles where id = old.employee_id;
    if pn is null then return old; end if;                                 -- osoba obrisana zauvek
  end if;
  select name into dn from dishes where id = old.dish_id;
  insert into order_cancels (firm_id, employee_id, person_name, day, dish_id, dish_name, qty)
  values (old.firm_id, old.employee_id, pn, old.day, old.dish_id, dn, old.qty);
  return old;
end $$;
create trigger orders_cancel_log after delete on public.orders for each row execute function public.log_order_cancel();

-- Ko ponovo poruči, više nije otkazan.
create function public.clear_order_cancel() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.employee_id is not null then
    delete from order_cancels where employee_id = new.employee_id and day = new.day;
  else
    delete from order_cancels where firm_id = new.firm_id and day = new.day and employee_id is null and dish_id = new.dish_id;
  end if;
  return new;
end $$;
create trigger orders_cancel_clear after insert on public.orders for each row execute function public.clear_order_cancel();

alter table public.day_status enable row level security;
alter table public.order_cancels enable row level security;
create policy day_status_read on public.day_status for select to authenticated using (my_role() = 'restaurant' or firm_id = my_firm());
create policy order_cancels_read on public.order_cancels for select to authenticated
  using (my_role() = 'restaurant' or (my_role() = 'admin' and firm_id = my_firm()));
revoke all on public.day_status, public.order_cancels from anon, authenticated;
grant select on public.day_status, public.order_cancels to authenticated;

-- Jedan korak statusa.
--  restoran: accept, prep, sent, delivered, resolve, undo (vraća poslednji korak)
--  administrator firme: delivered (prijem), problem (uz opis)
create function public.set_day_status(p_firm uuid, p_day date, p_step text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; fid uuid; s day_status;
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.id is null then raise exception 'Niste prijavljeni.'; end if;
  if me.role = 'restaurant' then fid := p_firm;
  elsif me.role = 'admin' then fid := me.firm_id;
  else raise exception 'Status menjaju restoran i administrator firme.'; end if;
  if not exists (select 1 from firms where id = fid) then raise exception 'Firma ne postoji.'; end if;
  if me.role = 'admin' and p_step not in ('delivered', 'problem') then raise exception 'Ovaj korak menja restoran.'; end if;
  if me.role = 'admin' and p_day > (local_now())::date then raise exception 'Prijem se potvrđuje na dan isporuke.'; end if;

  insert into day_status (firm_id, day) values (fid, p_day) on conflict do nothing;
  select * into s from day_status where firm_id = fid and day = p_day for update;

  if p_step = 'accept' then
    update day_status set accepted_at = coalesce(accepted_at, now()), updated_at = now() where firm_id = fid and day = p_day;
  elsif p_step = 'prep' then
    update day_status set accepted_at = coalesce(accepted_at, now()), prep_at = coalesce(prep_at, now()), updated_at = now()
      where firm_id = fid and day = p_day;
  elsif p_step = 'sent' then
    update day_status set accepted_at = coalesce(accepted_at, now()), prep_at = coalesce(prep_at, now()), sent_at = coalesce(sent_at, now()),
      updated_at = now() where firm_id = fid and day = p_day;
  elsif p_step = 'delivered' then
    update day_status set accepted_at = coalesce(accepted_at, now()), prep_at = coalesce(prep_at, now()), sent_at = coalesce(sent_at, now()),
      delivered_at = coalesce(delivered_at, now()), delivered_by = coalesce(delivered_by, case when me.role = 'restaurant' then 'restoran' else me.full_name end),
      updated_at = now() where firm_id = fid and day = p_day;
  elsif p_step = 'problem' then
    if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Napišite ukratko šta nije u redu.'; end if;
    update day_status set problem = left(trim(p_note), 300), problem_at = now(), problem_by = me.full_name, resolved_at = null, updated_at = now()
      where firm_id = fid and day = p_day;
  elsif p_step = 'resolve' then
    if me.role <> 'restaurant' then raise exception 'Problem zatvara restoran.'; end if;
    update day_status set resolved_at = now(), updated_at = now() where firm_id = fid and day = p_day;
  elsif p_step = 'undo' then
    if s.delivered_at is not null then update day_status set delivered_at = null, delivered_by = null, updated_at = now() where firm_id = fid and day = p_day;
    elsif s.sent_at is not null then update day_status set sent_at = null, updated_at = now() where firm_id = fid and day = p_day;
    elsif s.prep_at is not null then update day_status set prep_at = null, updated_at = now() where firm_id = fid and day = p_day;
    else update day_status set accepted_at = null, updated_at = now() where firm_id = fid and day = p_day; end if;
  else raise exception 'Nepoznat korak.'; end if;
end $$;
revoke all on function public.set_day_status(uuid, date, text, text) from public, anon;
grant execute on function public.set_day_status(uuid, date, text, text) to authenticated;
revoke all on function public.log_order_cancel(), public.clear_order_cancel() from public, anon, authenticated;
