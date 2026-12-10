-- 견적서 공급자 정보 설정 (단일 행: id = 1)
-- Supabase SQL Editor 에서 실행하세요.
create table if not exists public.estimate_settings (
  id           int primary key default 1 check (id = 1),
  reg_no       text not null default '408-07-39300',
  name         text not null default '남부알뜰매장',
  owner        text not null default '임준삼',
  address      text not null default '전남광주통합특별시 남구 대남대로 302(월산동)',
  biz_type     text not null default '소매',
  biz_item     text not null default '사무가구, 가전제품',
  account_info text not null default '농협 696-12-196451 (임준삼)',
  mod_date   timestamptz not null default now()
);

insert into public.estimate_settings (id) values (1) on conflict (id) do nothing;

-- 프로젝트의 다른 테이블과 동일하게 RLS 비활성화 (커스텀 로그인 환경)
alter table public.estimate_settings disable row level security;
