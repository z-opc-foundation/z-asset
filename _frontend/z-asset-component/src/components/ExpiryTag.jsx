import { Tag } from 'antd'
import { daysLeft } from '../utils'

/** 到期剩余天数标签：已过期红、7 天内橙、30 天内金、其余蓝。 */
export default function ExpiryTag({ date }) {
    const n = daysLeft(date)
    if (n === null) return <span>-</span>
    if (n < 0) return <Tag color="red">已过期 {-n} 天</Tag>
    if (n === 0) return <Tag color="red">今天到期</Tag>
    if (n <= 7) return <Tag color="orange">剩 {n} 天</Tag>
    if (n <= 30) return <Tag color="gold">剩 {n} 天</Tag>
    return <Tag color="blue">剩 {n} 天</Tag>
}
