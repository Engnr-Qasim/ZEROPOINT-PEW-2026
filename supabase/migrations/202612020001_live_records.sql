begin;

create table public.workspace_records (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null check (kind in ('organization','department','employee','responsibility','resource','dependency','incident','scenario','simulation_result','recommendation','recovery_plan')),
  record_id text not null check (record_id ~ '^[A-Za-z0-9_/-]{1,201}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 262144),
  revision uuid not null default gen_random_uuid(),
  primary key (workspace_id,kind,record_id),
  check ((case kind when 'dependency' then
    payload ?& array['from','to','strength','type'] and record_id = (payload->>'from') || '/' || (payload->>'to')
    and payload->>'from' <> payload->>'to' and jsonb_typeof(payload->'strength') = 'number'
    and (payload->>'strength')::numeric between 0 and 1
    and jsonb_typeof(payload->'type') = 'string' and length(btrim(payload->>'type')) between 1 and 100
    and (not (payload ? 'backup') or (jsonb_typeof(payload->'backup') = 'number' and (payload->>'backup')::numeric between 0 and 1))
  else payload ? 'id' and payload->>'id' = record_id and record_id ~ '^[A-Za-z0-9_-]{1,100}$' end) is true),
  check (kind <> 'organization' or ((
    jsonb_typeof(payload->'name') = 'string' and length(btrim(payload->>'name')) between 1 and 160
    and payload->>'category' in ('Education','Healthcare','Public service','Industry','Infrastructure')
    and jsonb_typeof(payload->'lat') = 'number' and (payload->>'lat')::numeric between -90 and 90
    and jsonb_typeof(payload->'lon') = 'number' and (payload->>'lon')::numeric between -180 and 180
    and jsonb_typeof(payload->'district') = 'string'
  ) is true)),
  check (kind <> 'incident' or ((
    payload ?& array['title','team','org','status','severity','updated'] and
    length(btrim(payload->>'title')) between 1 and 120 and length(btrim(payload->>'team')) between 1 and 100
    and payload->>'status' in ('Open','Recovering','Resolved')
    and payload->>'severity' in ('Advisory','Elevated','Critical')
    and jsonb_typeof(payload->'updated') = 'string'
  ) is true)),
  check (kind not in ('department','employee','responsibility','resource') or ((
    jsonb_typeof(payload->'org') = 'string' and jsonb_typeof(payload->'name') = 'string'
    and length(btrim(payload->>'name')) between 1 and 160
    and case kind when 'department' then payload->>'kind' = 'Department'
      when 'employee' then payload->>'kind' = 'Employee'
      when 'responsibility' then payload->>'kind' = 'Responsibility'
      else payload->>'kind' in ('Asset','Resource','Supplier','Task','Workflow') end
  ) is true)),
  check (kind <> 'scenario' or ((jsonb_typeof(payload->'time') = 'string'
    and jsonb_typeof(payload->'failures') = 'array' and jsonb_typeof(payload->'title') = 'string'
    and jsonb_typeof(payload->'protected') = 'boolean'
    and jsonb_typeof(payload->'scope') = 'string'
    and jsonb_typeof(payload->'severity') = 'number' and (payload->>'severity')::numeric between 0 and 100
    and jsonb_typeof(payload->'duration') = 'number' and (payload->>'duration')::numeric between 1 and 168
    and jsonb_typeof(payload->'recovery') = 'number' and (payload->>'recovery')::numeric between 0 and 100) is true)),
  check (kind <> 'recommendation' or ((payload->>'status' in ('Proposed','Accepted','Rejected','In progress','Complete')
    and jsonb_typeof(payload->'owner') = 'string' and length(payload->>'owner') <= 100) is true)),
  check (kind <> 'recovery_plan' or ((jsonb_typeof(payload->'description') = 'string'
    and length(payload->>'description') between 1 and 500) is true))
);
alter table public.workspace_records enable row level security;
revoke all on public.workspace_records from anon, authenticated;
grant select on public.workspace_records to authenticated;
create policy member_records_read on public.workspace_records for select to authenticated
using (public.workspace_role(workspace_id) is not null);

-- Reads authorization, records and activity in one database statement.
create function public.read_workspace_records(target_workspace uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'role', public.workspace_role(target_workspace),
    'records', coalesce((select jsonb_agg(to_jsonb(r) - 'workspace_id' order by r.kind, r.record_id)
      from public.workspace_records r where r.workspace_id = target_workspace), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc, a.id desc)
      from (select id,name,details,created_at,created_by from public.audit_logs
        where workspace_id = target_workspace order by created_at desc, id desc limit 100) a), '[]'::jsonb)
  ) where public.workspace_role(target_workspace) is not null
$$;
revoke all on function public.read_workspace_records(uuid) from public;
grant execute on function public.read_workspace_records(uuid) to authenticated;

