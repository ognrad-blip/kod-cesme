-- 008: dodaci posle pregleda portala.
--  A) odobrenje naloga napravljenih preko zajedničkog linka firme
--  B) dnevnik izmena porudžbina
--  C) zaključavanje meseca u obračunu
--  D) evidencija uplata (preplata) i stanje firme
--  E) ograničenje broja porcija po jelu
--  F) neradni dani
--  G) obaveštenje na sajtu i javni nedeljni meni
--  H) pravila poručivanja: nove provere u set_person_order i set_bulk_qty

-- ---------- A) Odobrenje naloga ----------
-- Ko se sam prijavi preko zajedničkog linka firme, ne može da poručuje dok ga administrator ne odobri.
-- Postojeći nalozi i nalozi koje pravi administrator su odobreni.
alter table public.profiles add column approved boolean not null default true;

create function public.approve_person(p_person uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; who profiles;
begin
  select * into me from profiles where id = auth.uid() and active;
  select * into who from profiles where id = p_person;
  if me.id is null or who.id is null then raise exception 'Osoba ne postoji.'; end if;
  if not (me.role = 'restaurant' or (me.role = 'admin' and me.firm_id = who.firm_id)) then raise exception 'Nemate pravo.'; end if;
  update profiles set approved = true where id = who.id;
end $$;

-- ---------- B) Dnevnik izmena porudžbina ----------
-- Svaki nov obrok, promena jela ili količine i svako brisanje. Bez stranih ključeva: red ostaje i kad se osoba ili jelo obrišu.
create table public.order_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  firm_id uuid not null,
  day date not null,
  employee_id uuid,
  person_name text,          -- za koga je obrok (prazno = količina bez imena)
  actor_id uuid,
  actor_name text,           -- ko je promenio (prazno = sistem, npr. gašenje naloga)
  action text not null check (action in ('novo', 'izmena', 'brisanje')),
  dish_name text,
  old_dish_name text,
  qty int,
  old_qty int
);
create index order_log_firm_day on public.order_log(firm_id, day);

create function public.log_order_change() returns trigger language plpgsql security definer set search_path = public as $$
declare o orders; an text; pn text; dn text; odn text;
begin
  if tg_op = 'DELETE' then o := old; else o := new; end if;
  if not exists (select 1 from firms where id = o.firm_id) then return null; end if;   -- brisanje cele firme
  if tg_op = 'UPDATE' and new.dish_id = old.dish_id and new.qty = old.qty then return null; end if;   -- samo napomena
  select full_name into an from profiles where id = auth.uid();
  if o.employee_id is not null then select full_name into pn from profiles where id = o.employee_id; end if;
  if tg_op <> 'DELETE' then select name into dn from dishes where id = new.dish_id; end if;
  if tg_op <> 'INSERT' then select name into odn from dishes where id = old.dish_id; end if;
  insert into order_log (firm_id, day, employee_id, person_name, actor_id, actor_name, action, dish_name, old_dish_name, qty, old_qty)
  values (o.firm_id, o.day, o.employee_id, pn, auth.uid(), an,
    case tg_op when 'INSERT' then 'novo' when 'UPDATE' then 'izmena' else 'brisanje' end,
    dn, odn, case when tg_op <> 'DELETE' then new.qty end, case when tg_op <> 'INSERT' then old.qty end);
  return null;
end $$;
create trigger orders_log after insert or update or delete on public.orders for each row execute function public.log_order_change();

alter table public.order_log enable row level security;
create policy order_log_read on public.order_log for select to authenticated
  using (my_role() = 'restaurant' or (my_role() = 'admin' and firm_id = my_firm()));
revoke all on public.order_log from anon, authenticated;
grant select on public.order_log to authenticated;

