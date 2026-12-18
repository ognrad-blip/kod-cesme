-- Portal za firme: tabele, pravila pristupa (RLS) i funkcije za porudžbine.
-- Pokreće ga /api/setup jednom; posle toga se dodaju nove datoteke 002_..., 003_...


-- ---------- Podešavanja (jedan red) ----------
create table public.settings (
  id int primary key default 1 check (id = 1),
  order_cutoff_hour int not null default 10,   -- jelo se menja do ovog sata dan pre isporuke
  slot_cutoff_hour int not null default 22,    -- termin dostave se menja do ovog sata dan pre
  slots text[] not null default array['11:00–11:30','11:30–12:00','12:00–12:30','12:30–13:00','13:00–13:30','13:30–14:00'],
  updated_at timestamptz not null default now()
);
insert into public.settings default values;

-- ---------- Firme ----------
create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  contact text,
  mode text not null default 'self' check (mode in ('self','admin')),     -- self: svako bira za sebe; admin: administrator za sve
  payment text not null default 'faktura' check (payment in ('preplata','faktura')),
  discount_pct int not null default 0 check (discount_pct between 0 and 50), -- popust za preplatu
  default_slot text,
  invite_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  invite_open boolean not null default true,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);

-- ---------- Ljudi (restoran, administrator firme, zaposleni) ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  firm_id uuid references public.firms(id) on delete cascade,
  role text not null check (role in ('restaurant','admin','employee')),
  full_name text not null,
  phone text,                 -- samo cifre, npr. 381654245663
  email text,
  allergens text[] not null default '{}',
  allergy_note text,
  allergy_done boolean not null default false,  -- da li je osoba popunila alergene
  pin_set boolean not null default false,       -- da li je osoba otvorila lični link i izabrala PIN
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (role = 'restaurant' or firm_id is not null)
);
create unique index profiles_phone_uq on public.profiles(phone) where phone is not null;
create index profiles_firm on public.profiles(firm_id);

-- ---------- Meni po danu ----------
create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  name text not null,
  description text,
  price int not null check (price >= 0),
  tags text[] not null default '{}',
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index dishes_day on public.dishes(day);

-- ---------- Porudžbine ----------
-- employee_id popunjen: obrok jedne osobe (najviše jedan po danu).
-- employee_id prazan: količina koju je administrator upisao za firmu (gosti ili "poručujem za sve").
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  employee_id uuid references public.profiles(id) on delete cascade,
  day date not null,
  dish_id uuid not null references public.dishes(id) on delete restrict,
  qty int not null default 1 check (qty > 0),
  note text,
  price int not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create unique index orders_person_day on public.orders(employee_id, day) where employee_id is not null;
create unique index orders_bulk on public.orders(firm_id, day, dish_id) where employee_id is null;
create index orders_day on public.orders(day);

create table public.deliveries (
  firm_id uuid not null references public.firms(id) on delete cascade,
  day date not null,
  slot text not null,
  updated_at timestamptz not null default now(),
  primary key (firm_id, day)
);


-- ---------- Prijava PIN-om (samo server sme da čita) ----------
-- Lični link: administrator ga šalje Viberom; zaposleni ga otvori i izabere PIN od 4 cifre.
create table public.access_links (
  token_hash text primary key,            -- sha256 tokena iz linka (sam token se ne čuva)
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index access_links_user on public.access_links(user_id);
create table public.pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,                 -- scrypt
  fails int not null default 0,           -- posle 5 pogrešnih PIN je zaključan dok ne stigne novi link
  updated_at timestamptz not null default now()
);
alter table public.access_links enable row level security;
alter table public.pins enable row level security;
revoke all on public.access_links, public.pins from anon, authenticated;

-- ---------- Pomoćne funkcije ----------
create function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

create function public.my_firm() returns uuid language sql stable security definer set search_path = public as
$$ select firm_id from profiles where id = auth.uid() and active $$;

create function public.local_now() returns timestamp language sql stable as
$$ select (now() at time zone 'Europe/Belgrade') $$;

create function public.order_open(d date) returns boolean language sql stable security definer set search_path = public as
$$ select local_now() < ((d - 1) + make_time((select order_cutoff_hour from settings), 0, 0)) $$;

