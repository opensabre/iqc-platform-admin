<script setup lang="ts">
import { listPrompts, type AgentPrompt } from "@/api/agent-prompts";
import AgentAssetHistory from "@/components/AgentAssetHistory.vue";
import { computed, onMounted, ref } from "vue";
import { message, Modal } from "ant-design-vue";
import { useRouter } from "vue-router";
import { approveAgent, createAgent, createAgentVersion, deleteAgent, disableAgent, listAgents, listMcpServers, listModelProfiles, listSkills, rejectAgent, submitAgent, type AgentRuntimeConfig, type IqcMcpServer, type IqcModelProfile, type IqcSkill, type QualityAgent } from "@/api/config";
import AgentTestChat from "./AgentTestChat.vue";
import AgentSessions from "./AgentSessions.vue";
import DictTag from "@/components/DictTag.vue";
import { usePermission } from "@/composables/permission";

const search = ref("");
const statusFilter = ref("");
const filteredItems = computed(() => agents.value.filter(item =>
  (!statusFilter.value || item.status === statusFilter.value) &&
  `${item.name} ${item.code} ${item.description || ""}`.toLowerCase().includes(search.value.trim().toLowerCase())));
const defaults = (): AgentRuntimeConfig => ({ schemaVersion: "3.0", systemPrompt: "你是专业的智能助手。遵循用户要求，依据可靠信息回答；信息不足时明确说明。", primaryModelProfileId: "", fallbackModelProfileIds: [], mcpServerIds: [], skillIds: [] });
type StepKey = "basic" | "model" | "capabilities" | "prompt" | "confirm";
const router = useRouter();
const { can } = usePermission();
const agents = ref<QualityAgent[]>([]), models = ref<IqcModelProfile[]>([]), mcps = ref<IqcMcpServer[]>([]), skills = ref<IqcSkill[]>([]);
const sessionsOpen = ref(false), sessionsAgentId = ref(""), sessionsAgentName = ref("");
function openSessions(agent: QualityAgent) { sessionsAgentId.value = agent.id; sessionsAgentName.value = agent.name; sessionsOpen.value = true; }
const chatAgentId=ref<string>(), chatVersionNo=ref<number>();
const chatOpen = ref(false), chatConfig = ref(""), chatTitle = ref("");
function openChat(config: string, title: string, agentId?:string, versionNo?:number) { chatAgentId.value=agentId;chatVersionNo.value=versionNo; chatConfig.value = config; chatTitle.value = title; chatOpen.value = true; }
const modalOpen = ref(false), saving = ref(false), assetsLoading = ref(false), currentStep = ref(0);
const selected = ref<QualityAgent>();
const form = ref({ name: "", code: "", description: "" });
const runtime = ref<AgentRuntimeConfig>(defaults());
const primaryModel = computed(() => models.value.find(item => item.id === runtime.value.primaryModelProfileId));
const selectedFallbackModels = computed(() => models.value.filter(item => runtime.value.fallbackModelProfileIds?.includes(item.id)));
const selectedMcps = computed(() => mcps.value.filter(item => runtime.value.mcpServerIds?.includes(item.id)));
const selectedSkills = computed(() => skills.value.filter(item => runtime.value.skillIds?.includes(item.id)));
const activeSteps = computed<{ key: StepKey; title: string; description: string }[]>(() => {
  const result = [{ key: "basic" as StepKey, title: "基本信息", description: "名称与能力用途" }];
  result.push({ key: "model", title: "智能模型", description: "主模型与降级" });
  result.push({ key: "capabilities", title: "能力配置", description: "MCP 与 Skill" });
  result.push({ key: "prompt", title: "行为设定", description: "身份与判断边界" });
  result.push({ key: "confirm", title: "确认", description: "检查配置" });
  return result;
});
const currentStepKey = computed<StepKey>(() => activeSteps.value[currentStep.value]?.key || "basic");
const promptOptions = ref<AgentPrompt[]>([]);
const selectedPromptId = ref<string>();
const loadingPrompts = ref(false);
let promptRequest = 0;

