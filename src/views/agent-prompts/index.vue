<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { message, Modal } from "ant-design-vue";
import { createPrompt, editPrompt, listPrompts, listPromptVersions, restorePrompt, setPromptAvailability, type AgentPrompt } from "@/api/agent-prompts";
import { usePermission } from "@/composables/permission";

const { can } = usePermission();
const prompts = ref<AgentPrompt[]>([]);
const search = ref("");
const status = ref("");
const loading = ref(false);
const loadFailed = ref(false);
const filtered = computed(() => prompts.value.filter(prompt =>
  (!status.value || prompt.status === status.value) &&
  [prompt.name, prompt.code, prompt.description].some(value => value?.toLowerCase().includes(search.value.trim().toLowerCase()) || !search.value.trim())
));
const editorOpen = ref(false);
const editing = ref<AgentPrompt>();
const saving = ref(false);
const form = ref({ code: "", name: "", description: "", content: "" });
const editAllowed = computed(() => can(editing.value ? "iac:prompt:update" : "iac:prompt:create"));
const historyOpen = ref(false);
const historyLoading = ref(false);
const historyFailed = ref(false);
const historyPrompt = ref<AgentPrompt>();
const revisions = ref<AgentPrompt[]>([]);
let historyRequest = 0;

async function refresh() {
  loading.value = true;
  loadFailed.value = false;
  try { prompts.value = await listPrompts(); }
  catch { loadFailed.value = true; }
  finally { loading.value = false; }
}

function openEditor(prompt?: AgentPrompt) {
  editing.value = prompt;
  form.value = {
    code: prompt?.code ?? "", name: prompt?.name ?? "",
    description: prompt?.description ?? "", content: prompt?.content ?? "",
  };
  editorOpen.value = true;
}

async function save() {
  if (saving.value || !editAllowed.value) return;
  const { code, name, description, content } = form.value;
  if (!name.trim() || !content.trim()) {
    message.warning("请填写提示词名称和正文");
    return;
  }
  if (!editing.value && !/^[A-Z][A-Z0-9_]{1,63}$/.test(code.trim())) {
    message.warning("编码须以大写字母开头，共 2–64 位，仅允许大写字母、数字和下划线");
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await editPrompt(editing.value.id, { name, description, content, expectedVersion: editing.value.versionNo });
    } else {
      await createPrompt({ code: code.trim(), name, description, content });
    }
    editorOpen.value = false;
    message.success("提示词已保存");
    await refresh();
  } catch {
    message.error("保存失败。若提示词已被更新，请关闭编辑并刷新列表后重试。");
  } finally { saving.value = false; }
}

function toggle(prompt: AgentPrompt) {
  const enabled = prompt.status !== "ENABLED";
  Modal.confirm({
    title: enabled ? "启用此提示词？" : "停用此提示词？",
    content: enabled ? "启用后可在智能体草稿中选用。" : "停用后将从草稿选项中移除，已保存的智能体正文不受影响。",
    async onOk() {
      try {
        await setPromptAvailability(prompt.id, prompt.versionNo, enabled);
        await refresh();
      } catch {
        message.error("状态更新失败，请刷新列表后重试");
      }
    },
  });
}

async function viewHistory(prompt: AgentPrompt) {
  const request = ++historyRequest;
  historyPrompt.value = prompt;
  historyOpen.value = true;
  historyLoading.value = true;
  historyFailed.value = false;
  revisions.value = [];
  try {
    const result = await listPromptVersions(prompt.id);
    if (request === historyRequest) revisions.value = result;
  } catch {
    if (request === historyRequest) historyFailed.value = true;
  } finally {
    if (request === historyRequest) historyLoading.value = false;
  }
}

function restore(revision: AgentPrompt) {
  const prompt = historyPrompt.value;
  if (!prompt || !can("iac:prompt:restore")) return;
  Modal.confirm({
    title: `恢复 V${revision.versionNo} 的内容？`,
    content: "恢复会创建一个新版本，保留当前启用状态和全部历史。",
    async onOk() {
      try {
        await restorePrompt(prompt.id, revision.versionNo, prompt.versionNo);
        await refresh();
        const current = prompts.value.find(item => item.id === prompt.id);
        if (historyOpen.value && historyPrompt.value?.id === prompt.id && current) await viewHistory(current);
        message.success("已将历史内容保存为新版本");
      } catch {
        message.error("恢复失败，请刷新列表后重试");
      }
    },
  });
}

onMounted(refresh);
</script>

