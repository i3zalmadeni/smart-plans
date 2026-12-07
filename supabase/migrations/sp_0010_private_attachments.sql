-- sp_0010: مرفقات توثيق البرنامج خاصة.
-- لا يراها إلا: منفذ البرنامج، ومنسق الخطة (المسند إليه الخطة)، ومن يملك صلاحية الاعتماد أو مدير النواة، وبعد تسجيل الدخول فقط.
-- الملفات في مخزن خاص sp-attachments، وبياناتها (الاسم والنوع) في جدول sp_attachments لا يقرؤه الزوار،
-- بدل حفظها داخل sp_records التي يقرؤها الجميع.

create table if not exists public.sp_attachments (
  id            uuid primary key default gen_random_uuid(),
  execution_id  uuid references public.sp_records(id) on delete cascade,
  bucket        text not null default 'sp-attachments',
  path          text not null,
  name          text not null,
  mime          text,
  size          bigint,
  plan_id       text,
  executor_staff_id text,
  uploaded_by   uuid not null default auth.uid(),
  created_at    timestamptz not null default now()
);
create unique index if not exists sp_attachments_path_u on public.sp_attachments (bucket, path);
create index if not exists sp_attachments_exec_i on public.sp_attachments (execution_id);
alter table public.sp_attachments enable row level security;

-- من يحق له الاطلاع: المنفذ نفسه، منسق الخطة، المعتمدون، مدير النواة، ومن رفع الملف
create or replace function public.sp_can_see_attachment(p_exec_staff text, p_plan text, p_uploader uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select auth.uid() is not null and (
    p_uploader = auth.uid()
    or (p_exec_staff is not null and p_exec_staff = public.current_staff_id()::text)
    or (p_plan is not null and public.sp_is_my_plan(p_plan))
    or public.core_can('smart_plans:approve')
    or public.is_core_admin())
$$;
revoke all on function public.sp_can_see_attachment(text, text, uuid) from public;
grant execute on function public.sp_can_see_attachment(text, text, uuid) to authenticated;

drop policy if exists spa_r on public.sp_attachments;
drop policy if exists spa_i on public.sp_attachments;
drop policy if exists spa_u on public.sp_attachments;
drop policy if exists spa_d on public.sp_attachments;
create policy spa_r on public.sp_attachments for select to authenticated
  using ((select public.sp_can_see_attachment(executor_staff_id, plan_id, uploaded_by)));
create policy spa_i on public.sp_attachments for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and ((select public.core_can('smart_plans:add'))
    or exists (select 1 from public.staff_members m where m.id = public.current_staff_id() and m.is_active)));
create policy spa_u on public.sp_attachments for update to authenticated
  using (uploaded_by = (select auth.uid()) or (select public.core_can('smart_plans:edit')))
  with check (uploaded_by = (select auth.uid()) or (select public.core_can('smart_plans:edit')));
create policy spa_d on public.sp_attachments for delete to authenticated
  using (uploaded_by = (select auth.uid()) or (select public.core_can('smart_plans:edit')));
revoke all on public.sp_attachments from anon;
grant select, insert, update, delete on public.sp_attachments to authenticated;

-- المخزن الخاص: لا رابط عام، والقراءة عبر روابط موقّعة قصيرة العمر لمن يرى سجل المرفق فقط
insert into storage.buckets (id, name, public, file_size_limit)
values ('sp-attachments', 'sp-attachments', false, 15728640)
on conflict (id) do update set public = false, file_size_limit = 15728640;

drop policy if exists spa_obj_insert on storage.objects;
drop policy if exists spa_obj_select on storage.objects;
drop policy if exists spa_obj_delete on storage.objects;
create policy spa_obj_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sp-attachments' and ((select public.core_can('smart_plans:add'))
    or exists (select 1 from public.staff_members m where m.id = public.current_staff_id() and m.is_active)));
create policy spa_obj_select on storage.objects for select to authenticated
  using (bucket_id = 'sp-attachments' and (owner_id = (select auth.uid())::text
    or exists (select 1 from public.sp_attachments a where a.bucket = 'sp-attachments' and a.path = storage.objects.name)));
create policy spa_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sp-attachments' and (owner_id = (select auth.uid())::text or (select public.core_can('smart_plans:edit'))));

-- ترحيل المرفقات القديمة (كانت داخل سجل التوثيق وبروابط عامة): تُنقل بياناتها إلى الجدول الخاص
-- ويُحذف الحقل من السجل العام حتى لا يظهر اسمها ولا رابطها للزوار.
alter table public.sp_records disable trigger sp_records_guard_t;
insert into public.sp_attachments (execution_id, bucket, path, name, mime, size, executor_staff_id, uploaded_by)
select r.id, 'sp-evidence', a->>'id', coalesce(nullif(a->>'name', ''), 'مرفق'), a->>'type', nullif(a->>'size', '')::bigint,
       r.data->>'executor_staff_id', coalesce(r.created_by, '00000000-0000-0000-0000-000000000000'::uuid)
  from public.sp_records r, jsonb_array_elements(r.data->'attachments') a
 where r.col = 'executions' and jsonb_typeof(r.data->'attachments') = 'array' and coalesce(a->>'id', '') <> ''
on conflict do nothing;
update public.sp_records set data = data - 'attachments'
 where col = 'executions' and data ? 'attachments' and jsonb_typeof(data->'attachments') = 'array'
   and not exists (select 1 from jsonb_array_elements(data->'attachments') a where coalesce(a->>'id', '') = '');
update public.sp_records r set data = r.data - 'attachments'
 where r.col = 'executions' and r.data ? 'attachments'
   and not exists (select 1 from jsonb_array_elements(r.data->'attachments') a
                    where not exists (select 1 from public.sp_attachments x where x.bucket = 'sp-evidence' and x.path = a->>'id'));
alter table public.sp_records enable trigger sp_records_guard_t;
