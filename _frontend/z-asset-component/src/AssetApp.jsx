import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { EmptyState, ErrorState, LoadingState } from '@yuku123/z-frontend-common/ui'
import { getSummary } from './services/api'
import { assetBase } from './base'
import DashboardPage from './pages/DashboardPage'
import AssetListPage from './pages/AssetListPage'
import ExpiringPage from './pages/ExpiringPage'
import ComponentDoc from './pages/ComponentDoc'

function NotFound({ base = '' }) {
    const navigate = useNavigate()
    return (
        <EmptyState
            title="页面不存在"
            description="资产台账里没有这条路径，去总览看看。"
            actionText="去资产总览"
            onAction={() => navigate(`${base}/dashboard`)}
        />
    )
}

/**
 * z-asset 企业资产台账路由，路径：/z-asset/*
 *
 * 按挂载前缀切相对段自己分发（不用嵌套 <Routes>），独立 suit 与主壳两种宿主表现一致。
 * 进模块先探一次 summary：后端不可达时给一句明确提示 + 重试，而不是每个页面各报一遍错；
 * /docs 只读编译期嵌入的 DOC.md，不探后端。
 */
export default function AssetApp({ mountPath } = {}) {
    const { pathname } = useLocation()
    const base = mountPath ?? assetBase(pathname)
    const rel = (base && pathname.startsWith(base) ? pathname.slice(base.length) : '/dashboard')
        .replace(/^\/+|\/+$/g, '')
    const [head] = rel.split('/')
    const isDocs = head === 'docs'

    const [probe, setProbe] = useState('checking')
    const [epoch, setEpoch] = useState(0)

    useEffect(() => {
        if (isDocs) return undefined
        let cancelled = false
        setProbe('checking')
        getSummary()
            .then(() => { if (!cancelled) setProbe('ok') })
            .catch(() => { if (!cancelled) setProbe('missing') })
        return () => { cancelled = true }
    }, [isDocs, epoch])

    if (isDocs) return <ComponentDoc />
    if (probe === 'checking') return <LoadingState variant="detail" rows={4} />
    if (probe === 'missing') {
        return (
            <ErrorState
                variant="full"
                title="z-asset 后端暂不可达"
                description="请确认宿主已引入 z-asset-web 并启动（本地 suit dev 代理到 http://localhost:8888），或稍后重试。"
                onRetry={() => setEpoch((n) => n + 1)}
                retryText="重试连接"
            />
        )
    }

    switch (head) {
        case '':
        case 'dashboard':
            return <DashboardPage />
        case 'assets':
            return <AssetListPage />
        case 'expiring':
            return <ExpiringPage />
        default:
            return <NotFound base={base} />
    }
}
