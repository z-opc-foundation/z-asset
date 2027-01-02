import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {safeEmptyOutDir} from '../../build-tools/safe-vite-plugin.mjs'

const localSiblings = process.env.LOCAL_SIBLINGS === '1'
const frontendRoot = fileURLToPath(new URL('../', import.meta.url))
const workspaceRoot = fileURLToPath(new URL('../../../', import.meta.url))

export default defineConfig({
  plugins: [safeEmptyOutDir(), react()],
  resolve: {
    // @yuku123/z-frontend-common 列入 dedupe：组件包经 file: 软链引入后自带一份 node_modules，
    // 不去重会加载两份 antd/axios/请求实例（tokenKey、message 弹层、React context 都可能各走各的）。
    dedupe: ['react', 'react-dom', 'react-router-dom', 'antd', '@ant-design/icons', 'axios', '@yuku123/z-frontend-common'],
    alias: localSiblings ? {
      '@yuku123/z-frontend-common/ui': resolve(workspaceRoot, 'z-frontend-common/src/components/ui/index.js'),
      '@yuku123/z-frontend-common': resolve(workspaceRoot, 'z-frontend-common/src/index.js'),
      '@yuku123/z-asset-component/pages': resolve(workspaceRoot, 'z-asset/_frontend/z-asset-component/src/pages.jsx'),
      '@yuku123/z-asset-component/menu': resolve(workspaceRoot, 'z-asset/_frontend/z-asset-component/src/menu.js'),
      '@yuku123/z-asset-component': resolve(workspaceRoot, 'z-asset/_frontend/z-asset-component/src/index.js'),
    } : {},
  },
  server: {port: 3025, fs: {allow: [localSiblings ? workspaceRoot : frontendRoot]}, proxy: {'/api': {target: 'http://localhost:8888', changeOrigin: true}}},
})
