import { supabase } from './supabase';

export const SUPPLIER_FALLBACK = {
  reg_no: '408-07-39300',
  name: '남부알뜰매장',
  owner: '임준삼',
  address: '전남광주통합특별시 남구 대남대로 302(월산동)',
  biz_type: '소매',
  biz_item: '사무가구, 가전제품',
  account_info: '농협 696-12-196451 (임준삼)',
};

export type EstimateSettings = typeof SUPPLIER_FALLBACK;

/** 견적서 공급자 정보 조회 (없거나 오류 시 기본값) */
export async function fetchEstimateSettings(): Promise<EstimateSettings> {
  const { data, error } = await supabase.from('estimate_settings').select('*').eq('id', 1).maybeSingle();
  if (error || !data) return { ...SUPPLIER_FALLBACK };
  return {
    reg_no: data.reg_no ?? SUPPLIER_FALLBACK.reg_no,
    name: data.name ?? SUPPLIER_FALLBACK.name,
    owner: data.owner ?? SUPPLIER_FALLBACK.owner,
    address: data.address ?? SUPPLIER_FALLBACK.address,
    biz_type: data.biz_type ?? SUPPLIER_FALLBACK.biz_type,
    biz_item: data.biz_item ?? SUPPLIER_FALLBACK.biz_item,
    account_info: data.account_info ?? SUPPLIER_FALLBACK.account_info,
  };
}
