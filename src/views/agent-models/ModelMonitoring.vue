<script setup lang="ts">
import { queryAgentExecutions, queryAgentFailures, type AgentExecution, type AgentFailurePage } from "@/api/agent-sessions";
import { usePermission } from "@/composables/permission";
import AgentMonitoringTrends from "./AgentMonitoringTrends.vue";
import AgentExecutionDetails from "@/views/agents/AgentExecutionDetails.vue";
import { useRoute } from "vue-router";
import { computed, onMounted, ref, watch } from "vue";
import {
  getRuntimeMonitoring, listAgents, type IqcModelProfile, type RuntimeMonitoringFilters,
  type RuntimeMonitoringReport, type RuntimeMonitoringRow,
} from "@/api/config";

const props = defineProps<{ profiles?: IqcModelProfile[]; agentOnly?: boolean }>();
const kind = ref<RuntimeMonitoringFilters["kind"]>(props.agentOnly ? "agent" : "model");
const route = useRoute();
const agentId = ref<string>();
const version = ref<number>();
watch(() => route.query.agentId, value => {
  if (!props.agentOnly) return;
  agentId.value = typeof value === "string" ? value : undefined;
  version.value = undefined;
}, { immediate: true });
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
let failureRequestNumber = 0;
let detailRequestNumber = 0;
const { can } = usePermission();
const failureOpen = ref(false);
const failureBusy = ref(false);
const failureError = ref(false);
const failurePage = ref<AgentFailurePage>();
const detailOpen = ref(false);
const detailBusy = ref(false);
const detailError = ref(false);
const execution = ref<AgentExecution>();

async function showFailures(current = 1) {
  const request = ++failureRequestNumber;
  failureOpen.value = true;
  failureBusy.value = true;
  failureError.value = false;
  try {
    const data = await queryAgentFailures({
      failureWindow: window.value, source: source.value === "connection" ? "business" : source.value,
      agentId: agentId.value, version: version.value ?? undefined, current, size: 10,
    });
    if (request === failureRequestNumber) failurePage.value = data;
  } catch {
    if (request === failureRequestNumber) {
      failureError.value = true;
      failurePage.value = undefined;
    }
  } finally {
    if (request === failureRequestNumber) failureBusy.value = false;
  }
}

async function showExecution(requestId: string) {
  const request = ++detailRequestNumber;
  execution.value = undefined;
  detailError.value = false;
  detailBusy.value = true;
  detailOpen.value = true;
  try {
    const data = await queryAgentExecutions({ requestId, current: 1, size: 1 });
    if (request === detailRequestNumber) execution.value = data.records[0];
  } catch {
    if (request === detailRequestNumber) detailError.value = true;
  } finally {
    if (request === detailRequestNumber) detailBusy.value = false;
  }
}

watch([kind, window, source, agentId, version], () => {
  failureRequestNumber++;
  detailRequestNumber++;
  failureOpen.value = false;
  detailOpen.value = false;
  failurePage.value = undefined;
});

const sources = computed(() => [
  { value: "business", label: "业务调用" },
  { value: "debug", label: "智能体调试" },
  ...(kind.value === "model" ? [{ value: "connection", label: "连接测试" }] : []),
  { value: "all", label: "全部来源" },
]);
const trendOptions = [
  { value: "count", label: "调用量" }, { value: "errors", label: "异常数" },
  { value: "tokens", label: "已上报 Token" }, { value: "inputTokens", label: "输入 Token" },
  { value: "outputTokens", label: "输出 Token" }, { value: "meanMillis", label: "平均耗时" },
  { value: "p95Millis", label: "P95 耗时" },
];

function name(asset: string) {
  if (asset === "unattributed") return "未归属";
  return (kind.value === "model" ? props.profiles?.find(profile => profile.id === asset)?.name : agentNames.value[asset]) || asset;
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
    const data = await getRuntimeMonitoring({ kind: kind.value, window: window.value, source: source.value, trend: trend.value, ...(kind.value === "agent" && agentId.value ? { agentId: agentId.value, version: version.value } : {}) });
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
}, { immediate: true });
watch([kind, window, source, trend, agentId, version], refresh);
onMounted(refresh);
</script>