async function loadPrompts() {
  const request = ++promptRequest;
  selectedPromptId.value = undefined;
  promptOptions.value = [];
  if (!can("iac:prompt:list") || !can("iqc:agent:manage")) return;
  loadingPrompts.value = true;
  try {
    const prompts = await listPrompts();
    if (request === promptRequest) promptOptions.value = prompts.filter(prompt => prompt.status === "ENABLED");
  } catch {
    if (request === promptRequest) message.warning("提示词库加载失败，可手动填写提示词");
  } finally {
    if (request === promptRequest) loadingPrompts.value = false;
  }
}

function applyPrompt() {
  const prompt = promptOptions.value.find(item => item.id === selectedPromptId.value);
  if (prompt && can("iqc:agent:manage")) runtime.value.systemPrompt = prompt.content;
}


function parseConfig(value?: string): AgentRuntimeConfig {
  try {
    const parsed = JSON.parse(value || "{}");
    return { ...defaults(), systemPrompt: parsed.systemPrompt || defaults().systemPrompt,
      primaryModelProfileId: parsed.primaryModelProfileId || "", fallbackModelProfileIds: parsed.fallbackModelProfileIds || [],
      mcpServerIds: parsed.mcpServerIds || [], skillIds: parsed.skillIds || [] };
  } catch { return defaults(); }
}
async function refresh() { try { agents.value = await listAgents(); } catch { message.error("Agent 加载失败"); } }
async function loadAssets() {
  assetsLoading.value = true;
  try {
    const [modelResult, mcpResult, skillResult] = await Promise.allSettled([listModelProfiles(), listMcpServers(), listSkills()]);
    if (modelResult.status === "fulfilled") models.value = modelResult.value.filter(item => item.status === "ENABLED");
    if (mcpResult.status === "fulfilled") mcps.value = mcpResult.value.filter(item => item.status === "ENABLED");
    if (skillResult.status === "fulfilled") skills.value = skillResult.value.filter(item => item.status === "ENABLED");
    if (modelResult.status === "rejected") message.error("模型配置加载失败，请检查模型查看权限");
  } catch { message.error("关联资产加载失败"); }
  finally { assetsLoading.value = false; }
}
function createNew() { selected.value = undefined; currentStep.value = 0; form.value = { name: "", code: "", description: "" }; runtime.value = defaults(); modalOpen.value = true; void loadAssets(); void loadPrompts(); }
function edit(item: QualityAgent) { selected.value = item; currentStep.value = 0; form.value = { name: item.name, code: item.code, description: item.description || "" }; runtime.value = parseConfig(item.configJson); modalOpen.value = true; void loadAssets(); void loadPrompts(); }
function validateStep(step: StepKey) {
  if (step === "basic" && (!form.value.name.trim() || !form.value.code.trim())) { message.warning("请填写 Agent 名称和编码"); return false; }
  if (step === "model" && !runtime.value.primaryModelProfileId) { message.warning("请选择一个已启用的主模型"); return false; }
  if (step === "prompt" && !runtime.value.systemPrompt?.trim()) { message.warning("请填写默认提示词"); return false; }
  return true;
}
function next() { if (validateStep(currentStepKey.value)) currentStep.value += 1; }
function openAsset(path: string) { window.open(router.resolve(path).href, "_blank", "noopener,noreferrer"); }
async function save() {
  if (!can("iqc:agent:manage") || !activeSteps.value.map(item => item.key).every(validateStep)) return;
  saving.value = true;
  try {
    const config = { ...runtime.value };
    const data = { ...form.value, configJson: JSON.stringify(config) };
    if (selected.value) await createAgentVersion(selected.value.id, data); else await createAgent(data);
    message.success(selected.value ? "已创建 Agent 草稿版本" : "Agent 已创建，可继续提交审批"); modalOpen.value = false; await refresh();
  } catch { message.error("保存失败，请确认所选模型、MCP 和 Skill 仍处于启用状态"); }
  finally { saving.value = false; }
}
function removeAgent(agent: QualityAgent) {
  Modal.confirm({
    title: "删除智能体",
    content: `确定删除“${agent.name}”吗？智能体将从列表移除，历史版本和调用记录会保留。`,
    okText: "删除",
    okType: "danger",
    async onOk() {
      try {
        await deleteAgent(agent.id);
        agents.value = agents.value.filter(item => item.id !== agent.id);
        message.success("智能体已删除");
      } catch (error) {
        message.error(error instanceof Error ? error.message : "删除智能体失败");
      }
    },
  });
}

