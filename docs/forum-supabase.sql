-- Q-Day forum — schema for a Supabase (PostgreSQL) project.
-- Run in the Supabase SQL editor (safe to run again), then put the project URL and anon key in src/forum/config.ts.
-- Security model: anyone can read visible posts; only signed-in users (email link) can post,
-- vote once per item, and report. Nobody can edit or delete through the public API;
-- moderation (hiding posts) is done by the owner from the Supabase dashboard.

create table if not exists public.threads (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 6 and 160),
  category    text not null default 'general'
              check (category in ('general','algorithms','hardware','error-correction','cryptography','open-questions','site')),
  body        text not null check (char_length(body) between 10 and 8000),
  author      text not null check (char_length(author) between 2 and 80),
  orcid       text check (orcid is null or orcid ~ '^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$'),
  ref         text check (ref is null or char_length(ref) <= 300),
  votes       integer not null default 0,
  pinned      boolean not null default false,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.replies (
  id          uuid primary key default gen_random_uuid(),
  thread_id   uuid not null references public.threads (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body        text not null check (char_length(body) between 10 and 8000),
  author      text not null check (char_length(author) between 2 and 80),
  orcid       text check (orcid is null or orcid ~ '^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$'),
  votes       integer not null default 0,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.votes (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  thread_id  uuid not null references public.threads (id) on delete cascade,
  reply_id   uuid references public.replies (id) on delete cascade,
  created_at timestamptz not null default now()
);
-- one vote per user per item (a thread vote has reply_id null)
create unique index if not exists votes_once on public.votes (user_id, thread_id, coalesce(reply_id, '00000000-0000-0000-0000-000000000000'));

create table if not exists public.reports (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  thread_id  uuid not null references public.threads (id) on delete cascade,
  reply_id   uuid references public.replies (id) on delete cascade,
  reason     text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

-- indexes for the foreign keys (lookups by thread, cascades on delete)
create index if not exists replies_thread_idx on public.replies (thread_id);
create index if not exists replies_user_idx   on public.replies (user_id);
create index if not exists threads_user_idx   on public.threads (user_id);
create index if not exists votes_thread_idx   on public.votes (thread_id);
create index if not exists votes_reply_idx    on public.votes (reply_id);
create index if not exists reports_thread_idx on public.reports (thread_id);
create index if not exists reports_reply_idx  on public.reports (reply_id);
create index if not exists reports_user_idx   on public.reports (user_id);

-- keep vote counters in sync (security definer: users cannot update counters directly)
create or replace function public.count_vote() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reply_id is null then
    update public.threads set votes = votes + 1 where id = new.thread_id;
  else
    update public.replies set votes = votes + 1 where id = new.reply_id;
  end if;
  return new;
end $$;
drop trigger if exists on_vote on public.votes;
create trigger on_vote after insert on public.votes for each row execute function public.count_vote();

-- simple rate limit: at most 10 posts (threads + replies) per user per hour
create or replace function public.rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.threads where user_id = auth.uid() and created_at > now() - interval '1 hour')
   + (select count(*) from public.replies where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate limit: too many posts, try again later';
  end if;
  return new;
end $$;
drop trigger if exists rl_threads on public.threads;
create trigger rl_threads before insert on public.threads for each row execute function public.rate_limit();
drop trigger if exists rl_replies on public.replies;
create trigger rl_replies before insert on public.replies for each row execute function public.rate_limit();
-- the trigger functions run as their owner; nobody needs to call them directly through the API
revoke execute on function public.count_vote() from public, anon, authenticated;
revoke execute on function public.rate_limit() from public, anon, authenticated;

-- Row Level Security
alter table public.threads enable row level security;
alter table public.replies enable row level security;
alter table public.votes   enable row level security;
alter table public.reports enable row level security;

drop policy if exists "read visible threads" on public.threads;
create policy "read visible threads" on public.threads for select using (hidden = false);
drop policy if exists "read visible replies" on public.replies;
create policy "read visible replies" on public.replies for select using (hidden = false);
drop policy if exists "signed-in users post threads" on public.threads;
create policy "signed-in users post threads" on public.threads for insert to authenticated
  with check (user_id = (select auth.uid()) and votes = 0 and pinned = false and hidden = false);
drop policy if exists "signed-in users reply" on public.replies;
create policy "signed-in users reply" on public.replies for insert to authenticated
  with check (user_id = (select auth.uid()) and votes = 0 and hidden = false
              and exists (select 1 from public.threads t where t.id = thread_id and t.hidden = false));
drop policy if exists "signed-in users vote" on public.votes;
create policy "signed-in users vote" on public.votes for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "signed-in users report" on public.reports;
create policy "signed-in users report" on public.reports for insert to authenticated with check (user_id = (select auth.uid()));
-- no update/delete policies: posts cannot be edited or removed through the public API.
