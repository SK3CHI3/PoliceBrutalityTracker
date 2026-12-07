-- Remove duplicate cases created by the repeated Missing Voices imports
-- (6 Sep 2026, then twice on 20 Sep 2026). Run once in the Supabase SQL editor.
--
-- Named people: same name + same date = one person; the most complete copy is kept.
-- Unnamed victims: copies are only merged across import runs, never within one,
--   so two unnamed victims listed separately by the source stay two people.
-- Photos, videos and confirmations move to the kept copy.
-- Every removed row is saved in backup.cases_dedup_2026_12_07 (with merged_into).
--
-- Dry run on 2026-12-07: 356 rows removed (301 named, 55 unnamed) of 1,363.

begin;

-- Same person recorded under different names
update cases set victim_name = 'Gideon Kibet (Kibet Bull)', incident_date = '2024-12-24', updated_at = now()
  where victim_name in ('Kibet Bull','Gideon Kibet alias Yoko');
update cases set victim_name = 'Kizza Besigye', updated_at = now() where victim_name ~* 'kezzi\s+bisegye';
update cases c set description = s.description, county = 'kajiado', updated_at = now()
  from (select description from cases where victim_name = 'Aslam and Jamil Longton' limit 1) s
  where c.victim_name in ('Aslam Longton','Longton Jamil');
update cases set victim_name = 'Jamil Longton' where victim_name = 'Longton Jamil';

create temp table dedup_map on commit drop as
with base as (
  select id, created_at, county, description, confirmation_count, incident_date,
    lower(regexp_replace(replace(replace(trim(victim_name),'&#039;',''''),'’',''''),'\s+',' ','g')) nm,
    case when created_at between '2026-09-20 20:20' and '2026-09-20 21:00' then 'B3'
         when created_at::date = '2026-09-20' then 'B2'
         when created_at between '2026-09-05 23:00' and '2026-09-06 02:00' then 'B1'
         else created_at::date::text end batch,
    (case when county <> 'unknown' then 4 else 0 end)
      + (case when description not in ('Unknown','No description available','Shot') then 2 else 0 end) quality
  from cases),
named as (
  select id, first_value(id) over (partition by nm, incident_date
           order by quality desc, length(description) desc, confirmation_count desc nulls last, created_at) keeper
  from base where nm not in ('unknown','')),
unnamed_ranked as (
  select id, incident_date, county, description, created_at,
    row_number() over (partition by incident_date, county, description order by created_at, id) rn,
    max(cnt) over (partition by incident_date, county, description) keep_n
  from (select *, count(*) over (partition by incident_date, county, description, batch) cnt
        from base where nm in ('unknown','')) x),
unnamed as (
  select id, case when rn <= keep_n then id
                  else first_value(id) over (partition by incident_date, county, description order by created_at, id) end keeper
  from unnamed_ranked)
select id, keeper from named where id <> keeper
union all select id, keeper from unnamed where id <> keeper
union all select id, (select id from cases where victim_name = 'Aslam Longton' limit 1)
  from cases where victim_name = 'Aslam and Jamil Longton';

-- Backup, outside the API-exposed schema
create schema if not exists backup;
create table if not exists backup.cases_dedup_2026_12_07 as
  select c.*, m.keeper as merged_into from cases c join dedup_map m on m.id = c.id with no data;
insert into backup.cases_dedup_2026_12_07
  select c.*, m.keeper from cases c join dedup_map m on m.id = c.id;

-- Keep attachments
update case_photos p set case_id = m.keeper from dedup_map m where p.case_id = m.id;
update case_videos v set case_id = m.keeper from dedup_map m where v.case_id = m.id;
delete from case_confirmations cc using dedup_map m where cc.case_id = m.id
  and exists (select 1 from case_confirmations k where k.case_id = m.keeper and k.user_ip = cc.user_ip);
update case_confirmations cc set case_id = m.keeper from dedup_map m where cc.case_id = m.id;

delete from cases c using dedup_map m where c.id = m.id;

-- Second pass: the same person entered with a slightly different date or spelling
-- ("Amos Lang at" / "Amos Lang'at", "Denis Mwangi (Jul 7)", Saba Saba 2025 deaths
-- logged on 7 and 8 July). Names are compared without punctuation or bracketed
-- notes; dates within 7 days; counties must match unless one is unknown.
-- One-word names and placeholders ("Mwangi", "Unknown (36)") are never merged.
create temp table dedup_map2 on commit drop as
with k as (
  select id, county, description, created_at, incident_date,
    (case when county <> 'unknown' then 4 else 0 end)
      + (case when description not in ('Unknown','No description available','Shot') then 2 else 0 end) quality,
    trim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(replace(victim_name,'&#039;','''')),
      '\([^)]*\)', '', 'g'), '[^a-z ]', '', 'g'), '\s+', ' ', 'g'), '\s*s? daughter$', '')) key
  from cases
  where incident_date is not null),
ranked as (
  select a.id, (
    select b.id from k b
    where b.key = a.key and b.id <> a.id and abs(b.incident_date - a.incident_date) <= 7
      and (b.county = a.county or 'unknown' in (a.county, b.county))
      and (b.quality, length(b.description), -extract(epoch from b.created_at)) > (a.quality, length(a.description), -extract(epoch from a.created_at))
    order by b.quality desc, length(b.description) desc, b.created_at limit 1) keeper
  from k a
  where a.key like '% %' and a.key not like 'unknown%')
select id, keeper from ranked where keeper is not null;

-- A keeper can itself be merged into a better copy; follow the chain
update dedup_map2 m set keeper = m2.keeper from dedup_map2 m2 where m.keeper = m2.id;
update dedup_map2 m set keeper = m2.keeper from dedup_map2 m2 where m.keeper = m2.id;

insert into backup.cases_dedup_2026_12_07
  select c.*, m.keeper from cases c join dedup_map2 m on m.id = c.id;
update case_photos p set case_id = m.keeper from dedup_map2 m where p.case_id = m.id;
update case_videos v set case_id = m.keeper from dedup_map2 m where v.case_id = m.id;
delete from case_confirmations cc using dedup_map2 m where cc.case_id = m.id
  and exists (select 1 from case_confirmations k where k.case_id = m.keeper and k.user_ip = cc.user_ip);
update case_confirmations cc set case_id = m.keeper from dedup_map2 m where cc.case_id = m.id;
delete from cases c using dedup_map2 m where c.id = m.id;

-- Samuel Ngoko: arrested at an Eldoret protest and not seen since
update cases set case_type = 'enforced_disappearance', county = 'uasin gishu',
  description = 'He was arrested during a protest in Eldoret and has not been seen.', updated_at = now()
  where victim_name ilike 'samuel ngoko%';

commit;

select (select count(*) from backup.cases_dedup_2026_12_07) as removed, (select count(*) from cases) as remaining;