create function public.write_workspace_records(target_workspace uuid, changes jsonb, require_empty boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  change jsonb;
  existing public.workspace_records%rowtype;
  target_kind text;
  target_id text;
  body jsonb;
  expected uuid;
begin
  if public.workspace_role(target_workspace) is distinct from 'owner'
    and public.workspace_role(target_workspace) is distinct from 'editor' then
    raise exception 'Workspace write permission required' using errcode = '42501';
  end if;
  if changes is null or jsonb_typeof(changes) <> 'array' then
    raise exception 'Expected an array of record changes' using errcode = '22023';
  end if;
  if jsonb_array_length(changes) not between 1 and 5000 or octet_length(changes::text) > 5000000 then
    raise exception 'Record batch exceeds the allowed size' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(target_workspace::text, 0));
  if require_empty and (exists (select 1 from public.workspace_records where workspace_id = target_workspace)
    or exists (select 1 from public.audit_logs where workspace_id = target_workspace)) then
    raise exception 'The workspace already has record history' using errcode = '40001';
  end if;
  for change in select value from jsonb_array_elements(changes) loop
    target_kind := change->>'kind';
    target_id := change->>'record_id';
    expected := (change->>'revision')::uuid;
    body := nullif(change->'payload', 'null'::jsonb);
    if target_kind is null or target_id is null or not (change ? 'payload') then
      raise exception 'Invalid record change' using errcode = '22023';
    end if;
    select * into existing from public.workspace_records
      where workspace_id = target_workspace and kind = target_kind and record_id = target_id;
    if existing.revision is distinct from expected then
      raise exception 'This record was changed in another session' using errcode = '40001';
    end if;
    if body is null then
      delete from public.workspace_records
        where workspace_id = target_workspace and kind = target_kind and record_id = target_id;
    elsif body is distinct from existing.payload then
      insert into public.workspace_records(workspace_id,kind,record_id,payload)
        values(target_workspace,target_kind,target_id,body)
        on conflict (workspace_id,kind,record_id) do update
        set payload = excluded.payload, revision = gen_random_uuid();
    end if;
    if target_kind = 'incident' and body is distinct from existing.payload then
      if not require_empty and body is not null and (existing.payload is null or body->>'org' is distinct from existing.payload->>'org')
        and not exists (select 1 from public.workspace_records where workspace_id = target_workspace and kind = 'organization' and record_id = body->>'org') then
        raise exception 'Incident organization does not exist' using errcode = '23503';
      end if;
      insert into public.audit_logs(workspace_id,name,details,created_by)
      values (target_workspace,
        case when body is null then 'Incident removed' when expected is null then 'Incident created' else 'Incident updated' end,
        jsonb_build_object('record_id',target_id,'title',coalesce(body,existing.payload)->>'title',
          'previous_status',existing.payload->>'status','status',body->>'status'), auth.uid());
    end if;
  end loop;
  if exists (
    select 1 from public.workspace_records r where r.workspace_id = target_workspace
    and r.kind in ('department','employee','responsibility','resource')
    and not exists (select 1 from public.workspace_records org where org.workspace_id = target_workspace
      and org.kind = 'organization' and org.record_id = r.payload->>'org')
  ) then
    raise exception 'A record references a missing organization' using errcode = '23503';
  end if;
  if exists (
    select 1 from public.workspace_records r cross join lateral
      (values (r.payload->>'from'), (r.payload->>'to')) endpoint(id)
    where r.workspace_id = target_workspace and r.kind = 'dependency'
      and endpoint.id <> all(array['peshawar-city','rainfall','quake','heat','flood'])
      and not exists (select 1 from public.workspace_records node where node.workspace_id = target_workspace
        and node.kind in ('organization','department','employee','responsibility','resource') and node.record_id = endpoint.id)
  ) or exists (
    select 1 from public.workspace_records r where r.workspace_id = target_workspace
      and r.kind in ('organization','department','employee','responsibility','resource')
      group by r.record_id
      having count(*) > 1 or r.record_id = any(array['peshawar-city','rainfall','quake','heat','flood'])
  ) then
    raise exception 'Dependency node IDs are invalid or missing' using errcode = '23503';
  end if;
  if exists (
    select 1 from public.workspace_records r cross join lateral
      (values ('parent','department'), ('backup','employee'), ('alternative','resource')) as link(field, kind)
    where r.workspace_id = target_workspace and r.kind in ('department','employee','responsibility','resource')
      and r.payload->>link.field is not null
      and (r.record_id = r.payload->>link.field
        or (link.field = 'parent' and r.kind = 'department')
        or (link.field = 'alternative' and (r.kind <> 'resource' or r.payload->>'kind' not in ('Asset','Resource','Supplier')))
        or not exists (select 1 from public.workspace_records target where target.workspace_id = target_workspace
          and target.record_id = r.payload->>link.field and target.kind = link.kind
          and target.payload->>'org' = r.payload->>'org'
          and (link.field <> 'alternative' or target.payload->>'kind' in ('Asset','Resource','Supplier'))))
  ) then
    raise exception 'A record references an invalid department or backup' using errcode = '23503';
  end if;
  -- One immutable event per transaction, including deletions. Subscribers refetch using their RLS identity.
  insert into public.audit_logs(workspace_id,name,details,created_by)
    values(target_workspace,'Workspace records saved',jsonb_build_object('count',jsonb_array_length(changes)),auth.uid());
end
$$;
revoke all on function public.write_workspace_records(uuid,jsonb,boolean) from public;
grant execute on function public.write_workspace_records(uuid,jsonb,boolean) to authenticated;
alter publication supabase_realtime add table public.audit_logs;
commit;
