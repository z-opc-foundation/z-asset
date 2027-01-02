# z-asset

> 企业资产台账 —— 管「公司买了什么、归谁、什么时候到期」

实物设备（服务器、网络设备、办公电脑）走采购→入库→领用→在用→归还→报废；权益项（域名、SSL 证书、
软件许可、云订阅）有到期日，到期前必须提醒。账目落到一张 `z_asset` 表。

**技术资源**（数据库 / 缓存 / 队列 / 模型服务 / 存储桶）是运行态、由各模块主动上报的东西，
2026-11-19 起归 **z-meta** 的 `z_resource` 台账（`ResourceProvider` SPI + `ResourceCollector` +
`ResourceController`）。本仓不再提供技术资源上报。

它由三段组成：**枚举与契约（`z-asset-api`）+ 领域层与状态机（`z-asset-core`）+ REST 面与自动装配（`z-asset-web`）**。

**技术栈：** Java 8 · Spring Boot（经 `z-boot-web-starter` / `z-boot-datasource-starter` 引入）· MyBatis-Plus（`BaseMapper` + `LambdaQueryWrapper`）· Druid + MySQL 驱动 · JUnit 5 + Mockito

---

## 📦 模块构成

| 模块 | 坐标 | 职责 |
|------|------|------|
| `z-asset-api` | `io.github.yuku123:z-asset-api` | **契约定义**：`AssetCategory`（2 个枚举值：实物 / 权益）、`AssetLifecycle`（7 个枚举值）、`AssetTransitionRequest`（流转请求）。 |
| `z-asset-core` | `io.github.yuku123:z-asset-core` | **领域层**：`ZAssetDO`（`@TableName("z_asset")`，20 个字段）+ `ZAssetMapper`、`AssetLifecycleService`（状态机与合法流转表）、`AssetService`（流转校验、到期扫描、分类统计）。实体与服务方法带 `@BizModel` / `@BizField` / `@BizMethod` / `@BizCause`（注解来自 `z-meta-api`，纯契约 jar）。 |
| `z-asset-web` | `io.github.yuku123:z-asset-web` | **Web 层**：`AssetController`（`/api/asset/**`）+ `AssetAutoConfiguration`（模块级数据源、`SqlSessionFactory`、`@MapperScan`），通过 `AutoConfiguration.imports` 自动装配。 |

根 POM：`packaging=pom`，`<version>1.0.1</version>`，parent `io.github.yuku123:z-boot-parent:1.2.6`（`<relativePath/>` 留空，parent 在 repo1 不在磁盘），3 个 `<module>` 全是库件。

仓内另有 `_frontend/` 两个前端包（React 19 + antd 6 + Vite 6，与三个 Maven 模块互不耦合）：
`z-asset-component`（`@yuku123/z-asset-component`，业务页面：资产总览 / 资产清单 / 到期提醒）与
`z-asset-suit`（`"private": true` 独立运行壳，只做组装：登录、AppLayout、菜单与路由挂载）。

---

## 🧩 核心能力

### 资产分类

`AssetCategory` 两个值：`PHYSICAL`（实物：采购→领用→归还→报废）、`ENTITLEMENT`（权益：域名 / 证书 /
许可 / 订阅，必有到期日）。分类决定一件东西**该不该有到期日**，也决定盘点时怎么问。

### 生命周期状态机

`AssetLifecycle` 七个状态：`PURCHASED` `IN_STOCK` `ALLOCATED` `IN_USE` `RETURNED` `EXPIRED` `RETIRED`。

合法流转由 `AssetLifecycleService` 单独守一张流转表，非法跳转直接拒绝、不落库 ——
「已报废的机器又被人领走了」这种事一旦进了账，盘点时才发现就晚了。`RETIRED` 是终态。

流转到 `ALLOCATED` / `IN_USE` 必须带责任人，否则拒绝；同时可带 `staffId`（z-team `z_team_staff.staff_id`）与 `orgCode` 挂人员/组织引用（011 ⑫ 资产到人，非空才覆盖）。

### 模型口径写在代码里

资产表的业务口径不是写在文档里，而是用 z-meta 的注解写在实体上：

