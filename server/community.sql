-- Blokdle community stats. Run once in Supabase → SQL Editor.

create table if not exists public.results (
  id         bigint generated always as identity primary key,
  level_id   text        not null check (length(level_id) <= 40),
  device_id  uuid        not null,
  moves      integer     not null check (moves between 1 and 100000),
  time_ms    integer     not null check (time_ms between 0 and 86400000),
  hints      integer     not null default 0 check (hints between 0 and 10),
  created_at timestamptz not null default now(),
  unique (level_id, device_id)  -- one result per player per level
);

create index if not exists results_level_idx on public.results (level_id);

-- Players may add results but can never read anyone's rows.
alter table public.results enable row level security;
drop policy if exists "players can add results" on public.results;
create policy "players can add results" on public.results for insert to anon with check (true);

-- Totals only: how many finished, the average moves, and how many you beat
-- (fewer moves wins; equal moves, the faster time wins).
create or replace function public.level_stats(p_level text, p_moves integer, p_time integer)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'players',   count(*),
    'avg_moves', round(avg(moves)::numeric, 1),
    'beaten',    count(*) filter (where moves > p_moves or (moves = p_moves and time_ms > p_time))
  )
  from public.results
  where level_id = p_level;
$$;

revoke all on function public.level_stats(text, integer, integer) from public;
grant execute on function public.level_stats(text, integer, integer) to anon;
