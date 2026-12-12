<script setup lang="ts">
import ModelMonitoring from "./ModelMonitoring.vue";
import AgentAssetUsage from "@/components/AgentAssetUsage.vue";
import { computed, onMounted, ref } from "vue";
import { Modal, message } from "ant-design-vue";
import { createModelProfile, deleteModelProfile, disableModelProfile, enableModelProfile, listModelProfiles, testModelProfile, updateModelProfile, type IqcModelProfile, type IqcModelProfileRequest } from "@/api/config";
import { getCachedDictionaries, type DictionaryItem } from "@/api/dictionaries";
import { usePermission } from "@/composables/permission";

const search = ref("");
const statusFilter = ref("");
const filteredItems = computed(() => profiles.value.filter(item =>
  (!statusFilter.value || item.status === statusFilter.value) &&
  `${item.name} ${item.code} ${item.description || ""}`.toLowerCase().includes(search.value.trim().toLowerCase())));
const profiles=ref<IqcModelProfile[]>([]); const loading=ref(false); const saving=ref(false); const modalOpen=ref(false); const selected=ref<IqcModelProfile>();
const testingId=ref<string>();
const providers = ref<DictionaryItem[]>([]);
const providerState = ref<"loading" | "ready" | "failed">("loading");
const emptyForm=():IqcModelProfileRequest=>({name:"",code:"",description:"",provider:"",modelName:"",endpoint:"",secretRef:"",temperature:0.1,timeoutSeconds:60,maxRetries:0}); const form=ref(emptyForm()); const {can}=usePermission();
const providerAvailable = computed(() => providers.value.some(item => item.value === form.value.provider));
const historicalProvider = computed(() => selected.value && form.value.provider === selected.value.provider
  && providerState.value === "ready" && !providerAvailable.value);
const providerPlaceholder = computed(() => {
  if (providerState.value === "loading") return "正在加载供应商";
  if (providerState.value === "failed") return "供应商加载失败";
  return providers.value.length ? "请选择供应商" : "暂无可用供应商";
});
async function refresh(){loading.value=true;try{profiles.value=await listModelProfiles();}catch{message.error("模型配置加载失败");}finally{loading.value=false;}}
let providerRequest = 0;
async function loadDictionaries() {
  const request = ++providerRequest;
  providerState.value = "loading";
  try {
    const data = await getCachedDictionaries(["iac_model_provider"]);
    if (request !== providerRequest) return;
    providers.value = data.iac_model_provider ?? [];
    providerState.value = "ready";
  } catch {
    if (request !== providerRequest) return;
    providers.value = [];
    providerState.value = "failed";
  }
}
function createNew(){selected.value=undefined;form.value=emptyForm();modalOpen.value=true;void loadDictionaries();}
function edit(item:IqcModelProfile){selected.value=item;form.value={name:item.name,code:item.code,description:item.description||"",provider:item.provider,modelName:item.modelName,endpoint:item.endpoint||"",secretRef:"",temperature:item.temperature,timeoutSeconds:item.timeoutSeconds,maxRetries:item.maxRetries};modalOpen.value=true;void loadDictionaries();}
async function save(){
  if (saving.value || providerState.value !== "ready") return;
  if(!form.value.name||!form.value.code||!form.value.modelName){message.warning("请填写名称、编码和模型名称");return;}
  if(!/^[A-Z][A-Z0-9_]{1,63}$/.test(form.value.code)){message.warning("编码必须以大写字母开头，仅支持大写字母、数字和下划线");return;}
  if(!selected.value&&form.value.provider!=="OLLAMA"&&!form.value.secretRef){message.warning("非本地模型必须填写 API Key");return;}
  const editingForm = form.value;
  saving.value=true;
  try{
    await loadDictionaries();
    if (!modalOpen.value || form.value !== editingForm) return;
    if (providerState.value !== "ready" || !providerAvailable.value) {
      if (providerState.value === "ready" && providers.value.length) message.warning("请选择当前可用的供应商");
      return;
    }
    if(selected.value)await updateModelProfile(selected.value.id,form.value);else await createModelProfile(form.value);
    modalOpen.value=false;await refresh();message.success(selected.value?"模型配置已更新":"模型配置已创建");
  }catch(error:unknown){
    const responseMessage=(error as {response?:{data?:{msg?:string;mesg?:string}}}).response?.data;
    message.error(responseMessage?.msg||responseMessage?.mesg||(error instanceof Error?error.message:"保存失败，请检查模型参数和密钥引用"));
  }finally{saving.value=false;}
}
function changeStatus(item:IqcModelProfile){const enabling=item.status==="DISABLED";Modal.confirm({title:`${enabling?"启用":"停用"}模型配置`,content:enabling?"启用后可被 Agent 选择。":"停用后不能被新 Agent 版本选择，历史版本不受影响。",async onOk(){if(enabling)await enableModelProfile(item.id);else await disableModelProfile(item.id);await refresh();}});}
function removeModel(item:IqcModelProfile){Modal.confirm({title:"删除模型配置",content:`确定删除“${item.name}”吗？仅未被任何 Agent 版本引用的模型可以删除。`,okText:"删除",okType:"danger",async onOk(){try{await deleteModelProfile(item.id);await refresh();message.success("模型配置已删除");}catch(error:unknown){const responseMessage=(error as {response?:{data?:{msg?:string;mesg?:string}}}).response?.data;message.error(responseMessage?.msg||responseMessage?.mesg||(error instanceof Error?error.message:"删除失败"));throw error;}}});}
async function testConnection(item:IqcModelProfile){testingId.value=item.id;try{const result=await testModelProfile(item.id);if(result.success)message.success(`连接成功，耗时 ${result.latencyMillis} ms`);else message.error(result.message);}catch{message.error("模型连接测试失败");}finally{testingId.value=undefined;}}
onMounted(refresh);
</script>

