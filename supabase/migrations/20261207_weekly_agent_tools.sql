-- Tools for the weekly research agent (n8n/weekly-research-agent.json).
-- The agent never writes to tables directly: it calls these functions, which
-- validate input, refuse duplicates and log every change in case_changes.
-- Only the service role can call them.

create table if not exists case_changes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references cases(id) on delete set null,
  action text not null check (action in ('added', 'updated')),
  changes jsonb not null,
  previous jsonb,
  source_url text,
  reason text,
  run_id text,
  created_at timestamptz not null default now()
);
create index if not exists case_changes_run_idx on case_changes (run_id);
create index if not exists case_changes_case_idx on case_changes (case_id);
alter table case_changes enable row level security;

create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  started_at timestamptz,
  finished_at timestamptz not null default now(),
  cases_added int not null default 0,
  cases_updated int not null default 0,
  articles_published int not null default 0,
  report text
);
alter table agent_runs enable row level security;

-- Letters only, lower case: "Murang'a" -> "muranga"
create or replace function agent_key(t text) returns text
language sql immutable as $$ select regexp_replace(lower(coalesce(t, '')), '[^a-z]', '', 'g') $$;

-- The county spelling already used in cases ("murang'a", "uasin gishu"), or 'unknown'
create or replace function agent_county(t text) returns text
language sql stable set search_path = public as $$
  select case when agent_key(t) = '' then 'unknown' else coalesce(
    (select c.county from cases c
      where agent_key(c.county) = agent_key(regexp_replace(t, '\s*(county|city|town)\s*$', '', 'i'))
      group by c.county order by count(*) desc limit 1),
    (select cc.county from county_centroids cc
      where cc.county = agent_key(regexp_replace(t, '\s*(county|city|town)\s*$', '', 'i')) limit 1),
    'unknown') end
$$;

-- Search existing cases by name, place, words in the description, dates and county
create or replace function agent_find_cases(
  p_query text default null, p_from date default null, p_to date default null,
  p_county text default null, p_case_type text default null, p_limit int default 20
) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select id, victim_name, age, sex, incident_date, location, county, case_type, status,
      justice_served, source, scraped_from_url, left(description, 400) as description
    from cases
    where (p_query is null or p_query = ''
           or agent_key(victim_name) like '%' || agent_key(p_query) || '%'
           or location ilike '%' || p_query || '%'
           or description ilike '%' || p_query || '%')
      and (p_from is null or incident_date >= p_from)
      and (p_to is null or incident_date <= p_to)
      and (p_county is null or p_county = '' or county = agent_county(p_county))
      and (p_case_type is null or p_case_type = '' or case_type = p_case_type)
    order by incident_date desc nulls last
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  ) r
$$;

