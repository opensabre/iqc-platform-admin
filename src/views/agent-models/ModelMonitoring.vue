<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  getRuntimeMonitoring, listAgents, type IqcModelProfile, type RuntimeMonitoringFilters,
  type RuntimeMonitoringReport, type RuntimeMonitoringRow,
} from "@/api/config";

const props = defineProps<{ profiles: IqcModelProfile[] }>();
const kind = ref<RuntimeMonitoringFilters["kind"]>("model");
const window = ref<RuntimeMonitoringFilters["window"]>("24h");
const source = ref<RuntimeMonitoringFilters["source"]>("business");
const trend = ref<RuntimeMonitoringFilters["trend"]>("count");
const search = ref("");
const loading = ref(false);
const failed = ref(false);
const report = ref<RuntimeMonitoringReport>();
const agentNames = ref<Record<string, string>>({});
const format = new Intl.NumberFormat("zh-CN");
const timeline = new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
let requestNumber = 0;

const sources = computed(() => [
  { value: "business", label: "业务调用" },
  { value: "debug", label: "智能体调试" },
  ...(kind.value === "model" ? [{ value: "connection", label: "连接测试" }] : []),
  { value: "all", label: "全部来源" },
]);
const trendOptions = [
  { value: "count", label: "调用量" }, { value: "tokens", label: "已上报 Token" }, { value: "p95Millis", label: "P95 耗时" },
];

function name(asset: string) {
  if (asset === "unattributed") return "未归属";
  return (kind.value === "model" ? props.profiles.find(profile => profile.id === asset)?.name : agentNames.value[asset]) || asset;
}

const rows = computed(() => (report.value?.rows ?? [])
  .filter(row => (row.stats.count ?? 0) > 0)
  .filter(row => `${name(row.asset)} ${row.asset} ${row.version}`.toLowerCase().includes(search.value.trim().toLowerCase()))
  .sort((left, right) => (right.stats.count ?? 0) - (left.stats.count ?? 0)));
const pointMax = computed(() => Math.max(1, ...((report.value?.points ?? []).map(point => point.value ?? 0))));
const hasTrend = computed(() => report.value?.points.some(point => point.value !== null));

function number(value?: number | null) {
  return value == null ? "—" : format.format(Math.round(value));
}

function ratio(value?: number, total?: number) {
  if (!total) return "—";
  return `${Math.min(100, 100 * (value ?? 0) / total).toFixed(1)}%`;
}

function milliseconds(value?: number | null) {
  return value == null ? "—" : `${number(value)} ms`;
}

function tokenCount(value?: number) {
  return value == null ? "未知" : number(value);
}

function tokenTotal({ inputTokens, outputTokens }: RuntimeMonitoringRow["stats"]) {
  return tokenCount(inputTokens == null && outputTokens == null ? undefined : (inputTokens ?? 0) + (outputTokens ?? 0));
}

async function refresh() {
  const current = ++requestNumber;
  loading.value = true;
  failed.value = false;
  report.value = undefined;
  try {
    const data = await getRuntimeMonitoring({ kind: kind.value, window: window.value, source: source.value, trend: trend.value });
    if (current === requestNumber) report.value = data;
  } catch {
    if (current === requestNumber) failed.value = true;
  } finally {
    if (current === requestNumber) loading.value = false;
  }
}

watch(kind, async value => {
  search.value = "";
  if (source.value === "connection") source.value = "business";
  if (value === "agent" && !Object.keys(agentNames.value).length) {
    try {
      agentNames.value = Object.fromEntries((await listAgents()).map(agent => [agent.id, agent.name]));
    } catch {
      // Asset IDs remain available for historical or inaccessible assets.
    }
  }
});
watch([kind, window, source, trend], refresh);
onMounted(refresh);
</script>

