begin;
create table if not exists public.records(bucket text not null,id text not null,data jsonb not null,primary key(bucket,id));
create table if not exists public.limits(id text primary key,n integer not null,created_at timestamptz not null default now());
alter table public.records enable row level security;
alter table public.limits enable row level security;
revoke all on public.records,public.limits from public,anon,authenticated;
grant all on public.records,public.limits to service_role;
create or replace function public.take_quota(slot text,maximum integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare used integer;
begin
delete from public.limits where created_at < now()-interval '2 days';
insert into public.limits(id,n) values(slot,1) on conflict(id) do update set n=public.limits.n+1 returning n into used;
return used<=maximum;
end;$$;
revoke all on function public.take_quota(text,integer) from public,anon,authenticated;
grant execute on function public.take_quota(text,integer) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('site-images','site-images',true,4194304,array['image/webp']),('press-documents','press-documents',true,4194304,array['application/pdf']),('digital','digital',false,4194304,array['application/pdf']) on conflict(id) do nothing;
commit;