```java
@TableName("z_asset")
@BizModel(name = "企业资产", module = "asset", description = "公司持有的实物设备与权益项")
public class ZAssetDO {
    @BizField(name = "资产大类", type = BizField.FieldType.ENUM, dictCode = "asset_category")
    private String assetCategory;
    ...
}
```

宿主里只要同时有 z-meta 与本仓，z-meta 的采集器就会把这份口径扫走，
汇进 `GET /api/meta/openapi.json` 的 `components.schemas` 与 `x-methods`，
再被认知板块（`z-ontology-meta`）吃成本体 —— 资产台账的模型、字段、流转语义、因果边
因此不在任何一份需要人工同步的文档里。

`@BizCause` 还能把因果边一并声明出来：本仓声明了「执行流转 → 资产责任发生转移」
（前提：流转合法且已指定责任人）与「资产台账发生变更」（前提：有人操作了资产流转）。

### REST 端点

`AssetController` 的类级前缀是 `/api/asset`：

| 方法 | 路径 | 作用 |
|---|---|---|
| POST | `/api/asset/transition` | 流转资产生命周期状态（非法流转直接拒绝，不落库） |
| GET | `/api/asset/list` | 查资产清单，可按 `category` / `status` / `owner` / `staffId` 过滤，按 `gmtModified` 倒序 |
| GET | `/api/asset/detail/{assetCode}` | 查单个资产 |
| GET | `/api/asset/expiring?days=30` | 即将到期：权益资产看到期日，实物资产看保修到期 |
| GET | `/api/asset/summary` | 按大类统计资产数量 |

返回体统一是 `com.zifang.util.core.meta.Result` 包装。**这些端点自身没有鉴权**，认证与租户隔离由宿主应用或网关负责。

---

## 🚀 怎么跑起来

### 编译与测试

```bash
mvn clean install -DskipTests   # 全 reactor：聚合根 + 3 个模块
mvn test                        # core 模块：状态机 / 流转校验 / README 主张自守卫
```

构建需要能从 repo1 解析到 `io.github.yuku123:z-boot-parent:1.2.6`（parent 不在磁盘上）。

### 作为库被引用

本仓**不产出可执行应用**：没有 `@SpringBootApplication`、没有 `main()`、也没有任何 `application*.yml`，因此 `server.port` 与 context-path 一律由宿主应用决定。宿主只需引 `z-asset-web`：

```xml
<dependency>
    <groupId>io.github.yuku123</groupId>
    <artifactId>z-asset-web</artifactId>
    <version>1.0.1</version>
</dependency>
```

`AssetAutoConfiguration` 会通过 `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` 被 Spring Boot 自动装配：扫 `com.zifang.z.asset` 包、注册 `dataSourceAsset` 与 `sqlSessionFactoryAsset` 两个 bean、把 `com.zifang.z.asset.core.domain.mapper` 下的 mapper 绑到本模块自己的 `SqlSessionFactory`。

### 数据源配置

`dataSourceAsset` 走 `z-boot-datasource-starter` 的 `ModuleDataSourceTemplate.buildDataSource(env, "asset")`，配置键为 `z.base.db.asset.*`，缺省回退到 `z.base.db.default.*`，再回退到内置缺省：

| 键 | 内置缺省 | 说明 |
|---|---|---|
| `z.base.db.asset.host` | `localhost` | 数据库主机 |
| `z.base.db.asset.port` | `3306` | 数据库端口 |
| `z.base.db.asset.username` | `root` | 账号 |
| `z.base.db.asset.password` | 空 | 口令 |
| `z.base.db.asset.database` | 空 | 库名 |
| `z.base.db.asset.initial-size` / `min-idle` | `5` | 连接池初始/最小空闲连接数 |
| `z.base.db.asset.max-active` | `20` | 连接池最大活跃连接数 |
| `z.base.db.asset.max-wait` | `60000`（毫秒） | 取连接最长等待 |

连接串固定为 `jdbc:mysql://<host>:<port>/<database>?serverTimezone=UTC&useUnicode=true&characterEncoding=utf-8`，驱动 `com.mysql.cj.jdbc.Driver`。

