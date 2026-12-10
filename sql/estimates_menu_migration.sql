-- =====================================================================
-- 1. 안 쓰는 '게시판' 메뉴 → '견적서' 메뉴로 변경 (MANAGER, SYSTEM 전용)
-- 2. estimates / estimate_items RLS 비활성화 (커스텀 로그인/anon 키 환경 대응)
-- Supabase SQL Editor 에서 실행하세요.
-- =====================================================================

BEGIN;

-- 1-1. '게시판' 하위 메뉴(공지사항, 자유게시판 등) 비활성화
UPDATE public.site_menus
   SET is_active = FALSE,
       mod_date = now()
 WHERE parent_id IN (
   SELECT id FROM public.site_menus WHERE path = '/board' OR name = '게시판'
 );

-- 1-2. '게시판' 대메뉴를 '견적서'(/estimates)로 변경 (관리자 전용 플래그 ON)
UPDATE public.site_menus
   SET name = '견적서',
       path = '/estimates',
       requires_admin = TRUE,
       is_active = TRUE,
       mod_date = now()
 WHERE path = '/board' OR name = '게시판';

-- 2. 커스텀 로그인(public.users) 환경에서는 Supabase anon 역할로 요청되므로
--    used_product 와 동일하게 RLS 비활성화
ALTER TABLE public.estimates      DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.estimate_items DISABLE ROW LEVEL SECURITY;

COMMIT;

-- [확인]
-- SELECT id, parent_id, name, path, requires_admin, is_active, order_index
--   FROM public.site_menus
--  ORDER BY order_index;