<template>
  <a-card title="运行监控" :bordered="false" class="runtime-monitoring">
    <template #extra><a-button :loading="loading" @click="refresh">刷新</a-button></template>
    <a-tabs v-model:active-key="kind">
      <a-tab-pane key="model" tab="模型统计" />
      <a-tab-pane key="agent" tab="智能体统计" />
    </a-tabs>
    <a-space wrap class="monitoring-filters">
      <a-select v-model:value="window" aria-label="时间范围" :options="[
        { value: '1h', label: '最近 1 小时' }, { value: '24h', label: '最近 24 小时' }, { value: '7d', label: '最近 7 天' },
      ]" />
      <a-select v-model:value="source" aria-label="调用来源" :options="sources" />
      <a-select v-model:value="trend" aria-label="趋势指标" :options="trendOptions" />
      <a-input-search v-model:value="search" aria-label="筛选资产统计" allow-clear placeholder="按名称、ID 或版本筛选表格" />
    </a-space>
    <a-alert v-if="failed" type="error" show-icon message="运行监控数据暂不可用，请刷新重试。" />
    <a-spin v-else :spinning="loading">
      <div v-if="report && hasTrend" class="trend">
        <div class="trend-title">{{ trendOptions.find(option => option.value === trend)?.label }}趋势</div>
        <div class="trend-bars" role="list" aria-label="跨实例时间分桶趋势">
          <div v-for="point in report.points" :key="point.time" class="trend-slot" role="listitem"
            :aria-label="`${timeline.format(point.time * 1000)} ${trend === 'p95Millis' ? milliseconds(point.value) : number(point.value)}`">
            <a-tooltip :title="`${timeline.format(point.time * 1000)} · ${trend === 'p95Millis' ? milliseconds(point.value) : number(point.value)}`">
              <div class="trend-bar" :class="{ missing: point.value == null }"
                :style="{ height: `${Math.max(2, 100 * (point.value ?? 0) / pointMax)}%` }" />
            </a-tooltip>
          </div>
        </div>
        <div class="trend-axis">
          <span>{{ timeline.format(report.points[0]!.time * 1000) }}</span>
          <span>{{ timeline.format(report.points[report.points.length - 1]!.time * 1000) }}</span>
        </div>
      </div>
      <a-empty v-if="report && !rows.length" description="当前筛选范围内暂无统计" />
      <a-table v-if="rows.length" :data-source="rows" :row-key="(row: RuntimeMonitoringRow) => row.asset + ':' + row.version"
        :scroll="{ x: 1060 }" size="small">
        <a-table-column :title="kind === 'model' ? '模型' : '智能体'">
          <template #default="{ record }">{{ name(record.asset) }}</template>
        </a-table-column>
        <a-table-column v-if="kind === 'agent'" title="版本">
          <template #default="{ record }">{{ record.version === 'none' ? '—' : record.version }}</template>
        </a-table-column>
        <a-table-column :title="kind === 'model' ? '模型尝试' : '智能体运行'">
          <template #default="{ record }">{{ number(record.stats.count) }}</template>
        </a-table-column>
        <a-table-column :title="kind === 'model' ? '备用尝试' : '关联模型尝试'">
          <template #default="{ record }">{{ number((kind === 'model' ? record.stats.fallback : record.stats.attempts) ?? 0) }}</template>
        </a-table-column>
        <a-table-column title="成功率">
          <template #default="{ record }">{{ ratio(record.stats.success, record.stats.count) }}</template>
        </a-table-column>
        <a-table-column title="输入 Token">
          <template #default="{ record }">{{ tokenCount(record.stats.inputTokens) }}</template>
        </a-table-column>
        <a-table-column title="输出 Token">
          <template #default="{ record }">{{ tokenCount(record.stats.outputTokens) }}</template>
        </a-table-column>
        <a-table-column title="已上报总 Token">
          <template #default="{ record }">{{ tokenTotal(record.stats) }}</template>
        </a-table-column>
        <a-table-column title="用量完整率">
          <template #default="{ record }">{{ ratio(record.stats.completeUsage, kind === 'model' ? record.stats.count : record.stats.attempts) }}</template>
        </a-table-column>
        <a-table-column title="平均耗时">
          <template #default="{ record }">{{ milliseconds(record.stats.meanMillis) }}</template>
        </a-table-column>
        <a-table-column title="P95 耗时">
          <template #default="{ record }">{{ milliseconds(record.stats.p95Millis) }}</template>
        </a-table-column>
      </a-table>
    </a-spin>
  </a-card>
</template>

<style scoped>
.runtime-monitoring, .monitoring-filters { margin-bottom: 16px; }
.trend { margin: 8px 0 20px; }
.trend-title { font-weight: 600; margin-bottom: 8px; }
.trend-bars { display: flex; gap: 3px; height: 80px; border-bottom: 1px solid #d9d9d9; }
.trend-slot { display: flex; flex: 1; min-width: 0; align-items: end; }
.trend-bar { width: 100%; background: #1677ff; border-radius: 2px 2px 0 0; }
.trend-bar.missing { background: #d9d9d9; }
.trend-axis { display: flex; justify-content: space-between; margin-top: 4px; color: #595959; font-size: 12px; }
</style>
