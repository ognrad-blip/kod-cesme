-- Rok plaćanja fakture (valuta) u danima, npr. 30.
alter table public.firms add column if not exists payment_days int not null default 0 check (payment_days between 0 and 120);
