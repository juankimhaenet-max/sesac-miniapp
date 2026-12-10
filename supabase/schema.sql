-- Supabase SQL Editor에서 한 번 실행합니다. 재실행해도 기존 기록을 삭제하지 않습니다.
create table if not exists public.learning_answers (
  owner_id text not null,
  key text not null,
  feature text not null,
  signature text not null,
  inputs jsonb not null,
  answer text not null,
  initial boolean not null,
  used timestamptz not null default now(),
  primary key (owner_id, key)
);
create index if not exists learning_answers_owner_feature
  on public.learning_answers (owner_id, feature, signature, used desc);
create table if not exists public.learning_workspaces (
  owner_id text not null,
  feature text not null,
  signature text not null,
  state jsonb not null,
  primary key (owner_id, feature)
);
-- Streamlit의 Google OIDC와 Supabase Auth는 별개입니다.
-- 공개 클라이언트 접근은 차단하고, 서버의 secret key만 사용합니다.
alter table public.learning_answers enable row level security;
alter table public.learning_workspaces enable row level security;
revoke all on public.learning_answers, public.learning_workspaces from anon, authenticated;
grant select, insert, update, delete on public.learning_answers, public.learning_workspaces to service_role;