-- ---------- C) Zaključavanje meseca ----------
-- Kad restoran zaključi mesec jedne firme, iznosi se zamrzavaju: kasnija promena popusta ili cene ih ne menja,
-- a obroci tog meseca više ne mogu da se dodaju, menjaju ni brišu.
create table public.month_locks (
  firm_id uuid not null references public.firms(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  meals int not null,
  amount_full int not null,      -- po cenovniku
  discount_pct int not null,
  amount_due int not null,       -- za naplatu
  locked_by uuid,
  locked_at timestamptz not null default now(),
  primary key (firm_id, month)
);

create function public.lock_month(p_firm uuid, p_month date)
returns void language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date; f firms; n int; full_amt int;
begin
  if my_role() <> 'restaurant' then raise exception 'Mesec zaključava restoran.'; end if;
  select * into f from firms where id = p_firm;
  if f.id is null then raise exception 'Firma ne postoji.'; end if;
  if (m + interval '1 month')::date > (local_now())::date then raise exception 'Mesec se zaključava tek kad prođe.'; end if;
  if exists (select 1 from month_locks where firm_id = p_firm and month = m) then raise exception 'Ovaj mesec je već zaključen.'; end if;
  select coalesce(sum(qty), 0), coalesce(sum(qty * price), 0) into n, full_amt
    from orders where firm_id = p_firm and day >= m and day < (m + interval '1 month')::date;
  insert into month_locks (firm_id, month, meals, amount_full, discount_pct, amount_due, locked_by)
  values (p_firm, m, n, full_amt, f.discount_pct, round(full_amt * (100 - f.discount_pct) / 100.0)::int, auth.uid());
end $$;

create function public.unlock_month(p_firm uuid, p_month date)
returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() <> 'restaurant' then raise exception 'Mesec otključava restoran.'; end if;
  delete from month_locks where firm_id = p_firm and month = date_trunc('month', p_month)::date;
end $$;

create function public.guard_locked_month() returns trigger language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if tg_op = 'DELETE' then o := old; else o := new; end if;
  if tg_op = 'DELETE' and not exists (select 1 from firms where id = o.firm_id) then return old; end if;   -- brisanje cele firme
  if tg_op = 'UPDATE' and new.dish_id = old.dish_id and new.qty = old.qty and new.price = old.price
     and new.day = old.day and new.firm_id = old.firm_id then return new; end if;        -- napomena sme da se menja
  if exists (select 1 from month_locks where firm_id = o.firm_id and month = date_trunc('month', o.day)::date)
     or (tg_op = 'UPDATE' and exists (select 1 from month_locks where firm_id = old.firm_id and month = date_trunc('month', old.day)::date)) then
    raise exception 'Ovaj mesec je zaključen u obračunu. Restoran prvo mora da ga otključa.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger orders_month_guard before insert or update or delete on public.orders for each row execute function public.guard_locked_month();

alter table public.month_locks enable row level security;
create policy month_locks_read on public.month_locks for select to authenticated
  using (my_role() = 'restaurant' or (my_role() = 'admin' and firm_id = my_firm()));
revoke all on public.month_locks from anon, authenticated;
grant select on public.month_locks to authenticated;

-- ---------- D) Uplate i stanje firme ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  paid_on date not null,
  amount int not null check (amount <> 0),      -- negativan iznos = ispravka ili povraćaj
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index payments_firm on public.payments(firm_id, paid_on);
alter table public.payments enable row level security;
create policy payments_read on public.payments for select to authenticated
  using (my_role() = 'restaurant' or (my_role() = 'admin' and firm_id = my_firm()));
create policy payments_rest on public.payments for all to authenticated
  using (my_role() = 'restaurant') with check (my_role() = 'restaurant');
revoke all on public.payments from anon, authenticated;
grant select, insert, update, delete on public.payments to authenticated;

-- Stanje firme: uplaćeno, potrošeno do danas, poručeno unapred. Zaključeni meseci ulaze sa zamrznutim iznosom.
create function public.firm_balance(p_firm uuid default null)
returns table (paid bigint, spent bigint, reserved bigint)
language plpgsql stable security definer set search_path = public as $$
declare fid uuid; disc int; today date := (local_now())::date;
begin
  if my_role() = 'restaurant' then fid := p_firm;
  elsif my_role() = 'admin' then fid := my_firm();
  else raise exception 'Nemate pravo.'; end if;
  select discount_pct into disc from firms where id = fid;
  if disc is null then raise exception 'Firma ne postoji.'; end if;
  return query select
    (select coalesce(sum(amount), 0) from payments where firm_id = fid)::bigint,
    ((select coalesce(sum(amount_due), 0) from month_locks where firm_id = fid)
     + round((select coalesce(sum(o.qty * o.price), 0) from orders o where o.firm_id = fid and o.day <= today
        and not exists (select 1 from month_locks l where l.firm_id = fid and l.month = date_trunc('month', o.day)::date)) * (100 - disc) / 100.0))::bigint,
    round((select coalesce(sum(o.qty * o.price), 0) from orders o where o.firm_id = fid and o.day > today) * (100 - disc) / 100.0)::bigint;
end $$;

-- ---------- E) Ograničenje broja porcija ----------
alter table public.dishes add column max_qty int check (max_qty is null or max_qty > 0);

-- Koliko je porcija već poručeno, samo za jela koja imaju ograničenje (zaposleni ne vide tuđe porudžbine, a treba im "ostalo još").
create function public.dish_taken(p_from date, p_to date)
returns table (dish_id uuid, taken bigint)
language sql stable security definer set search_path = public as
$$ select o.dish_id, sum(o.qty)::bigint from orders o join dishes d on d.id = o.dish_id
   where d.max_qty is not null and o.day between p_from and p_to and my_role() is not null
   group by o.dish_id $$;

-- ---------- F) Neradni dani ----------
create table public.closed_days (
  day date primary key,
  note text,
  created_at timestamptz not null default now()
);
alter table public.closed_days enable row level security;
create policy closed_days_read on public.closed_days for select to authenticated using (true);
create policy closed_days_rest on public.closed_days for all to authenticated
  using (my_role() = 'restaurant') with check (my_role() = 'restaurant');
revoke all on public.closed_days from anon, authenticated;
grant select, insert, update, delete on public.closed_days to authenticated;