### 建表

**仓内没有 `z_asset` 的建表 SQL** —— 表结构由 `@TableName("z_asset")` 与 `ZAssetDO` 的 20 个字段声明（`id` 自增 + `asset_code` / `asset_name` / `asset_category` / `asset_type` / `serial_no` / `vendor` / `owner` / `staff_id` / `org_code` / `status` / `location` / `cost` / `purchase_date` / `expire_at` / `warranty_expire_at` / `description` / `tenant_code` / `gmt_create` / `gmt_modified`），DDL 由部署侧提供。

### 前端（本地开发）

```bash
# 业务页面组件包：资产总览 / 资产清单 / 到期提醒（产物 dist/index.js、dist/pages.js、dist/menu.js）
cd _frontend/z-asset-component
npm install && npm run build

# 独立运行壳：只负责组装（登录、AppLayout、菜单、路由挂载），依赖上面的组件包
cd ../z-asset-suit
npm install
npm run build   # 先构建组件包再 vite build
npm run dev     # vite，端口由 vite.config.js 固定为 3025
```

`vite.config.js` 把 `/api` 代理到 `http://localhost:8888`（本地后端地址）。登录页当前是 mock 模式：账号密码由构建期环境变量 `VITE_MOCK_USER` / `VITE_MOCK_PASSWORD` 注入（未注入时登录页提示未配置），登录成功后把 token 写进 `localStorage.token`；CTC/SSO 接入后换共享 `LoginPage`。业务页面调用的 `/api/asset/**` 接口与状态机口径见 `_frontend/z-asset-component/src/DOC.md`。

---

## 🧪 测试

```bash
mvn test
```

`z-asset-core` 的测试有四组：

- `AssetLifecycleServiceTest` —— 状态机：合法流转放行、非法流转拒绝、终态不可再流转；
- `AssetServiceTest` —— 流转校验（Mockito 打桩 mapper）：资产不存在、缺责任人、非法状态都拒；
- `AssetMetadataAnnotationTest` —— 注解口径没被摘掉：实体必须带 `@BizModel`、每个字段必须带 `@BizField`、流转方法必须带 `@BizMethod` 与 `@BizCause`；
- `ReadmeClaimsTest` —— README 里的定量主张（枚举值个数、实体字段数、`<module>` 条数、版本号）跟源码重算值逐条对账，README 改数字即红。

`z-asset-web` 有 `AssetControllerContractTest`：每个端点都必须带 `@BizApi`、有摘要、有业务标签。

`z-asset-api` 无测试代码。

---

## 📤 发布

三个坐标（api / core / web）全是库件，无可执行 starter，因此中央发布的 `excludeArtifacts` 为空。发布走根 POM 的 `central` profile：`maven-source-plugin` 3.3.0 + `maven-javadoc-plugin` 3.11.2 + `maven-gpg-plugin` 3.2.7 + `central-publishing-maven-plugin` 0.7.0（`tokenAuth` + `autoPublish` + `waitUntil=uploaded`）。

```bash
mvn deploy -P central
```

签名口令与 `CENTRAL_TOKEN` 等凭据一律由发布机的环境变量 / 密钥环提供，**不得写进仓内任何文件**。

---

## 文档目录

本项目文档统一收口在 `_doc/` 下（八类固定编号表，桶按需存在）:

- [`_doc/001_arch/`](_doc/001_arch/) — 架构、接口、DB schema、协议、路线图
- [`_doc/003_script/`](_doc/003_script/) — 构建与发布脚本（GPG passphrase 注入器）

---

## 📄 License

MIT，见仓库根 [`LICENSE`](LICENSE)（`Copyright (c) 2026 z-opc-foundation`）。

_Maintained by the z-opc-foundation organization._

---

<!-- z-opc-foundation-sibling-registry:v1 -->
## 🔗 兄弟仓全景（z-opc-foundation 组织）

