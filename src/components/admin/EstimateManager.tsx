import React, { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { toPng } from 'html-to-image';
import { Table, Button, Space, Typography, Checkbox, Empty, Input, Select, Segmented, Card, App as AntApp } from 'antd';
import {
  FileTextOutlined,
  PlusOutlined,
  MinusOutlined,
  PrinterOutlined,
  PictureOutlined,
  SaveOutlined,
  DeleteOutlined,
  UnorderedListOutlined,
  EditOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import { supabase } from '../../lib/supabase';
import { fetchEstimateSettings } from '../../lib/estimateSettings';
import '../../styles/estimate.css';

const { Title } = Typography;

const DEFAULT_ROWS = 15; // 견적서 양식(미리보기/인쇄)의 최소 줄 수
const FORM_ROWS = DEFAULT_ROWS; // 작성 폼 기본 줄 수
const SUPPLIER_DEFAULT = {
  reg_no: '408-07-39300',
  name: '남부알뜰매장',
  owner: '임준삼',
  address: '전남광주통합특별시 남구 대남대로 302(월산동)',
  biz_type: '소매',
  biz_item: '사무가구, 가전제품',
};
const ACCOUNT_DEFAULT = '농협 696-12-196451 (임준삼)';

type Item = {
  key: string;
  item_name: string;
  spec: string;
  quantity: number | null;
  unit_price: number | null;
  supply_amount: number | null;
  tax_amount: number | null;
  remark: string;
};

let keySeq = 0;
const newItem = (): Item => ({
  key: `i${++keySeq}`,
  item_name: '',
  spec: '',
  quantity: null,
  unit_price: null,
  supply_amount: null,
  tax_amount: null,
  remark: '',
});
const emptyItems = (n = FORM_ROWS) => Array.from({ length: n }, newItem);

/* ---------- 유틸 ---------- */
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('ko-KR'));

const NUM = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL = ['', '십', '백', '천'];
const BIG = ['', '만', '억', '조'];

/** 1234000 → 일백이십삼만사천 (십/백/천 앞에도 '일' 표기) */
export function toKoreanAmount(value: number): string {
  if (!value) return '';
  const neg = value < 0;
  let n = Math.abs(Math.round(value));
  if (n === 0) return '';
  const groups: string[] = [];
  let gi = 0;
  while (n > 0) {
    const part = n % 10000;
    n = Math.floor(n / 10000);
    if (part > 0) {
      let s = '';
      const digits = String(part).padStart(4, '0').split('').map(Number);
      digits.forEach((d, idx) => {
        if (d > 0) s += NUM[d] + SMALL[3 - idx];
      });
      groups.unshift(s + BIG[gi]);
    }
    gi++;
  }
  return (neg ? '마이너스 ' : '') + groups.join('');
}

const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();
const pad = (n: number) => String(n).padStart(2, '0');
const todayParts = () => {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
};

/** 천단위 콤마 숫자 입력 (정수, 음수 허용) */
function NumInput({
  value,
  onChange,
  className = 'num',
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  className?: string;
}) {
  return (
    <input
      className={className}
      inputMode="numeric"
      value={fmt(value)}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d-]/g, '');
        if (raw === '' || raw === '-') return onChange(null);
        onChange(parseInt(raw, 10));
      }}
    />
  );
}

