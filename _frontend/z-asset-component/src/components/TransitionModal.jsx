import { useEffect, useState } from 'react'
import { Alert, Descriptions, Form, Input, Modal, Select, Tag, Typography, message } from 'antd'
import {
    OWNER_REQUIRED_TARGETS,
    STATUS_COLORS,
    STATUS_LABELS,
    allowedTargets,
    transitionAsset,
} from '../services/api'

const { Text } = Typography

/**
 * 资产生命周期流转弹窗。
 *
 * 目标状态下拉只列状态机允许的目标（终态 / 已过期没有目标）；流转到已分配 / 在用必须填责任人，
 * 员工 ID 与组织编码选填（z-team 人员 / 组织引用，非空才覆盖）。后端拒绝时把业务原因原样显示在弹窗里，
 * 不关弹窗、不清表单，方便改完重提。
 */
export default function TransitionModal({ open, asset, onCancel, onSuccess }) {
    const [form] = Form.useForm()
    const [submitting, setSubmitting] = useState(false)
    const [submitError, setSubmitError] = useState('')
    const target = Form.useWatch('targetStatus', form)
    const targets = allowedTargets(asset?.status)
    const needOwner = OWNER_REQUIRED_TARGETS.includes(target)

    useEffect(() => {
        if (open) {
            form.resetFields()
            setSubmitError('')
            setSubmitting(false)
        }
    }, [open, asset, form])

    const handleOk = async () => {
        if (!asset) return
        let values
        try {
            values = await form.validateFields()
        } catch {
            return
        }
        setSubmitting(true)
        setSubmitError('')
        try {
            const updated = await transitionAsset({
                assetCode: asset.assetCode,
                targetStatus: values.targetStatus,
                owner: values.owner?.trim() || undefined,
                staffId: values.staffId?.trim() || undefined,
                orgCode: values.orgCode?.trim() || undefined,
                remark: values.remark?.trim() || undefined,
            })
            message.success(`${asset.assetCode} 已流转为「${STATUS_LABELS[values.targetStatus] || values.targetStatus}」`)
            onSuccess?.(updated)
        } catch (e) {
            setSubmitError(e?.response?.data?.message || e?.message || '流转失败')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Modal
            open={open}
            title="流转资产生命周期"
            okText="确认流转"
            cancelText="取消"
            confirmLoading={submitting}
            okButtonProps={{ disabled: targets.length === 0 }}
            onOk={handleOk}
            onCancel={onCancel}
            width={560}
        >
            {asset && (
                <Descriptions size="small" column={1} style={{ marginBottom: 12 }}>
                    <Descriptions.Item label="资产">
                        <Text strong>{asset.assetCode}</Text> {asset.assetName || ''}
                    </Descriptions.Item>
                    <Descriptions.Item label="当前状态">
                        <Tag color={STATUS_COLORS[asset.status] || 'default'}>{STATUS_LABELS[asset.status] || asset.status || '-'}</Tag>
                        {targets.length === 0 && <Text type="secondary">该状态没有可流转的目标，不能继续流转</Text>}
                    </Descriptions.Item>
                    <Descriptions.Item label="当前责任人">{asset.owner || '-'}</Descriptions.Item>
                </Descriptions>
            )}

            <Form form={form} layout="vertical" requiredMark="optional">
                <Form.Item
                    name="targetStatus"
                    label="目标状态"
                    rules={[{ required: true, message: '请选择目标状态' }]}
                >
                    <Select
                        placeholder="选择目标状态"
                        options={targets.map((s) => ({ value: s, label: `${STATUS_LABELS[s] || s}（${s}）` }))}
                    />
                </Form.Item>
                <Form.Item
                    name="owner"
                    label="责任人"
                    rules={needOwner ? [{ required: true, whitespace: true, message: '流转到已分配 / 在用必须指定责任人' }] : []}
                    extra={needOwner ? '流转到已分配 / 在用必须指定责任人' : '不填则保持原责任人'}
                >
                    <Input placeholder="责任人姓名" allowClear />
                </Form.Item>
                {needOwner && (
                    <>
                        <Form.Item name="staffId" label="责任人员工 ID" extra="选填，对应 z-team 人员主数据 staff_id">
                            <Input placeholder="如 S00123" allowClear />
                        </Form.Item>
                        <Form.Item name="orgCode" label="责任人组织编码" extra="选填，非空才覆盖">
                            <Input placeholder="如 ORG-001" allowClear />
                        </Form.Item>
                    </>
                )}
                <Form.Item name="remark" label="备注" extra="会追加到资产描述后面">
                    <Input.TextArea rows={2} maxLength={200} showCount placeholder="流转原因 / 交接说明" />
                </Form.Item>
            </Form>

            {submitError && <Alert type="error" showIcon message={submitError} />}
        </Modal>
    )
}
