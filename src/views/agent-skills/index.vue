<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Modal, message, type UploadChangeParam } from "ant-design-vue";
import AgentAssetUsage from "@/components/AgentAssetUsage.vue";
import AgentAssetHistory from "@/components/AgentAssetHistory.vue";
import { disableSkill, enableSkill, getSkillVersion, importSkillPackage, listSkills, type IqcSkill, type SkillPackageDetail as SkillPackage } from "@/api/config";
import { usePermission } from "@/composables/permission";
import SkillPackageDetail from "./SkillPackageDetail.vue";

const { can } = usePermission();
const search = ref("");
const statusFilter = ref("");
const skills = ref<IqcSkill[]>([]);
const loading = ref(false);
const filteredItems = computed(() => skills.value.filter(item =>
  (!statusFilter.value || item.status === statusFilter.value) &&
  `${item.name} ${item.description || ""}`.toLowerCase().includes(search.value.trim().toLowerCase())));

const importOpen = ref(false);
const zipFile = ref<File>();
const preview = ref<SkillPackage>();
const importError = ref("");
const importPending = ref<"preview" | "commit">();
const detailOpen = ref(false);
const detailPending = ref(false);
const detailError = ref("");
const detail = ref<SkillPackage>();
let detailRequest = 0;

function errorText(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function refresh() {
  loading.value = true;
  try {
    skills.value = await listSkills();
  } catch {
    message.error("Skill 列表加载失败");
  } finally {
    loading.value = false;
  }
}

function openImport() {
  zipFile.value = undefined;
  preview.value = undefined;
  importError.value = "";
  importOpen.value = true;
}

function selectArchive(info: UploadChangeParam) {
  preview.value = undefined;
  importError.value = "";
  const file = info.fileList[0]?.originFileObj;
  zipFile.value = file?.name.toLowerCase().endsWith(".zip") ? file : undefined;
  if (file && !zipFile.value) importError.value = "请选择 ZIP 压缩包";
}

async function submitArchive(mode: "preview" | "commit") {
  const file = zipFile.value;
  if (!file || importPending.value || !can("iqc:skill:manage")) return;
  if (mode === "commit" && !preview.value) return;
  importPending.value = mode;
  importError.value = "";
  if (mode === "preview") preview.value = undefined;
  try {
    const result = await importSkillPackage(file, mode === "preview");
    if (mode === "preview") {
      preview.value = result;
    } else {
      importOpen.value = false;
      message.success(`已导入 ${result.name} · V${result.versionNo}`);
      await refresh();
    }
  } catch (error) {
    importError.value = errorText(error, mode === "preview" ? "无法预览 Skill 包" : "导入失败");
  } finally {
    importPending.value = undefined;
  }
}

async function viewVersion(skill: IqcSkill, versionNo = skill.versionNo) {
  const request = ++detailRequest;
  detailOpen.value = true;
  detailPending.value = true;
  detail.value = undefined;
  detailError.value = "";
  try {
    const result = await getSkillVersion(skill.id, versionNo);
    if (request === detailRequest) detail.value = result;
  } catch (error) {
    if (request === detailRequest) detailError.value = errorText(error, "Skill 详情加载失败");
  } finally {
    if (request === detailRequest) detailPending.value = false;
  }
}

function changeStatus(skill: IqcSkill) {
  const enabling = skill.status === "DISABLED";
  Modal.confirm({
    title: `${enabling ? "启用" : "停用"} Skill`,
    content: enabling ? "启用后可被智能体的新版本引用。" : "停用后，新智能体版本无法引用该 Skill，已冻结的快照可继续使用。",
    async onOk() {
      if (enabling) await enableSkill(skill.id);
      else await disableSkill(skill.id);
      message.success("状态已更新");
      await refresh();
    },
  });
}

onMounted(refresh);
</script>

<template>
  <section class="page-intro">
    <div><h2>Skills 管理</h2><p>导入和查看智能体使用的 Skill 目录包。</p></div>
    <a-button v-if="can('iqc:skill:manage')" type="primary" @click="openImport">导入 Skill</a-button>
  </section>
  <a-card :bordered="false">
    <div class="filters" role="group" aria-label="查询条件">
      <a-input-search class="filter-search" v-model:value="search" allow-clear placeholder="搜索名称、说明" />
      <a-select v-model:value="statusFilter" class="filter-status">
        <a-select-option value="">全部状态</a-select-option>
        <a-select-option value="ENABLED">启用</a-select-option>
        <a-select-option value="DISABLED">停用</a-select-option>
      </a-select>
    </div>
    <a-table :data-source="filteredItems" :loading="loading" row-key="id" :pagination="{ pageSize: 10 }" :scroll="{ x: 900 }">
      <a-table-column title="名称" data-index="name" :width="180" />
      <a-table-column title="说明" data-index="description" />
      <a-table-column title="版本" data-index="versionNo" :width="80" />
      <a-table-column title="状态" :width="90">
        <template #default="{ record }">
          <a-tag :color="record.status === 'ENABLED' ? 'green' : 'default'">{{ record.status === 'ENABLED' ? "启用" : "停用" }}</a-tag>
        </template>
      </a-table-column>
      <a-table-column title="操作" :width="300" fixed="right">
        <template #default="{ record }">
          <a-button type="link" @click="viewVersion(record)">查看详情</a-button>
          <AgentAssetUsage :asset-id="record.id" kind="skill" />
          <AgentAssetHistory :asset-id="record.id" kind="skill" @changed="refresh" @view-version="viewVersion(record, $event)" />
          <a-button v-if="can('iqc:skill:manage')" type="link" :danger="record.status === 'ENABLED'" @click="changeStatus(record)">
            {{ record.status === "ENABLED" ? "停用" : "启用" }}
          </a-button>
        </template>
      </a-table-column>
    </a-table>
  </a-card>
  <a-modal v-model:open="importOpen" title="导入 Skill" width="min(900px, calc(100vw - 32px))"
    :body-style="{ maxHeight: '65vh', overflowY: 'auto' }" :mask-closable="!importPending"
    :keyboard="!importPending" :closable="!importPending">
    <a-upload-dragger accept=".zip,application/zip" :before-upload="() => false" :max-count="1"
      :show-upload-list="false" :disabled="Boolean(importPending)" @change="selectArchive">
      <p>{{ zipFile ? zipFile.name : "选择或拖入 ZIP 压缩包" }}</p>
      <p class="ant-upload-hint">每个 ZIP 包包含一个带 SKILL.md 的 Skill 目录。导入同名 Skill 会生成新版本。</p>
    </a-upload-dragger>
    <a-alert v-if="importError" class="package-preview" type="error" show-icon :message="importError" />
    <div v-if="preview" class="package-preview"><SkillPackageDetail :detail="preview" preview /></div>
    <template #footer>
      <a-button :disabled="Boolean(importPending)" @click="importOpen = false">取消</a-button>
      <a-button :disabled="!zipFile || importPending === 'commit'" :loading="importPending === 'preview'" @click="submitArchive('preview')">校验并预览</a-button>
      <a-button type="primary" :disabled="!preview || importPending === 'preview'" :loading="importPending === 'commit'" @click="submitArchive('commit')">确认导入</a-button>
    </template>
  </a-modal>
  <a-modal v-model:open="detailOpen" title="Skill 详情" :footer="null" centered width="min(1440px, calc(100vw - 32px))"
    :body-style="{ maxHeight: '82dvh', overflowY: 'auto' }">
    <a-spin v-if="detailPending" tip="正在加载 Skill 详情">
      <div class="detail-loading" />
    </a-spin>
    <a-alert v-else-if="detailError" type="error" show-icon :message="detailError" />
    <SkillPackageDetail v-else-if="detail" :detail="detail" />
  </a-modal>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.filter-search { flex: 1 1 240px; min-width: 0; max-width: 360px; }
.filter-status { width: 160px; max-width: 100%; }
.package-preview { margin-bottom: 16px; }
.package-preview { margin-top: 16px; }
.detail-loading { min-height: 100px; }
</style>
