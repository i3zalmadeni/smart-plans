-- مفتاحا إشعارات الويب (VAPID): تولّدهما دالة sp-push-test أول مرة، ولا يقرؤهما إلا الخادم (service_role)
create table if not exists public.sp_push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
alter table public.sp_push_keys enable row level security;
revoke all on public.sp_push_keys from anon, authenticated;