<template>
  <a-card :title="agentOnly ? '智能体监控' : '运行监控'" :bordered="false" class="runtime-monitoring">
    <template #extra><a-button :loading="loading" @click="refresh">刷新</a-button></template>
    <a-tabs v-if="!agentOnly" v-model:active-key="kind">
      <a-tab-pane key="model" tab="模型统计" />
      <a-tab-pane key="agent" tab="智能体统计" />
    </a-tabs>
    <a-space wrap class="monitoring-filters">
      <a-select v-model:value="window" aria-label="时间范围" :options="[
        { value: '1h', label: '最近 1 小时' }, { value: '24h', label: '最近 24 小时' }, { value: '7d', label: '最近 7 天' },
      ]" />
      <a-select v-model:value="source" aria-label="调用来源" :options="sources" />
      <a-select v-if="kind === 'model'" v-model:value="trend" aria-label="趋势指标" :options="trendOptions" />
      <a-select v-if="kind === 'agent'" v-model:value="agentId" allow-clear show-search option-filter-prop="label"
        aria-label="智能体" placeholder="全部智能体" style="min-width: 160px"
        :options="Object.entries(agentNames).map(([id, label]) => ({ value: id, label }))" @change="version = undefined" />
      <a-input-number v-if="kind === 'agent' && agentId" v-model:value="version" :min="1" :precision="0"
        aria-label="版本号" placeholder="全部版本" />
      <a-input-search v-model:value="search" aria-label="筛选资产统计" allow-clear placeholder="按名称、ID 或版本筛选表格" />
    </a-space>
    <a-alert v-if="failed" type="error" show-icon message="运行监控数据暂不可用，请刷新重试。" />
    <a-spin v-else :spinning="loading">
      <a-alert v-if="kind === 'agent' && report?.totals && report.totals.targets == null"
        type="warning" show-icon message="Prometheus 当前没有 IAC 采集目标，统计可能缺失。" />
      <a-alert v-else-if="kind === 'agent' && report?.totals?.targets != null
        && (report.totals.targetsUp ?? 0) < report.totals.targets"
        type="warning" show-icon
        :message="`IAC 采集目标在线 ${report.totals.targetsUp ?? 0}/${report.totals.targets}，统计可能不完整。`" />
      <dl v-if="kind === 'agent' && report?.totals" class="monitoring-summary">
        <div><dt>调用次数</dt><dd>{{ number(report.totals.count) }}</dd></div>
        <div>
          <dt>异常数</dt>
          <dd>
            <a-button v-if="(report.totals.errors ?? 0) > 0 && can('iac:agent-session:execution-query')"
              type="link" class="failure-count" @click="showFailures()">{{ number(report.totals.errors) }}</a-button>
            <template v-else>{{ number(report.totals.count == null ? undefined : report.totals.errors ?? 0) }}</template>
          </dd>
        </div>
        <div><dt>异常率</dt><dd>{{ ratio(report.totals.errors, report.totals.count) }}</dd></div>
        <div>
          <dt>已上报总 Token</dt><dd>{{ tokenTotal(report.totals) }}</dd>
          <small>输入 {{ tokenCount(report.totals.inputTokens) }} · 输出 {{ tokenCount(report.totals.outputTokens) }}</small>
          <small>用量完整率 {{ ratio(report.totals.completeUsage, report.totals.attempts) }}</small>
        </div>
        <div><dt>平均耗时</dt><dd>{{ milliseconds(report.totals.meanMillis) }}</dd></div>
        <div><dt>P95 耗时</dt><dd>{{ milliseconds(report.totals.p95Millis) }}</dd></div>
      </dl>
      <AgentMonitoringTrends v-if="kind === 'agent' && report?.trends" :trends="report.trends" />
      <div v-else-if="report && hasTrend" class="trend">
        <div class="trend-title">{{ trendOptions.find(option => option.value === trend)?.label }}趋势</div>
        <div class="trend-bars" role="list" aria-label="跨实例时间分桶趋势">
          <div v-for="point in report.points" :key="point.time" class="trend-slot" role="listitem"
            :aria-label="`${timeline.format(point.time * 1000)} ${trend.endsWith('Millis') ? milliseconds(point.value) : number(point.value)}`">
            <a-tooltip :title="`${timeline.format(point.time * 1000)} · ${trend.endsWith('Millis') ? milliseconds(point.value) : number(point.value)}`">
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
      <a-empty v-if="report && !rows.length" :description="kind === 'agent' && report.totals?.targetsUp ? '当前筛选范围内暂无调用样本' : '当前筛选范围内暂无统计'" />
      <a-table v-if="rows.length" :data-source="rows" :row-key="(row: RuntimeMonitoringRow) => row.asset + ':' + row.version"
        :scroll="{ x: 1060 }" size="small">
        <a-table-column :title="kind === 'model' ? '模型' : '智能体'">
          <template #default="{ record }">{{ name(record.asset) }}</template>
        </a-table-column>
        <a-table-column v-if="kind === 'agent'" title="版本">
          <template #default="{ record }">{{ record.version === 'none' ? '—' : record.version }}</template>
        </a-table-column>
        <a-table-column :title="kind === 'model' ? '模型尝试' : '智能体运行'"
          :sorter="(a: RuntimeMonitoringRow, b: RuntimeMonitoringRow) => (a.stats.count ?? 0) - (b.stats.count ?? 0)">
          <template #default="{ record }">{{ number(record.stats.count) }}</template>
        </a-table-column>
        <a-table-column :title="kind === 'model' ? '备用尝试' : '关联模型尝试'">
          <template #default="{ record }">{{ number((kind === 'model' ? record.stats.fallback : record.stats.attempts) ?? 0) }}</template>
        </a-table-column>
        <a-table-column title="异常数" :sorter="(a: RuntimeMonitoringRow, b: RuntimeMonitoringRow) => (a.stats.errors ?? 0) - (b.stats.errors ?? 0)">
          <template #default="{ record }">{{ number(record.stats.errors ?? 0) }}</template>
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
        <a-table-column title="已上报总 Token"
          :sorter="(a: RuntimeMonitoringRow, b: RuntimeMonitoringRow) =>
            (a.stats.inputTokens ?? 0) + (a.stats.outputTokens ?? 0) -
            (b.stats.inputTokens ?? 0) - (b.stats.outputTokens ?? 0)">
          <template #default="{ record }">{{ tokenTotal(record.stats) }}</template>
        </a-table-column>
        <a-table-column title="用量完整率">
          <template #default="{ record }">{{ ratio(record.stats.completeUsage, kind === 'model' ? record.stats.count : record.stats.attempts) }}</template>
        </a-table-column>
        <a-table-column title="平均耗时">
          <template #default="{ record }">{{ milliseconds(record.stats.meanMillis) }}</template>
        </a-table-column>
        <a-table-column title="P95 耗时"
          :sorter="(a: RuntimeMonitoringRow, b: RuntimeMonitoringRow) => (a.stats.p95Millis ?? -1) - (b.stats.p95Millis ?? -1)">
          <template #default="{ record }">{{ milliseconds(record.stats.p95Millis) }}</template>
        </a-table-column>
      </a-table>
    </a-spin>
  </a-card>
  <a-modal v-model:open="failureOpen" title="异常调用" :footer="null" width="min(920px, 94vw)">
    <p>按请求开始时间筛选，仅显示当前账号可查看且仍保留的记录。</p>
    <a-alert v-if="failureError" type="error" show-icon message="无法加载异常调用记录。" />
    <a-table v-else :loading="failureBusy" :data-source="failurePage?.records ?? []" :pagination="false"
      :scroll="{ x: 680 }" row-key="requestId" size="small">
      <a-table-column title="请求 ID">
        <template #default="{ record }"><a-button type="link" @click="showExecution(record.requestId)">{{ record.requestId }}</a-button></template>
      </a-table-column>
      <a-table-column title="开始时间" data-index="startedTime" />
      <a-table-column title="智能体和版本">
        <template #default="{ record }">{{ name(record.agentId || "unattributed") }} · {{ record.versionNo ?? "—" }}</template>
      </a-table-column>
      <a-table-column title="错误码" data-index="errorCode" />
      <a-table-column title="耗时">
        <template #default="{ record }">{{ milliseconds(record.durationMs) }}</template>
      </a-table-column>
    </a-table>
    <a-pagination v-if="failurePage && failurePage.total > failurePage.size" :current="failurePage.current"
      :page-size="failurePage.size" :total="failurePage.total" :show-size-changer="false" @change="showFailures" />
  </a-modal>
  <a-modal v-model:open="detailOpen" title="执行明细" :footer="null" width="min(760px, 94vw)">
    <a-alert v-if="detailError" type="error" show-icon message="无法加载执行明细。" />
    <a-spin v-else :spinning="detailBusy">
      <AgentExecutionDetails v-if="execution" :execution="execution" />
      <a-empty v-else-if="!detailBusy" description="当前账号下无可查看的执行明细" />
    </a-spin>
  </a-modal>
</template>

<style scoped>
.runtime-monitoring, .monitoring-filters { margin-bottom: 16px; }
.monitoring-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr)); gap: 12px; }
.monitoring-summary > div { padding: 12px; border: 1px solid var(--border-color, #d9d9d9); border-radius: 6px; }
.failure-count { padding: 0; height: auto; font-size: inherit; }
.monitoring-summary small { display: block; color: var(--text-secondary, #666); }
.monitoring-summary dd { margin: 4px 0 0; font-size: 22px; }
.trend { margin: 8px 0 20px; }
.trend-title { font-weight: 600; margin-bottom: 8px; }
.trend-bars { display: flex; gap: 3px; height: 80px; border-bottom: 1px solid #d9d9d9; }
.trend-slot { display: flex; flex: 1; min-width: 0; align-items: end; }
.trend-bar { width: 100%; background: #1677ff; border-radius: 2px 2px 0 0; }
.trend-bar.missing { background: #d9d9d9; }
.trend-axis { display: flex; justify-content: space-between; margin-top: 4px; color: #595959; font-size: 12px; }
</style>
