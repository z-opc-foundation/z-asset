import AssetApp from './AssetApp'

export { configureAsset } from './services/api'
export { default as ComponentDoc } from './pages/ComponentDoc'
/** 主壳接线用的统一名（与 ComponentDoc 指向同一组件）。 */
export { default as ComponentDocPage } from './pages/ComponentDoc'
/** 本组件包版本（宿主版本号走这里，不硬编码）。 */
export { version as componentVersion } from '../package.json'

export const routes = [
    { path: '/z-asset/*', title: '企业资产台账', order: 900, Component: AssetApp },
]

export const appMeta = { title: 'z-asset 企业资产台账', short: 'z-asset' }

export const menuItems = [
    { key: '/z-asset', label: '企业资产台账' },
]

// 子页菜单清单的真相在 ./menu（零依赖入口），这里只做再导出。
export { ASSET_SUB_MENU } from './menu'
