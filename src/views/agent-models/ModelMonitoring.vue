<script setup lang="ts">
import { ref } from "vue";
import { getModelAttemptStats, type ModelAttemptStats } from "@/api/config";

const loading = ref(false);
const failed = ref(false);
const rows = ref<ModelAttemptStats[]>();
const outcomes = { success: "成功", error: "失败", empty: "空响应" };

async function refresh() {
  if (loading.value) return;
  loading.value = true;
  failed.value = false;
  try {
    rows.value = await getModelAttemptStats();
  } catch {
    rows.value = undefined;
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <a-card title="模型运行统计" :bordered="false" style="margin-bottom: 16px">
    <template #extra>
      <a-button :loading="loading" @click="refresh">{{ rows ? "刷新统计" : "加载统计" }}</a-button>
    </template>
    <p>当前 IAC 实例自启动以来处理的模型调用。多实例环境中，每次查询以响应实例为准。</p>
    <a-alert v-if="failed" type="error" show-icon message="统计加载失败，请重试。" />
    <a-empty v-else-if="rows?.length === 0" description="本实例暂无模型调用记录" />
    <a-table v-else-if="rows?.length" :data-source="rows" :row-key="(row: ModelAttemptStats) => row.route + row.outcome" :pagination="false" size="small">
      <a-table-column title="路由"><template #default="{ record }">{{ record.route === "primary" ? "主模型" : "备用模型" }}</template></a-table-column>
      <a-table-column title="结果"><template #default="{ record }">{{ outcomes[record.outcome as ModelAttemptStats["outcome"]] }}</template></a-table-column>
      <a-table-column title="尝试次数" data-index="count" />
      <a-table-column title="平均耗时"><template #default="{ record }">{{ record.meanMillis.toFixed(1) }} ms</template></a-table-column>
    </a-table>
  </a-card>
</template>
