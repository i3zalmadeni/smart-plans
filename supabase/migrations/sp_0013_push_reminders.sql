-- تذكيرات الخطط: من منسق الخطة يدوياً، والأحد ببرامج الأسبوع، والخميس بالبرامج غير الموثقة
create extension if not exists pg_cron;

-- حالة كل برنامج ومنفذه: المعرّف المحفوظ، ثم ربط الاسم، ثم تطابق الاسم مع منسوب واحد
create or replace function public.sp_program_state()
returns table (pid text, name text, plan_id int, status text, starts date, ends date, owner_id uuid, documented boolean)
language sql stable security definer set search_path = '' as $$
  select p.pid, p.name, p.plan_id, coalesce(p.status, ''), p.planned_date, coalesce(p.planned_end, p.planned_date),
    coalesce(
      (select s.id from public.staff_members s where s.id::text = coalesce(
         (select r.data -> 'fields' ->> 'owner_staff_id' from public.sp_records r where r.col = 'executions' and r.data ->> 'type' = 'edit' and r.data ->> 'progId' = p.pid and r.data -> 'fields' ? 'owner_staff_id' order by r.created_at desc limit 1),
         (select r.data -> 'data' ->> 'owner_staff_id' from public.sp_records r where r.col = 'executions' and r.data ->> 'type' = 'add' and 'c-' || r.id::text = p.pid))),
      (select s.id from public.staff_members s where s.id::text = (select r.data ->> 'staff_id' from public.sp_records r where r.col = 'executions' and r.data ->> 'type' = 'owner-link' and r.data ->> 'from' = p.owner_name order by r.created_at desc limit 1)),
      (select (array_agg(s.id))[1] from public.staff_members s where s.is_active and s.full_name = p.owner_name having count(*) = 1)),
    exists (select 1 from public.sp_records r where r.col = 'executions' and coalesce(r.data ->> 'type', '') = '' and r.data ->> 'programId' = p.pid)
  from public.lb_programs() p
$$;

create table if not exists public.sp_push_reminders (id bigint generated always as identity primary key, pid text not null, sent_by uuid, sent_at timestamptz not null default now());
alter table public.sp_push_reminders enable row level security;
revoke all on public.sp_push_reminders from anon, authenticated;

create or replace function public.sp_push_remind(p_pid text) returns text
language plpgsql security definer set search_path = '' as $$
declare p record; u uuid;
begin
  select * into p from public.sp_program_state() s where s.pid = p_pid;
  if not found then raise exception 'not_found'; end if;
  if not (coalesce(public.core_can('smart_plans:edit'), false) or coalesce(public.sp_is_my_plan(p.plan_id::text), false)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select s.user_id into u from public.staff_members s where s.id = p.owner_id and s.is_active;
  if u is null then return 'no_owner'; end if;
  if not exists (select 1 from public.sp_push_subs x where x.user_id = u) then return 'no_device'; end if;
  if exists (select 1 from public.sp_push_reminders m where m.pid = p_pid and m.sent_at > now() - interval '1 hour') then return 'recent'; end if;
  -- المنسق قد يكون هو المنفذ: التذكير اليدوي لا يصل صاحبه
  if u = auth.uid() then return 'no_device'; end if;
  perform public.sp_push_send(array[u], 'تذكير من منسق الخطة', p.name, './#me');
  insert into public.sp_push_reminders (pid, sent_by) values (p_pid, auth.uid());
  return 'sent';
end $$;

-- 'week': برامج الأسبوع (الأحد–الخميس). 'undocumented': ما بدأ ولم يُوثَّق. رسالة واحدة لكل منفذ.
create or replace function public.sp_push_weekly(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Riyadh')::date; r record;
begin
  for r in
    select s.user_id as u, count(*) as n, string_agg(p.name, '، ' order by p.starts) as names
    from public.sp_program_state() p join public.staff_members s on s.id = p.owner_id and s.is_active
    where s.user_id is not null and p.status not in ('ملغي', 'مكتمل') and not p.documented
      and case when p_kind = 'week' then p.starts <= d + 4 and p.ends >= d else p.starts <= d end
    group by s.user_id
  loop
    perform public.sp_push_send(array[r.u],
      case when p_kind = 'week' then 'برامجك هذا الأسبوع (' || r.n || ')' else 'برامج تنتظر التوثيق (' || r.n || ')' end,
      left(r.names, 160), './#me');
  end loop;
end $$;

revoke all on function public.sp_program_state(), public.sp_push_weekly(text), public.sp_push_remind(text) from public, anon, authenticated;
grant execute on function public.sp_push_remind(text) to authenticated;

-- بتوقيت UTC: الأحد 7:00 صباحاً والخميس 11:00 صباحاً بتوقيت الرياض
select cron.schedule('sp-push-week', '0 4 * * 0', $$select public.sp_push_weekly('week')$$);
select cron.schedule('sp-push-undocumented', '0 8 * * 4', $$select public.sp_push_weekly('undocumented')$$);