-- ---------- G) Obaveštenje na sajtu i javni meni ----------
-- notice: kratak tekst u traci na vrhu sajta (npr. praznično radno vreme), vidi se zaključno sa notice_until.
-- public_menu: da li se nedeljni meni iz portala (bez cena) prikazuje na strani Ketering.
alter table public.settings add column notice text;
alter table public.settings add column notice_until date;
alter table public.settings add column public_menu boolean not null default false;

-- ---------- H) Pravila poručivanja ----------
create or replace function public.set_person_order(p_person uuid, p_day date, p_dish uuid, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; who profiles; f firms; d dishes; taken int;
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.id is null then raise exception 'Niste prijavljeni.'; end if;
  select * into who from profiles where id = coalesce(p_person, me.id) and active;
  if who.id is null then raise exception 'Osoba ne postoji.'; end if;
  select * into f from firms where id = who.firm_id;
  if me.role = 'restaurant' then null;
  elsif me.role = 'admin' and me.firm_id = who.firm_id then null;
  elsif who.id = me.id and f.mode = 'self' then null;
  else raise exception 'U vašoj firmi obroke poručuje administrator.'; end if;
  if me.role = 'employee' and not me.approved then raise exception 'Administrator firme još nije odobrio vaš nalog.'; end if;
  if not f.active then raise exception 'Nalog firme je pauziran. Javite se restoranu.'; end if;
  if me.role <> 'restaurant' and not order_open(p_day) then raise exception 'Rok za ovaj dan je prošao.'; end if;
  if p_dish is null then
    delete from orders where employee_id = who.id and day = p_day;
    return;
  end if;
  if me.role <> 'restaurant' and exists (select 1 from closed_days where day = p_day) then raise exception 'Restoran ne radi tog dana.'; end if;
  select * into d from dishes where id = p_dish and day = p_day for update;      -- zaključava jelo dok se broje porcije
  if d.id is null then raise exception 'Tog jela nema u meniju za taj dan.'; end if;
  if d.max_qty is not null and me.role <> 'restaurant' then
    select coalesce(sum(qty), 0) into taken from orders where dish_id = d.id and employee_id is distinct from who.id;
    if taken + 1 > d.max_qty then raise exception 'Ovo jelo je rasprodato za taj dan. Izaberite drugo.'; end if;
  end if;
  insert into orders (firm_id, employee_id, day, dish_id, qty, note, price, updated_by)
  values (who.firm_id, who.id, p_day, d.id, 1, nullif(left(trim(coalesce(p_note, '')), 160), ''), d.price, me.id)
  on conflict (employee_id, day) where employee_id is not null
  do update set dish_id = excluded.dish_id, note = excluded.note, price = excluded.price, updated_by = me.id, updated_at = now();
end $$;

create or replace function public.set_bulk_qty(p_day date, p_dish uuid, p_qty int, p_firm uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; fid uuid; f firms; d dishes; taken int;
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.role = 'restaurant' then fid := p_firm;
  elsif me.role = 'admin' then fid := me.firm_id;
  else raise exception 'Samo administrator firme upisuje količine.'; end if;
  select * into f from firms where id = fid;
  if f.id is null then raise exception 'Firma ne postoji.'; end if;
  if not f.active then raise exception 'Nalog firme je pauziran. Javite se restoranu.'; end if;
  if me.role <> 'restaurant' and not order_open(p_day) then raise exception 'Rok za ovaj dan je prošao.'; end if;
  select * into d from dishes where id = p_dish and day = p_day for update;
  if d.id is null then raise exception 'Tog jela nema u meniju za taj dan.'; end if;
  if coalesce(p_qty, 0) <= 0 then
    delete from orders where firm_id = fid and day = p_day and dish_id = d.id and employee_id is null;
    return;
  end if;
  if me.role <> 'restaurant' and exists (select 1 from closed_days where day = p_day) then raise exception 'Restoran ne radi tog dana.'; end if;
  if d.max_qty is not null and me.role <> 'restaurant' then
    select coalesce(sum(qty), 0) into taken from orders where dish_id = d.id and not (firm_id = fid and employee_id is null);
    if taken + p_qty > d.max_qty then
      raise exception 'Ovog jela je ostalo još % za taj dan.', greatest(d.max_qty - taken, 0);
    end if;
  end if;
  insert into orders (firm_id, employee_id, day, dish_id, qty, price, updated_by)
  values (fid, null, p_day, d.id, least(p_qty, 500), d.price, me.id)
  on conflict (firm_id, day, dish_id) where employee_id is null
  do update set qty = excluded.qty, price = excluded.price, updated_by = me.id, updated_at = now();
end $$;

revoke all on function public.approve_person(uuid), public.lock_month(uuid, date), public.unlock_month(uuid, date),
  public.firm_balance(uuid), public.dish_taken(date, date) from public, anon;
grant execute on function public.approve_person(uuid), public.lock_month(uuid, date), public.unlock_month(uuid, date),
  public.firm_balance(uuid), public.dish_taken(date, date) to authenticated;
revoke all on function public.log_order_change(), public.guard_locked_month() from public, anon, authenticated;
