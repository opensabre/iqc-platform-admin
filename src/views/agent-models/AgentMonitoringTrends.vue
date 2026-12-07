<script setup lang="ts">
import { computed } from "vue";
import type { RuntimeMonitoringReport } from "@/api/config";

const props = defineProps<{ trends: NonNullable<RuntimeMonitoringReport["trends"]> }>();
const panels = [
  { title: "调用与异常", unit: "", first: "count", second: "errors", labels: ["调用", "异常"] },
  { title: "Token 用量", unit: "", first: "inputTokens", second: "outputTokens", labels: ["输入", "输出"] },
  { title: "响应时间", unit: " ms", first: "meanMillis", second: "p95Millis", labels: ["平均", "P95"] },
] as const;
const clock = new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const number = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 });

const charts = computed(() => panels.map(panel => {
  const first = props.trends[panel.first] ?? [];
  const second = new Map(props.trends[panel.second]?.map(point => [point.time, point.value]));
  const buckets = first.map(({ time, value }) => ({ time, values: [value, second.get(time) ?? null] }));
  const max = Math.max(1, ...buckets.flatMap(bucket => bucket.values.map(value => value ?? 0)));
  return { ...panel, buckets, max, available: buckets.some(bucket => bucket.values.some(value => value != null)) };
}));

function description(time: number, values: (number | null)[], labels: readonly string[], unit: string) {
  return [clock.format(time * 1000), ...values.map((value, index) =>
    `${labels[index]} ${value == null ? "无数据" : number.format(value) + unit}`)].join(" · ");
}
</script>

<template>
  <div class="agent-trends">
    <section v-for="chart in charts" :key="chart.title" class="chart" :aria-label="chart.title">
      <h3>{{ chart.title }}</h3>
      <template v-if="chart.available">
        <div class="legend">
          <span v-for="(label, index) in chart.labels" :key="label"><i :class="'series-' + index" />{{ label }}</span>
          <span class="scale">最高刻度 {{ number.format(chart.max) }}{{ chart.unit }}</span>
        </div>
        <div class="buckets" role="list" :aria-label="`${chart.title}的 24 个时间段`">
          <div v-for="bucket in chart.buckets" :key="bucket.time" class="bucket" role="listitem"
            :aria-label="description(bucket.time, bucket.values, chart.labels, chart.unit)"
            :title="description(bucket.time, bucket.values, chart.labels, chart.unit)">
            <span v-for="(value, index) in bucket.values" :key="index" :class="['bar', 'series-' + index, { missing: value == null }]"
              :style="{ height: value == null ? '2px' : `${Math.max(1, 100 * value / chart.max)}%` }" />
          </div>
        </div>
        <div class="axis">
          <span>{{ clock.format(chart.buckets[0]!.time * 1000) }}</span>
          <span>{{ clock.format(chart.buckets[chart.buckets.length - 1]!.time * 1000) }}</span>
        </div>
      </template>
      <p v-else class="axis">当前范围无可用样本</p>
    </section>
  </div>
</template>

<style scoped>
.agent-trends { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 12px; margin: 16px 0; }
.chart { min-width: 0; padding: 12px; border: 1px solid var(--border-color, #d9d9d9); border-radius: 6px; }
.chart h3 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
.legend, .axis { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; font-size: 12px; color: var(--text-secondary, #595959); }
.legend span { display: inline-flex; align-items: center; gap: 4px; }
.legend i { width: 8px; height: 8px; border-radius: 2px; }
.scale { margin-inline-start: auto; }
.buckets { height: 100px; display: grid; grid-template-columns: repeat(24, minmax(0, 1fr)); gap: 2px; margin: 8px 0 4px; border-bottom: 1px solid var(--border-color, #d9d9d9); }
.bucket { min-width: 0; display: flex; align-items: end; gap: 1px; }
.bar { flex: 1; min-width: 0; border-radius: 2px 2px 0 0; }
.series-0 { background: #1677ff; }
.series-1 { background: #ad5600; }
.bar.missing { background: #9ca3af; }
.axis { justify-content: space-between; }
</style>
