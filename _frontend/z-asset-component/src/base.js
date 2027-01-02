import { useLocation } from 'react-router-dom'

/**
 * 从当前 pathname 反推本组件的挂载前缀（如 /z-asset 或 /product/asset）。
 * 两种宿主形态（独立 suit 挂 /z-asset/*、主壳挂 /product/asset/*）用同一份代码。
 */
export function assetBase(pathname) {
    const m = String(pathname || '').match(/^(.*?)\/(?:z-)?asset(?=\/|$)/)
    return m ? m[0] : ''
}

/** 页面内导航统一从 useAssetBase 取挂载前缀。 */
export function useAssetBase() {
    const { pathname } = useLocation()
    return assetBase(pathname)
}
