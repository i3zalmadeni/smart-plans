-- روابط مباشرة في الإشعارات: كل إشعار يفتح العنصر الذي يُعمل عليه (assets/deeplink.js)
create or replace function public.sp_push_on_record() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d jsonb := new.data; t text; v_name text; sid text; approvers uuid[];
begin
  if new.col <> 'executions' then return null; end if;
  begin
    t := coalesce(d ->> 'type', '');
    if t = '' then
      select p.name into v_name from public.lb_programs() p where p.pid = d ->> 'programId';
      v_name := coalesce(nullif(v_name, ''), nullif(d ->> 'programName', ''), 'برنامج');
      if tg_op = 'INSERT' and coalesce(d ->> 'approved_at', '') = '' then
        select array_agg(distinct s.user_id) into approvers from public.staff_members s
         where s.is_active and s.user_id is not null and (
           exists (select 1 from public.staff_roles r where r.staff_id = s.id and r.ended_on is null
                    and (r.role_code in ('core_admin', 'principal') or (r.role_code = 'coordinator' and r.system_code = 'smart_plans')))
           or exists (select 1 from public.staff_permissions sp where sp.staff_id = s.id and sp.permission_code = 'smart_plans:approve'));
        perform public.sp_push_send(approvers, 'توثيق جديد بانتظار الاعتماد', v_name, './#review-' || new.id::text);
      elsif tg_op = 'UPDATE' then
        if coalesce(old.data ->> 'approved_at', '') = '' and coalesce(d ->> 'approved_at', '') <> '' then
          perform public.sp_push_send(array(select s.user_id from public.staff_members s where s.id::text = d ->> 'executor_staff_id' and s.is_active), 'اعتُمد تقريرك', v_name, './#report-' || new.id::text);
        end if;
      end if;
    elsif tg_op = 'INSERT' and t in ('add', 'edit') then
      sid := case t when 'add' then d -> 'data' ->> 'owner_staff_id' else d -> 'fields' ->> 'owner_staff_id' end;
      if coalesce(sid, '') <> '' then
        v_name := coalesce(nullif(case t when 'add' then d -> 'data' ->> 'name' else d ->> 'name' end, ''), 'برنامج');
        perform public.sp_push_send(array(select s.user_id from public.staff_members s where s.id::text = sid and s.is_active), 'أُسند إليك برنامج', v_name,
          './#task-' || case t when 'add' then 'c-' || new.id::text else d ->> 'progId' end);
      end if;
    end if;
  exception when others then
    raise warning 'sp_push: %', sqlerrm;
  end;
  return null;
end $$;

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
  if u = auth.uid() then return 'self'; end if;
  if exists (select 1 from public.sp_push_reminders m where m.pid = p_pid and m.sent_at > now() - interval '1 hour') then return 'recent'; end if;
  perform public.sp_push_send(array[u], 'تذكير من منسق الخطة', p.name, './#task-' || p_pid);
  insert into public.sp_push_reminders (pid, sent_by) values (p_pid, auth.uid());
  return case when exists (select 1 from public.sp_push_subs x where x.user_id = u) then 'sent' else 'no_device' end;
end $$;

create or replace function public.sp_push_weekly(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Riyadh')::date; r record;
begin
  for r in
    select s.user_id as u, count(*) as n, min(p.pid) as pid, string_agg(p.name, '، ' order by p.starts) as names
    from public.sp_program_state() p join public.staff_members s on s.id = p.owner_id and s.is_active
    where s.user_id is not null and p.status not in ('ملغي', 'مكتمل') and not p.documented
      and case when p_kind = 'week' then p.starts <= d + 4 and p.ends >= d else p.starts <= d end
    group by s.user_id
  loop
    perform public.sp_push_send(array[r.u],
      case when p_kind = 'week' then 'برامجك هذا الأسبوع (' || r.n || ')' else 'برامج تنتظر التوثيق (' || r.n || ')' end,
      left(r.names, 160), case when r.n = 1 then './#task-' || r.pid else './#my' end);
  end loop;
end $$;

create or replace function public.lb_notifications_acked() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n text;
begin
  if old.ack_at is null and new.ack_at is not null and new.needs_ack then
    select full_name into n from public.staff_members where user_id = new.user_id limit 1;
    perform public.sp_push_send(array[new.sender_id], 'تم الاطلاع على تذكيرك', coalesce(n, 'المنفذ') || ' · ' || new.body,
      case when new.url like '/smart-plans/#task-%' then new.url else './#admin-follow' end);
  end if;
  return new;
end $$;