<template>
  <section class="page-intro"><div><span class="section-kicker">AGENT ASSETS</span><h2>模型管理</h2><p>统一管理模型供应商、模型参数和 API Key，为 Agent 提供主备模型选择。</p></div><a-button v-if="can('iqc:model:manage')" type="primary" @click="createNew">创建模型配置</a-button></section>
  <ModelMonitoring v-if="can('iac:model:monitoring')" :profiles="profiles" />
  <a-space style="margin-bottom:16px" wrap><a-input-search v-model:value="search" allow-clear placeholder="搜索名称、编码、说明"/><a-select v-model:value="statusFilter" style="width:160px"><a-select-option value="">全部状态</a-select-option><a-select-option value="ENABLED">启用</a-select-option><a-select-option value="DISABLED">停用</a-select-option></a-select></a-space>
  <a-card :bordered="false"><a-table :data-source="filteredItems" :loading="loading" row-key="id" :scroll="{x:1050}"><a-table-column title="名称" data-index="name" :width="160"/><a-table-column title="编码" data-index="code" :width="150"/><a-table-column title="供应商" data-index="provider" :width="140"/><a-table-column title="模型" data-index="modelName"/><a-table-column title="温度" data-index="temperature" :width="75"/><a-table-column title="版本" data-index="versionNo" :width="70"/><a-table-column title="状态" :width="80"><template #default="{record}"><a-tag :color="record.status==='ENABLED'?'green':'default'">{{record.status==='ENABLED'?'启用':'停用'}}</a-tag></template></a-table-column><a-table-column title="操作" :width="280" fixed="right"><template #default="{record}"><a-button type="link" @click="edit(record)">查看/编辑</a-button><AgentAssetUsage :asset-id="record.id" kind="model"/><a-button v-if="can('iqc:model:test')" type="link" :loading="testingId===record.id" @click="testConnection(record)">测试连接</a-button><a-button v-if="can('iqc:model:manage')" type="link" :danger="record.status==='ENABLED'" @click="changeStatus(record)">{{record.status==='ENABLED'?'停用':'启用'}}</a-button><a-button v-if="can('iqc:model:manage')" type="link" danger @click="removeModel(record)">删除</a-button></template></a-table-column></a-table></a-card>
  <a-modal v-model:open="modalOpen" :title="selected?`编辑模型：${selected.name}`:'创建模型配置'" width="min(720px, calc(100vw - 32px))" :styles="{body:{maxHeight:'calc(100vh - 190px)',overflowY:'auto'}}" :confirm-loading="saving" :ok-button-props="{disabled:!can('iqc:model:manage') || providerState !== 'ready' || !providerAvailable}" @ok="save"><a-alert message="请填写模型平台 API Key；服务端会加密保存，列表不会显示原文。" type="info" show-icon style="margin-bottom:16px"/><a-form layout="vertical" :disabled="!can('iqc:model:manage')">
    <a-row :gutter="16"><a-col :span="12"><a-form-item label="名称" required><a-input v-model:value="form.name"/></a-form-item></a-col><a-col :span="12"><a-form-item label="编码" required><a-input v-model:value="form.code" :disabled="Boolean(selected)" placeholder="例如 PRIMARY_QWEN"/></a-form-item></a-col></a-row><a-form-item label="说明"><a-input v-model:value="form.description"/></a-form-item>
    <a-row :gutter="16"><a-col :span="12"><a-form-item label="供应商" required><a-select :value="form.provider || undefined" @update:value="form.provider = $event" :options="providers" :placeholder="providerPlaceholder"
      :loading="providerState === 'loading'" :disabled="saving || providerState !== 'ready' || !providers.length"
      />
      <template #extra>
        <div v-if="providerState === 'failed'">供应商加载失败。<a-button type="link" size="small" @click="loadDictionaries">重试</a-button></div>
        <div v-else-if="providerState === 'ready' && !providers.length">暂无可用供应商。</div>
        <div v-if="historicalProvider">历史供应商 {{ selected?.provider }} 已不可选，请选择可用供应商后保存。</div>
        <div v-else-if="providerState === 'ready' && form.provider && !providerAvailable">所选供应商已不可用，请重新选择。</div>
      </template></a-form-item></a-col><a-col :span="12"><a-form-item label="模型名称" required><a-input v-model:value="form.modelName" placeholder="例如 qwen-plus"/></a-form-item></a-col></a-row>
    <a-form-item label="Endpoint"><a-input v-model:value="form.endpoint" placeholder="例如 https://api.deepseek.com"/><template #extra>填写模型服务的基础地址，系统会自动拼接 /chat/completions；不要填写完整接口路径。DeepSeek：<code>https://api.deepseek.com</code>；OpenAI：<code>https://api.openai.com/v1</code>。</template></a-form-item><a-form-item label="API Key"><a-input v-model:value="form.secretRef" type="password" placeholder="请输入模型服务商 API Key"/><template #extra>API Key 会加密保存，列表不会显示明文；编辑时留空表示保持原值。</template></a-form-item>
    <a-row :gutter="16"><a-col :span="8"><a-form-item label="温度"><a-input-number v-model:value="form.temperature" :min="0" :max="2" :step="0.1" style="width:100%"/></a-form-item></a-col><a-col :span="8"><a-form-item label="超时秒数"><a-input-number v-model:value="form.timeoutSeconds" :min="1" :max="600" style="width:100%"/></a-form-item></a-col><a-col :span="8"><a-form-item label="重试次数"><a-input-number v-model:value="form.maxRetries" :min="0" :max="5" style="width:100%"/></a-form-item></a-col></a-row>
  </a-form></a-modal>
</template>