<template>
  <section class="page-intro">
    <div><h2>提示词管理</h2><p>维护可复用的系统提示词，供智能体草稿选用。</p></div>
    <a-button v-if="can('iac:prompt:create')" type="primary" @click="openEditor()">新建提示词</a-button>
  </section>
  <a-card :bordered="false">
    <div class="prompt-filters" role="group" aria-label="提示词查询条件">
      <a-input-search class="prompt-search" v-model:value="search" allow-clear
        placeholder="搜索名称、编码或说明" aria-label="搜索提示词" />
      <a-select class="prompt-status" v-model:value="status" aria-label="提示词状态">
        <a-select-option value="">全部状态</a-select-option>
        <a-select-option value="ENABLED">已启用</a-select-option>
        <a-select-option value="DISABLED">已停用</a-select-option>
      </a-select>
      <a-button :loading="loading" @click="refresh">刷新</a-button>
    </div>
    <a-alert v-if="loadFailed" class="prompt-load-error" type="error" show-icon message="提示词加载失败，请刷新重试。" />
    <a-table :data-source="filtered" :loading="loading" :pagination="{ pageSize: 10 }" :scroll="{ x: 760 }" row-key="id">
      <a-table-column title="名称" data-index="name" />
      <a-table-column title="编码" data-index="code" />
      <a-table-column title="说明" data-index="description" ellipsis />
      <a-table-column title="版本" :width="85"><template #default="{ record }">V{{ record.versionNo }}</template></a-table-column>
      <a-table-column title="状态" :width="100">
        <template #default="{ record }"><a-tag :color="record.status === 'ENABLED' ? 'success' : 'default'">{{ record.status === 'ENABLED' ? '已启用' : '已停用' }}</a-tag></template>
      </a-table-column>
      <a-table-column title="操作" :width="195">
        <template #default="{ record }">
          <a-button type="link" size="small" @click="openEditor(record)">{{ can('iac:prompt:update') ? '编辑' : '查看' }}</a-button>
          <a-button v-if="can('iac:prompt:versions')" type="link" size="small" @click="viewHistory(record)">历史</a-button>
          <a-button v-if="can('iac:prompt:availability')" type="link" size="small" @click="toggle(record)">{{ record.status === 'ENABLED' ? '停用' : '启用' }}</a-button>
        </template>
      </a-table-column>
    </a-table>
  </a-card>

  <a-modal v-model:open="editorOpen" :title="editing ? `${editAllowed ? '编辑' : '查看'}提示词 · V${editing.versionNo}` : '新建提示词'"
    width="min(720px, 94vw)" :footer="editAllowed ? undefined : null" :confirm-loading="saving" ok-text="保存" @ok="save">
    <a-form layout="vertical" :disabled="!editAllowed || saving">
      <a-form-item label="名称" required><a-input v-model:value="form.name" :maxlength="128" /></a-form-item>
      <a-form-item label="编码" required><a-input v-model:value="form.code" :disabled="Boolean(editing)" :maxlength="64" placeholder="例如 REVIEW_ASSISTANT" /></a-form-item>
      <a-form-item label="说明"><a-input v-model:value="form.description" :maxlength="500" /></a-form-item>
      <a-form-item label="系统提示词正文" required><a-textarea v-model:value="form.content" :rows="9" :maxlength="8000" show-count /></a-form-item>
    </a-form>
  </a-modal>
  <a-modal v-model:open="historyOpen" :title="`版本历史 · ${historyPrompt?.name ?? ''}`" width="min(740px, 94vw)" :footer="null">
    <a-spin :spinning="historyLoading">
      <a-alert v-if="historyFailed" show-icon type="error" message="版本历史加载失败" />
      <a-empty v-else-if="!historyLoading && !revisions.length" description="暂无版本" />
      <div v-else class="history-scroll">
        <a-collapse>
          <a-collapse-panel v-for="revision in revisions" :key="revision.versionNo" :header="`V${revision.versionNo} · ${revision.name}`">
            <p v-if="revision.description">{{ revision.description }}</p>
            <pre>{{ revision.content }}</pre>
            <a-button v-if="can('iac:prompt:restore') && revision.versionNo !== historyPrompt?.versionNo" @click="restore(revision)">恢复此版本</a-button>
          </a-collapse-panel>
        </a-collapse>
      </div>
    </a-spin>
  </a-modal>
</template>

<style scoped>
.prompt-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 16px; }
.prompt-search { flex: 0 1 280px; min-width: 0; max-width: 100%; }
.prompt-status { width: 120px; flex: 0 0 auto; }
.prompt-load-error { margin-bottom: 16px; }
.history-scroll { max-height: 60vh; overflow: auto; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