create function public.slot_open(d date) returns boolean language sql stable security definer set search_path = public as
$$ select local_now() < ((d - 1) + make_time((select slot_cutoff_hour from settings), 0, 0)) $$;

-- ---------- Pravila pristupa ----------
alter table public.settings enable row level security;
alter table public.firms enable row level security;
alter table public.profiles enable row level security;
alter table public.dishes enable row level security;
alter table public.orders enable row level security;
alter table public.deliveries enable row level security;

create policy settings_read on public.settings for select to authenticated using (true);
create policy settings_rest on public.settings for update to authenticated using (my_role() = 'restaurant') with check (my_role() = 'restaurant');

create policy firms_read on public.firms for select to authenticated using (my_role() = 'restaurant' or id = my_firm());
create policy firms_rest on public.firms for all to authenticated using (my_role() = 'restaurant') with check (my_role() = 'restaurant');

create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or my_role() = 'restaurant' or (my_role() = 'admin' and firm_id = my_firm()));
create policy profiles_rest on public.profiles for update to authenticated using (my_role() = 'restaurant') with check (my_role() = 'restaurant');

create policy dishes_read on public.dishes for select to authenticated using (true);
create policy dishes_rest on public.dishes for all to authenticated using (my_role() = 'restaurant') with check (my_role() = 'restaurant');

create policy orders_read on public.orders for select to authenticated using (
  my_role() = 'restaurant' or (my_role() = 'admin' and firm_id = my_firm()) or employee_id = auth.uid());
create policy orders_rest on public.orders for all to authenticated using (my_role() = 'restaurant') with check (my_role() = 'restaurant');

create policy deliveries_read on public.deliveries for select to authenticated using (my_role() = 'restaurant' or firm_id = my_firm());
create policy deliveries_rest on public.deliveries for all to authenticated using (my_role() = 'restaurant') with check (my_role() = 'restaurant');

-- ---------- Radnje (sve provere su ovde, ne u pregledaču) ----------

