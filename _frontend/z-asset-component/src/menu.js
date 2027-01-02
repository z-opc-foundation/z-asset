/**
 * z-asset 子页菜单清单（纯数据、零依赖入口 dist/menu.js）。
 *
 * 宿主侧栏可引用它，不沾任何 React 代码；key 与 AssetApp 内的分发段一一对应。
 */
export const ASSET_SUB_MENU = [
    { key: 'dashboard', label: '资产总览', title: '实物 / 权益数量与近 30 天到期预览' },
    { key: 'assets', label: '资产清单', title: '按大类 / 状态 / 责任人筛选，流转生命周期' },
    { key: 'expiring', label: '到期提醒', title: '权益到期日与实物保修到期（含已过期）' },
]
