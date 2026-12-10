-- Run after both migrations in a disposable Supabase project using SQL Editor.
-- Fixture users, workspaces and writes are rolled back.
begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
  viewer_id uuid := gen_random_uuid();
  outsider_id uuid := gen_random_uuid();
  target uuid;
  other_workspace uuid;
  revision uuid;
  failed boolean;
  org jsonb := '{"id":"demo-org","name":"Demo organization","category":"Industry","lat":34,"lon":71,"district":"Test"}';
  incident jsonb := '{"id":"test-incident","org":"demo-org","title":"Temporary exercise","team":"Operations","status":"Open","severity":"Critical","updated":"2026-12-02T08:00:00Z"}';
begin
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'audit_logs')
    then raise exception 'audit_logs is absent from the Realtime publication'; end if;

  insert into auth.users(id) values (owner_id), (editor_id), (viewer_id), (outsider_id);
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  target := public.create_workspace('Live records test');
  insert into public.workspace_members values (target,editor_id,'editor'), (target,viewer_id,'viewer');
  perform public.write_workspace_records(target,jsonb_build_array(
    jsonb_build_object('kind','organization','record_id','demo-org','revision',null,'payload',org)
  ), true);

  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  perform public.write_workspace_records(target,jsonb_build_array(
    jsonb_build_object('kind','incident','record_id','test-incident','revision',null,'payload',incident)
  ));
  select r.revision into revision from public.workspace_records r
    where r.workspace_id = target and r.kind = 'incident';
  perform public.write_workspace_records(target,jsonb_build_array(
    jsonb_build_object('kind','incident','record_id','test-incident','revision',revision,'payload',incident || '{"status":"Recovering"}')
  ));
  failed := false;
  begin
    perform public.write_workspace_records(target,jsonb_build_array(
      jsonb_build_object('kind','incident','record_id','test-incident','revision',revision,'payload',incident || '{"status":"Resolved"}')
    ));
  exception when serialization_failure then failed := true;
  end;
  if not failed then raise exception 'Stale revision write was accepted'; end if;
  if (select count(*) from public.audit_logs where workspace_id = target
    and name in ('Incident created','Incident updated')) <> 2 then raise exception 'Expected two incident audit entries'; end if;
  if not exists (select 1 from public.audit_logs where workspace_id = target and name = 'Incident updated'
    and created_by = editor_id and details->>'previous_status' = 'Open' and details->>'status' = 'Recovering')
    then raise exception 'Audit entry missing actor or transition'; end if;

  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  if public.read_workspace_records(target)->>'role' is distinct from 'viewer' then raise exception 'Viewer read failed'; end if;
  failed := false;
  begin
    perform public.write_workspace_records(target,'[]');
  exception when insufficient_privilege then failed := true;
  end;
  if not failed then raise exception 'Viewer write was accepted'; end if;
  failed := false;
  begin
    update public.workspace_records set payload = incident where workspace_id = target;
  exception when insufficient_privilege then failed := true;
  end;
  if not failed then raise exception 'Direct table write was accepted'; end if;

  perform set_config('request.jwt.claim.sub',outsider_id::text,true);
  other_workspace := public.create_workspace('Isolated test');
  if other_workspace = target or public.read_workspace_records(target) is not null
    or exists (select 1 from public.workspace_records where workspace_id = target)
    or exists (select 1 from public.audit_logs where workspace_id = target)
    then raise exception 'Workspace isolation failed'; end if;
  execute 'reset role';
  raise notice 'Record CRUD, workspace isolation, conflicts, role checks, audit and publication passed.';
end
$$;
rollback;
