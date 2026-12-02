<script setup lang="ts">
const endpoints = [
  { method: "GET", path: "/internal/iac/agents/{id}", purpose: "读取智能体配置和当前版本信息" },
  { method: "GET", path: "/internal/iac/agents/{id}/versions/{versionNo}", purpose: "读取指定版本及其 configJson" },
  { method: "POST", path: "/internal/iac/assets/validate", purpose: "提交智能体配置，验证引用资产" },
  { method: "POST", path: "/internal/iac/assets/snapshot", purpose: "提交智能体配置，生成资产快照" },
  { method: "POST", path: "/internal/iac/model/invoke", purpose: "使用冻结版本和消息调用模型" },
];
const invocation = JSON.stringify({
  snapshot: { configJson: "<来自版本接口的原始 configJson>" },
  messages: [{ role: "user", content: "请概括这段文本。" }],
  toolsEnabled: false,
}, null, 2);
</script>

<template>
  <section class="page-intro">
    <div><h2>第三方智能体接入</h2><p>通过服务间 API 读取智能体版本和调用模型。</p></div>
  </section>
  <a-card title="接入步骤" :bordered="false">
    <ol>
      <li>由部署管理员配置调用方服务标识和内部令牌，令牌受众为 iac-platform，签发方须通过 OpenSabre 内部令牌验证，来源服务须加入 IAC 调用方允许名单。</li>
      <li>从调用方后端通过受信网络访问 IAC 应用端口（默认 8050），在 x-client-token 请求头携带内部令牌。</li>
      <li>获取指定版本，将响应 data 中的 configJson 原样放入 snapshot。模型调用要求版本配置为 3.0，且包含冻结的主模型快照。</li>
    </ol>
  </a-card>
  <a-card title="接口清单" :bordered="false" class="guide-card">
    <a-table :data-source="endpoints" row-key="path" :pagination="false" :scroll="{ x: 650 }">
      <a-table-column title="方法" data-index="method" :width="90"/>
      <a-table-column title="路径" data-index="path"/>
      <a-table-column title="用途" data-index="purpose"/>
    </a-table>
  </a-card>
  <a-card title="模型调用请求体" :bordered="false" class="guide-card">
    <pre>{{ invocation }}</pre>
    <p>请求使用 JSON。messages 支持 system、user、assistant，最多 40 条。响应包含 content、model、inputTokens 和 outputTokens，模型未上报的用量可能为空。</p>
    <p>读取响应时同时检查业务 code。IAC-1003 表示参数不合法，IAC-1005 表示无权访问。</p>
    <p>toolsEnabled 默认关闭。开启后，调用会使用快照中配置的工具。</p>
  </a-card>
</template>

<style scoped>
.guide-card { margin-top: 16px; }
pre { overflow: auto; padding: 12px; background: rgba(127, 127, 127, .1); }
</style>
