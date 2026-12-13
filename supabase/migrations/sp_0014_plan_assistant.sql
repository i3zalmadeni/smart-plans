-- sp_0014: مساند منسق الخطة، وله صلاحيات المنسق نفسها (إضافة برنامج داخل الخطة، مرفقاتها الخاصة، تذكير المنفذ).
-- يُقرأ المنسق من آخر سجل خطة يحمل owner_staff_id، والمساند من آخر سجل يحمل assistant_staff_id.
-- كتابة سجلات الخطط تبقى لصاحب smart_plans:edit وحده، فلا يعيّن أحد نفسه مساندًا.
create or replace function public.sp_is_my_plan(pid text)
returns boolean language sql stable security definer set search_path to '' as $$
  with k as (select unnest(array['owner_staff_id', 'assistant_staff_id']) f)
  select exists (
    select 1 from k cross join lateral (
      select coalesce(r.data->'fields'->>k.f, r.data->'plan'->>k.f) o
      from public.sp_records r
      where r.col = 'executions' and r.data->>'kind' = 'coordinator'
        and ((r.data->>'type' = 'plan-edit' and r.data->>'planId' = pid and (r.data->'fields') ? k.f)
          or (r.data->>'type' = 'plan-add' and r.data->'plan'->>'id' = pid))
      order by r.created_at desc limit 1) x
    where x.o = public.current_staff_id()::text)
$$;
