# z-asset-suit

z-asset（企业资产台账）的**独立运行壳**（lead 005 §9.1 suit）：只做组装——登录、AppLayout 侧栏、路由挂载。
资产台账的业务页面（资产总览 / 资产清单 / 到期提醒）在组件包 `@yuku123/z-asset-component` 里，本壳不重复实现。

- **npm 包名**：`@yuku123/z-asset-suit`（`private: true`，**不发布 npm**）
- **业务页面来源**：`@yuku123/z-asset-component`（`file:../z-asset-component` 本地软链），`/z-asset/*` 整段交给它的 `AssetApp` 分发
- **后端**：`z-asset-web`（`/api/asset/**`），由组件包的 `services/api.js` 调用；dev proxy 的 `/api` 指向 `http://localhost:8888`
- **技术栈**：React 19 + antd 6 + react-router-dom 7 + vite（**应用层**，基座内联进 bundle）

---

## 一、能力概览

路由前缀 `/z-asset`，菜单与路由都在 `src/pages-manifest.jsx` 里声明，`src/App.jsx` 读数组自己组装。

| 页面 | 路由 | 源文件 | 能力 |
|------|------|--------|------|
| 首页 | `/z-asset/home` | `src/HomePage.jsx`（壳） | 欢迎语 + 按 `menuItems` 渲染的快捷入口卡片 |
| 资产总览 | `/z-asset/dashboard` | 组件包 `AssetApp` → `DashboardPage` | 实物 / 权益 / 30 天内到期统计卡 + 到期预览 |
| 资产清单 | `/z-asset/assets` | 组件包 `AssetApp` → `AssetListPage` | 筛选台账 + 每行「流转」弹窗 |
| 到期提醒 | `/z-asset/expiring` | 组件包 `AssetApp` → `ExpiringPage` | 提前窗口 7~90 天 + 剩余天数标签 |
| 服务状态 | `/z-asset/status` | `src/StatusPage.jsx` + `src/Status.jsx`（壳） | 读 actuator 探针显示健康状态 / 构建信息，10 秒轮询 |
| 组件文档 | `/z-asset/docs` | `src/pages/ComponentDoc.jsx` | 本文件渲染页（左侧 240px TOC + 右侧正文） |
| 登录 | `/z-asset/login` | `src/LoginPage.jsx` | mock 登录（**直接在 `App.jsx` 里注册路由，不在路由表里**） |

> ⚠ 本壳的路由清单导出的名字是 **`routeTable`**（不是 `routes`）——`src/App.jsx` 按这个名字消费，
> 改名字会直接让壳起不来。`/z-asset/home`、`/z-asset/status`、`/z-asset/docs` 是显式路由（静态优先于通配），
> 其余 `/z-asset/*` 由通配路由交给组件包的 `AssetApp`（它按相对段分发 `dashboard` / `assets` / `expiring`）。

## 二、导出面

```js
// 仓内出口（src/index.js）
import {menuItems, routeTable, appMeta, ComponentDocPage} from './src/index.js'

// 单个页面（直接引源文件）
import HomePage from './src/HomePage.jsx'
import StatusPage from './src/StatusPage.jsx'
```

`src/index.js` 是本壳**唯一的 barrel**：把 `src/pages-manifest.jsx` 的清单整份转发，再具名再导出 `ComponentDocPage`
（与其它仓「文档页统一叫 `ComponentDocPage`」的口径一致，宿主/主壳可以按同一个名字取）。

## 三、API 端点

### 3.1 本壳自己调用的

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/actuator/health` | 健康探针（`Status` 内直接 `fetch`） |
| GET | `/actuator/info` | 构建元信息（`Status` 内直接 `fetch`） |
| GET | `/actuator/mappings` | HTTP 路由清单（`Status` 页仅提供跳转链接） |
| GET | `/actuator/env` | 环境变量与配置属性（`Status` 页仅提供跳转链接） |

### 3.2 业务页面调用的（组件包 `@yuku123/z-asset-component/src/services/api.js`）

`z-asset-web` 的 `AssetController`（`@RequestMapping("/api/asset")`）：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/asset/list` | 资产清单，可按 `category` / `status` / `owner` / `staffId` 过滤 |
| GET | `/api/asset/detail/{assetCode}` | 单个资产 |
| GET | `/api/asset/expiring?days=30` | 即将到期（含已过期未处置） |
| GET | `/api/asset/summary` | 按大类统计数量 |
| POST | `/api/asset/transition` | 流转生命周期（非法流转 400，不落库） |