本仓隶属于 [z-opc-foundation](https://github.com/orgs/z-opc-foundation/repositories) 组织——一人公司基座的全部自研件（现存 93 仓，含私有仓；口径 2026-12-30 实读 lead 兄弟仓清单）。
> 产品成线后迁出本组织的仓（z-biz-erp / z-biz-rpa 迁入 [z-biz](https://github.com/orgs/z-biz) 组织）不在本清单内；已退役仓（z-agent-proxy / z-kb / z-ontology）迁至 [z-trash](https://github.com/z-trash) 组织 archived 只读。总清单权威持有处在 [z-opc-foundation-lead](https://github.com/z-opc-foundation/z-opc-foundation-lead) `008_组织规范/005_兄弟仓清单.md`。

| 仓 | 一句话说明 |
|---|---|
| [z-agent](https://github.com/z-opc-foundation/z-agent) | 云端 Agent 平台的库与 starter——ReAct/Plan 实现 + 注册中心 + REST 网关 + 只读控制面 |
| [z-agent-kernel](https://github.com/z-opc-foundation/z-agent-kernel) | Agent 框架基座——消息/工具/记忆/provider/会话 SPI + 轻量默认实现（纯 POJO 无 Spring） |
| [z-arthas](https://github.com/z-opc-foundation/z-arthas) | 纯 z-util 生态的 Java 在线诊断工具（对标 Arthas；原名 arthas，2026-12-24 正名）——attach 运行中 JVM，watch/trace/stack/monitor/tt/jad/dump/redefine/mc/ext；1.5.0 纯反射接入 z-jvm guest VM |
| [z-asset](https://github.com/z-opc-foundation/z-asset) | 企业资产台账——实物设备全生命周期 + 域名/证书/许可到期提醒 **（本仓）** |
| [z-beat](https://github.com/z-opc-foundation/z-beat) | 轻量服务端日志采集代理（Z-BEAT）——按 z-observer 帧协议采集上报，配 z-observer / z-olap 消费 |
| [z-biz](https://github.com/z-opc-foundation/z-biz) | 商务外壳域——客户/合同/票据/对账四聚合 |
| [z-boot](https://github.com/z-opc-foundation/z-boot) | Spring Boot Starter 聚合仓 + 版本权威（火车制）——唯一消费入口 z-boot-parent |
| [z-bot](https://github.com/z-opc-foundation/z-bot) | 本地 agent 应用——终端 CLI + HTTP/SSE web 控制台 + 多通道 gateway（飞书/钉钉/webhook） |
| [z-cache](https://github.com/z-opc-foundation/z-cache) | RESP2 协议兼容的分布式内存缓存——Java 8 + Netty，Redis 客户端零修改直连 |
| [z-camuda](https://github.com/z-opc-foundation/z-camuda) | 【已退役·归档】基于 Camunda 的工作流封装层（原 z-wf 改名，与现行 z-wf 无共同历史） |
| [z-chaos](https://github.com/z-opc-foundation/z-chaos) | 纯 z-util 生态的 Java 混沌工程/故障注入工具（对标 ChaosBlade 的 JVM 方法级注入面）——attach 运行中 JVM，不改代码不重启，对指定类/方法注入延迟/异常/返回空值/比例抽样故障，destroy/reset 秒级回滚字节码 |
| [z-cognition](https://github.com/z-opc-foundation/z-cognition) | 业务认知域/认知舱——术语/概念/证据链 + memory/kb/ontology 渐进式模块 |
| [z-community](https://github.com/z-opc-foundation/z-community) | 社区线——技术社区/学习专栏/市场资源（自 z-team-org-community 独立成仓） |
| [z-config](https://github.com/z-opc-foundation/z-config) | 分布式配置中心 + 服务注册中心（类 Nacos）——Netty 长连接推送 + React 控制台 |
| [z-coord](https://github.com/z-opc-foundation/z-coord) | 分布式协调基础层（Raft 共识 + MVCC KV + Lease + Watch + Txn + 选主/锁/服务注册 recipe）——对标 etcd/ZooKeeper 内核，z-opcs/z-rpc 已依赖 |
| [z-crm](https://github.com/z-opc-foundation/z-crm) | 客户关系管理（CRM）——客户/联系人/商机/跟进/线索/合同/回款/任务/工单 9 表 + 总览统计，一个依赖拿到全套 `/api/crm/**` 与 `/z-crm/*` 前端面 |
| [z-ctc](https://github.com/z-opc-foundation/z-ctc) | 4A 中心——认证/授权/账户/审计，多租户 JWT + SSO 跨子域 |
| [z-db](https://github.com/z-opc-foundation/z-db) | 自研 Java 17 嵌入式关系型数据库——SQL/索引/事务/WAL+快照持久化 + JDBC 驱动 |
| [z-depot](https://github.com/z-opc-foundation/z-depot) | 自研制品仓库——Maven/npm/OCI 镜像与通用制品托管，替代外部 Nexus（2026-12-30 建仓并推送骨架） |
| [z-dms](https://github.com/z-opc-foundation/z-dms) | 数据源管控底座——统一登记、统一建池、统一探活、变更统一推送 |
| [z-docdb](https://github.com/z-opc-foundation/z-docdb) | 轻量嵌入式文档数据库（JSON 文档 + 过滤器 + 更新算子 + 二级索引 + 聚合）——存储引擎复用 z-util-kv，零第三方运行时依赖 |
| [z-env](https://github.com/z-opc-foundation/z-env) | 本地中间件与基础设施环境——31 个 docker-compose 场景 + make 一键运维 |
| [z-erp](https://github.com/z-opc-foundation/z-erp) | 进销存（ERP）全栈独立仓——物料/供应商/仓库/库存/采购/销售/退货/调拨/盘点 17 表 + 总览，出入库校验库存走事务回滚（⚠ 2026-11-18 旧 z-erp 迁入 z-biz 更名 z-biz-erp；本仓为 2026-12-19 同名重建新仓，与旧仓无共同历史） |
| [z-etl](https://github.com/z-opc-foundation/z-etl) | ETL 引擎——DataX 式线性作业 + Flink 式 DAG 流管道（键控状态/水位/窗口） |
| [z-ext](https://github.com/z-opc-foundation/z-ext) | Java 扩展点框架——@ExtPoint/@ExtImpl 运行期选实现，五档侵入方式 |
| [z-fms](https://github.com/z-opc-foundation/z-fms) | 新制造财务管理系统（FMS）——总账/凭证/科目/账簿/结账/应收应付/往来/资金/费用/成本/固定资产/工资/预算/发票税务/报表/分析/驾驶舱 16 域 + z-meta 元数据仓，`/api/fms/**` 与 `/z-fms/*` |
| [z-frontend-chart](https://github.com/z-opc-foundation/z-frontend-chart) | 平台共享图表包 @yuku123/z-frontend-chart——自研零依赖 Canvas 2D 引擎（16 类图型）+ ECharts 适配层 + ChartOption 契约（2026-12-19 自 z-frontend-render 隔离；0.3.0 图型大扩展） |
| [z-frontend-common](https://github.com/z-opc-foundation/z-frontend-common) | 全仓共享前端基座——AppLayout/LoginPage 等前端规范的唯一承载 |
| [z-frontend-markdown](https://github.com/z-opc-foundation/z-frontend-markdown) | Markdown 通用共享组件包（npm）——MarkdownLiveEditor/NoteMarkdown/MermaidBlock 单一真源 |
| [z-frontend-render](https://github.com/z-opc-foundation/z-frontend-render) | 平台共享前端渲染引擎——后端 schema 是唯一事实源，报表与低代码共用 |
| [z-graph](https://github.com/z-opc-foundation/z-graph) | 独立图数据库——MVCC 版本链存储 + OpenCypher 子集 + Bolt 风格协议 + React 控制台 |
| [z-gw](https://github.com/z-opc-foundation/z-gw) | 自研高性能 API 网关——Netty 手写运行时，Route/Predicate/Filter 模型可嵌 Spring Boot |
| [z-indexer](https://github.com/z-opc-foundation/z-indexer) | 【已抛弃·不克隆】代码索引服务——仓库注册表 + 定时重建索引 + 符号/调用链查询（CEO 2026-12-16 口径已抛弃，能力归 z-cognition 承接） |
| [z-introduce](https://github.com/z-opc-foundation/z-introduce) | 组织仓库展示站——全仓实测元数据汇总成可搜索静态站点 |
| [z-jvm](https://github.com/z-opc-foundation/z-jvm) | 用 Java 写的迷你 JVM——自研类加载 + 字节码解释器 + 宿主互操作；1.1.0 带 guest 诊断桥（可被 z-arthas attach 观测与热替换） |
| [z-kv](https://github.com/z-opc-foundation/z-kv) | 自研 Java 17 嵌入式有序 KV 引擎——LSM-Tree/WAL/SSTable/Bloom 过滤/快照/写批/分级压缩，零第三方运行时依赖（2026-12-30 建仓并推送；此前本地无 .git） |
| [z-laya](https://github.com/z-opc-foundation/z-laya) | 本地决策模型服务与语料/训练管理台——Jev 兼容的结构化判定（choice/score/noul 带概率），自养语料与模型（2026-12-30 建仓并推送；此前本地无 .git） |
| [z-lc](https://github.com/z-opc-foundation/z-lc) | 低代码平台——DB 驱动通用 CRUD 引擎 + 报表/模型设计框架 |
| [z-llm-agent](https://github.com/z-opc-foundation/z-llm-agent) | CLI Agent 服务化——把本机 CLI agent（CC/Hermes/Qoder 等）暴露成 OpenAI 兼容对话 API |
| [z-llm-gateway](https://github.com/z-opc-foundation/z-llm-gateway) | LLM 网关——OpenAI/Anthropic 双协议面 + 多 vendor 凭据池、限流与 token 记账 |
| [z-llm-msghub](https://github.com/z-opc-foundation/z-llm-msghub) | msgHub 中心消息路由——WebSocket 中心枢纽 + Agent 侧客户端 SDK |
| [z-mcp](https://github.com/z-opc-foundation/z-mcp) | MCP 服务端 + 上游聚合网关——Java 8 手写协议层，Spring Boot 自动装配 |
| [z-meta](https://github.com/z-opc-foundation/z-meta) | 元数据管理平台——租户/应用/接口清单登记 + @BizModel 业务模型采集 |
| [z-mill](https://github.com/z-opc-foundation/z-mill) | 资料磨坊——全格式文档转 Markdown/JSON/纯文本/HTML（对标 MinerU） |
| [z-mist](https://github.com/z-opc-foundation/z-mist) | KMS 分布式密钥/秘密管理平台——集中加密存储 + Netty 协议 + starter 嵌入 |
| [z-mq](https://github.com/z-opc-foundation/z-mq) | 自研分布式消息队列——NameServer+Broker+Store，形状对标 RocketMQ、自有 Netty 协议 |
| [z-msg](https://github.com/z-opc-foundation/z-msg) | 多通道消息 + WebSocket 实时下发基础设施——短信/邮件/站内信/Webhook/IM 平台 |
| [z-observer](https://github.com/z-opc-foundation/z-observer) | 可观测性域——指标/日志/链路 + 告警引擎 |
| [z-olap](https://github.com/z-opc-foundation/z-olap) | 自研 Java 17 嵌入式列式分析与日志数仓——时间分区/WAL/列式压缩段 + SQL 分析查询 + 保留与压缩 |
| [z-opc](https://github.com/z-opc-foundation/z-opc) | 一人公司统一后端+统一前端——单 JVM all-in-one 承载协作/Agent/RPA/交易/资产等业务域与自研中间件 |
| [z-opc-foundation-lead](https://github.com/z-opc-foundation/z-opc-foundation-lead) | 组织治理大脑——事实表、强制规范、跨仓工具集、新机器恢复钥匙（本清单权威持有处） |
| [z-opcs](https://github.com/z-opc-foundation/z-opcs) | 任务撮合/服务市场——用户付费发布诉求，持有者接单完成，金额自动瓜分 |
| [z-ops](https://github.com/z-opc-foundation/z-ops) | 个人公司运维平台——部署单元/镜像构建/WebShell/K8s 巡检 + Ops Agent 执行器 |
| [z-oss](https://github.com/z-opc-foundation/z-oss) | 对象存储服务——自持 local 后端 + aliyun/s3 对接层，starter 注入 OssTemplate |
| [z-product](https://github.com/z-opc-foundation/z-product) | 产品设计信息汇总仓（开发域 PM 工件） |
| [z-qa](https://github.com/z-opc-foundation/z-qa) | 步骤式 API 链路测试平台——用例/计划/执行/报告/质量看板（对标 TestRail·MeterSphere） |
| [z-rpc](https://github.com/z-opc-foundation/z-rpc) | Java 8 + Netty RPC 框架——微内核 + SPI 插件化，形状参照 Dubbo/gRPC |
| [z-rtc](https://github.com/z-opc-foundation/z-rtc) | 生产级实时音视频基础层（WebRTC 信令 + SDP/ICE 协商 + SFU 房间转发 + 媒体轨道模型）——对标 LiveKit/Janus 传输面，JDK 17 + Netty，与 z-voice-demo（ASR/TTS 对话）分工不重叠 |
| [z-schedule](https://github.com/z-opc-foundation/z-schedule) | 分布式任务调度中枢（对标 XXL-Job）——选主 + 时间环排期，starter 嵌入宿主 |
| [z-script](https://github.com/z-opc-foundation/z-script) | 多 DSL 脚本平台 + Mock 平台——沙箱执行/版本灰度/可注册 MCP Tool，starter 内嵌 |
| [z-search](https://github.com/z-opc-foundation/z-search) | 自研 Java 17 全文检索与分析引擎——ES 风格 REST API + 控制台 |
| [z-security](https://github.com/z-opc-foundation/z-security) | 安全线缝合层（原名 z-biz-security，2026-12-15 正名）——场景化策略注册 + 四段流水线缝合与拦截判定 |
| [z-security-audit](https://github.com/z-opc-foundation/z-security-audit) | 审计与合规留痕（数据安全线留痕段）——事件模型 + 哈希链 + 事件出口 SPI + 留存期策略（原 z-audit，2026-12-21 核实 org 内已更名） |
| [z-security-baseline](https://github.com/z-opc-foundation/z-security-baseline) | 终端基线合规引擎（终端安全线预防面）——规则库 + 只读探针 + 判定 + 评分 + 报告 + CLI |
| [z-security-cloud](https://github.com/z-opc-foundation/z-security-cloud) | 云安全态势与权限治理工作台（安全线云原生面）——CSPM 配置检查 + CIEM 权限治理 + 暴露路径 |
| [z-security-compliance](https://github.com/z-opc-foundation/z-security-compliance) | 安全合规与治理工作台（安全线编排系统）——等保2.0/ISO27001 控制项 → 跨仓证据 → 四态评估 + 差距分析 |
| [z-security-detect](https://github.com/z-opc-foundation/z-security-detect) | 端点检测引擎（终端安全线判别面）——规则库 + 条件求值 + 窗口阈值 + 告警抑制 |
| [z-security-forensics](https://github.com/z-opc-foundation/z-security-forensics) | 终端取证引擎（终端安全线复盘面）——证据链 + 时间线 + 可核验取证包 |
| [z-security-llm](https://github.com/z-opc-foundation/z-security-llm) | LLM 应用安全守卫与评测工作台（安全线 AI 攻击面）——四点位护栏 + 工具分级策略 + 红队评测 |
| [z-security-mask](https://github.com/z-opc-foundation/z-security-mask) | 脱敏与遮蔽引擎（数据安全线脱敏段）——按敏感命中位置遮蔽，策略即数据（原 z-mask，2026-12-21 核实已更名） |
| [z-security-network](https://github.com/z-opc-foundation/z-security-network) | 网络安全策略审计台（安全线网络面）——规则表审计 + 遮蔽/冗余 + 推断暴露面 + 分段合规 |
| [z-security-redteam](https://github.com/z-opc-foundation/z-security-redteam) | 紫队与检测覆盖度工作台（安全线红队侧）——威胁画像 + 假设 + 覆盖度 + 检测工程待办 |
| [z-security-response](https://github.com/z-opc-foundation/z-security-response) | 响应处置引擎（终端安全线动手面）——剧本 + 审批闸 + 执行器 + 回滚 |
| [z-security-secret](https://github.com/z-opc-foundation/z-security-secret) | 凭据泄露检测台（安全线 secret 扫描面）——规则 + 掩码指纹 + 白名单 + 准入闸（不存原文不验活） |
| [z-security-sense](https://github.com/z-opc-foundation/z-security-sense) | 敏感识别与分类分级引擎（数据安全线底座）——规则目录 + 可插拔识别器 + 分类分级（原 z-sense，2026-12-21 核实已更名） |
| [z-security-supplychain](https://github.com/z-opc-foundation/z-security-supplychain) | 软件供应链安全与准入工作台（安全线供应链面）——SBOM + 依赖漏洞 + 许可证 + 制品验签 + 准入闸 |
| [z-security-telemetry](https://github.com/z-opc-foundation/z-security-telemetry) | 终端采集与遥测引擎（终端安全线事实来源）——事件模型 + 5 类探测器 + 编排 + 去重 + NDJSON 导出 |
| [z-security-threatintel](https://github.com/z-opc-foundation/z-security-threatintel) | 威胁情报与狩猎工作台（终端安全线情报面）——IOC 库 + 导入校验 + 指标比对 + 狩猎 |
| [z-security-threatmodel](https://github.com/z-opc-foundation/z-security-threatmodel) | 威胁建模与风险评估工作台（安全线设计期）——DFD + STRIDE + 攻击树 + DREAD + 覆盖矩阵 |
| [z-security-vuln](https://github.com/z-opc-foundation/z-security-vuln) | 脆弱性管理工作台（安全线处置闭环）——漏洞/资产目录 + 状态机 + SLA + 例外到期 + 逾期复测 |
| [z-security-watermark](https://github.com/z-opc-foundation/z-security-watermark) | 水印引擎（数据安全线水印段）——显式文字/图片隐写/盲水印，三种技术成对「打+验」（原 z-watermark，2026-12-21 核实已更名） |
| [z-skill](https://github.com/z-opc-foundation/z-skill) | Skill 平台聚合器——归一化各家 Skill 形状，再按各家 API 形状发回 |
| [z-surl](https://github.com/z-opc-foundation/z-surl) | 短网址服务——短码生成/解析/命中统计，starter 一行集成 |
| [z-task](https://github.com/z-opc-foundation/z-task) | 任务协作平台——项目空间/看板/任务卡片（看板范式，对标 Trello·Teambition） |
| [z-team](https://github.com/z-opc-foundation/z-team) | 数字员工协同域——全栈独立仓，自 z-opc 毕业 |
| [z-trade](https://github.com/z-opc-foundation/z-trade) | 交易域独立仓——自 z-opc reactor 迁出 |
| [z-training](https://github.com/z-opc-foundation/z-training) | 培训线——课程/路径/考试/素材/视频/积分（自 z-team-org-learning 独立成仓并更名 training） |
| [z-tsdb](https://github.com/z-opc-foundation/z-tsdb) | 自研 Java 17 嵌入式时序数据库——标签索引/时间分区/WAL/列式压缩段 + 降采样聚合 |
| [z-util](https://github.com/z-opc-foundation/z-util) | 底层 Java 工具库——89 个模块 POM，Java 8/17 口径，按需引用按需升级 |
| [z-vector](https://github.com/z-opc-foundation/z-vector) | 自研 Java 向量数据库——嵌入式+可独立部署，ANN+Payload 过滤，兼容 Qdrant REST |
| [z-voice-demo](https://github.com/z-opc-foundation/z-voice-demo) | 语音链路 demo——流式识别→kernel LLM→流式 TTS→可打断 的契约验证实现 |
| [z-webide](https://github.com/z-opc-foundation/z-webide) | 企业级 WebIDE 后端——Git 仓/共享目录秒变 code-server 实例，全生命周期管理 |
| [z-wf](https://github.com/z-opc-foundation/z-wf) | 自研流程引擎——不依赖 Camunda/Flowable，定义层与运行时全自研 |
