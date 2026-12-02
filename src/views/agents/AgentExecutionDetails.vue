<script setup lang="ts">
import type { AgentExecution } from "@/api/agent-sessions";

defineProps<{ execution: AgentExecution }>();

function statusLabel(status: string) {
  return ({ SUCCEEDED: "成功", FAILED: "失败", RUNNING: "执行中" } as Record<string, string>)[status] ?? status;
}
</script>

<template>
  <a-descriptions size="small" :column="{ xs: 1, sm: 2 }" bordered>
    <a-descriptions-item label="请求 ID" :span="2">{{ execution.requestId }}</a-descriptions-item>
    <a-descriptions-item label="调用方">{{ execution.caller }}</a-descriptions-item>
    <a-descriptions-item label="来源">{{ execution.source === "INTERNAL" ? "内部服务" : execution.source === "API" ? "外部应用" : "测试聊天" }}</a-descriptions-item>
    <a-descriptions-item v-if="execution.businessReference" label="任务标识" :span="2">{{ execution.businessReference }}</a-descriptions-item>
    <a-descriptions-item label="开始时间">{{ execution.startedTime.replace("T", " ") }}</a-descriptions-item>
    <a-descriptions-item label="结果">{{ statusLabel(execution.status) }}</a-descriptions-item>
    <a-descriptions-item label="版本">{{ execution.versionNo ?? "—" }}</a-descriptions-item>
    <a-descriptions-item label="模型">{{ execution.modelName || "—" }}</a-descriptions-item>
    <a-descriptions-item label="耗时">{{ execution.durationMs == null ? "—" : `${execution.durationMs} ms` }}</a-descriptions-item>
    <a-descriptions-item label="Token（输入 / 输出）">{{ execution.inputTokens ?? "—" }} / {{ execution.outputTokens ?? "—" }}</a-descriptions-item>
    <a-descriptions-item v-if="execution.errorCode" label="错误码" :span="2">{{ execution.errorCode }}</a-descriptions-item>
  </a-descriptions>
  <ol v-if="execution.steps.length" class="execution-steps" aria-label="执行步骤">
    <li v-for="(step, index) in execution.steps" :key="index">
      <div class="step-title">
        <strong>{{ step.type === "TOOL" ? "工具" : step.type === "MCP" ? "MCP" : step.type === "MODEL" ? "模型" : step.type }} · {{ step.name }}</strong>
        <a-tag :color="step.status === 'FAILED' ? 'error' : step.status === 'SUCCEEDED' ? 'success' : 'processing'">{{ statusLabel(step.status) }}</a-tag>
      </div>
      <div class="step-meta">开始于 +{{ step.startedAfterMs }} ms · 耗时 {{ step.durationMs }} ms<span v-if="step.errorCode"> · {{ step.errorCode }}</span></div>
    </li>
  </ol>
  <p v-else class="step-meta">此调用没有记录执行步骤</p>
</template>

<style scoped>
.execution-steps { margin: 12px 0 0; padding-inline-start: 24px; }
.execution-steps li { padding: 8px 0; border-bottom: 1px solid rgba(127,127,127,.2); }
.execution-steps li:last-child { border-bottom: 0; }
.step-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px; }
.step-meta { font-size: 12px; color: var(--text-secondary, #666); margin-top: 4px; }
</style>