/* ====================================================================== */
export default function EstimateManager() {
  const { message, modal } = AntApp.useApp();
  const captureRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<'list' | 'form' | 'detail'>('list');
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  /* 폼 상태 */
  const [editId, setEditId] = useState<string | null>(null);
  const [seq, setSeq] = useState<number | null>(null);
  const [date, setDate] = useState(todayParts());
  const [customer, setCustomer] = useState('');
  const [supplier, setSupplier] = useState({ ...SUPPLIER_DEFAULT });
  const [account, setAccount] = useState(ACCOUNT_DEFAULT);
  const [items, setItems] = useState<Item[]>(emptyItems());
  const [useRemark, setUseRemark] = useState(false);
  const [remark, setRemark] = useState('');
  const [useAccount, setUseAccount] = useState(false);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<'form' | 'preview'>('form');
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1280px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const h = () => setWide(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);

  /* 합계 */
  const supplyTotal = items.reduce((a, i) => a + (i.supply_amount || 0), 0);
  const taxTotal = items.reduce((a, i) => a + (i.tax_amount || 0), 0);
  const grandTotal = supplyTotal + taxTotal;

  /* ---------- 목록 ---------- */
  const fetchList = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('estimates')
      .select('id, seq, estimate_date, customer_name, supply_total, tax_total, total_amount')
      .order('seq', { ascending: false });
    if (error) message.error('견적서 목록 로드 실패: ' + error.message);
    else setList(data || []);
    setLoading(false);
  }, [message]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  /* ---------- 폼 열기 ---------- */
  const openNew = async () => {
    const s = await fetchEstimateSettings();
    setEditId(null);
    setSeq(null);
    setDate(todayParts());
    setCustomer('');
    setSupplier({ reg_no: s.reg_no, name: s.name, owner: s.owner, address: s.address, biz_type: s.biz_type, biz_item: s.biz_item });
    setAccount(s.account_info);
    setItems(emptyItems());
    setUseRemark(false);
    setRemark('');
    setUseAccount(false);
    setView('form');
    setMode('form');
  };

  const openDetail = async (id: string) => {
    setLoading(true);
    const [{ data: est, error }, { data: its, error: e2 }] = await Promise.all([
      supabase.from('estimates').select('*').eq('id', id).single(),
      supabase.from('estimate_items').select('*').eq('estimate_id', id).order('line_no'),
    ]);
    setLoading(false);
    if (error || e2 || !est) {
      message.error('견적서 로드 실패: ' + (error?.message || e2?.message));
      return;
    }
    const [y, m, d] = String(est.estimate_date).split('-').map(Number);
    setEditId(est.id);
    setSeq(est.seq);
    setDate({ y, m, d });
    setCustomer(est.customer_name || '');
    setSupplier({
      reg_no: est.supplier_reg_no,
      name: est.supplier_name,
      owner: est.supplier_owner,
      address: est.supplier_address,
      biz_type: est.supplier_biz_type,
      biz_item: est.supplier_biz_item,
    });
    const loaded: Item[] = (its || []).map((r: any) => ({
      key: `i${++keySeq}`,
      item_name: r.item_name || '',
      spec: r.spec || '',
      quantity: r.quantity === null ? null : Number(r.quantity),
      unit_price: r.unit_price === null ? null : Number(r.unit_price),
      supply_amount: r.supply_amount === null ? null : Number(r.supply_amount),
      tax_amount: r.tax_amount === null ? null : Number(r.tax_amount),
      remark: r.remark || '',
    }));
    while (loaded.length < FORM_ROWS) loaded.push(newItem());
    setItems(loaded);
    setUseRemark(!!est.use_remark);
    setRemark(est.remark || '');
    setUseAccount(!!est.use_account);
    setAccount(est.account_info || ACCOUNT_DEFAULT);
    setView('form');
    setMode('detail');
  };

  /* ---------- 품목 조작 ---------- */
  const updateItem = (idx: number, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  /** 수량/단가 변경 → 공급가액·세액 자동 재계산 */
  const changeQtyPrice = (idx: number, patch: Partial<Item>) =>
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        if (next.quantity !== null && next.unit_price !== null) {
          const supply = Math.round(next.quantity * next.unit_price);
          next.supply_amount = supply;
          next.tax_amount = Math.floor(supply * 0.1);
        }
        return next;
      })
    );

  const addRow = () => setItems((p) => [...p, newItem()]);
  const removeRow = () => setItems((p) => (p.length > DEFAULT_ROWS ? p.slice(0, -1) : p));

  /* ---------- 날짜 ---------- */
  const changeDate = (patch: Partial<typeof date>) =>
    setDate((prev) => {
      const next = { ...prev, ...patch };
      next.d = Math.min(next.d, daysIn(next.y, next.m));
      return next;
    });
  const yearOptions = Array.from({ length: 11 }, (_, i) => new Date().getFullYear() - 5 + i);

  /* ---------- 저장 / 삭제 ---------- */
  const handleSave = async () => {
    setSaving(true);
    try {
      const header = {
        estimate_date: `${date.y}-${pad(date.m)}-${pad(date.d)}`,
        customer_name: customer.trim(),
        supplier_reg_no: supplier.reg_no,
        supplier_name: supplier.name,
        supplier_owner: supplier.owner,
        supplier_address: supplier.address,
        supplier_biz_type: supplier.biz_type,
        supplier_biz_item: supplier.biz_item,
        use_remark: useRemark,
        remark: useRemark ? remark : null,
        use_account: useAccount,
        account_info: account,
        supply_total: supplyTotal,
        tax_total: taxTotal,
        total_amount: grandTotal,
      };

      let id = editId;
      if (id) {
        const { error } = await supabase.from('estimates').update(header).eq('id', id);
        if (error) throw error;
        const { error: delErr } = await supabase.from('estimate_items').delete().eq('estimate_id', id);
        if (delErr) throw delErr;
      } else {
        const { data, error } = await supabase.from('estimates').insert(header).select('id, seq').single();
        if (error) throw error;
        id = data.id;
        setEditId(data.id);
        setSeq(data.seq);
      }

      // 내용이 있는 줄만 저장
      const rows = items
        .filter(
          (i) =>
            i.item_name.trim() ||
            i.spec.trim() ||
            i.remark.trim() ||
            i.quantity !== null ||
            i.unit_price !== null ||
            i.supply_amount !== null ||
            i.tax_amount !== null
        )
        .map((i, idx) => ({
          estimate_id: id,
          line_no: idx + 1,
          item_name: i.item_name,
          spec: i.spec,
          quantity: i.quantity,
          unit_price: i.unit_price,
          supply_amount: i.supply_amount,
          tax_amount: i.tax_amount,
          remark: i.remark,
        }));
      if (rows.length) {
        const { error } = await supabase.from('estimate_items').insert(rows);
        if (error) throw error;
      }
      message.success('견적서가 저장되었습니다.');
      setMode('detail');
      fetchList();
    } catch (e: any) {
      message.error('저장 실패: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const { data, error } = await supabase.from('estimates').delete().eq('id', id).select();
    if (error) message.error('삭제 실패: ' + error.message);
    else if (!data || data.length === 0) message.error('삭제 권한이 없거나 이미 삭제되었습니다. (RLS 정책 확인)');
    else {
      message.success('삭제되었습니다.');
      setMode('list');
      fetchList();
    }
  };

  const confirmDelete = (id: string) =>
    modal.confirm({
      title: '견적서를 삭제하시겠습니까?',
      content: '삭제 후에는 복구할 수 없습니다.',
      okText: '삭제',
      okType: 'danger',
      cancelText: '취소',
      onOk: () => handleDelete(id),
    });

  /* ====================== 목록 화면 ====================== */
  if (mode === 'list') {
    const columns = [
      { title: 'No.', dataIndex: 'seq', width: 70, align: 'center' as const },
      { title: '작성일자', dataIndex: 'estimate_date', width: 110, align: 'center' as const },
      { title: '받는 분', dataIndex: 'customer_name', render: (v: string) => (v ? `${v} 귀하` : '-') },
      { title: '공급가액', dataIndex: 'supply_total', align: 'right' as const, render: (v: number) => fmt(Number(v)) },
      { title: '세액', dataIndex: 'tax_total', align: 'right' as const, render: (v: number) => fmt(Number(v)) },
      { title: '합계금액', dataIndex: 'total_amount', align: 'right' as const, render: (v: number) => <b>{fmt(Number(v))}</b> },
      {
        title: '관리',
        key: 'action',
        width: 80,
        align: 'center' as const,
        render: (_: any, r: any) => (
          <Button
            danger
            size="small"
            icon={<DeleteOutlined />}
            onClick={(e) => {
              e.stopPropagation();
              confirmDelete(r.id);
            }}
          />
        ),
      },
    ];
    return (
      <div className="admin-page">
        <div className="admin-section-header" style={{ justifyContent: 'space-between' }}>
          <span style={{ display: 'flex', alignItems: 'center' }}>
            <FileTextOutlined style={{ marginRight: 8, color: '#1677ff' }} />
            <Title level={5} style={{ margin: 0 }}>
              견적서 관리
            </Title>
          </span>
          <Button type="primary" icon={<PlusOutlined />} onClick={openNew}>
            견적서 작성
          </Button>
        </div>
        <Table
          dataSource={list}
          columns={columns}
          rowKey="id"
          loading={loading}
          size="small"
          className="admin-table"
          pagination={{ pageSize: 15, hideOnSinglePage: true }}
          onRow={(r) => ({ onClick: () => openDetail(r.id), style: { cursor: 'pointer' } })}
          locale={{ emptyText: <Empty description="등록된 견적서가 없습니다" /> }}
        />
      </div>
    );
  }


  /* ====================== 작성 / 상세 화면 ====================== */
  const setSup = (k: keyof typeof supplier, v: string) => setSupplier((p) => ({ ...p, [k]: v }));
  const dayCount = daysIn(date.y, date.m);
  const showForm = wide || view === 'form';
  const showPreview = wide || view === 'preview';

  const printNow = () => {
    if (!showPreview) {
      setView('preview');
      setTimeout(() => window.print(), 400);
    } else window.print();
  };

  const paperData = { seq, date, customer, supplier, items, useRemark, remark, useAccount, account, supplyTotal, taxTotal, grandTotal };

  /* ====================== 상세 화면 (읽기 전용) ====================== */
  // PDF 저장 시 기본 파일명 = 브라우저 타이틀 → 인쇄 동안만 "작성일_업체명_견적서" 로 변경
  const printWithTitle = () => {
    const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').trim();
    const fileName = `${date.y}-${pad(date.m)}-${pad(date.d)}_${safe(customer) || '업체명없음'}_견적서`;
    const prev = document.title;
    document.title = fileName;
    const restore = () => {
      document.title = prev;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  };

  const saveImage = async () => {
    const node = captureRef.current?.querySelector('.estimate-paper') as HTMLElement | null;
    if (!node) return;
    try {
      const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').trim();
      const fileName = `${date.y}-${pad(date.m)}-${pad(date.d)}_${safe(customer) || '업체명없음'}_견적서.png`;
      const url = await toPng(node, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true });
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
    } catch {
      message.error('이미지 저장에 실패했습니다');
    }
  };

  if (mode === 'detail') {
    return (
      <div className="admin-page">
        <div className="est-toolbar no-print">
          <Button icon={<UnorderedListOutlined />} onClick={() => { setMode('list'); fetchList(); }}>
            목록
          </Button>
          <Space wrap>
            <Button icon={<PrinterOutlined />} onClick={printWithTitle}>
              인쇄
            </Button>
            <Button icon={<PictureOutlined />} onClick={saveImage}>
              사진 저장
            </Button>
            <Button icon={<EditOutlined />} onClick={() => setMode('form')}>
              수정
            </Button>
            {editId && (
              <Button danger icon={<DeleteOutlined />} onClick={() => confirmDelete(editId)}>
                삭제
              </Button>
            )}
          </Space>
        </div>
        <FitPaper>
          <EstimatePaper {...paperData} />
        </FitPaper>
        <div ref={captureRef} className="no-print" style={{ position: 'fixed', left: -10000, top: 0, width: PAPER_PX, pointerEvents: 'none' }}>
          <EstimatePaper {...paperData} />
        </div>
        {createPortal(
          <div className="est-print-root">
            <EstimatePaper {...paperData} />
          </div>,
          document.body
        )}
      </div>
    );
  }

  return (
    <div className="admin-page">
      <div className="est-toolbar no-print">
        <Button
          icon={editId ? <EyeOutlined /> : <UnorderedListOutlined />}
          onClick={() => {
            if (editId) setMode('detail');
            else { setMode('list'); fetchList(); }
          }}
        >
          {editId ? '취소' : '목록'}
        </Button>
        {!wide && (
          <Segmented
            value={view}
            onChange={(v) => setView(v as 'form' | 'preview')}
            options={[
              { label: '작성', value: 'form', icon: <EditOutlined /> },
              { label: '견적서 미리보기', value: 'preview', icon: <EyeOutlined /> },
            ]}
          />
        )}
        <Space wrap>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
            저장
          </Button>
        </Space>
      </div>

      <div className={wide ? 'est-split' : ''}>
        {showForm && (
          <div className="est-form no-print">
            {/* 합계 요약 (스크롤해도 고정) */}
            <div className="est-form-sum">
              <div className="est-form-sum-row">
                <span>공급가액 <b>{supplyTotal ? fmt(supplyTotal) : ''}</b></span>
                <span>세액 <b>{taxTotal ? fmt(taxTotal) : ''}</b></span>
                <span className="grand">합계 <b>{grandTotal ? `₩ ${fmt(grandTotal)}` : ''}</b></span>
              </div>
              <div className="est-form-sum-kr">{grandTotal ? `금 ${toKoreanAmount(grandTotal)} 원整` : '\u00A0'}</div>
            </div>

            <Card size="small" title="기본 정보" className="est-card">
              {seq !== null && <div className="est-f-no">No. {seq}</div>}
              <div className="est-f-label">작성일자 (서기)</div>
              <Space.Compact block>
                <Select
                  style={{ flex: 1.3 }}
                  value={date.y}
                  onChange={(y) => changeDate({ y })}
                  options={yearOptions.map((y) => ({ value: y, label: `${y}년` }))}
                />
                <Select
                  style={{ flex: 1 }}
                  value={date.m}
                  onChange={(m) => changeDate({ m })}
                  options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}월` }))}
                />
                <Select
                  style={{ flex: 1 }}
                  value={date.d}
                  onChange={(d) => changeDate({ d })}
                  options={Array.from({ length: dayCount }, (_, i) => ({ value: i + 1, label: `${i + 1}일` }))}
                />
              </Space.Compact>
              <div className="est-f-label">받는 분 (귀하)</div>
              <Input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="상호 또는 성명" suffix="귀하" />
            </Card>

            <Card size="small" title="공급자" className="est-card" styles={{ body: { padding: 12 } }}>
              <div className="est-sup-ro">
                <div><span>등록번호</span>{supplier.reg_no}</div>
                <div><span>상호</span>{supplier.name}</div>
                <div><span>성명</span>{supplier.owner}</div>
                <div className="full"><span>사업장소재지</span>{supplier.address}</div>
                <div><span>업태</span>{supplier.biz_type}</div>
                <div><span>종목</span>{supplier.biz_item}</div>
              </div>
            </Card>

            <Card size="small" title={`품목 (${items.length}줄)`} className="est-card" styles={{ body: { padding: 12 } }}>
              <div className="est-ftable-wrap">
                <table className="est-ftable">
                  <colgroup>
                    <col style={{ width: 34 }} />
                    <col style={{ width: '24%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '11%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '13%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>품명</th>
                      <th>규격</th>
                      <th>수량</th>
                      <th>단가</th>
                      <th>공급가액</th>
                      <th>세액</th>
                      <th>비고</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => (
                      <tr key={it.key}>
                        <td className="no">{idx + 1}</td>
                        <td><input value={it.item_name} onChange={(e) => updateItem(idx, { item_name: e.target.value })} /></td>
                        <td><input value={it.spec} onChange={(e) => updateItem(idx, { spec: e.target.value })} /></td>
                        <td><NumInput value={it.quantity} onChange={(v) => changeQtyPrice(idx, { quantity: v })} /></td>
                        <td><NumInput value={it.unit_price} onChange={(v) => changeQtyPrice(idx, { unit_price: v })} /></td>
                        <td><NumInput value={it.supply_amount} onChange={(v) => updateItem(idx, { supply_amount: v })} /></td>
                        <td><NumInput value={it.tax_amount} onChange={(v) => updateItem(idx, { tax_amount: v })} /></td>
                        <td><input value={it.remark} onChange={(e) => updateItem(idx, { remark: e.target.value })} /></td>
                      </tr>
                    ))}
                    <tr className="tot">
                      <td colSpan={5}>계</td>
                      <td className="r">{supplyTotal ? fmt(supplyTotal) : ''}</td>
                      <td className="r">{taxTotal ? fmt(taxTotal) : ''}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
              <Space style={{ marginTop: 8 }}>
                <Button icon={<PlusOutlined />} onClick={addRow}>행 추가</Button>
                <Button icon={<MinusOutlined />} onClick={removeRow} disabled={items.length <= DEFAULT_ROWS}>행 삭제</Button>
              </Space>
              <div className="est-f-hint">기본 {DEFAULT_ROWS}줄, 이후 행 추가/삭제 가능. 수량·단가 입력 시 공급가액과 세액(10%)이 자동 계산되며 직접 수정도 가능합니다.</div>
            </Card>

            <Card size="small" className="est-card" styles={{ body: { padding: 12 } }}>
              <Space orientation="vertical" style={{ width: '100%' }}>
                <Checkbox checked={useRemark} onChange={(e) => setUseRemark(e.target.checked)}>
                  비고 작성
                </Checkbox>
                {useRemark && (
                  <Input.TextArea rows={4} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="비고 내용" />
                )}
                <Checkbox checked={useAccount} onChange={(e) => setUseAccount(e.target.checked)}>
                  계좌번호 표시 <span style={{ color: '#888' }}>({account})</span>
                </Checkbox>
              </Space>
            </Card>
          </div>
        )}

        {showPreview && (
          <div className="est-preview">
            <div className="est-preview-title no-print">견적서 미리보기</div>
            <FitPaper>
              <EstimatePaper {...paperData} />
            </FitPaper>
          </div>
        )}
      </div>
    </div>
  );
}

/* ====================================================================== */
/** 천단위 콤마 숫자 입력 (antd Input) */
function FNum({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <Input
      inputMode="numeric"
      style={{ textAlign: 'right' }}
      value={fmt(value)}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d-]/g, '');
        if (raw === '' || raw === '-') return onChange(null);
        onChange(parseInt(raw, 10));
      }}
    />
  );
}

/** A4 용지를 컨테이너 폭에 맞춰 축소해서 보여줌 (인쇄 시에는 원본 크기) */
const PAPER_PX = 794; // 210mm @96dpi
function FitPaper({ children }: { children: React.ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>();

  useLayoutEffect(() => {
    const update = () => {
      if (!wrapRef.current) return;
      const s = Math.min(1, wrapRef.current.clientWidth / PAPER_PX);
      setScale(s);
      if (paperRef.current) setHeight(paperRef.current.offsetHeight * s);
    };
    update();
    const ro = new ResizeObserver(update);
    if (wrapRef.current) ro.observe(wrapRef.current);
    if (paperRef.current) ro.observe(paperRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="est-fit" style={{ height }}>
      <div ref={paperRef} className="est-fit-inner" style={{ width: PAPER_PX, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** 읽기 전용 견적서 양식 (미리보기 / 인쇄용) */
function EstimatePaper(p: {
  seq: number | null;
  date: { y: number; m: number; d: number };
  customer: string;
  supplier: typeof SUPPLIER_DEFAULT;
  items: Item[];
  useRemark: boolean;
  remark: string;
  useAccount: boolean;
  account: string;
  supplyTotal: number;
  taxTotal: number;
  grandTotal: number;
}) {
  const rows =
    p.items.length >= DEFAULT_ROWS
      ? p.items
      : [...p.items, ...Array.from({ length: DEFAULT_ROWS - p.items.length }, newItem)];
  return (
    <div className="estimate-paper">
      <div className="est-top">
        {p.seq !== null ? (
          <div className="est-no">
            No.<span className="line">{p.seq}</span>
          </div>
        ) : (
          <div />
        )}
      </div>
      <div className="est-title">견 적 서</div>

      <div className="est-head">
        <div className="est-head-left">
          <div className="est-date-row">
            <span>서기</span>
            <span className="dv" style={{ width: '17mm' }}>{p.date.y}</span>
            <span>년</span>
            <span className="dv" style={{ width: '11mm' }}>{p.date.m}</span>
            <span>월</span>
            <span className="dv" style={{ width: '11mm' }}>{p.date.d}</span>
            <span>일</span>
          </div>
          <div className="est-to-row">
            <span className="to-name">{p.customer}</span>
            <b>귀하</b>
          </div>
          <div className="est-sub">아래와 같이 견적합니다.</div>
        </div>

        <table className="est-supplier">
          <colgroup>
            <col style={{ width: '8mm' }} />
            <col style={{ width: '17mm' }} />
            <col />
            <col style={{ width: '14mm' }} />
            <col style={{ width: '28mm' }} />
          </colgroup>
          <tbody>
            <tr>
              <td className="side" rowSpan={4}>공<br />급<br />자</td>
              <td className="lb">등록번호</td>
              <td colSpan={3}><div className="cell">{p.supplier.reg_no}</div></td>
            </tr>
            <tr>
              <td className="lb">상&nbsp;&nbsp;&nbsp;호</td>
              <td><div className="cell">{p.supplier.name}</div></td>
              <td className="lb" style={{ whiteSpace: 'nowrap' }}>성&nbsp;&nbsp;명</td>
              <td><div className="cell">{p.supplier.owner}</div></td>
            </tr>
            <tr>
              <td className="lb">사업장<br />소재지</td>
              <td colSpan={3}><div className="cell small">{p.supplier.address}</div></td>
            </tr>
            <tr>
              <td className="lb">업&nbsp;&nbsp;&nbsp;태</td>
              <td><div className="cell">{p.supplier.biz_type}</div></td>
              <td className="lb" style={{ whiteSpace: 'nowrap' }}>종&nbsp;&nbsp;목</td>
              <td><div className="cell small">{p.supplier.biz_item}</div></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="est-box">
        <div className="est-sum-row">
          <div className="est-sum-label">
            합계금액
            <small>(공급가액 + 세액)</small>
          </div>
          <div className="est-sum-body">
            <span className="est-sum-kr">{p.grandTotal ? `금 ${toKoreanAmount(p.grandTotal)}` : ''}</span>
            <span className="est-sum-won">원整</span>
            <span>(₩</span>
            <span className="est-sum-num">{p.grandTotal ? fmt(p.grandTotal) : ''}</span>
            <span>)</span>
          </div>
        </div>

        <table className="est-items">
          <colgroup>
            <col style={{ width: '27.5%' }} />
            <col style={{ width: '8.8%' }} />
            <col style={{ width: '7.4%' }} />
            <col style={{ width: '9.4%' }} />
            <col style={{ width: '18.7%' }} />
            <col style={{ width: '14.4%' }} />
            <col style={{ width: '13.8%' }} />
          </colgroup>
          <thead>
            <tr>
              <th>품&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;명</th>
              <th>규 격</th>
              <th>수 량</th>
              <th>단 가</th>
              <th>공 급 가 액</th>
              <th>세 &nbsp; &nbsp;액</th>
              <th>비 &nbsp; 고</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((it) => (
              <tr key={it.key}>
                <td><div className="cell">{it.item_name}</div></td>
                <td><div className="cell">{it.spec}</div></td>
                <td><div className="cell num">{fmt(it.quantity)}</div></td>
                <td><div className="cell num">{fmt(it.unit_price)}</div></td>
                <td><div className="cell num">{fmt(it.supply_amount)}</div></td>
                <td><div className="cell num">{fmt(it.tax_amount)}</div></td>
                <td><div className="cell small">{it.remark}</div></td>
              </tr>
            ))}
            <tr style={{ borderTop: '1px solid #111' }}>
              <td className="total-lb" colSpan={4}>계</td>
              <td className="total-v">{p.supplyTotal ? fmt(p.supplyTotal) : ''}</td>
              <td className="total-v">{p.taxTotal ? fmt(p.taxTotal) : ''}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>

      {p.useRemark && (
        <div className="est-extra">
          <div className="title">비고</div>
          <div className="est-remark-box">{p.remark}</div>
        </div>
      )}
      {p.useAccount && <div className="est-account">계좌번호 : {p.account}</div>}
    </div>
  );
}
