import { ComponentDoc } from '@yuku123/z-frontend-common/ui'
// @ts-ignore vite ?raw：编译期把 DOC.md 内联成字符串，零额外请求
import docMarkdown from '../DOC.md?raw'

/** 组件文档页：渲染本组件包的 src/DOC.md（文档随包发布，宿主不用管文件怎么放）。 */
export default function AssetComponentDoc() {
    return <ComponentDoc markdown={docMarkdown} title="组件文档 — z-asset" />
}
