import {
    ClockCircleOutlined,
    DashboardOutlined,
    DatabaseOutlined,
    HomeOutlined,
    MonitorOutlined,
    ReadOutlined,
} from '@ant-design/icons'
import { routes as assetRoutes } from '@yuku123/z-asset-component/pages'
import HomePage from './HomePage'
import StatusPage from './StatusPage'
import ComponentDocPage from './pages/ComponentDoc.jsx'

/** 菜单 + 路由清单（lead 008 §10/§14/§16 批量落地，suit 内联形态）。 */
export const appMeta = { title: 'asset 服务台', short: 'z-asset' }

// 业务页面（总览 / 清单 / 到期提醒）由 @yuku123/z-asset-component 提供，
// 本壳只负责组装：菜单项是壳的形态（带 icon / desc），/z-asset/* 交给组件的 AssetApp 分发；
// 本壳自己的服务状态、组件文档仍走显式路由（静态路由优先于通配）。
export const menuItems = [
    { key: '/z-asset/home', label: '首页', icon: <HomeOutlined /> },
    { key: '/z-asset/dashboard', label: '资产总览', icon: <DashboardOutlined />, desc: '实物 / 权益数量与近 30 天到期预览' },
    { key: '/z-asset/assets', label: '资产清单', icon: <DatabaseOutlined />, desc: '筛选台账、流转生命周期状态' },
    { key: '/z-asset/expiring', label: '到期提醒', icon: <ClockCircleOutlined />, desc: '权益到期日与实物保修到期' },
    { key: '/z-asset/status', label: '服务状态', icon: <MonitorOutlined /> },
    { key: '/z-asset/docs', label: '组件文档', icon: <ReadOutlined /> },
]

export const routeTable = [
    { path: '/z-asset/home', Component: HomePage },
    { path: '/z-asset/status', Component: StatusPage },
    { path: '/z-asset/docs', Component: ComponentDocPage },
    { path: '/z-asset/*', Component: assetRoutes[0].Component },
]

export { default as HomePage } from './HomePage'
export { default as LoginPage } from './LoginPage'
// 主壳接线用：文档页统一以 ComponentDocPage 这个名字从主入口导出。
export { default as ComponentDocPage } from './pages/ComponentDoc.jsx'
