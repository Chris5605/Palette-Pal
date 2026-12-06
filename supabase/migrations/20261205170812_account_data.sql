create table if not exists public.closet_items (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category text not null check (category in ('tops', 'bottoms', 'one-piece', 'outerwear', 'shoes', 'accessories', 'other')),
  color text not null check (color ~* '^#[0-9a-f]{6}$'),
  notes text not null default '' check (char_length(notes) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists closet_items_user_id_idx on public.closet_items (user_id);

create unique index if not exists closet_items_unique_user_piece_idx
  on public.closet_items (user_id, lower(name), category, lower(color), lower(notes));

create table if not exists public.color_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  vision_type text not null check (vision_type in (
    'protanopia',
    'deuteranopia',
    'tritanopia',
    'monochromacy',
    'unsure'
  )),
  updated_at timestamptz not null default now()
);

alter table public.closet_items enable row level security;
alter table public.color_profiles enable row level security;

drop policy if exists "Users manage their closet items" on public.closet_items;
create policy "Users manage their closet items"
  on public.closet_items
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their color profile" on public.color_profiles;
create policy "Users manage their color profile"
  on public.color_profiles
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
