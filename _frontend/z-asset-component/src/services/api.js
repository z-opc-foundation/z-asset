/**
 * z-asset 资产台账接口封装（后端 z-asset-web 的 AssetController，前缀 /api/asset）。
 *
 * 统一走 @yuku123/z-frontend-common 的 createRequest：
 * - 自动解包后端 Result 信封 {code, data, message}（code === 200 返回 data，否则 reject 带业务 message）
 * - 自动携带 localStorage.token 作为 Authorization: Bearer
 * - 401 时清 token 并跳本模块登录页
 *
 * 默认 baseURL = '/api'（suit 的 vite proxy 转到宿主后端），可用 configureAsset({ apiBase }) 覆写。
 */
import { createRequest } from '@yuku123/z-frontend-common'

const PREFIX = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
const request = createRequest({ baseURL: '/api', unauthorizedRedirect: `${PREFIX}/z-asset/login` })

export function configureAsset(config) {
    if (config && config.apiBase !== undefined) {
        request.defaults.baseURL = config.apiBase
    }
}

/** 资产大类 → 中文名。 */
export const CATEGORY_LABELS = { PHYSICAL: '实物', ENTITLEMENT: '权益' }
export const CATEGORY_COLORS = { PHYSICAL: 'blue', ENTITLEMENT: 'purple' }

/** 生命周期状态 → 中文名 / 语义色。顺序与后端 AssetLifecycle 枚举一致。 */
export const STATUS_LABELS = {
    PURCHASED: '已采购',
    IN_STOCK: '在库',
    ALLOCATED: '已分配',
    IN_USE: '在用',
    RETURNED: '已归还',
    EXPIRED: '已过期',
    RETIRED: '已报废',
}
export const STATUS_COLORS = {
    PURCHASED: 'default',
    IN_STOCK: 'cyan',
    ALLOCATED: 'blue',
    IN_USE: 'green',
    RETURNED: 'gold',
    EXPIRED: 'orange',
    RETIRED: 'red',
}
export const STATUS_ORDER = ['PURCHASED', 'IN_STOCK', 'ALLOCATED', 'IN_USE', 'RETURNED', 'EXPIRED', 'RETIRED']

/**
 * 合法流转表 —— 与 z-asset-core 的 AssetLifecycleService.TRANSITIONS 一一对应。
 * 页面只列合法目标状态，避免让用户点了才被后端拒；后端流转表改了要同步这里。
 */
export const LEGAL_TRANSITIONS = {
    PURCHASED: ['IN_STOCK', 'RETIRED'],
    IN_STOCK: ['ALLOCATED', 'RETIRED'],
    ALLOCATED: ['IN_USE', 'RETURNED', 'RETIRED'],
    IN_USE: ['RETURNED', 'RETIRED'],
    RETURNED: ['IN_STOCK', 'RETIRED'],
    EXPIRED: [],
    RETIRED: [],
}

/** 流转到这些状态必须带责任人（后端 transitionInternal 的口径）。 */
export const OWNER_REQUIRED_TARGETS = ['ALLOCATED', 'IN_USE']

/** 当前状态允许流转的目标状态；终态 / 未知状态返回空数组。 */
export function allowedTargets(status) {
    return LEGAL_TRANSITIONS[status] || []
}

/** 去掉空白 / 空值参数：筛选表单没填的项不要发成 ?category= 空串。 */
function cleanParams(params) {
    const out = {}
    for (const [k, v] of Object.entries(params || {})) {
        if (v === undefined || v === null) continue
        const s = String(v).trim()
        if (s !== '') out[k] = s
    }
    return out
}

/** 查资产清单：按大类 / 状态 / 责任人 / 员工ID 过滤（空条件不传）。 */
export function listAssets(params = {}) {
    return request.get('/asset/list', { params: cleanParams(params) })
}

/** 查单个资产。 */
export function getAssetDetail(assetCode) {
    return request.get(`/asset/detail/${encodeURIComponent(assetCode)}`)
}

/** 即将到期的资产：权益看到期日，实物看保修到期；后端含已过期未处置的记录。 */
export function listExpiring(days = 30) {
    return request.get('/asset/expiring', { params: { days: Number(days) || 30 } })
}

/** 按大类统计数量：{ PHYSICAL: n, ENTITLEMENT: n }。 */
export function getSummary() {
    return request.get('/asset/summary')
}

/** 流转生命周期：{ assetCode, targetStatus, owner?, staffId?, orgCode?, remark? }。 */
export function transitionAsset(payload) {
    return request.post('/asset/transition', payload)
}
