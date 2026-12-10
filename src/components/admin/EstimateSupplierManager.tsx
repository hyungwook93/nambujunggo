import React, { useEffect, useState } from 'react';
import { Button, Card, Input, Typography, App as AntApp } from 'antd';
import { SaveOutlined, SolutionOutlined } from '@ant-design/icons';
import { supabase } from '../../lib/supabase';
import { fetchEstimateSettings, SUPPLIER_FALLBACK, EstimateSettings } from '../../lib/estimateSettings';

const { Title } = Typography;

const FIELDS: { key: keyof EstimateSettings; label: string }[] = [
  { key: 'reg_no', label: '등록번호' },
  { key: 'name', label: '상호' },
  { key: 'owner', label: '성명' },
  { key: 'address', label: '사업장소재지' },
  { key: 'biz_type', label: '업태' },
  { key: 'biz_item', label: '종목' },
  { key: 'account_info', label: '계좌번호 (견적서 하단 표시용)' },
];

export default function EstimateSupplierManager() {
  const { message } = AntApp.useApp();
  const [form, setForm] = useState<EstimateSettings>({ ...SUPPLIER_FALLBACK });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchEstimateSettings().then((s) => {
      setForm(s);
      setLoading(false);
    });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('estimate_settings')
      .upsert({ id: 1, ...form });
    setSaving(false);
    if (error) message.error('저장 실패: ' + error.message);
    else message.success('공급자 정보가 저장되었습니다. 이후 작성하는 견적서부터 적용됩니다.');
  };

  return (
    <div>
      <div className="admin-section-header">
        <SolutionOutlined style={{ marginRight: 8, color: '#1677ff' }} />
        <Title level={5} style={{ margin: 0 }}>
          견적서 공급자 정보
        </Title>
      </div>
      <Card size="small" loading={loading} style={{ maxWidth: 560 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {FIELDS.map((f) => (
            <label key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#555' }}>
              {f.label}
              <Input value={form[f.key]} onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))} />
            </label>
          ))}
          <div style={{ fontSize: 12, color: '#888' }}>
            이미 저장된 견적서는 작성 당시의 공급자 정보가 유지됩니다.
          </div>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
            저장
          </Button>
        </div>
      </Card>
    </div>
  );
}
