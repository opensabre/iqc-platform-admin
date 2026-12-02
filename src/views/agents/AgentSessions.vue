<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { message } from "ant-design-vue";
import { getAgentSession, listAgentSessions, queryAgentSessions, queryAgentExecutions, type AgentExecution, type AgentSession, type AgentSessionDetail, type AgentSessionFilters } from "@/api/agent-sessions";

import AgentExecutionDetails from "./AgentExecutionDetails.vue";
import { listAgents, type QualityAgent } from "@/api/config";

const props = defineProps<{ open: boolean; agentId?: string; agentName?: string; embedded?: boolean }>();
const agents = ref<QualityAgent[]>([]), selectedAgentId = ref<string>();
const agentName = (id: string) => agents.value.find(agent => agent.id === id)?.name || id;
async function loadAgents() {
  try { agents.value = await listAgents(); }
  catch { message.error("智能体筛选列表加载失败，可继续查询会话"); }
}
const emit = defineEmits<{ "update:open": [boolean] }>();
const title = ref(""), owner = ref(""), startedFrom = ref(""), startedTo = ref("");
const sessionId = ref(""), caller = ref(""), source = ref<string>(), versionNo = ref<number>();
const executionStatus = ref<string>();
const statusOptions = [{ value: "SUCCEEDED", label: "含成功执行" }, { value: "FAILED", label: "含失败执行" }, { value: "RUNNING", label: "含进行中的执行" }];
const sourceOptions = [{ value: "TEST", label: "测试聊天" }, { value: "API", label: "外部调用" }];
const sourceName = (value: string) => sourceOptions.find(option => option.value === value)?.label ?? value;
const current = ref(1), size = ref(10), total = ref(0);
const records = ref<AgentSession[]>([]), loading = ref(false), detailLoading = ref(false);
const detail = ref<AgentSessionDetail>(), detailOpen = ref(false);
const view = ref("sessions");
const requestId = ref(""), taskId = ref(""), executionPage = ref(1), executionTotal = ref(0);
const executionResults = ref<AgentExecution[]>([]), executionLoading = ref(false), executionSearched = ref(false);
let executionGeneration = 0;

async function lookupExecutions(page = 1) {
  if (!requestId.value.trim() && !taskId.value.trim()) {
    message.warning("请输入请求 ID 或任务标识");
    return;
  }
  const generation = ++executionGeneration;
  executionLoading.value = true;
  try {
    const result = await queryAgentExecutions({
      requestId: requestId.value.trim() || undefined, businessReference: taskId.value.trim() || undefined,
      current: page, size: 10,
    });
    if (generation !== executionGeneration) return;
    executionResults.value = result.records;
    executionPage.value = result.current;
    executionTotal.value = result.total;
    executionSearched.value = true;
  } catch {
    if (generation === executionGeneration) {
      executionResults.value = [];
      executionTotal.value = 0;
      executionSearched.value = false;
      message.error("执行明细查询失败");
    }
  } finally {
    if (generation === executionGeneration) executionLoading.value = false;
  }
}

const executionsById = computed(() => new Map(detail.value?.executions?.map(execution => [execution.requestId, execution])));
const otherExecutions = computed(() => {
  const linked = new Set(detail.value?.messages.filter(turn => turn.role === "assistant").map(turn => turn.requestId));
  return detail.value?.executions?.filter(execution => !linked.has(execution.requestId)) ?? [];
});
let listGeneration = 0, detailGeneration = 0;
let appliedFilters: Omit<AgentSessionFilters, "current" | "size"> = {};
const pagination = computed(() => ({ current: current.value, pageSize: size.value, total: total.value, showSizeChanger: true, pageSizeOptions: ["10", "20", "50"] }));
const time = (value?: string) => value ? value.replace("T", " ") : "—";
async function load() {
  const token = ++listGeneration;
  loading.value = true;
  try {
    const filters = { ...appliedFilters, current: current.value, size: size.value };
    const page = props.embedded
      ? await queryAgentSessions(filters)
      : await listAgentSessions(props.agentId!, filters);
    if (token !== listGeneration) return;
    records.value = page.records; total.value = page.total;
  } catch { if (token === listGeneration) { records.value = []; total.value = 0; message.error("会话历史加载失败，请重试"); } }
  finally { if (token === listGeneration) loading.value = false; }
}
function search() {
  if (startedFrom.value && startedTo.value && startedFrom.value > startedTo.value) { message.warning("开始时间不能晚于结束时间"); return; }
  appliedFilters = {
    agentId: selectedAgentId.value,
    title: title.value.trim() || undefined,
    owner: owner.value.trim() || undefined,
    sessionId: sessionId.value.trim() || undefined,
    caller: caller.value.trim() || undefined,
    source: source.value,
    versionNo: versionNo.value,
    executionStatus: executionStatus.value,
    startedFrom: startedFrom.value || undefined,
    startedTo: startedTo.value || undefined,
  };
  current.value = 1;
  void load();
}
function reset() {
  selectedAgentId.value = undefined; title.value = ""; owner.value = ""; startedFrom.value = ""; startedTo.value = "";
  sessionId.value = ""; caller.value = ""; source.value = undefined; versionNo.value = undefined; executionStatus.value = undefined;
  search();
}
function changePage(page: { current?: number; pageSize?: number }) {
  const nextSize = page.pageSize ?? size.value;
  current.value = nextSize === size.value ? page.current ?? 1 : 1;
  size.value = nextSize;
  void load();
}
async function showDetail(session: AgentSession) {
  const token = ++detailGeneration;
  detail.value = undefined; detailOpen.value = true; detailLoading.value = true;
  try {
    const response = await getAgentSession(session.agentId, session.id);
    if (token === detailGeneration) detail.value = response;
  } catch { if (token === detailGeneration) { message.error("会话详情加载失败，请重试"); detailOpen.value = false; } }
  finally { if (token === detailGeneration) detailLoading.value = false; }
}
watch(() => [props.open, props.agentId], () => {
  ++listGeneration; ++detailGeneration; detailOpen.value = false; detail.value = undefined;
  records.value = []; total.value = 0;
  if (props.open && (props.embedded || props.agentId)) {
    reset();
    if (props.embedded) void loadAgents();
  }
}, { immediate: true });
</script>

