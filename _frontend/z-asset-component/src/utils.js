/** 资产台账页面的纯函数小工具（日期解析、格式化、到期口径）。 */

export function parseDate(value) {
    if (value === null || value === undefined || value === '') return null
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
    const raw = typeof value === 'number' || /^\d+$/.test(String(value).trim()) ? Number(value) : value
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? null : d
}

const pad = (n) => String(n).padStart(2, '0')

export function fmtDate(value) {
    const d = parseDate(value)
    if (!d) return '-'
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fmtDateTime(value) {
    const d = parseDate(value)
    if (!d) return '-'
    return `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * 到期口径（与后端 AssetService.listExpiring 一致）：
 * 权益项看到期日 expireAt，实物设备看保修到期 warrantyExpireAt；另一列有值时才兜底展示。
 */
export function expiryOf(asset) {
    if (!asset) return { date: null, label: '-' }
    const expire = parseDate(asset.expireAt)
    const warranty = parseDate(asset.warrantyExpireAt)
    if (asset.assetCategory === 'ENTITLEMENT') {
        if (expire) return { date: expire, label: '到期日' }
        if (warranty) return { date: warranty, label: '保修到期' }
        return { date: null, label: '到期日' }
    }
    if (warranty) return { date: warranty, label: '保修到期' }
    if (expire) return { date: expire, label: '到期日' }
    return { date: null, label: '保修到期' }
}

/** 距到期还有几天：按自然日算，今天到期 = 0，负数 = 已过期天数。 */
export function daysLeft(date) {
    if (!date) return null
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const target = new Date(date)
    target.setHours(0, 0, 0, 0)
    return Math.round((target.getTime() - today.getTime()) / 86400000)
}
