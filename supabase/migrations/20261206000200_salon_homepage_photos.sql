begin;
create table if not exists public.salon_homepage_selection (
  single boolean primary key default true check(single),
  ids uuid[] not null default '{}' check(cardinality(ids) <= 6),
  revision integer not null default 0 check(revision >= 0)
);
alter table public.salon_homepage_selection enable row level security;
revoke all on public.salon_homepage_selection from public, anon, authenticated;
insert into public.salon_homepage_selection(single) values(true) on conflict do nothing;

create or replace function public.get_salon_homepage_photos() returns jsonb
language sql stable security definer set search_path='' as $$
  select pg_catalog.jsonb_build_object('revision', cfg.revision, 'ids',
    coalesce((select pg_catalog.jsonb_agg(m.id order by s.seq)
    from pg_catalog.unnest(cfg.ids) with ordinality as s(id,seq)
    join public.salon_portfolio_media as m on m.id=s.id where m.published),'[]'::jsonb))
  from public.salon_homepage_selection as cfg where cfg.single;
$$;

create or replace function public.set_salon_homepage_photos(photo_ids uuid[], expected_revision integer) returns integer
language plpgsql security definer set search_path='' as $$
declare next_revision integer;
begin
  if auth.uid() is null or not coalesce(public.is_admin(),false) then
    raise exception 'Samo administratori mogu uređivati naslovnicu.' using errcode='42501';
  end if;
  if photo_ids is null or pg_catalog.cardinality(photo_ids)>6 or
     (select pg_catalog.count(distinct id) from pg_catalog.unnest(photo_ids) as u(id))<>pg_catalog.cardinality(photo_ids) or
     (select pg_catalog.count(*) from public.salon_portfolio_media as m where m.published and m.id=any(photo_ids))<>pg_catalog.cardinality(photo_ids) then
    raise exception 'Odaberite do šest različitih javnih fotografija.' using errcode='22023';
  end if;
  update public.salon_homepage_selection as cfg
    set ids=photo_ids, revision=cfg.revision+1
    where cfg.single and cfg.revision=expected_revision returning cfg.revision into next_revision;
  if next_revision is null then raise exception 'Naslovnica je promijenjena u drugoj sesiji.' using errcode='40001'; end if;
  return next_revision;
end $$;

revoke all on function public.get_salon_homepage_photos() from public, anon, authenticated;
grant execute on function public.get_salon_homepage_photos() to anon, authenticated;
revoke all on function public.set_salon_homepage_photos(uuid[],integer) from public, anon, authenticated;
grant execute on function public.set_salon_homepage_photos(uuid[],integer) to authenticated;
notify pgrst, 'reload schema';
commit;
