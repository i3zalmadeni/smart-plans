-- إشعارات الويب للخطط الذكية: اشتراكات الأجهزة، ومحفّز يرسل عند الأحداث. لا يقرأ هذه الجداول إلا الخادم.
create extension if not exists pg_net;

create table if not exists public.sp_push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now()
);
create index if not exists sp_push_subs_user_ix on public.sp_push_subs (user_id);
create table if not exists public.sp_push_hook (id int primary key default 1 check (id = 1), secret text not null);
insert into public.sp_push_hook (secret) values (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict do nothing;
alter table public.sp_push_subs enable row level security;
alter table public.sp_push_hook enable row level security;
revoke all on public.sp_push_subs, public.sp_push_hook from anon, authenticated;

create or replace function public.sp_push_send(p_users uuid[], p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid[];
begin
  -- من له جهاز مشترك فقط، ولا يُشعَر صاحب الإجراء نفسه
  select array_agg(distinct s.user_id) into u from public.sp_push_subs s where s.user_id = any (p_users) and s.user_id is distinct from auth.uid();
  if u is null then return; end if;
  perform net.http_post(
    url := 'https://kbhovmnvqzgihhyibqkq.supabase.co/functions/v1/sp-push',
    body := jsonb_build_object('user_ids', u, 'title', p_title, 'body', p_body, 'url', p_url),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', (select secret from public.sp_push_hook where id = 1)));
end $$;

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
        perform public.sp_push_send(approvers, 'توثيق جديد بانتظار الاعتماد', v_name, './#admin-follow');
      elsif tg_op = 'UPDATE' and coalesce(old.data ->> 'approved_at', '') = '' and coalesce(d ->> 'approved_at', '') <> '' then
        perform public.sp_push_send(array(select s.user_id from public.staff_members s where s.id::text = d ->> 'executor_staff_id' and s.is_active),
          'اعتُمد تقريرك', v_name, './#me');
      end if;
    elsif tg_op = 'INSERT' and t in ('add', 'edit') then
      sid := case t when 'add' then d -> 'data' ->> 'owner_staff_id' else d -> 'fields' ->> 'owner_staff_id' end;
      if coalesce(sid, '') <> '' then
        v_name := coalesce(nullif(case t when 'add' then d -> 'data' ->> 'name' else d ->> 'name' end, ''), 'برنامج');
        perform public.sp_push_send(array(select s.user_id from public.staff_members s where s.id::text = sid and s.is_active),
          'أُسند إليك برنامج', v_name, './#me');
      end if;
    end if;
  exception when others then
    raise warning 'sp_push: %', sqlerrm;   -- الإشعار لا يعطّل الحفظ أبداً
  end;
  return null;
end $$;
revoke all on function public.sp_push_send(uuid[], text, text, text), public.sp_push_on_record() from public, anon, authenticated;

drop trigger if exists sp_push_t on public.sp_records;
create trigger sp_push_t after insert or update on public.sp_records for each row execute function public.sp_push_on_record();