⚠ `z-asset-web` 是**自动装配模块**（`META-INF/spring/...AutoConfiguration.imports`），**没有 main 类**，
只有被宿主应用引入后这些端点才存在；本壳 dev 时靠 `/api` 代理转到宿主（默认 `http://localhost:8888`）。

## 四、页面说明

### 4.1 首页

登录后着陆页。顶部欢迎语读 `localStorage.userInfo`，下方按 `menuItems`（剔除自身）渲染快捷入口卡片，点击即 `navigate(m.key)`。

### 4.2 服务状态

读 `/actuator/health` + `/actuator/info`，展示健康状态、构建版本、构建时间，并列出 actuator 常用端点跳转。
**后端未起时优雅降级**（loading skeleton + warn，不抛红）；每 10 秒轮询一次。

### 4.3 登录

**mock 登录**：账号由构建期注入 `VITE_MOCK_USER / VITE_MOCK_PASSWORD`（未注入时登录页提示未配置），成功后写 `localStorage.token`（值形如 `mock-admin`）与
`localStorage.userInfo`，再整页跳 `/z-asset/home`。 CTC/SSO 接入后应换共享 `LoginPage` 的 `loginApi`。

### 4.4 组件文档

本文件。内容以 `?raw` 在编译期内联，零额外请求；左侧 240px TOC 随滚动联动。

## 五、配置

| 配置项 | 默认值 | 说明 |
|---|---|---|
| dev proxy `/api` | `http://localhost:8888` | 平台侧通用地址；业务页面（组件包）的接口经它转发 |
| dev server port | `3025` | `vite.config.js` 的 `server.port` |
| `LOCAL_SIBLINGS=1` | 关 | 开启后 `z-frontend-common` 与 `z-asset-component` 走兄弟仓源码别名 |
| token 存储键 | `token` | `localStorage` |
| userInfo 存储键 | `userInfo` | `localStorage`，JSON 串；解析失败降级为 `{name: raw}` |
| `appTitle` | `asset 服务台` | `App.jsx` 里 `AppLayout` 的标题 |

`vite.config.js` 的 `resolve.dedupe` 把 `react` / `antd` / `@yuku123/z-frontend-common` 等都列进去了：
组件包经 `file:` 软链引入后自带一份 `node_modules`，不去重会加载两份请求实例与 React context。

服务端的 actuator 暴露面由 `z-boot-web-starter` 统一收口（应用侧用 starter 的开关键
`z.boot.metrics.exposure.include` 窄化暴露面，不要各自写 `management.endpoints.web.exposure.include`）。

## 六、已知限制

- **壳本身不写业务代码**：资产总览 / 清单 / 到期提醒都在组件包；改页面去 `_frontend/z-asset-component`。
- **actuator 暴露面受限**：`z-boot-web-starter` 的默认暴露基线是 `health,info,metrics,prometheus`，
  所以服务状态页上 **`/actuator/mappings` 与 `/actuator/env` 两个跳转链接默认会 404**
  （页面本身不受影响，它只 fetch health 与 info）。要开这两个端点需显式声明暴露面。
- **登录是 mock（账号由环境变量注入）**，没有真实鉴权；`App.jsx` 的 `ProtectedShell` 只判断 `localStorage.token` 是否存在。
- `Status` 页用相对路径 `fetch('/actuator/health')`，**要求前后端同域托管**；分域部署会 404（此时降级为 UNKNOWN）。
- `Status` 页 10 秒轮询一次 actuator，页面常开时会持续打后端。
- dev proxy 的 `/api` 目标 `:8888` 是平台侧通用地址，**与 z-asset 仓本身无关**。

## 七、变更记录

| 版本 | 变更 |
|---|---|
| 0.1.3（未发布） | 业务页面迁入 `@yuku123/z-asset-component`，本壳改为组装：新增 资产总览 / 资产清单 / 到期提醒 三个菜单项 + `/z-asset/*` 通配路由；`build` 先构建组件包 |
| 0.1.0（未发布） | 新增组件文档页 `ComponentDocPage`（lead 008 §7）：`src/DOC.md` + 基座 `ComponentDoc` 薄包装 + 菜单末项 |
| 0.1.0 | 首版：首页 / 服务状态 / mock 登录 + manifest |
