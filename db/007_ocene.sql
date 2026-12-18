-- 007: ocena obroka po želji (zvezdice i/ili komentar). Vidi je samo restoran, i osoba koja je ocenila svoju ocenu.
-- Administrator firme i kolege je ne vide.
create table public.meal_ratings (
  employee_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  firm_id uuid not null references public.firms(id) on delete cascade,
  dish_id uuid,
  dish_name text not null,
  stars int check (stars between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (employee_id, day),
  check (stars is not null or comment is not null)
);
create index meal_ratings_day on public.meal_ratings(day);

alter table public.meal_ratings enable row level security;
create policy meal_ratings_read on public.meal_ratings for select to authenticated
  using (my_role() = 'restaurant' or employee_id = auth.uid());
revoke all on public.meal_ratings from anon, authenticated;
grant select on public.meal_ratings to authenticated;

-- Ocena sopstvenog obroka: samo za dan koji je prošao ili je danas (do 14 dana unazad). Prazno i jedno i drugo = brisanje ocene.
create function public.rate_meal(p_day date, p_stars int, p_comment text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; o orders; dn text; c text := nullif(left(trim(coalesce(p_comment, '')), 500), '');
begin
  select * into me from profiles where id = auth.uid() and active;
  if me.id is null then raise exception 'Niste prijavljeni.'; end if;
  if p_day > (local_now())::date then raise exception 'Obrok se ocenjuje na dan isporuke ili posle.'; end if;
  if p_day < (local_now())::date - 14 then raise exception 'Ocena je moguća do 14 dana posle obroka.'; end if;
  if p_stars is not null and (p_stars < 1 or p_stars > 5) then raise exception 'Ocena je od 1 do 5.'; end if;
  select * into o from orders where employee_id = me.id and day = p_day;
  if o.id is null then raise exception 'Za taj dan nemate obrok.'; end if;
  if p_stars is null and c is null then
    delete from meal_ratings where employee_id = me.id and day = p_day;
    return;
  end if;
  select name into dn from dishes where id = o.dish_id;
  insert into meal_ratings (employee_id, day, firm_id, dish_id, dish_name, stars, comment)
  values (me.id, p_day, o.firm_id, o.dish_id, coalesce(dn, '?'), p_stars, c)
  on conflict (employee_id, day) do update set dish_id = excluded.dish_id, dish_name = excluded.dish_name,
    stars = excluded.stars, comment = excluded.comment, updated_at = now();
end $$;
revoke all on function public.rate_meal(date, int, text) from public, anon;
grant execute on function public.rate_meal(date, int, text) to authenticated;
