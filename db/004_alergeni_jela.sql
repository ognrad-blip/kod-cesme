-- Alergeni po jelu: šta jelo sadrži, šta može sadržati u tragovima i spisak sastojaka.
alter table public.dishes add column if not exists allergens text[] not null default '{}';     -- sadrži
alter table public.dishes add column if not exists traces text[] not null default '{}';        -- može sadržati tragove
alter table public.dishes add column if not exists ingredients text;                           -- sastojci, slobodan tekst
alter table public.dishes add column if not exists allergens_set boolean not null default false; -- restoran je popunio alergene