async function action(id: string, type: string) { try { if (type === "submit") await submitAgent(id); if (type === "approve") await approveAgent(id); if (type === "reject") await rejectAgent(id); if (type === "disable") await disableAgent(id); await refresh(); } catch { message.error("操作失败"); } }
onMounted(() => void refresh());
</script>

<template>
  <section class="page-intro"><div><span class="section-kicker">AGENT WORKSHOP</span><h2>智能体列表</h2><p>通过向导关联模型、MCP 与 Skill，所有变更纳入版本审批。</p></div><a-button v-if="can('iqc:agent:manage')" type="primary" @click="createNew">创建 Agent</a-button></section>
  <a-space style="margin-bottom:16px" wrap><a-input-search v-model:value="search" allow-clear placeholder="搜索名称、编码、说明"/><a-select v-model:value="statusFilter" style="width:160px"><a-select-option value="">全部状态</a-select-option><a-select-option value="DRAFT">草稿</a-select-option><a-select-option value="PENDING_APPROVAL">待审批</a-select-option><a-select-option value="PUBLISHED">已发布</a-select-option><a-select-option value="DISABLED">停用</a-select-option></a-select></a-space>
  <a-card :bordered="false"><a-table :data-source="filteredItems" :pagination="{pageSize:10}" row-key="id"><a-table-column title="名称" data-index="name"/><a-table-column title="编码" data-index="code"/><a-table-column title="版本" data-index="versionNo"/><a-table-column title="状态" data-index="status"><template #default="{record}"><DictTag code="iac_agent_status" :value="record.status" :fallback="record.status" tag/></template></a-table-column><a-table-column title="操作" :width="430"><template #default="{record}"><a-button type="link" @click="edit(record)">{{can('iqc:agent:manage') ? '配置' : '查看'}}</a-button><a-button v-if="can('iqc:agent:view')" type="link" @click="openSessions(record)">会话管理</a-button><RouterLink v-if="can('iqc:model:view')" :to="{ path: '/agent-monitoring', query: { agentId: record.id } }">监控</RouterLink><AgentAssetHistory :asset-id="record.id" kind="agent" @changed="refresh"/><a-button v-if="can('iqc:agent:manage')" type="link" @click="openChat(record.configJson || '', `${record.name} · V${record.versionNo}`, record.id, record.versionNo)">测试聊天</a-button><a-button v-if="record.status==='DRAFT'&&can('iqc:agent:submit')" type="link" @click="action(record.id,'submit')">提交</a-button><a-button v-if="record.status==='PENDING_APPROVAL'&&can('iqc:agent:approve')" type="link" @click="action(record.id,'approve')">通过</a-button><a-button v-if="record.status==='PENDING_APPROVAL'&&can('iqc:agent:approve')" type="link" danger @click="action(record.id,'reject')">驳回</a-button><a-button v-if="record.status==='PUBLISHED'&&can('iqc:agent:disable')" type="link" danger @click="action(record.id,'disable')">停用</a-button><a-button v-if="['DRAFT', 'DISABLED'].includes(record.status) && (can('iac:agent:delete') || can('iqc:agent:disable'))" type="link" danger @click="removeAgent(record)">删除</a-button></template></a-table-column></a-table></a-card>

  <a-modal v-model:open="modalOpen" :title="selected?`配置智能体：${selected.name}`:'创建 Agent'" width="min(860px, calc(100vw - 32px))" :styles="{body:{maxHeight:'calc(100vh - 190px)',overflowY:'auto',overflowX:'hidden'}}" :confirm-loading="saving">
    <a-steps :current="currentStep" :items="activeSteps" size="small" class="agent-wizard-steps"/>
    <a-spin :spinning="assetsLoading"><div class="agent-wizard-body">
      <a-form :disabled="!can('iqc:agent:manage')" v-show="currentStepKey==='basic'" layout="vertical">
        <a-alert type="info" show-icon message="智能体负责模型、提示词和工具能力。" style="margin-bottom:16px"/>
        <a-row :gutter="16"><a-col :span="12"><a-form-item label="Agent 名称" required><a-input v-model:value="form.name" placeholder="例如：客服服务质量质检 Agent"/></a-form-item></a-col><a-col :span="12"><a-form-item label="唯一编码" required><a-input v-model:value="form.code" :disabled="Boolean(selected)" placeholder="例如：service_quality_agent"/></a-form-item></a-col></a-row>
        <a-form-item label="用途说明"><a-textarea v-model:value="form.description" :rows="4" placeholder="说明适用业务、质检目标和使用边界"/></a-form-item>
      </a-form>

      <a-form :disabled="!can('iqc:agent:manage')" v-show="currentStepKey==='model'" layout="vertical"><div class="wizard-heading"><div><h3>配置智能模型</h3><p>主模型负责生成回复，备用模型按选择顺序降级。</p></div><a-button type="link" @click="openAsset('/agent-models')">管理模型配置 ↗</a-button></div><a-empty v-if="!assetsLoading&&!models.length" description="暂无已启用模型"><a-button type="primary" @click="openAsset('/agent-models')">去创建并启用模型</a-button></a-empty><template v-else><a-form-item label="主模型" required><a-select v-model:value="runtime.primaryModelProfileId" show-search option-filter-prop="label" placeholder="选择已启用模型"><a-select-option v-for="item in models" :key="item.id" :value="item.id" :label="`${item.name} ${item.modelName}`">{{item.name}} · {{item.provider}} / {{item.modelName}}</a-select-option></a-select></a-form-item><a-form-item label="备用模型（按顺序降级）"><a-select v-model:value="runtime.fallbackModelProfileIds" mode="multiple" placeholder="可选"><a-select-option v-for="item in models.filter(x=>x.id!==runtime.primaryModelProfileId)" :key="item.id" :value="item.id">{{item.name}} · {{item.modelName}}</a-select-option></a-select><template #extra>主模型不可用时依次尝试，避免单一模型故障中断任务。</template></a-form-item></template></a-form>

      <a-form :disabled="!can('iqc:agent:manage')" v-show="currentStepKey==='capabilities'" layout="vertical"><div class="wizard-heading"><div><h3>关联扩展能力</h3><p>MCP 提供外部工具，Skill 提供可复用的专业判断流程；均为可选。</p></div></div><a-form-item label="可用 MCP"><a-select v-model:value="runtime.mcpServerIds" mode="multiple" placeholder="不选择则不调用 MCP"><a-select-option v-for="item in mcps" :key="item.id" :value="item.id">{{item.name}} · {{item.transport}}</a-select-option></a-select><template #extra>只展示已启用的 MCP，智能体执行时按授权工具调用。</template><a-button type="link" class="asset-link" @click="openAsset('/agent-mcps')">管理 MCP ↗</a-button></a-form-item><a-form-item label="可用 Skill"><a-select v-model:value="runtime.skillIds" mode="multiple" placeholder="不选择则仅使用提示词"><a-select-option v-for="item in skills" :key="item.id" :value="item.id">{{item.name}} · V{{item.versionNo}}</a-select-option></a-select><template #extra>选择与当前质检场景匹配的专业判断能力。</template><a-button type="link" class="asset-link" @click="openAsset('/agent-skills')">管理 Skill ↗</a-button></a-form-item><a-alert v-if="!mcps.length&&!skills.length" type="info" show-icon message="当前没有已启用的 MCP 或 Skill，可以跳过此步骤，稍后创建新版本关联。"/></a-form>

      <a-form :disabled="!can('iqc:agent:manage')" v-show="currentStepKey==='prompt'" layout="vertical"><div class="wizard-heading"><div><h3>设置智能体行为</h3><p>定义智能体的身份、判断边界和输出要求。</p></div></div><a-form-item v-if="can('iac:prompt:list') && can('iqc:agent:manage')" label="从提示词库选用">
        <a-space wrap>
          <a-select v-model:value="selectedPromptId" :loading="loadingPrompts" allow-clear show-search option-filter-prop="label"
            :options="promptOptions.map(prompt => ({ value: prompt.id, label: prompt.name + ' · V' + prompt.versionNo }))"
            placeholder="选择已启用提示词" style="min-width: 220px" />
          <a-button :disabled="!selectedPromptId" @click="applyPrompt">填入下方正文</a-button>
        </a-space>
        <div class="prompt-help">选用会覆盖下方正文。保存草稿后，正文随智能体版本保存。</div>
      </a-form-item><a-form-item label="默认提示词" required><a-textarea v-model:value="runtime.systemPrompt" :rows="7" :maxlength="8000" show-count/></a-form-item></a-form>

      <a-form :disabled="!can('iqc:agent:manage')" v-show="currentStepKey==='confirm'" layout="vertical">
        <div class="wizard-heading"><div><h3>确认配置</h3><p>检查模型、提示词和扩展能力。</p></div></div>
        <a-card size="small" title="配置摘要" class="wizard-summary">
          <a-descriptions :column="2" size="small">
            <a-descriptions-item label="名称">{{form.name}}</a-descriptions-item>
            <template>
              <a-descriptions-item label="主模型">{{primaryModel?.name||'未选择'}}</a-descriptions-item>
              <a-descriptions-item label="备用模型">{{selectedFallbackModels.map(x=>x.name).join('、')||'无'}}</a-descriptions-item>
            </template>
            <template>
              <a-descriptions-item label="MCP">{{selectedMcps.map(x=>x.name).join('、')||'无'}}</a-descriptions-item>
              <a-descriptions-item label="Skill">{{selectedSkills.map(x=>x.name).join('、')||'无'}}</a-descriptions-item>
            </template>
          </a-descriptions>
        </a-card>
      </a-form>
    </div></a-spin>
    <template #footer><a-button v-if="can('iqc:agent:manage')" @click="openChat(JSON.stringify(runtime), '当前配置（未保存）')">测试聊天</a-button><a-button @click="modalOpen=false">取消</a-button><a-button v-if="currentStep>0" @click="currentStep--">上一步</a-button><a-button v-if="currentStep<activeSteps.length-1" type="primary" @click="next">下一步</a-button><a-button v-else-if="can('iqc:agent:manage')" type="primary" :loading="saving" @click="save">{{selected?'创建草稿版本':'创建 Agent'}}</a-button></template>
  </a-modal>
<AgentSessions v-model:open="sessionsOpen" :agent-id="sessionsAgentId" :agent-name="sessionsAgentName"/>
<AgentTestChat v-model:open="chatOpen" :config-json="chatConfig" :title="chatTitle" :agent-id="chatAgentId" :version-no="chatVersionNo"/>
</template>

<style scoped>
.prompt-help { margin-top: 6px; color: var(--text-secondary, #666); }
.agent-wizard-steps { margin: 4px 0 24px; }
.agent-wizard-body { min-height: 350px; padding: 8px 4px 0; }
.wizard-heading { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 20px; }
.wizard-heading h3 { margin: 0 0 6px; color: var(--iqc-slate-900); font-size: 18px; }
.wizard-heading p { margin: 0; color: var(--iqc-slate-600); }
.asset-link { height: auto; padding: 6px 0 0; }
.wizard-summary { margin-top: 18px; background: var(--iqc-canvas); }
</style>
