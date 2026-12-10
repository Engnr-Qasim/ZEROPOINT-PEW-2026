begin;
create extension if not exists postgis with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (length(display_name) <= 120),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy own_profile on public.profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','editor','viewer')),
  primary key (workspace_id,user_id)
);
create index workspace_members_user_idx on public.workspace_members(user_id);
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create function public.workspace_role(target_workspace uuid) returns text
language sql stable security definer set search_path = ''
as $$ select m.role from public.workspace_members m where m.workspace_id = target_workspace and m.user_id = auth.uid() $$;
revoke all on function public.workspace_role(uuid) from public;
grant execute on function public.workspace_role(uuid) to authenticated;

create function public.create_workspace(workspace_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare workspace uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.profiles(id) values (auth.uid()) on conflict (id) do nothing;
  insert into public.workspaces(name, created_by) values (btrim(workspace_name), auth.uid()) returning id into workspace;
  insert into public.workspace_members(workspace_id,user_id,role) values (workspace,auth.uid(),'owner');
  return workspace;
end
$$;
revoke all on function public.create_workspace(text) from public;
grant execute on function public.create_workspace(text) to authenticated;

create policy workspace_read on public.workspaces for select to authenticated using (public.workspace_role(id) is not null);
create policy workspace_edit on public.workspaces for update to authenticated using (public.workspace_role(id) = 'owner') with check (public.workspace_role(id) = 'owner');
create policy members_read on public.workspace_members for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy members_add on public.workspace_members for insert to authenticated with check (public.workspace_role(workspace_id) = 'owner' and role <> 'owner');
create policy members_edit on public.workspace_members for update to authenticated using (public.workspace_role(workspace_id) = 'owner' and role <> 'owner') with check (public.workspace_role(workspace_id) = 'owner' and role <> 'owner');
create policy members_remove on public.workspace_members for delete to authenticated using (public.workspace_role(workspace_id) = 'owner' and role <> 'owner');
revoke all on public.workspaces, public.workspace_members from anon, authenticated;
grant select, update (name) on public.workspaces to authenticated;
grant select, insert, delete, update (role) on public.workspace_members to authenticated;

create table public.workspace_snapshots (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object' and snapshot ?& array['model','runs','incidents'] and
    jsonb_typeof(snapshot->'model') = 'object' and jsonb_typeof(snapshot->'runs') = 'array' and
    jsonb_typeof(snapshot->'incidents') = 'array' and octet_length(snapshot::text) <= 5000000
  ),
  updated_at timestamptz not null default now()
);

create table public.cities (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id uuid not null default gen_random_uuid(), name text not null check (length(btrim(name)) between 1 and 160),
  location extensions.geography(point,4326), primary key (workspace_id,id)
);
create index cities_location_idx on public.cities using gist(location);
create table public.organizations (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id uuid not null default gen_random_uuid(), city_id uuid, name text not null check (length(btrim(name)) between 1 and 160),
  category text not null, location extensions.geography(point,4326), primary key (workspace_id,id),
  foreign key (workspace_id,city_id) references public.cities(workspace_id,id)
);
create index organizations_location_idx on public.organizations using gist(location);
create index organizations_city_idx on public.organizations(workspace_id,city_id);
create table public.departments (
  workspace_id uuid not null, id uuid not null default gen_random_uuid(), organization_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 160), primary key (workspace_id,id),
  unique (workspace_id,organization_id,id),
  foreign key (workspace_id,organization_id) references public.organizations(workspace_id,id) on delete cascade
);
create table public.employees (
  workspace_id uuid not null, id uuid not null default gen_random_uuid(), organization_id uuid not null, department_id uuid, backup_id uuid,
  name text not null check (length(btrim(name)) between 1 and 160), designation text not null default '',
  available boolean not null default true, documented boolean not null default false, skills text[] not null default '{}',
  criticality smallint not null default 2 check (criticality between 1 and 5),
  primary key (workspace_id,id), unique (workspace_id,organization_id,id), check (backup_id is null or backup_id <> id),
  foreign key (workspace_id,organization_id) references public.organizations(workspace_id,id) on delete cascade,
  foreign key (workspace_id,organization_id,department_id) references public.departments(workspace_id,organization_id,id),
  foreign key (workspace_id,organization_id,backup_id) references public.employees(workspace_id,organization_id,id) on delete set null (backup_id)
);
create index employees_department_idx on public.employees(workspace_id,organization_id,department_id);

