begin;
create table public.salon_portfolio_media (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 120),
  image_path text not null,
  thumb_path text not null,
  video_path text,
  legacy boolean not null default false,
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint portfolio_paths check (
    (legacy and image_path ~ '^/(galerija-radovi|hero-radovi)/[a-zA-Z0-9._-]+$'
      and thumb_path ~ '^/(galerija-radovi|hero-radovi)/[a-zA-Z0-9._-]+$'
      and (video_path is null or video_path ~ '^/galerija-radovi/[a-zA-Z0-9._-]+$'))
    or (not legacy and image_path ~ ('^' || id::text || '/([0-9a-f-]{36}/)?image[.]webp$')
      and thumb_path = replace(image_path, '/image.webp', '/thumb.webp')
      and (video_path is null or video_path in (replace(image_path, '/image.webp', '/video.mp4'), replace(image_path, '/image.webp', '/video.webm'))))
  )
);
create table public.salon_portfolio_pairs (
  id uuid primary key default gen_random_uuid(),
  before_id uuid not null references public.salon_portfolio_media(id) on delete cascade,
  after_id uuid not null references public.salon_portfolio_media(id) on delete cascade,
  published boolean not null default false,
  check (before_id <> after_id),
  unique (before_id), unique (after_id)
);
create function public.salon_portfolio_unique_pair() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(44012005);
  if exists (select 1 from public.salon_portfolio_pairs as p where p.id <> new.id
          and (p.before_id in (new.before_id,new.after_id) or p.after_id in (new.before_id,new.after_id))) then
    raise exception 'Jedna stavka može biti samo u jednom paru.';
  end if;
  return new;
end $$;
create trigger portfolio_unique_pair before insert or update on public.salon_portfolio_pairs
  for each row execute function public.salon_portfolio_unique_pair();
revoke all on function public.salon_portfolio_unique_pair() from public, anon, authenticated;
alter table public.salon_portfolio_media enable row level security;
alter table public.salon_portfolio_pairs enable row level security;
revoke all on public.salon_portfolio_media, public.salon_portfolio_pairs from public, anon, authenticated;
grant select on public.salon_portfolio_media, public.salon_portfolio_pairs to anon, authenticated;
grant insert, update, delete on public.salon_portfolio_media, public.salon_portfolio_pairs to authenticated;
create policy portfolio_media_published on public.salon_portfolio_media for select to anon, authenticated using (published);
create policy portfolio_media_admin on public.salon_portfolio_media for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy portfolio_pairs_published on public.salon_portfolio_pairs for select to anon, authenticated using (
  published and exists (select 1 from public.salon_portfolio_media m where m.id = before_id and m.published)
  and exists (select 1 from public.salon_portfolio_media m where m.id = after_id and m.published)
);
create policy portfolio_pairs_admin on public.salon_portfolio_pairs for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
  values ('salon-public-portfolio','salon-public-portfolio',false,50000000,array['image/webp','video/mp4','video/webm']);
create policy portfolio_objects_published on storage.objects for select to anon, authenticated using (
  bucket_id = 'salon-public-portfolio' and exists (
    select 1 from public.salon_portfolio_media m where m.published and not m.legacy
      and storage.objects.name in (m.image_path,m.thumb_path,m.video_path)
  )
);
create policy portfolio_objects_admin on storage.objects for all to authenticated
  using (bucket_id = 'salon-public-portfolio' and (select public.is_admin()))
  with check (bucket_id = 'salon-public-portfolio' and (select public.is_admin()));