<template>
  <component :is="embedded ? 'section' : 'a-drawer'" v-bind="embedded ? {} : { open, title: `会话管理 · ${props.agentName}`, width: 'min(1100px, 95vw)' }" @close="emit('update:open', false)">
    <a-radio-group v-if="embedded" v-model:value="view" class="session-view-switch">
      <a-radio-button value="sessions">会话</a-radio-button>
      <a-radio-button value="execution">按标识查询执行</a-radio-button>
    </a-radio-group>
    <section v-if="view === 'sessions'">
    <div class="session-filters session-filters--sessions">
      <a-select v-if="embedded" v-model:value="selectedAgentId" class="session-filter-control" allow-clear show-search option-filter-prop="label" placeholder="全部智能体" :options="agents.map(agent => ({ value: agent.id, label: agent.name }))" @change="search"/>
      <a-input v-model:value="title" class="session-filter-control" placeholder="会话标题" allow-clear @press-enter="search" />
      <a-input v-model:value="owner" class="session-filter-control" placeholder="发起人账号" allow-clear @press-enter="search" />
      <a-input v-model:value="sessionId" class="session-filter-control" placeholder="会话 ID" allow-clear @press-enter="search" />
      <a-input v-model:value="caller" class="session-filter-control" placeholder="调用方" allow-clear @press-enter="search" />
      <a-select v-model:value="source" class="session-filter-control" :options="sourceOptions" allow-clear placeholder="全部来源" @change="search" />
      <a-input-number v-model:value="versionNo" class="session-filter-control" :min="1" :precision="0" placeholder="版本号" @press-enter="search" />
      <a-select v-model:value="executionStatus" class="session-filter-control" :options="statusOptions" allow-clear placeholder="执行结果" @change="search" />
      <label class="session-date-filter"><span>开始时间</span><input v-model="startedFrom" type="datetime-local" aria-label="开始时间起点" /></label>
      <label class="session-date-filter"><span>结束时间</span><input v-model="startedTo" type="datetime-local" aria-label="开始时间终点" /></label>
      <div class="session-filter-actions"><a-button type="primary" @click="search">查询</a-button><a-button @click="reset">重置</a-button><a-button :loading="loading" @click="load">刷新结果</a-button></div>
    </div>
    <a-table :data-source="records" :loading="loading" :pagination="pagination" row-key="id" :scroll="{x:850}" @change="changePage">
      <a-table-column v-if="embedded" title="智能体" :width="160"><template #default="{record}">{{agentName(record.agentId)}}</template></a-table-column>
      <a-table-column title="会话标题" data-index="title" :ellipsis="true" />
      <a-table-column title="来源" :width="70"><template #default="{record}"><a-tag>{{sourceName(record.source)}}</a-tag></template></a-table-column>
      <a-table-column title="发起人" data-index="owner" :width="120" />
      <a-table-column title="版本" :width="70"><template #default="{record}">V{{record.versionNo}}</template></a-table-column>
      <a-table-column title="消息数" data-index="messageCount" :width="80" />
      <a-table-column title="开始时间" :width="180"><template #default="{record}">{{time(record.createdTime)}}</template></a-table-column>
      <a-table-column title="最后消息" :width="180"><template #default="{record}">{{time(record.lastMessageTime)}}</template></a-table-column>
      <a-table-column title="操作" :width="100"><template #default="{record}"><a-button type="link" @click="showDetail(record)">查看消息</a-button></template></a-table-column>
    </a-table>
    </section>
    <section v-else>
      <div class="session-filters session-filters--execution">
        <a-input v-model:value="requestId" class="session-filter-control" placeholder="请求 ID" allow-clear @press-enter="lookupExecutions()" />
        <a-input v-model:value="taskId" class="session-filter-control" placeholder="任务标识" allow-clear @press-enter="lookupExecutions()" />
        <div class="session-filter-actions"><a-button type="primary" :loading="executionLoading" @click="lookupExecutions()">查询</a-button></div>
      </div>
      <a-collapse v-if="executionResults.length">
        <a-collapse-panel v-for="execution in executionResults" :key="execution.requestId"
          :header="`${time(execution.startedTime)} · ${execution.requestId}`">
          <AgentExecutionDetails :execution="execution" />
        </a-collapse-panel>
      </a-collapse>
      <a-empty v-else-if="executionSearched && !executionLoading" description="未找到匹配的执行记录" />
      <a-pagination v-if="executionTotal > 10" :current="executionPage" :total="executionTotal" :page-size="10"
        :show-size-changer="false" @change="lookupExecutions" />
    </section>
    <a-modal v-model:open="detailOpen" :title="detail?.session.title || '会话详情'" :footer="null" width="min(920px, 94vw)">
      <a-spin :spinning="detailLoading">
        <template v-if="detail">
          <p class="session-help">{{embedded ? agentName(detail.session.agentId) : props.agentName}} · {{detail.session.owner}} · V{{detail.session.versionNo}} · {{sourceName(detail.session.source)}}</p>
          <a-empty v-if="!detail.messages.length" description="此会话暂无消息" />
          <div v-else class="session-messages" role="region" aria-label="会话消息" tabindex="0">
            <article v-for="(turn,index) in detail.messages" :key="index" class="session-message" :class="{ 'session-message--user': turn.role === 'user' }">
              <div class="message-heading"><strong>{{turn.role === 'user' ? '用户' : '智能体'}}</strong><span class="message-time">{{time(turn.time)}}</span></div>
              <p class="message-bubble">{{turn.content}}</p>
              <div v-if="turn.role === 'assistant'" class="session-help">{{turn.model || '模型未返回名称'}}<span v-if="turn.latencyMillis != null"> · {{turn.latencyMillis}} ms</span><span v-if="turn.calledTools?.length"> · 工具：{{turn.calledTools.join('、')}}</span></div>
              <details v-if="turn.role === 'assistant' && turn.requestId && executionsById.has(turn.requestId)" class="message-execution">
                <summary>模型调用与执行步骤</summary>
                <AgentExecutionDetails :execution="executionsById.get(turn.requestId)!" />
              </details>
            </article>
          </div>
          <a-collapse v-if="otherExecutions.length">
            <a-collapse-panel v-for="execution in otherExecutions" :key="execution.requestId"
              :header="`执行 · ${time(execution.startedTime)}`">
              <AgentExecutionDetails :execution="execution" />
            </a-collapse-panel>
          </a-collapse>
        </template>
      </a-spin>
    </a-modal>
  </component>
