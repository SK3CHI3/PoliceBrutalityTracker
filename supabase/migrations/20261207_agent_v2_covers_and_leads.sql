-- Weekly research agent, v2 (n8n/weekly-research-agent.json).
-- 1. Articles record which cases they cover (case_ids); the site draws a map cover from them.
-- 2. The workflow remembers which news links it has already read (scraped_articles),
--    so each run (Monday and Friday) only looks at new stories.
-- 3. A monthly cap on Firecrawl credits (api_usage), used only when a page can't be read directly.
-- 4. Article limit raised for two runs a week (Monday and Friday).

alter table news_articles add column if not exists case_ids uuid[] not null default '{}';

drop function if exists agent_publish_article(text, text, text, text);

create or replace function agent_publish_article(
  p_title text, p_summary text, p_body text, p_category text default 'Case Report', p_case_ids uuid[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_ids uuid[];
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
  if (select count(*) from news_articles where ai_generated and created_at > now() - interval '6 days') >= 6 then
    return jsonb_build_object('status', 'rejected', 'reason', 'limit of 6 AI-written articles a week reached');
  end if;
  -- Keep only ids of real cases, in the order given
  select coalesce(array_agg(x.id order by x.ord), '{}') into v_ids
  from unnest(coalesce(p_case_ids, '{}')) with ordinality as x(id, ord)
  where exists (select 1 from cases c where c.id = x.id);
  if p_category = 'Case Report' and cardinality(v_ids) = 0 then
    return jsonb_build_object('status', 'rejected', 'reason', 'a Case Report needs case_ids: the id of the case it is about (from find_cases)');
  end if;

  insert into news_articles (title, summary, body, category, ai_generated, published, published_at, case_ids)
  values (trim(p_title), trim(p_summary), p_body, p_category, true, true, now(), v_ids)
  returning id into v_id;
  return jsonb_build_object('status', 'published', 'id', v_id, 'url', '/news/' || v_id, 'cases_on_cover', cardinality(v_ids));
end $$;

-- Which of these links has the workflow not read before? Returns {"unseen": [...]}
create or replace function agent_unseen_urls(p_urls text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('unseen', coalesce(jsonb_agg(u), '[]'::jsonb)) from unnest(p_urls) u
  where not exists (select 1 from scraped_articles s where s.url = u)
$$;

-- Remember links as read. p_items: [{url, title, published}]
create or replace function agent_mark_seen(p_items jsonb) returns int
language sql security definer set search_path = public as $$
  with ins as (
    insert into scraped_articles (url, title, published_date, processed, processed_at)
    select i->>'url', left(i->>'title', 500),
           case when (i->>'published') ~ '^\d{4}-\d{2}-\d{2}' then (i->>'published')::timestamptz end,
           true, now()
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) i
    where i->>'url' ~ '^https?://'
    on conflict (url) do nothing
    returning 1)
  select count(*)::int from ins
$$;

-- Monthly budget for paid APIs (Firecrawl). Takes one credit if any are left this month.
create table if not exists api_usage (
  service text not null,
  month date not null,
  used int not null default 0,
  primary key (service, month)
);
alter table api_usage enable row level security;

create or replace function agent_use_credit(p_service text, p_monthly_limit int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_month date := date_trunc('month', now() at time zone 'Africa/Nairobi')::date;
  v_used int;
begin
  insert into api_usage (service, month, used) values (p_service, v_month, 0)
  on conflict (service, month) do nothing;
  update api_usage set used = used + 1
  where service = p_service and month = v_month and used < p_monthly_limit
  returning used into v_used;
  if v_used is null then
    select used into v_used from api_usage where service = p_service and month = v_month;
    return jsonb_build_object('allowed', false, 'used', v_used, 'limit', p_monthly_limit);
  end if;
  return jsonb_build_object('allowed', true, 'used', v_used, 'limit', p_monthly_limit);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'agent_publish_article(text,text,text,text,uuid[])',
    'agent_unseen_urls(text[])',
    'agent_mark_seen(jsonb)',
    'agent_use_credit(text,int)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