-- Add one person's case. Returns {status: 'added' | 'duplicate' | 'rejected', ...}
create or replace function agent_add_case(p jsonb, p_run_id text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := nullif(trim(p->>'victim_name'), '');
  v_type text := lower(trim(coalesce(p->>'case_type', '')));
  v_desc text := trim(coalesce(p->>'description', ''));
  v_url text := trim(coalesce(p->>'source_url', ''));
  v_source text := nullif(trim(p->>'source'), '');
  v_date date;
  v_county text := agent_county(p->>'county');
  v_lat numeric;
  v_lng numeric;
  v_age int;
  v_sex text := lower(nullif(trim(p->>'sex'), ''));
  v_dup record;
  v_id uuid;
begin
  begin
    v_date := nullif(p->>'incident_date', '')::date;
    v_lat := nullif(p->>'latitude', '')::numeric;
    v_lng := nullif(p->>'longitude', '')::numeric;
    v_age := nullif(p->>'age', '')::int;
  exception when others then
    return jsonb_build_object('status', 'rejected', 'reason', 'incident_date must be YYYY-MM-DD; age, latitude and longitude must be plain numbers');
  end;

  if v_type not in ('death','abduction','enforced_disappearance','assault','harassment','unlawful_arrest','other') then
    return jsonb_build_object('status', 'rejected', 'reason', 'case_type must be one of death, abduction, enforced_disappearance, assault, harassment, unlawful_arrest, other');
  end if;
  if length(v_desc) < 40 then
    return jsonb_build_object('status', 'rejected', 'reason', 'description must be at least 40 characters: say what happened, where, and who reported it');
  end if;
  if v_url !~ '^https?://' or v_source is null then
    return jsonb_build_object('status', 'rejected', 'reason', 'source (organisation or outlet name) and source_url (the article you read) are required');
  end if;
  if v_date is not null and (v_date > current_date or v_date < '2010-01-01') then
    return jsonb_build_object('status', 'rejected', 'reason', 'incident_date is in the future or before 2010');
  end if;
  if v_age is not null and (v_age < 0 or v_age > 110) then v_age := null; end if;
  if v_sex not in ('male', 'female') then v_sex := null; end if;
  v_name := coalesce(v_name, 'Unknown');

  -- Same person already recorded? Named: same name within 14 days (or either date missing).
  if agent_key(v_name) !~ '^unknown' then
    select id, victim_name, incident_date, county into v_dup from cases
    where agent_key(victim_name) = agent_key(v_name)
      and (incident_date is null or v_date is null or abs(incident_date - v_date) <= 14)
    limit 1;
  else
    -- Unnamed: same day, county and type, from the same article
    select id, victim_name, incident_date, county into v_dup from cases
    where agent_key(victim_name) ~ '^unknown' and incident_date is not distinct from v_date
      and county = v_county and case_type = v_type and scraped_from_url = v_url
    limit 1;
  end if;
  if v_dup.id is not null then
    return jsonb_build_object('status', 'duplicate', 'existing_case', to_jsonb(v_dup),
      'hint', 'If the new report adds facts or a source, call update_case with this id instead.');
  end if;

  -- Coordinates: the exact place if given and inside Kenya, else the county centre, else none
  if v_lat is null or v_lng is null or v_lat not between -4.8 and 5.1 or v_lng not between 33.8 and 42.0 then
    select lat, lng into v_lat, v_lng from county_centroids where county = agent_key(v_county) limit 1;
    v_lat := coalesce(v_lat, 0);
    v_lng := coalesce(v_lng, 0);
  end if;

  insert into cases (victim_name, age, sex, incident_date, location, county, latitude, longitude, case_type,
    description, source, scraped_from_url, reported_by, status, justice_served, admin_approved_at, needs_verification)
  values (v_name, v_age, v_sex, v_date, nullif(trim(p->>'location'), ''), v_county, v_lat, v_lng, v_type,
    v_desc, v_source, v_url, 'Weekly research agent', 'unconfirmed', coalesce((p->>'justice_served')::boolean, false), now(), true)
  returning id into v_id;

  insert into case_changes (case_id, action, changes, source_url, reason, run_id)
  values (v_id, 'added', p, v_url, p->>'reason', p_run_id);

  return jsonb_build_object('status', 'added', 'id', v_id, 'county', v_county,
    'mapped', case when v_lat = 0 then 'not on map (no county)' else 'mapped' end);
end $$;

-- Change facts on an existing case. Only listed fields can change; empty values are ignored.
-- "add_source" appends an organisation to the case's source list.
create or replace function agent_update_case(p_case_id uuid, p_changes jsonb, p_source_url text, p_reason text, p_run_id text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  allowed text[] := array['victim_name','age','sex','incident_date','location','county','latitude','longitude',
                          'case_type','description','justice_served','add_source'];
  c cases%rowtype;
  k text;
  v text;
  applied jsonb := '{}'::jsonb;
  prev jsonb := '{}'::jsonb;
begin
  select * into c from cases where id = p_case_id;
  if not found then return jsonb_build_object('status', 'rejected', 'reason', 'no case with that id'); end if;
  if coalesce(p_source_url, '') !~ '^https?://' or length(coalesce(p_reason, '')) < 10 then
    return jsonb_build_object('status', 'rejected', 'reason', 'source_url and a reason (what the new report says) are required');
  end if;

  for k, v in select key, value #>> '{}' from jsonb_each(coalesce(p_changes, '{}'::jsonb)) loop
    if not (k = any(allowed)) then
      return jsonb_build_object('status', 'rejected', 'reason', format('field %s cannot be changed; allowed: %s', k, array_to_string(allowed, ', ')));
    end if;
    continue when v is null or trim(v) = '';
    prev := prev || jsonb_build_object(k, to_jsonb(c) -> (case when k = 'add_source' then 'source' else k end));
    case k
      when 'victim_name' then c.victim_name := trim(v);
      when 'age' then c.age := v::int;
      when 'sex' then c.sex := case when lower(v) in ('male','female') then lower(v) else c.sex end;
      when 'incident_date' then
        if v::date > current_date then return jsonb_build_object('status', 'rejected', 'reason', 'incident_date is in the future'); end if;
        c.incident_date := v::date;
      when 'location' then c.location := trim(v);
      when 'county' then
        c.county := agent_county(v);
        -- Moving county: follow with the centre unless exact coordinates are also given
        if not (p_changes ? 'latitude') then
          select lat, lng into c.latitude, c.longitude from county_centroids where county = agent_key(c.county);
        end if;
      when 'latitude' then if v::numeric between -4.8 and 5.1 then c.latitude := v::numeric; end if;
      when 'longitude' then if v::numeric between 33.8 and 42.0 then c.longitude := v::numeric; end if;
      when 'case_type' then
        if v not in ('death','abduction','enforced_disappearance','assault','harassment','unlawful_arrest','other') then
          return jsonb_build_object('status', 'rejected', 'reason', 'invalid case_type');
        end if;
        c.case_type := v;
      when 'description' then
        if length(trim(v)) < 40 then return jsonb_build_object('status', 'rejected', 'reason', 'description too short'); end if;
        c.description := trim(v);
      when 'justice_served' then c.justice_served := v::boolean;
      when 'add_source' then
        if position(lower(trim(v)) in lower(coalesce(c.source, ''))) = 0 then
          c.source := concat_ws('; ', nullif(c.source, ''), trim(v));
        end if;
    end case;
    applied := applied || jsonb_build_object(k, v);
  end loop;

  if applied = '{}'::jsonb then return jsonb_build_object('status', 'unchanged'); end if;

  update cases set victim_name = c.victim_name, age = c.age, sex = c.sex, incident_date = c.incident_date,
    location = c.location, county = c.county, latitude = c.latitude, longitude = c.longitude,
    case_type = c.case_type, description = c.description, justice_served = c.justice_served,
    source = c.source, updated_at = now()
  where id = p_case_id;

  insert into case_changes (case_id, action, changes, previous, source_url, reason, run_id)
  values (p_case_id, 'updated', applied, prev, p_source_url, p_reason, p_run_id);
  return jsonb_build_object('status', 'updated', 'id', p_case_id, 'changed', applied);
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
  return jsonb_build_object('status', 'rejected', 'reason', 'a value had the wrong format (dates YYYY-MM-DD, numbers as numbers)');
end $$;

-- What this run (or the last N days) changed, for the weekly brief
create or replace function agent_changes(p_run_id text default null, p_days int default 7) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r order by r.action, r.incident_date desc nulls last), '[]'::jsonb) from (
    select ch.action, ch.reason, ch.source_url, ch.changes, c.id, c.victim_name, c.age, c.incident_date,
      c.location, c.county, c.case_type, left(c.description, 500) as description, c.source
    from case_changes ch join cases c on c.id = ch.case_id
    where (p_run_id is not null and ch.run_id = p_run_id)
       or (p_run_id is null and ch.created_at > now() - make_interval(days => coalesce(p_days, 7)))
  ) r
