import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Form, Input, Select, Space, Table, Tag, Tooltip } from 'antd'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { EmptyState, ErrorState, LoadingState } from '@yuku123/z-frontend-common/ui'
import {
    CATEGORY_COLORS,
    CATEGORY_LABELS,
    STATUS_COLORS,
    STATUS_LABELS,
    STATUS_ORDER,
    allowedTargets,
    listAssets,
} from '../services/api'
import { expiryOf, fmtDate, fmtDateTime } from '../utils'
import TransitionModal from '../components/TransitionModal'

const INITIAL = { category: '', status: '', owner: '', staffId: '' }

/** 资产清单：按大类 / 状态 / 责任人 / 员工 ID 筛选；每行可发起生命周期流转。 */
export default function AssetListPage() {
    const [form] = Form.useForm()
    const [applied, setApplied] = useState(INITIAL)
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [epoch, setEpoch] = useState(0)
    const [txnOpen, setTxnOpen] = useState(false)
    const [txnAsset, setTxnAsset] = useState(null)

    const load = useCallback(async () => {
        setLoading(true)
        try {
            const data = await listAssets(applied)
            setRows(Array.isArray(data) ? data : [])
            setError('')
        } catch (e) {
            setError(e?.response?.data?.message || e?.message || String(e))
        } finally {
            setLoading(false)
        }
    }, [applied])

    useEffect(() => {
        load()
    }, [load, epoch])

    const onFinish = (values) => setApplied({ ...INITIAL, ...values })
    const onReset = () => {
        form.resetFields()
        setApplied({ ...INITIAL })
    }
    const hasFilter = Object.values(applied).some((v) => String(v || '').trim() !== '')

    const openTxn = (row) => {
        setTxnAsset(row)
        setTxnOpen(true)
    }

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
        { title: '位置', dataIndex: 'location', key: 'location', width: 120, ellipsis: true, render: (v) => v || '-' },
        {
            title: '到期', key: 'expiry', width: 170,
            render: (_, r) => {
                const { date, label } = expiryOf(r)
                return date ? `${label} ${fmtDate(date)}` : '-'
            },
        },
        { title: '更新时间', dataIndex: 'gmtModified', key: 'gmtModified', width: 150, render: (v) => fmtDateTime(v) },
        {
            title: '操作', key: 'action', width: 84, fixed: 'right',
            render: (_, r) => {
                const targets = allowedTargets(r.status)
                const btn = (
                    <Button type="link" size="small" disabled={targets.length === 0} onClick={() => openTxn(r)}>
                        流转
                    </Button>
                )
                return targets.length === 0
                    ? <Tooltip title="该状态没有可流转的目标">{btn}</Tooltip>
                    : btn
            },
        },
    ]

    const emptyNode = hasFilter ? (
        <EmptyState
            title="没有符合条件的资产"
            description="换个筛选条件，或清空后查看全部资产。"
            actionText="清空筛选"
            onAction={onReset}
        />
    ) : (
        <EmptyState
            title="台账里还没有资产"
            description="z_asset 表还没有记录；资产入库后会出现在这里。"
        />
    )

    return (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card size="small">
                <Form form={form} layout="inline" initialValues={INITIAL} onFinish={onFinish} style={{ rowGap: 12 }}>
                    <Form.Item name="category" label="大类">
                        <Select
                            allowClear
                            placeholder="全部"
                            style={{ width: 120 }}
                            options={['PHYSICAL', 'ENTITLEMENT'].map((v) => ({ value: v, label: CATEGORY_LABELS[v] }))}
                        />
                    </Form.Item>
                    <Form.Item name="status" label="状态">
                        <Select
                            allowClear
                            placeholder="全部"
                            style={{ width: 130 }}
                            options={STATUS_ORDER.map((v) => ({ value: v, label: STATUS_LABELS[v] }))}
                        />
                    </Form.Item>
                    <Form.Item name="owner" label="责任人">
                        <Input allowClear placeholder="责任人姓名" style={{ width: 140 }} />
                    </Form.Item>
                    <Form.Item name="staffId" label="员工 ID">
                        <Input allowClear placeholder="staff_id" style={{ width: 140 }} />
                    </Form.Item>
                    <Form.Item>
                        <Space>
                            <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>查询</Button>
                            <Button onClick={onReset}>重置</Button>
                            <Button icon={<ReloadOutlined />} onClick={() => setEpoch((n) => n + 1)}>刷新</Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Card>

            <Card styles={{ body: { padding: 0 } }}>
                {error ? (
                    <div style={{ padding: 24 }}>
                        <ErrorState error={error} title="资产清单加载失败" onRetry={() => setEpoch((n) => n + 1)} />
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
                        locale={{ emptyText: emptyNode }}
                        scroll={{ x: 1120 }}
                        pagination={{
                            pageSize: 10,
                            showSizeChanger: true,
                            showTotal: (t) => `共 ${t} 条`,
                        }}
                    />
                )}
            </Card>

            <TransitionModal
                open={txnOpen}
                asset={txnAsset}
                onCancel={() => setTxnOpen(false)}
                onSuccess={() => {
                    setTxnOpen(false)
                    setEpoch((n) => n + 1)
                }}
            />
        </Space>
    )
}
