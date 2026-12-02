<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { message } from "ant-design-vue";
import { getAgentSession, listAgentSessions, queryAgentSessions, type AgentSession, type AgentSessionDetail, type AgentSessionFilters } from "@/api/agent-sessions";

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
const current = ref(1), size = ref(10), total = ref(0);
const records = ref<AgentSession[]>([]), loading = ref(false), detailLoading = ref(false);
const detail = ref<AgentSessionDetail>(), detailOpen = ref(false);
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
    startedFrom: startedFrom.value || undefined,
    startedTo: startedTo.value || undefined,
  };
  current.value = 1;
  void load();
}
function reset() { selectedAgentId.value = undefined; title.value = ""; owner.value = ""; startedFrom.value = ""; startedTo.value = ""; search(); }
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
    <p class="session-help">查询智能体的历史对话。测试聊天标记为“测试”，仅记录功能启用后的成功问答。</p>
    <div class="session-filters" :class="{ 'session-filters-global': embedded }">
      <a-select v-if="embedded" v-model:value="selectedAgentId" class="session-filter-control" allow-clear show-search option-filter-prop="label" placeholder="全部智能体" :options="agents.map(agent => ({ value: agent.id, label: agent.name }))" @change="search"/>
      <a-input v-model:value="title" class="session-filter-control" placeholder="会话标题" allow-clear @press-enter="search" />
      <a-input v-model:value="owner" class="session-filter-control" placeholder="发起人账号" allow-clear @press-enter="search" />
      <label class="session-date-filter"><span>开始时间</span><input v-model="startedFrom" type="datetime-local" aria-label="开始时间起点" /></label>
      <label class="session-date-filter"><span>结束时间</span><input v-model="startedTo" type="datetime-local" aria-label="开始时间终点" /></label>
      <div class="session-filter-actions"><a-button type="primary" @click="search">查询</a-button><a-button @click="reset">重置</a-button><a-button :loading="loading" @click="load">刷新结果</a-button></div>
    </div>
    <a-table :data-source="records" :loading="loading" :pagination="pagination" row-key="id" :scroll="{x:850}" @change="changePage">
      <a-table-column v-if="embedded" title="智能体" :width="160"><template #default="{record}">{{agentName(record.agentId)}}</template></a-table-column>
      <a-table-column title="会话标题" data-index="title" :ellipsis="true" />
      <a-table-column title="来源" :width="70"><template #default="{record}"><a-tag>{{record.source === 'TEST' ? '测试' : '正式'}}</a-tag></template></a-table-column>
      <a-table-column title="发起人" data-index="owner" :width="120" />
      <a-table-column title="版本" :width="70"><template #default="{record}">V{{record.versionNo}}</template></a-table-column>
      <a-table-column title="消息数" data-index="messageCount" :width="80" />
      <a-table-column title="开始时间" :width="180"><template #default="{record}">{{time(record.createdTime)}}</template></a-table-column>
      <a-table-column title="最后消息" :width="180"><template #default="{record}">{{time(record.lastMessageTime)}}</template></a-table-column>
      <a-table-column title="操作" :width="100"><template #default="{record}"><a-button type="link" @click="showDetail(record)">查看消息</a-button></template></a-table-column>
    </a-table>
    <a-modal v-model:open="detailOpen" :title="detail?.session.title || '会话详情'" :footer="null" width="min(800px, 94vw)">
      <a-spin :spinning="detailLoading">
        <template v-if="detail">
          <p class="session-help">{{embedded ? agentName(detail.session.agentId) : props.agentName}} · {{detail.session.owner}} · V{{detail.session.versionNo}} · {{detail.session.source === 'TEST' ? '测试会话' : '正式会话'}}</p>
          <a-empty v-if="!detail.messages.length" description="此会话暂无消息" />
          <div v-else class="session-messages">
            <article v-for="(turn,index) in detail.messages" :key="index" class="session-message">
              <div><strong>{{turn.role === 'user' ? '用户' : '智能体'}}</strong><span class="message-time">{{time(turn.time)}}</span></div>
              <p>{{turn.content}}</p>
              <div v-if="turn.role === 'assistant'" class="session-help">{{turn.model || '模型未返回名称'}}<span v-if="turn.latencyMillis != null"> · {{turn.latencyMillis}} ms</span><span v-if="turn.calledTools?.length"> · 工具：{{turn.calledTools.join('、')}}</span></div>
            </article>
          </div>
        </template>
      </a-spin>
    </a-modal>
  </component>
</template>

<style scoped>
.session-help{color:var(--text-secondary,#666);font-size:13px}.session-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:16px;align-items:center}.session-filters-global{grid-template-columns:repeat(3,minmax(0,1fr))}.session-filter-control{width:100%;min-width:0}.session-date-filter{display:flex;align-items:center;gap:8px;min-width:0;color:var(--text-secondary,#666);font-size:13px}.session-date-filter span{flex:none}.session-date-filter input{box-sizing:border-box;width:100%;min-width:0;padding:4px 8px;border:1px solid #d9d9d9;border-radius:6px;background:transparent;color:inherit}.session-filter-actions{display:flex;flex-wrap:wrap;gap:8px}.session-messages{max-height:65vh;overflow:auto}.session-message{padding:16px 0;border-bottom:1px solid #eee}.session-message p{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}.message-time{margin-left:12px;color:#888;font-size:12px}
@media(max-width:900px){.session-filters-global{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.session-filters,.session-filters-global{grid-template-columns:minmax(0,1fr)}.session-filter-actions{grid-column:1}}
</style>
