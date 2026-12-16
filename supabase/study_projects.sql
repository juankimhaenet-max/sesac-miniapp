begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('instep-study','instep-study',false,20971520,array['application/pdf'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=array['application/pdf'];

create table if not exists public.study_projects (
 owner_id text not null, id uuid not null, title text not null, digest text not null,
 pages int not null check(pages between 1 and 300), size int not null,
 total int not null check(total between 1 and 900), current_unit int not null,
 status text not null check(status in ('draft','ready','deleting','retired')),
 auto_generate boolean not null default false, upload_until bigint not null default 0,
 updated timestamptz not null, warnings text not null, primary key(owner_id,id)
);
create table if not exists public.study_units (
 owner_id text not null, id uuid not null, idx int not null, title text not null,
 first_page int not null, last_page int not null, source jsonb not null,
 done boolean not null, version int not null, state text not null, revision int not null,
 lease bigint not null, lesson jsonb, chat jsonb not null, quiz jsonb, attempts jsonb not null,
 primary key(owner_id,id,idx),
 foreign key(owner_id,id) references public.study_projects(owner_id,id) on delete cascade
);
alter table public.study_projects enable row level security;
alter table public.study_units enable row level security;
revoke all on public.study_projects,public.study_units from public,anon,authenticated;
grant select,insert,update,delete on public.study_projects,public.study_units to service_role;
commit;