create table public.dependency_nodes (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  id uuid not null default gen_random_uuid(), organization_id uuid, name text not null check (length(btrim(name)) between 1 and 160),
  kind text not null, criticality smallint not null default 2 check (criticality between 1 and 5), primary key (workspace_id,id),
  foreign key (workspace_id,organization_id) references public.organizations(workspace_id,id) on delete cascade
);
create index dependency_nodes_org_idx on public.dependency_nodes(workspace_id,organization_id);
create table public.dependency_edges (
  workspace_id uuid not null, upstream_id uuid not null, dependent_id uuid not null,
  kind text not null check (length(btrim(kind)) between 1 and 100),
  strength numeric not null check (strength between 0 and 1), backup_capacity numeric not null default 0 check (backup_capacity between 0 and 1),
  primary key (workspace_id,upstream_id,dependent_id), check (upstream_id <> dependent_id),
  foreign key (workspace_id,upstream_id) references public.dependency_nodes(workspace_id,id) on delete cascade,
  foreign key (workspace_id,dependent_id) references public.dependency_nodes(workspace_id,id) on delete cascade
);
create index dependency_edges_dependent_idx on public.dependency_edges(workspace_id,dependent_id);

do $$
declare table_name text;
begin
  foreach table_name in array array['responsibilities','tasks','assets','resources','suppliers','hazards','incidents',
    'scenarios','simulation_runs','simulation_results','recommendations','recovery_plans','resilience_reports','notifications','audit_logs']
  loop
    execute format('create table public.%I (
      workspace_id uuid not null references public.workspaces(id) on delete cascade,
      id uuid not null default gen_random_uuid(), organization_id uuid,
      name text not null check (length(btrim(name)) between 1 and 160),
      details jsonb not null default ''{}'' check (jsonb_typeof(details) = ''object''),
      created_by uuid default auth.uid() references auth.users(id) on delete set null,
      created_at timestamptz not null default now(),
      primary key (workspace_id,id),
      foreign key (workspace_id,organization_id) references public.organizations(workspace_id,id) on delete cascade
    )', table_name);
    execute format('create index %I on public.%I(workspace_id,organization_id)', table_name || '_org_idx', table_name);
  end loop;
end $$;
alter table public.simulation_runs add column scenario_id uuid,
  add foreign key (workspace_id,scenario_id) references public.scenarios(workspace_id,id);
alter table public.simulation_results add column run_id uuid not null,
  add foreign key (workspace_id,run_id) references public.simulation_runs(workspace_id,id) on delete cascade;
create index simulation_results_run_idx on public.simulation_results(workspace_id,run_id);

do $$
declare table_name text;
begin
  foreach table_name in array array['workspace_snapshots','cities','organizations','departments','employees',
    'dependency_nodes','dependency_edges','responsibilities','tasks','assets','resources','suppliers','hazards',
    'incidents','scenarios','simulation_runs','simulation_results','recommendations','recovery_plans','resilience_reports','notifications','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
    execute format('grant select on public.%I to authenticated', table_name);
    execute format('create policy workspace_read on public.%I for select to authenticated using (public.workspace_role(workspace_id) is not null)', table_name);
    if table_name <> 'audit_logs' then
      execute format('grant insert, update, delete on public.%I to authenticated', table_name);
      execute format('create policy workspace_write on public.%I for all to authenticated
        using (public.workspace_role(workspace_id) in (''owner'',''editor''))
        with check (public.workspace_role(workspace_id) in (''owner'',''editor''))', table_name);
    end if;
  end loop;
end $$;

alter publication supabase_realtime add table public.workspace_snapshots, public.incidents, public.resources, public.notifications;
commit;