</template>

<style scoped>
.session-help{color:var(--text-secondary,#666);font-size:13px}.session-view-switch{margin-bottom:16px}.session-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px;align-items:center}.session-filter-control{width:100%;min-width:0}.session-date-filter{display:flex;align-items:center;gap:8px;min-width:0;color:var(--text-secondary,#666);font-size:13px}.session-date-filter span{flex:none}.session-date-filter input{box-sizing:border-box;width:100%;min-width:0;padding:4px 8px;border:1px solid #d9d9d9;border-radius:6px;background:transparent;color:inherit}.session-filter-actions{display:flex;flex-wrap:wrap;gap:8px}.session-filters--execution{grid-template-columns:repeat(2,minmax(0,1fr))}
.session-messages { display: flex; flex-direction: column; gap: 20px; max-height: 65vh; overflow: auto; padding: 18px; background: var(--layout-bg, rgba(127,127,127,.08)); border-radius: 12px; }
.session-message { min-width: 0; width: min(90%, 720px); }
.session-message--user { align-self: flex-end; display: flex; flex-direction: column; align-items: flex-end; }
.message-heading { display: flex; gap: 10px; align-items: baseline; }
.message-time { color: var(--text-secondary, #666); font-size: 12px; }
.message-bubble { white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0; padding: 12px 16px; line-height: 1.65; border-radius: 4px 14px 14px; background: var(--card-bg, rgba(127,127,127,.09)); max-width: 100%; }
.session-message--user .message-bubble { border-radius: 14px 4px 14px 14px; background: rgba(22,119,255,.12); }
.message-execution { margin-top: 8px; padding: 8px 12px; border: 1px solid rgba(127,127,127,.25); border-radius: 10px; overflow-wrap: anywhere; }
.message-execution summary { cursor: pointer; font-weight: 600; }
.message-execution[open] summary { margin-bottom: 10px; }
@media (max-width: 900px) { .session-filters { grid-template-columns: repeat(2,minmax(0,1fr)); } }
@media (max-width: 600px) { .session-filters,.session-filters--execution { grid-template-columns: minmax(0,1fr); } .session-messages { padding: 10px; } .session-message { width: 100%; } }
</style>
