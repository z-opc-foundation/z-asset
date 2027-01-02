# z-asset-component

z-asset 企业资产台账前端组件包：资产总览 / 资产清单 / 到期提醒，直接对接 z-asset-web 的 `/api/asset/**`。
台账口径见仓根 README：实物设备管「采购→入库→领用→在用→归还→报废」，权益项（域名/证书/许可/订阅）管到期日。

- **npm 包名**：`@yuku123/z-asset-component`（不发布前用 `file:../z-asset-component` 本地引用）
- **宿主接入**：`z-asset-suit`（独立壳）挂 `@yuku123/z-asset-component/pages` 的 `routes`；主壳同理
- **后端**：z-asset-web 的 `AssetController`，前缀 `/api/asset`，返回体是 `Result` 信封（由 `createRequest` 自动解包）

---

## 一、页面

| 页面 | 路由（相对 `/z-asset/*`） | 能力 |
|------|--------------------------|------|
| 资产总览 | `dashboard`（也是默认页） | 实物 / 权益 / 30 天内到期三张统计卡；近 30 天到期预览（前 5 条，标已过期数量）；快捷入口 |
| 资产清单 | `assets` | 按大类 / 状态 / 责任人 / 员工 ID 筛选（空条件不发）；表格展示编码、名称、大类、状态、责任人、位置、到期、更新时间；每行「流转」弹窗 |
| 到期提醒 | `expiring` | 提前窗口 7 / 15 / 30 / 60 / 90 天切换；按到期日升序；剩余天数标签（已过期红、7 天内橙、30 天内金、其余蓝） |
| 组件文档 | `docs` | 本文件（编译期 `?raw` 内嵌） |

流转弹窗的目标状态只列状态机允许的目标（`LEGAL_TRANSITIONS`，与后端 `AssetLifecycleService.TRANSITIONS` 一一对应）；
流转到 `ALLOCATED` / `IN_USE` 时责任人必填，员工 ID（`staffId`）与组织编码（`orgCode`）选填；
后端拒绝时业务原因原样显示在弹窗里，不关弹窗、不清表单。

## 二、接口对应

| 前端函数 | 后端端点 | 说明 |
|----------|----------|------|
| `listAssets(params)` | `GET /api/asset/list` | `params`: `category` / `status` / `owner` / `staffId`，空值不传 |
| `getAssetDetail(assetCode)` | `GET /api/asset/detail/{assetCode}` | 单个资产 |
| `listExpiring(days)` | `GET /api/asset/expiring?days=30` | 含已过期未处置；权益看到期日，实物看保修到期 |
| `getSummary()` | `GET /api/asset/summary` | `{ PHYSICAL: n, ENTITLEMENT: n }` |
| `transitionAsset(payload)` | `POST /api/asset/transition` | `{ assetCode, targetStatus, owner?, staffId?, orgCode?, remark? }` |

请求实例走 `@yuku123/z-frontend-common` 的 `createRequest`：默认 `baseURL: '/api'`，自动带 `Authorization: Bearer <localStorage.token>`，
401 跳 `/z-asset/login`；宿主换前缀时调 `configureAsset({ apiBase })`。

## 三、生命周期状态机（页面侧镜像）

| 当前状态 | 可流转到 |
|----------|----------|
| `PURCHASED` 已采购 | `IN_STOCK`、`RETIRED` |
| `IN_STOCK` 在库 | `ALLOCATED`、`RETIRED` |
| `ALLOCATED` 已分配 | `IN_USE`、`RETURNED`、`RETIRED` |
| `IN_USE` 在用 | `RETURNED`、`RETIRED` |
| `RETURNED` 已归还 | `IN_STOCK`、`RETIRED` |
| `EXPIRED` 已过期 | （无，不可流转） |
| `RETIRED` 已报废 | （无，终态） |

后端流转表若有增删，`src/services/api.js` 的 `LEGAL_TRANSITIONS` 要同步改。

## 四、入口

```js
// 宿主壳（z-asset-suit）
import { routes } from '@yuku123/z-asset-component/pages'   // [{ path: '/z-asset/*', Component: AssetApp }]
import { ASSET_SUB_MENU } from '@yuku123/z-asset-component/menu' // 零依赖子页清单
```

- `.`：`AssetApp` 默认导出 + 全部 services（`listAssets` 等）
- `./pages`：`routes`、`appMeta`、`menuItems`、`configureAsset`、`componentVersion`、`ComponentDocPage`
- `./menu`：`ASSET_SUB_MENU`（纯数据）

## 五、目录

```
src/
├── AssetApp.jsx          # /z-asset/* 内部分发 + 后端可达性探测
├── base.js               # 挂载前缀反推（/z-asset 或 /product/asset）
├── menu.js               # ASSET_SUB_MENU（零依赖）
├── pages.jsx             # ./pages 入口
├── index.js              # . 入口
├── utils.js              # 日期解析 / 格式化 / 到期口径 / 剩余天数
├── services/api.js       # createRequest 实例 + 接口函数 + 标签映射 + 合法流转表
├── components/
│   ├── ExpiryTag.jsx     # 剩余天数标签
│   └── TransitionModal.jsx # 流转弹窗
└── pages/
    ├── DashboardPage.jsx
    ├── AssetListPage.jsx
    ├── ExpiringPage.jsx
    └── ComponentDoc.jsx
```