-- Legacy seed is written below from the existing approved site manifest.
insert into public.salon_portfolio_media(label,image_path,thumb_path,video_path,sort_order,legacy,published) values
('Fotografija 1','/galerija-radovi/rad-001-76efe55d.webp','/galerija-radovi/rad-001-76efe55d-m.webp',null,1,true,true),
('Fotografija 2','/galerija-radovi/rad-002-9289f240.webp','/galerija-radovi/rad-002-9289f240-m.webp',null,2,true,true),
('Fotografija 3','/galerija-radovi/rad-003-220386b1.webp','/galerija-radovi/rad-003-220386b1-m.webp',null,3,true,true),
('Fotografija 4','/galerija-radovi/rad-004-0f831c0a.webp','/galerija-radovi/rad-004-0f831c0a-m.webp',null,4,true,true),
('Fotografija 5','/galerija-radovi/rad-005-53cc0f68.webp','/galerija-radovi/rad-005-53cc0f68-m.webp',null,5,true,true),
('Fotografija 6','/galerija-radovi/rad-006-c57b7f1c.webp','/galerija-radovi/rad-006-c57b7f1c-m.webp',null,6,true,true),
('Fotografija 7','/galerija-radovi/rad-007-77e9073c.webp','/galerija-radovi/rad-007-77e9073c-m.webp',null,7,true,true),
('Video 8','/galerija-radovi/rad-008-575f5ecb.webp','/galerija-radovi/rad-008-575f5ecb-m.webp','/galerija-radovi/video-005-fced51fc.mp4',8,true,true),
('Video 9','/galerija-radovi/rad-009-cce3b8e4.webp','/galerija-radovi/rad-009-cce3b8e4-m.webp','/galerija-radovi/video-006-8907b9fd.mp4',9,true,true),
('Video 10','/galerija-radovi/rad-010-57446327.webp','/galerija-radovi/rad-010-57446327-m.webp','/galerija-radovi/video-007-5c0c9684.mp4',10,true,true),
('Fotografija 11','/galerija-radovi/rad-011-b66ee278.webp','/galerija-radovi/rad-011-b66ee278-m.webp',null,11,true,true),
('Video 12','/galerija-radovi/rad-012-31e36742.webp','/galerija-radovi/rad-012-31e36742-m.webp','/galerija-radovi/video-008-12ee3a71.mp4',12,true,true),
('Video 13','/galerija-radovi/rad-013-983464a3.webp','/galerija-radovi/rad-013-983464a3-m.webp','/galerija-radovi/video-009-c7792e37.mp4',13,true,true),
('Video 14','/galerija-radovi/rad-014-019a792a.webp','/galerija-radovi/rad-014-019a792a-m.webp','/galerija-radovi/video-010-662419f8.mp4',14,true,true),
('Video 15','/galerija-radovi/rad-015-53b0cd2e.webp','/galerija-radovi/rad-015-53b0cd2e-m.webp','/galerija-radovi/video-011-ba7180b7.mp4',15,true,true),
('Video 16','/galerija-radovi/rad-016-c0622c7a.webp','/galerija-radovi/rad-016-c0622c7a-m.webp','/galerija-radovi/video-012-0b2ee4e9.mp4',16,true,true),
('Video 17','/galerija-radovi/rad-017-41751aa7.webp','/galerija-radovi/rad-017-41751aa7-m.webp','/galerija-radovi/video-013-6f73fd0c.mp4',17,true,true),
('Video 18','/galerija-radovi/rad-018-0d41e79c.webp','/galerija-radovi/rad-018-0d41e79c-m.webp','/galerija-radovi/video-014-ba6aeb11.mp4',18,true,true),
('Video 19','/galerija-radovi/rad-019-53a089d4.webp','/galerija-radovi/rad-019-53a089d4-m.webp','/galerija-radovi/video-015-ffcb3ec7.mp4',19,true,true),
('Fotografija 20','/galerija-radovi/rad-020-264ce5e2.webp','/galerija-radovi/rad-020-264ce5e2-m.webp',null,20,true,true),
('Video 21','/galerija-radovi/rad-021-005aa403.webp','/galerija-radovi/rad-021-005aa403-m.webp','/galerija-radovi/video-016-c8d63332.mp4',21,true,true),
('Video 22','/galerija-radovi/rad-022-23f3e9ce.webp','/galerija-radovi/rad-022-23f3e9ce-m.webp','/galerija-radovi/video-017-ba605f2b.mp4',22,true,true),
('Fotografija 23','/galerija-radovi/rad-023-7c35e947.webp','/galerija-radovi/rad-023-7c35e947-m.webp',null,23,true,true),
('Video 24','/galerija-radovi/rad-024-e03ec27e.webp','/galerija-radovi/rad-024-e03ec27e-m.webp','/galerija-radovi/video-018-6c5df39e.mp4',24,true,true),
('Video 25','/galerija-radovi/rad-025-63fdf4ef.webp','/galerija-radovi/rad-025-63fdf4ef-m.webp','/galerija-radovi/video-019-f3b462ed.mp4',25,true,true),
('Fotografija 26','/galerija-radovi/rad-026-71f1a057.webp','/galerija-radovi/rad-026-71f1a057-m.webp',null,26,true,true),
('Fotografija 27','/galerija-radovi/rad-027-7535709f.webp','/galerija-radovi/rad-027-7535709f-m.webp',null,27,true,true),
('Video 28','/galerija-radovi/rad-028-8c2d59cb.webp','/galerija-radovi/rad-028-8c2d59cb-m.webp','/galerija-radovi/video-020-479e6a2c.mp4',28,true,true),
('Fotografija 29','/galerija-radovi/rad-029-6d2bf435.webp','/galerija-radovi/rad-029-6d2bf435-m.webp',null,29,true,true),
('Video 30','/galerija-radovi/rad-030-de287c18.webp','/galerija-radovi/rad-030-de287c18-m.webp','/galerija-radovi/video-021-ff3fb8e2.mp4',30,true,true),
('Video 31','/galerija-radovi/rad-031-24941100.webp','/galerija-radovi/rad-031-24941100-m.webp','/galerija-radovi/video-022-6de3ead3.mp4',31,true,true),
('Video 32','/galerija-radovi/rad-032-46418a13.webp','/galerija-radovi/rad-032-46418a13-m.webp','/galerija-radovi/video-023-a7c1a8bc.mp4',32,true,true),
('Video 33','/galerija-radovi/rad-033-7097e33a.webp','/galerija-radovi/rad-033-7097e33a-m.webp','/galerija-radovi/video-024-8b0d99aa.mp4',33,true,true),
('Video 34','/galerija-radovi/rad-034-02c395e9.webp','/galerija-radovi/rad-034-02c395e9-m.webp','/galerija-radovi/video-025-99803b04.mp4',34,true,true),
('Video 35','/galerija-radovi/rad-035-7998c938.webp','/galerija-radovi/rad-035-7998c938-m.webp','/galerija-radovi/video-027-b54856ab.mp4',35,true,true),
('Video 36','/galerija-radovi/rad-036-604b6865.webp','/galerija-radovi/rad-036-604b6865-m.webp','/galerija-radovi/video-028-87964f01.mp4',36,true,true),
('Video 37','/galerija-radovi/rad-037-8b003ed4.webp','/galerija-radovi/rad-037-8b003ed4-m.webp','/galerija-radovi/video-029-c71b1d71.mp4',37,true,true),
('Video 38','/galerija-radovi/rad-038-af061671.webp','/galerija-radovi/rad-038-af061671-m.webp','/galerija-radovi/video-030-b0e88d77.mp4',38,true,true),
('Video 39','/galerija-radovi/rad-039-f3609355.webp','/galerija-radovi/rad-039-f3609355-m.webp','/galerija-radovi/video-031-210f7a55.mp4',39,true,true),
('Video 40','/galerija-radovi/rad-040-0f67454a.webp','/galerija-radovi/rad-040-0f67454a-m.webp','/galerija-radovi/video-032-40e760bd.mp4',40,true,true),
('Video 41','/galerija-radovi/rad-041-4acf0f0f.webp','/galerija-radovi/rad-041-4acf0f0f-m.webp','/galerija-radovi/video-033-0a272fa5.mp4',41,true,true),
('Video 42','/galerija-radovi/rad-042-55070031.webp','/galerija-radovi/rad-042-55070031-m.webp','/galerija-radovi/video-034-6598a359.mp4',42,true,true),
('Video 43','/galerija-radovi/rad-043-e7df4f54.webp','/galerija-radovi/rad-043-e7df4f54-m.webp','/galerija-radovi/video-035-4a3e1f95.mp4',43,true,true),
('Video 44','/galerija-radovi/rad-044-5b01ff3a.webp','/galerija-radovi/rad-044-5b01ff3a-m.webp','/galerija-radovi/video-036-b7af44cb.mp4',44,true,true),
('Video 45','/galerija-radovi/rad-045-333dacac.webp','/galerija-radovi/rad-045-333dacac-m.webp','/galerija-radovi/video-037-32369eae.mp4',45,true,true),
('Video 46','/galerija-radovi/rad-046-acd68a47.webp','/galerija-radovi/rad-046-acd68a47-m.webp','/galerija-radovi/video-038-d1995621.mp4',46,true,true),
('Video 47','/galerija-radovi/rad-047-c1ff092c.webp','/galerija-radovi/rad-047-c1ff092c-m.webp','/galerija-radovi/video-039-2f09dd74.mp4',47,true,true),
('Video 48','/galerija-radovi/rad-048-ebb49e35.webp','/galerija-radovi/rad-048-ebb49e35-m.webp','/galerija-radovi/video-040-d099493f.mp4',48,true,true),
('Video 49','/galerija-radovi/rad-049-01c7b6bb.webp','/galerija-radovi/rad-049-01c7b6bb-m.webp','/galerija-radovi/video-041-79086dd4.mp4',49,true,true),
('Video 50','/galerija-radovi/rad-050-8ce5d94a.webp','/galerija-radovi/rad-050-8ce5d94a-m.webp','/galerija-radovi/video-042-d32d02a1.mp4',50,true,true),
('Video 51','/galerija-radovi/rad-051-6cb9995c.webp','/galerija-radovi/rad-051-6cb9995c-m.webp','/galerija-radovi/video-043-ce541604.mp4',51,true,true),
('Video 52','/galerija-radovi/rad-052-9b376bce.webp','/galerija-radovi/rad-052-9b376bce-m.webp','/galerija-radovi/video-044-0598609e.mp4',52,true,true),
('Video 53','/galerija-radovi/rad-053-b3042b88.webp','/galerija-radovi/rad-053-b3042b88-m.webp','/galerija-radovi/video-045-eb39820a.mp4',53,true,true),
('Fotografija 54','/galerija-radovi/rad-054-a7e77abe.webp','/galerija-radovi/rad-054-a7e77abe-m.webp',null,54,true,true),
('Video 55','/galerija-radovi/rad-055-e44d32cd.webp','/galerija-radovi/rad-055-e44d32cd-m.webp','/galerija-radovi/video-046-1e15204c.mp4',55,true,true),
('Video 56','/galerija-radovi/rad-056-ad666a13.webp','/galerija-radovi/rad-056-ad666a13-m.webp','/galerija-radovi/video-047-70da3208.mp4',56,true,true),
('Video 57','/galerija-radovi/rad-057-2223dd47.webp','/galerija-radovi/rad-057-2223dd47-m.webp','/galerija-radovi/video-048-3d7d3ce2.mp4',57,true,true),
('Video 58','/galerija-radovi/rad-058-4b06f706.webp','/galerija-radovi/rad-058-4b06f706-m.webp','/galerija-radovi/video-049-39cf71f3.mp4',58,true,true),
('Video 59','/galerija-radovi/rad-059-846399e5.webp','/galerija-radovi/rad-059-846399e5-m.webp','/galerija-radovi/video-050-6eaab608.mp4',59,true,true),
('Fotografija 60','/galerija-radovi/rad-060-c35575bd.webp','/galerija-radovi/rad-060-c35575bd-m.webp',null,60,true,true),
('Fotografija 61','/galerija-radovi/rad-061-0dc47c32.webp','/galerija-radovi/rad-061-0dc47c32-m.webp',null,61,true,true),
('Fotografija 62','/galerija-radovi/rad-062-4c976fb6.webp','/galerija-radovi/rad-062-4c976fb6-m.webp',null,62,true,true),
('Video 63','/galerija-radovi/rad-063-a45f9a47.webp','/galerija-radovi/rad-063-a45f9a47-m.webp','/galerija-radovi/video-051-165d53a2.mp4',63,true,true),
('Video 64','/galerija-radovi/rad-064-11806206.webp','/galerija-radovi/rad-064-11806206-m.webp','/galerija-radovi/video-052-f9905ac9.mp4',64,true,true),
('Video 65','/galerija-radovi/rad-065-36463c9f.webp','/galerija-radovi/rad-065-36463c9f-m.webp','/galerija-radovi/video-053-d51414c5.mp4',65,true,true),
('Video 66','/galerija-radovi/rad-066-b0bdf41f.webp','/galerija-radovi/rad-066-b0bdf41f-m.webp','/galerija-radovi/video-054-d377be04.mp4',66,true,true),
('Video 67','/galerija-radovi/rad-067-6d5f60a1.webp','/galerija-radovi/rad-067-6d5f60a1-m.webp','/galerija-radovi/video-055-3ba03969.mp4',67,true,true),
('Video 68','/galerija-radovi/rad-068-a3686265.webp','/galerija-radovi/rad-068-a3686265-m.webp','/galerija-radovi/video-056-317436e0.mp4',68,true,true),
('Video 69','/galerija-radovi/rad-069-028dc7c5.webp','/galerija-radovi/rad-069-028dc7c5-m.webp','/galerija-radovi/video-057-6fde57fc.mp4',69,true,true),
('Video 70','/galerija-radovi/rad-070-03cc8d61.webp','/galerija-radovi/rad-070-03cc8d61-m.webp','/galerija-radovi/video-058-f6548813.mp4',70,true,true),
('Video 71','/galerija-radovi/rad-071-d01962f9.webp','/galerija-radovi/rad-071-d01962f9-m.webp','/galerija-radovi/video-059-b7bdebde.mp4',71,true,true),
('Video 72','/galerija-radovi/rad-072-a3e57ac5.webp','/galerija-radovi/rad-072-a3e57ac5-m.webp','/galerija-radovi/video-060-fc66b77b.mp4',72,true,true),
('Video 73','/galerija-radovi/rad-073-368d1a84.webp','/galerija-radovi/rad-073-368d1a84-m.webp','/galerija-radovi/video-061-d8ced7bf.mp4',73,true,true),
('Video 74','/galerija-radovi/rad-074-f2c066b2.webp','/galerija-radovi/rad-074-f2c066b2-m.webp','/galerija-radovi/video-062-72eb63ab.mp4',74,true,true),
('Video 75','/galerija-radovi/rad-075-3e36fc78.webp','/galerija-radovi/rad-075-3e36fc78-m.webp','/galerija-radovi/video-063-2d6b764a.mp4',75,true,true),
('Video 76','/galerija-radovi/rad-076-4ce5bcef.webp','/galerija-radovi/rad-076-4ce5bcef-m.webp','/galerija-radovi/video-064-95e4e1b4.mp4',76,true,true),
('Video 77','/galerija-radovi/rad-077-d7ad126b.webp','/galerija-radovi/rad-077-d7ad126b-m.webp','/galerija-radovi/video-065-734aa611.mp4',77,true,true),
('Video 78','/galerija-radovi/rad-078-d6ed6c3d.webp','/galerija-radovi/rad-078-d6ed6c3d-m.webp','/galerija-radovi/video-066-c6880b46.mp4',78,true,true),
('Video 79','/galerija-radovi/rad-079-bb14b1af.webp','/galerija-radovi/rad-079-bb14b1af-m.webp','/galerija-radovi/video-067-62440e77.mp4',79,true,true),
('Fotografija 80','/galerija-radovi/rad-080-d5b834a5.webp','/galerija-radovi/rad-080-d5b834a5-m.webp',null,80,true,true),
('Video 81','/galerija-radovi/rad-081-fce0c9cc.webp','/galerija-radovi/rad-081-fce0c9cc-m.webp','/galerija-radovi/video-068-624fc1ad.mp4',81,true,true),
('Video 82','/galerija-radovi/rad-082-74ac7d04.webp','/galerija-radovi/rad-082-74ac7d04-m.webp','/galerija-radovi/video-069-7c9ea316.mp4',82,true,true),
('Video 83','/galerija-radovi/rad-083-21cc45b6.webp','/galerija-radovi/rad-083-21cc45b6-m.webp','/galerija-radovi/video-070-903bc38b.mp4',83,true,true),
('Video 84','/galerija-radovi/rad-084-ca3bb88d.webp','/galerija-radovi/rad-084-ca3bb88d-m.webp','/galerija-radovi/video-071-9cc0d0e4.mp4',84,true,true),
('Video 85','/galerija-radovi/rad-085-c4d44d6f.webp','/galerija-radovi/rad-085-c4d44d6f-m.webp','/galerija-radovi/video-072-10f72a40.mp4',85,true,true),
('Video 86','/galerija-radovi/rad-086-dd7165b4.webp','/galerija-radovi/rad-086-dd7165b4-m.webp','/galerija-radovi/video-073-a6b6847b.mp4',86,true,true),
('Video 87','/galerija-radovi/rad-087-5baf606a.webp','/galerija-radovi/rad-087-5baf606a-m.webp','/galerija-radovi/video-074-e58023fe.mp4',87,true,true),
('Video 88','/galerija-radovi/rad-088-7f643fc8.webp','/galerija-radovi/rad-088-7f643fc8-m.webp','/galerija-radovi/video-075-c053ff72.mp4',88,true,true),
('Video 89','/galerija-radovi/rad-089-01ce6b95.webp','/galerija-radovi/rad-089-01ce6b95-m.webp','/galerija-radovi/video-076-d5c1c354.mp4',89,true,true),
('Video 90','/galerija-radovi/rad-090-f9617b32.webp','/galerija-radovi/rad-090-f9617b32-m.webp','/galerija-radovi/video-077-65fba77e.mp4',90,true,true),
('Video 91','/galerija-radovi/rad-091-2923fc27.webp','/galerija-radovi/rad-091-2923fc27-m.webp','/galerija-radovi/video-078-d2ae92bc.mp4',91,true,true),
('Video 92','/galerija-radovi/rad-092-85fd1444.webp','/galerija-radovi/rad-092-85fd1444-m.webp','/galerija-radovi/video-079-c99ce189.mp4',92,true,true),
('Video 93','/galerija-radovi/rad-093-19ecc0dd.webp','/galerija-radovi/rad-093-19ecc0dd-m.webp','/galerija-radovi/video-080-4e511467.mp4',93,true,true),
('Video 94','/galerija-radovi/rad-094-459444db.webp','/galerija-radovi/rad-094-459444db-m.webp','/galerija-radovi/video-081-195f0a00.mp4',94,true,true),
('Video 95','/galerija-radovi/rad-095-796b6271.webp','/galerija-radovi/rad-095-796b6271-m.webp','/galerija-radovi/video-082-92bb3e7d.mp4',95,true,true),
('Video 96','/galerija-radovi/rad-096-30052bfb.webp','/galerija-radovi/rad-096-30052bfb-m.webp','/galerija-radovi/video-083-9fd6379e.mp4',96,true,true),
('Video 97','/galerija-radovi/rad-097-781a6202.webp','/galerija-radovi/rad-097-781a6202-m.webp','/galerija-radovi/video-084-9f90643a.mp4',97,true,true),
('Video 98','/galerija-radovi/rad-098-59d26a2d.webp','/galerija-radovi/rad-098-59d26a2d-m.webp','/galerija-radovi/video-085-35998efe.mp4',98,true,true),
('Video 99','/galerija-radovi/rad-099-4cd60852.webp','/galerija-radovi/rad-099-4cd60852-m.webp','/galerija-radovi/video-086-7b3c220b.mp4',99,true,true),
('Video 100','/galerija-radovi/rad-100-458b67f0.webp','/galerija-radovi/rad-100-458b67f0-m.webp','/galerija-radovi/video-087-0215c0cc.mp4',100,true,true),
('Video 101','/galerija-radovi/rad-101-beea63a1.webp','/galerija-radovi/rad-101-beea63a1-m.webp','/galerija-radovi/video-088-c6cc98a5.mp4',101,true,true),
('Video 102','/galerija-radovi/rad-102-36d24613.webp','/galerija-radovi/rad-102-36d24613-m.webp','/galerija-radovi/video-089-95da3a15.mp4',102,true,true),
('Fotografija 103','/galerija-radovi/rad-103-f3d9ce66.webp','/galerija-radovi/rad-103-f3d9ce66-m.webp',null,103,true,true),
('Fotografija 104','/galerija-radovi/rad-104-367d1c43.webp','/galerija-radovi/rad-104-367d1c43-m.webp',null,104,true,true),
('Fotografija 105','/galerija-radovi/rad-105-6244479e.webp','/galerija-radovi/rad-105-6244479e-m.webp',null,105,true,true),
('Fotografija 106','/galerija-radovi/rad-106-a58d4c4e.webp','/galerija-radovi/rad-106-a58d4c4e-m.webp',null,106,true,true),
('Fotografija 107','/galerija-radovi/rad-107-967853c4.webp','/galerija-radovi/rad-107-967853c4-m.webp',null,107,true,true),
('Fotografija 108','/galerija-radovi/rad-108-a020d7d6.webp','/galerija-radovi/rad-108-a020d7d6-m.webp',null,108,true,true),
('Fotografija 109','/galerija-radovi/rad-109-5ab10fe4.webp','/galerija-radovi/rad-109-5ab10fe4-m.webp',null,109,true,true),
('Fotografija 110','/galerija-radovi/rad-110-0a5b4ee4.webp','/galerija-radovi/rad-110-0a5b4ee4-m.webp',null,110,true,true),
('Fotografija 111','/galerija-radovi/rad-111-722bd261.webp','/galerija-radovi/rad-111-722bd261-m.webp',null,111,true,true),
('Fotografija 112','/galerija-radovi/rad-112-539971d6.webp','/galerija-radovi/rad-112-539971d6-m.webp',null,112,true,true),
('Fotografija 113','/galerija-radovi/rad-113-1cd69d07.webp','/galerija-radovi/rad-113-1cd69d07-m.webp',null,113,true,true),
('Fotografija 114','/galerija-radovi/rad-114-209d4d81.webp','/galerija-radovi/rad-114-209d4d81-m.webp',null,114,true,true),
('Fotografija 115','/galerija-radovi/rad-115-8e22f617.webp','/galerija-radovi/rad-115-8e22f617-m.webp',null,115,true,true),
('Fotografija 116','/galerija-radovi/rad-116-542437c9.webp','/galerija-radovi/rad-116-542437c9-m.webp',null,116,true,true),
('Fotografija 117','/galerija-radovi/rad-117-b6d6d472.webp','/galerija-radovi/rad-117-b6d6d472-m.webp',null,117,true,true),
('Fotografija 118','/galerija-radovi/rad-118-5a1afcba.webp','/galerija-radovi/rad-118-5a1afcba-m.webp',null,118,true,true),
('Fotografija 119','/galerija-radovi/rad-119-1ab42d4c.webp','/galerija-radovi/rad-119-1ab42d4c-m.webp',null,119,true,true),
('Fotografija 120','/galerija-radovi/rad-120-e0460a8d.webp','/galerija-radovi/rad-120-e0460a8d-m.webp',null,120,true,true),
('Fotografija 121','/galerija-radovi/rad-121-6ad2c966.webp','/galerija-radovi/rad-121-6ad2c966-m.webp',null,121,true,true),
('Fotografija 122','/galerija-radovi/rad-122-691570b6.webp','/galerija-radovi/rad-122-691570b6-m.webp',null,122,true,true),
('Fotografija 123','/galerija-radovi/rad-123-7e20a2e4.webp','/galerija-radovi/rad-123-7e20a2e4-m.webp',null,123,true,true),
('Fotografija 124','/galerija-radovi/rad-124-b7cfefc4.webp','/galerija-radovi/rad-124-b7cfefc4-m.webp',null,124,true,true),
('Fotografija 125','/galerija-radovi/rad-125-12502139.webp','/galerija-radovi/rad-125-12502139-m.webp',null,125,true,true),
('Fotografija 126','/galerija-radovi/rad-126-2e9f9af3.webp','/galerija-radovi/rad-126-2e9f9af3-m.webp',null,126,true,true),
('Fotografija 127','/galerija-radovi/rad-127-f5f65c84.webp','/galerija-radovi/rad-127-f5f65c84-m.webp',null,127,true,true),
('Fotografija 128','/galerija-radovi/rad-128-146908a7.webp','/galerija-radovi/rad-128-146908a7-m.webp',null,128,true,true),
('Fotografija 129','/galerija-radovi/rad-129-f7c55eb7.webp','/galerija-radovi/rad-129-f7c55eb7-m.webp',null,129,true,true),
('Fotografija 130','/galerija-radovi/rad-130-e3a160cb.webp','/galerija-radovi/rad-130-e3a160cb-m.webp',null,130,true,true),
('Video 131','/galerija-radovi/video-001-b6d60842.webp','/galerija-radovi/video-001-b6d60842-m.webp','/galerija-radovi/video-001-b6d60842.mp4',131,true,true),
('Video 132','/galerija-radovi/video-002-745df2b0.webp','/galerija-radovi/video-002-745df2b0-m.webp','/galerija-radovi/video-002-745df2b0.mp4',132,true,true),
('Video 133','/galerija-radovi/video-003-97fc411a.webp','/galerija-radovi/video-003-97fc411a-m.webp','/galerija-radovi/video-003-97fc411a.mp4',133,true,true),
('Video 134','/galerija-radovi/video-004-070b38d4.webp','/galerija-radovi/video-004-070b38d4-m.webp','/galerija-radovi/video-004-070b38d4.mp4',134,true,true),
('Video 135','/galerija-radovi/video-026-9e540ebd.webp','/galerija-radovi/video-026-9e540ebd-m.webp','/galerija-radovi/video-026-9e540ebd.mp4',135,true,true),
('Fotografija 136','/hero-radovi/rad-1.jpg','/hero-radovi/rad-1.jpg',null,136,true,true),
('Fotografija 137','/hero-radovi/rad-2.jpg','/hero-radovi/rad-2.jpg',null,137,true,true),
('Fotografija 138','/hero-radovi/rad-3.jpg','/hero-radovi/rad-3.jpg',null,138,true,true),
('Fotografija 139','/hero-radovi/rad-4.jpg','/hero-radovi/rad-4.jpg',null,139,true,true),
('Fotografija 140','/hero-radovi/rad-5.jpg','/hero-radovi/rad-5.jpg',null,140,true,true),
('Fotografija 141','/hero-radovi/rad-6.jpg','/hero-radovi/rad-6.jpg',null,141,true,true),
('Fotografija 142','/hero-radovi/rad-7.jpg','/hero-radovi/rad-7.jpg',null,142,true,true),
('Fotografija 143','/hero-radovi/rad-8.jpg','/hero-radovi/rad-8.jpg',null,143,true,true),
('Fotografija 144','/hero-radovi/rad-9.jpg','/hero-radovi/rad-9.jpg',null,144,true,true);
commit;