$$;

-- Publish an article. Refuses thin bodies, repeated titles, and more than 4 AI articles a week.
create or replace function agent_publish_article(p_title text, p_summary text, p_body text, p_category text default 'Case Report')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if length(trim(coalesce(p_title, ''))) < 15 or length(trim(coalesce(p_summary, ''))) < 40 then
    return jsonb_build_object('status', 'rejected', 'reason', 'title (15+ chars) and summary (40+ chars) are required');
  end if;
  if length(coalesce(p_body, '')) < 900 or p_body !~* '(^|\n)#{2,3}\s*sources' then
    return jsonb_build_object('status', 'rejected', 'reason', 'body must be at least 900 characters and end with a "## Sources" list');
  end if;
  if p_category not in ('Case Report', 'Weekly Brief', 'Analysis') then
    return jsonb_build_object('status', 'rejected', 'reason', 'category must be Case Report, Weekly Brief or Analysis');
  end if;
  if exists (select 1 from news_articles where agent_key(title) = agent_key(p_title)) then
    return jsonb_build_object('status', 'rejected', 'reason', 'an article with this title already exists');
  end if;
  if (select count(*) from news_articles where ai_generated and created_at > now() - interval '6 days') >= 4 then
    return jsonb_build_object('status', 'rejected', 'reason', 'weekly limit of 4 AI-written articles reached');
  end if;
  insert into news_articles (title, summary, body, category, ai_generated, published, published_at)
  values (trim(p_title), trim(p_summary), p_body, p_category, true, true, now())
  returning id into v_id;
  return jsonb_build_object('status', 'published', 'id', v_id, 'url', '/news/' || v_id);
end $$;

-- Recent article titles, so the agent doesn't repeat a story
create or replace function agent_recent_articles(p_days int default 45) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', title, 'category', category, 'published_at', published_at)
    order by published_at desc), '[]'::jsonb)
  from news_articles where published and published_at > now() - make_interval(days => p_days)
$$;

-- Record the run
create or replace function agent_finish_run(p_run_id text, p_started_at timestamptz, p_report text) returns jsonb
language sql security definer set search_path = public as $$
  insert into agent_runs (run_id, started_at, cases_added, cases_updated, articles_published, report)
  values (p_run_id, p_started_at,
    (select count(*) from case_changes where run_id = p_run_id and action = 'added'),
    (select count(*) from case_changes where run_id = p_run_id and action = 'updated'),
    (select count(*) from news_articles where ai_generated and created_at >= coalesce(p_started_at, now() - interval '3 hours')),
    left(p_report, 20000))
  returning jsonb_build_object('cases_added', cases_added, 'cases_updated', cases_updated, 'articles_published', articles_published)
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'agent_find_cases(text,date,date,text,text,int)',
    'agent_add_case(jsonb,text)',
    'agent_update_case(uuid,jsonb,text,text,text)',
    'agent_changes(text,int)',
    'agent_publish_article(text,text,text,text)',
    'agent_recent_articles(int)',
    'agent_finish_run(text,timestamptz,text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