-- Upis obroka jednoj osobi. Osoba za sebe (kad firma radi "svako za sebe"),
-- administrator za bilo koga iz svoje firme. p_dish prazan = bez obroka tog dana.
create function public.set_person_order(p_person uuid, p_day date, p_dish uuid, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; who profiles; f firms; d dishes;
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
  if not f.active then raise exception 'Nalog firme je pauziran. Javite se restoranu.'; end if;
  if me.role <> 'restaurant' and not order_open(p_day) then raise exception 'Rok za ovaj dan je prošao.'; end if;
  if p_dish is null then
    delete from orders where employee_id = who.id and day = p_day;
    return;
  end if;
  select * into d from dishes where id = p_dish and day = p_day;
  if d.id is null then raise exception 'Tog jela nema u meniju za taj dan.'; end if;
  insert into orders (firm_id, employee_id, day, dish_id, qty, note, price, updated_by)
  values (who.firm_id, who.id, p_day, d.id, 1, nullif(left(trim(coalesce(p_note, '')), 160), ''), d.price, me.id)
  on conflict (employee_id, day) where employee_id is not null
  do update set dish_id = excluded.dish_id, note = excluded.note, price = excluded.price, updated_by = me.id, updated_at = now();
end $$;

-- Količina jednog jela za firmu (administrator: gosti ili "poručujem za sve").
create function public.set_bulk_qty(p_day date, p_dish uuid, p_qty int, p_firm uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; fid uuid; f firms; d dishes;
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.role = 'restaurant' then fid := p_firm;
  elsif me.role = 'admin' then fid := me.firm_id;
  else raise exception 'Samo administrator firme upisuje količine.'; end if;
  select * into f from firms where id = fid;
  if f.id is null then raise exception 'Firma ne postoji.'; end if;
  if not f.active then raise exception 'Nalog firme je pauziran. Javite se restoranu.'; end if;
  if me.role <> 'restaurant' and not order_open(p_day) then raise exception 'Rok za ovaj dan je prošao.'; end if;
  select * into d from dishes where id = p_dish and day = p_day;
  if d.id is null then raise exception 'Tog jela nema u meniju za taj dan.'; end if;
  if coalesce(p_qty, 0) <= 0 then
    delete from orders where firm_id = fid and day = p_day and dish_id = d.id and employee_id is null;
  else
    insert into orders (firm_id, employee_id, day, dish_id, qty, price, updated_by)
    values (fid, null, p_day, d.id, least(p_qty, 500), d.price, me.id)
    on conflict (firm_id, day, dish_id) where employee_id is null
    do update set qty = excluded.qty, price = excluded.price, updated_by = me.id, updated_at = now();
  end if;
end $$;

create function public.set_delivery(p_day date, p_slot text, p_firm uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; fid uuid;
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.role = 'restaurant' then fid := p_firm;
  elsif me.role = 'admin' then fid := me.firm_id;
  else raise exception 'Termin dostave bira administrator firme.'; end if;
  if me.role <> 'restaurant' and not slot_open(p_day) then raise exception 'Rok za termin dostave je prošao (22h dan ranije).'; end if;
  if not exists (select 1 from settings where p_slot = any(slots)) then raise exception 'Nepoznat termin.'; end if;
  insert into deliveries (firm_id, day, slot) values (fid, p_day, p_slot)
  on conflict (firm_id, day) do update set slot = excluded.slot, updated_at = now();
end $$;

create function public.set_firm_mode(p_mode text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() <> 'admin' then raise exception 'Samo administrator firme.'; end if;
  if p_mode not in ('self','admin') then raise exception 'Nepoznat način.'; end if;
  update firms set mode = p_mode where id = my_firm();
end $$;

create function public.set_default_slot(p_slot text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() <> 'admin' then raise exception 'Samo administrator firme.'; end if;
  if not exists (select 1 from settings where p_slot = any(slots)) then raise exception 'Nepoznat termin.'; end if;
  update firms set default_slot = p_slot where id = my_firm();
end $$;

create function public.set_invite_open(p_open boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() <> 'admin' then raise exception 'Samo administrator firme.'; end if;
  update firms set invite_open = p_open where id = my_firm();
end $$;

create function public.new_invite_token()
returns text language plpgsql security definer set search_path = public as $$
declare t text := replace(gen_random_uuid()::text, '-', '');
begin
  if my_role() <> 'admin' then raise exception 'Samo administrator firme.'; end if;
  update firms set invite_token = t where id = my_firm();
  return t;
end $$;

-- Alergeni: osoba za sebe, administrator za svoje ljude, restoran za sve.
create function public.set_allergens(p_person uuid, p_allergens text[], p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; who profiles;
begin
  select * into me from profiles where id = auth.uid() and active;
  select * into who from profiles where id = coalesce(p_person, me.id);
  if me.id is null or who.id is null then raise exception 'Osoba ne postoji.'; end if;
  if not (who.id = me.id or me.role = 'restaurant' or (me.role = 'admin' and me.firm_id = who.firm_id)) then
    raise exception 'Nemate pravo.'; end if;
  update profiles set allergens = coalesce(p_allergens, '{}'), allergy_note = nullif(left(trim(coalesce(p_note, '')), 300), ''),
    allergy_done = true where id = who.id;
end $$;

create function public.set_my_name(p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Upišite ime.'; end if;
  update profiles set full_name = left(trim(p_name), 80) where id = auth.uid();
end $$;

revoke all on function public.set_person_order, public.set_bulk_qty, public.set_delivery, public.set_firm_mode,
  public.set_default_slot, public.set_invite_open, public.new_invite_token, public.set_allergens, public.set_my_name from public, anon;
grant execute on function public.set_person_order, public.set_bulk_qty, public.set_delivery, public.set_firm_mode,
  public.set_default_slot, public.set_invite_open, public.new_invite_token, public.set_allergens, public.set_my_name to authenticated;

grant select on public.settings, public.firms, public.profiles, public.dishes, public.orders, public.deliveries to authenticated;
grant insert, update, delete on public.firms, public.dishes, public.orders, public.deliveries to authenticated;
grant update on public.settings, public.profiles to authenticated;
revoke all on public.settings, public.firms, public.profiles, public.dishes, public.orders, public.deliveries from anon;
