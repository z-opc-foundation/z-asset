import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Card, Select, Space, Table, Tag, Typography } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { EmptyState, ErrorState, LoadingState } from '@yuku123/z-frontend-common/ui'
import { CATEGORY_COLORS, CATEGORY_LABELS, STATUS_COLORS, STATUS_LABELS, listExpiring } from '../services/api'
import { useAssetBase } from '../base'
import { expiryOf, fmtDate } from '../utils'
import ExpiryTag from '../components/ExpiryTag'

const { Text } = Typography

const DAY_OPTIONS = [7, 15, 30, 60, 90].map((d) => ({ value: d, label: `未来 ${d} 天` }))

const columns = [
    { title: '资产编码', dataIndex: 'assetCode', key: 'assetCode', width: 150 },
    { title: '名称', dataIndex: 'assetName', key: 'assetName', ellipsis: true },
    {
        title: '大类', dataIndex: 'assetCategory', key: 'assetCategory', width: 88,
        render: (v) => <Tag color={CATEGORY_COLORS[v] || 'default'}>{CATEGORY_LABELS[v] || v || '-'}</Tag>,
    },
    {
        title: '状态', dataIndex: 'status', key: 'status', width: 96,
        render: (v) => <Tag color={STATUS_COLORS[v] || 'default'}>{STATUS_LABELS[v] || v || '-'}</Tag>,
    },
    { title: '责任人', dataIndex: 'owner', key: 'owner', width: 100, render: (v) => v || '-' },
    { title: '到期类型', key: 'kind', width: 100, render: (_, r) => expiryOf(r).label },
    { title: '到期日', key: 'date', width: 120, render: (_, r) => fmtDate(expiryOf(r).date) },
    { title: '剩余', key: 'left', width: 120, render: (_, r) => <ExpiryTag date={expiryOf(r).date} /> },
]

/** 到期提醒：权益项看到期日 expireAt，实物设备看保修到期 warrantyExpireAt；含已过期未处置的资产。 */
export default function ExpiringPage() {
    const navigate = useNavigate()
    const base = useAssetBase()
    const [days, setDays] = useState(30)
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [epoch, setEpoch] = useState(0)

    const load = useCallback(async () => {
        setLoading(true)
        try {
            const data = await listExpiring(days)
            setRows(Array.isArray(data) ? data : [])
            setError('')
        } catch (e) {
            setError(e?.response?.data?.message || e?.message || String(e))
        } finally {
            setLoading(false)
        }
    }, [days])

    useEffect(() => {
        load()
    }, [load, epoch])

    return (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card size="small">
                <Space wrap>
                    <Text strong>提前窗口</Text>
                    <Select value={days} options={DAY_OPTIONS} onChange={setDays} style={{ width: 130 }} />
                    <Button icon={<ReloadOutlined />} onClick={() => setEpoch((n) => n + 1)}>刷新</Button>
                </Space>
            </Card>

            <Alert
                type="info"
                showIcon
                message="口径：权益项看到期日，实物设备看保修到期；列表含已过期未处置的资产，按到期日升序。"
            />

            <Card styles={{ body: { padding: 0 } }}>
                {error ? (
                    <div style={{ padding: 24 }}>
                        <ErrorState error={error} title="到期提醒加载失败" onRetry={() => setEpoch((n) => n + 1)} />
                    </div>
                ) : loading && rows.length === 0 ? (
                    <div style={{ padding: 24 }}>
                        <LoadingState variant="table" rows={5} />
                    </div>
                ) : (
                    <Table
                        rowKey="assetCode"
                        size="middle"
                        loading={loading}
                        dataSource={rows}
                        columns={columns}
                        scroll={{ x: 1000 }}
                        locale={{
                            emptyText: (
                                <EmptyState
                                    title={`未来 ${days} 天没有要到期的资产`}
                                    description="把提前窗口调大试试；或者去资产清单核对到期日 / 保修到期是否已填写。"
                                    actionText="查看全部资产"
                                    onAction={() => navigate(`${base}/assets`)}
                                />
                            ),
                        }}
                        pagination={{
                            pageSize: 10,
                            showSizeChanger: true,
                            showTotal: (t) => `共 ${t} 条`,
                        }}
                    />
                )}
            </Card>
        </Space>
    )
}
