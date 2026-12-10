-- =====================================================================
-- 견적서 테이블 DDL (Supabase / PostgreSQL)
-- Supabase SQL Editor 에서 실행하세요.
-- =====================================================================

-- 1) 견적서 (헤더)
create table if not exists public.estimates (
  id               uuid primary key default gen_random_uuid(),
  seq              bigint generated always as identity unique,   -- 견적서 No. (상세화면에 표시)
  estimate_date    date        not null default current_date,    -- 서기 ○○○○년 ○월 ○일 (작성일자)
  customer_name    text        not null default '',              -- ○○○ 귀하

  -- 공급자 (기본값 설정)
  supplier_reg_no  text not null default '408-07-39300',         -- 등록번호
  supplier_name    text not null default '남부알뜰매장',          -- 상호
  supplier_owner   text not null default '임준삼',                -- 성명
  supplier_address text not null default '전남광주통합특별시 남구 대남대로 302(월산동)', -- 사업장소재지
  supplier_biz_type text not null default '소매',                 -- 업태
  supplier_biz_item text not null default '사무가구, 가전제품',    -- 종목

  -- 비고 / 계좌번호 표시 여부
  use_remark       boolean not null default false,               -- 비고 작성 체크
  remark           text,                                         -- 비고 내용 (품목 목록 하단 textarea)
  use_account      boolean not null default false,               -- 계좌번호 표시 체크
  account_info     text    not null default '농협 696-12-196451 (임준삼)',

  -- 합계 (계)
  supply_total     numeric(15,0) not null default 0,             -- 공급가액 합계
  tax_total        numeric(15,0) not null default 0,             -- 세액 합계
  total_amount     numeric(15,0) not null default 0,             -- 합계금액 (공급가액 + 세액)

  created_by       uuid default auth.uid() references auth.users(id) on delete set null,
  reg_date       timestamptz not null default now(),
  mod_date       timestamptz not null default now()
);

create index if not exists idx_estimates_date on public.estimates (estimate_date desc, seq desc);

-- 2) 견적서 품목
create table if not exists public.estimate_items (
  id            uuid primary key default gen_random_uuid(),
  estimate_id   uuid not null references public.estimates(id) on delete cascade,
  line_no       int  not null,                                   -- 줄 순서
  item_name     text not null default '',                        -- 품명
  spec          text not null default '',                        -- 규격
  quantity      numeric(15,0),                                   -- 수량
  unit_price    numeric(15,0),                                   -- 단가
  supply_amount numeric(15,0),                                   -- 공급가액 (자동계산 or 직접입력)
  tax_amount    numeric(15,0),                                   -- 세액 (자동계산 or 직접입력)
  remark        text not null default '',                        -- 비고
  reg_date    timestamptz not null default now()
);

create index if not exists idx_estimate_items_estimate on public.estimate_items (estimate_id, line_no);

-- mod_date 자동 갱신
create or replace function public.set_estimates_mod_date()
returns trigger language plpgsql as $$
begin
  new.mod_date = now();
  return new;
end $$;

drop trigger if exists trg_estimates_mod_date on public.estimates;
create trigger trg_estimates_mod_date
before update on public.estimates
for each row execute function public.set_estimates_mod_date();

-- 3) RLS
-- ※ 관리자 판별 방식이 프로젝트마다 다르므로 우선 로그인 사용자 전체에 허용합니다.
--   관리자 role 컬럼(예: profiles.role = 'admin')이 있다면 using / with check 조건을 거기에 맞게 바꿔주세요.
alter table public.estimates      enable row level security;
alter table public.estimate_items enable row level security;

drop policy if exists "estimates_all_authenticated" on public.estimates;
create policy "estimates_all_authenticated" on public.estimates
  for all to authenticated using (true) with check (true);

drop policy if exists "estimate_items_all_authenticated" on public.estimate_items;
create policy "estimate_items_all_authenticated" on public.estimate_items
  for all to authenticated using (true) with check (true);
