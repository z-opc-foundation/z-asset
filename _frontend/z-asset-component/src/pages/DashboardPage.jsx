import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Col, Row, Space, Statistic, Table, Tag, Typography } from 'antd'
import { ArrowRightOutlined, ReloadOutlined } from '@ant-design/icons'
import { EmptyState, ErrorState, LoadingState } from '@yuku123/z-frontend-common/ui'
import { CATEGORY_COLORS, CATEGORY_LABELS, STATUS_COLORS, STATUS_LABELS, getSummary, listExpiring } from '../services/api'
import { useAssetBase } from '../base'
import { daysLeft, expiryOf, fmtDate } from '../utils'
import ExpiryTag from '../components/ExpiryTag'

const { Text } = Typography

const previewColumns = [
    { title: '资产编码', dataIndex: 'assetCode', key: 'assetCode', width: 160 },
    { title: '名称', dataIndex: 'assetName', key: 'assetName', ellipsis: true },
    {
        title: '大类', dataIndex: 'assetCategory', key: 'assetCategory', width: 90,
        render: (v) => <Tag color={CATEGORY_COLORS[v] || 'default'}>{CATEGORY_LABELS[v] || v || '-'}</Tag>,
    },
    {
        title: '到期', key: 'expiry', width: 200,
        render: (_, r) => {
            const { date, label } = expiryOf(r)
            return date ? `${label} ${fmtDate(date)}` : '-'
        },
    },
    { title: '剩余', key: 'left', width: 120, render: (_, r) => <ExpiryTag date={expiryOf(r).date} /> },
]

/** 资产总览：实物 / 权益数量、近 30 天到期预览、快捷入口。 */
export default function DashboardPage() {
    const navigate = useNavigate()
    const base = useAssetBase()
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [summary, setSummary] = useState(null)
    const [expiring, setExpiring] = useState([])
    const [epoch, setEpoch] = useState(0)

    const load = useCallback(async () => {
        setLoading(true)
        try {
            const [sum, exp] = await Promise.all([getSummary(), listExpiring(30)])
            setSummary(sum || {})
            setExpiring(Array.isArray(exp) ? exp : [])
            setError('')
        } catch (e) {
            setError(e?.message || String(e))
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        load()
    }, [load, epoch])

    if (loading && !summary) return <LoadingState variant="cards" rows={1} />
    if (error && !summary) {
        return <ErrorState error={error} title="资产总览加载失败" onRetry={() => setEpoch((n) => n + 1)} />
    }

    const physical = Number(summary?.PHYSICAL || 0)
    const entitlement = Number(summary?.ENTITLEMENT || 0)
    const total = physical + entitlement

    if (total === 0) {
        return (
            <Card>
                <EmptyState
                    title="台账里还没有资产"
                    description="z_asset 表暂无记录。资产记录写入后，这里会显示实物 / 权益数量与近 30 天到期预览。"
                    actionText="刷新"
                    onAction={() => setEpoch((n) => n + 1)}
                />
            </Card>
        )
    }

    const overdue = expiring.filter((a) => {
        const n = daysLeft(expiryOf(a).date)
        return n !== null && n < 0
    }).length

    return (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Row gutter={[16, 16]}>
                <Col xs={24} sm={8}>
                    <Card><Statistic title="实物设备" value={physical} suffix="件" /></Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card><Statistic title="权益项" value={entitlement} suffix="项" /></Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card>
                        <Statistic
                            title="30 天内到期（含已过期）"
                            value={expiring.length}
                            suffix="件"
                            valueStyle={expiring.length ? { color: '#d97706' } : undefined}
                        />
                    </Card>
                </Col>
            </Row>

            <Card
                title="近 30 天到期预览"
                extra={<Button type="link" onClick={() => navigate(`${base}/expiring`)}>查看全部 <ArrowRightOutlined /></Button>}
            >
                {error && (
                    <Text type="danger" style={{ display: 'block', marginBottom: 8 }}>
                        预览加载失败：{error}
                        <Button type="link" size="small" icon={<ReloadOutlined />} onClick={() => setEpoch((n) => n + 1)}>重试</Button>
                    </Text>
                )}
                {expiring.length === 0 ? (
                    <EmptyState
                        size="sm"
                        title="近 30 天没有要到期的资产"
                        description="权益到期日与实物保修到期，会在到期前 30 天内出现在这里。"
                    />
                ) : (
                    <>
                        <Table
                            size="small"
                            rowKey="assetCode"
                            pagination={false}
                            dataSource={expiring.slice(0, 5)}
                            columns={previewColumns}
                            scroll={{ x: 720 }}
                        />
                        {overdue > 0 && (
                            <Text type="danger" style={{ display: 'block', marginTop: 8 }}>
                                其中 {overdue} 件已过期未处置，去到期提醒里看全部。
                            </Text>
                        )}
                    </>
                )}
            </Card>

            <Card size="small" title="快捷入口">
                <Space wrap>
                    <Button onClick={() => navigate(`${base}/assets`)}>资产清单</Button>
                    <Button onClick={() => navigate(`${base}/expiring`)}>到期提醒</Button>
                    <Button icon={<ReloadOutlined />} onClick={() => setEpoch((n) => n + 1)}>刷新数据</Button>
                </Space>
            </Card>
        </Space>
    )
}
