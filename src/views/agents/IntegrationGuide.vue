<script setup lang="ts">
import { message } from "ant-design-vue";
import { CopyOutlined } from "@ant-design/icons-vue";
import { copyToClipboard } from "@/utils/clipboard";

const oauthSteps = [
  { title: "申请 OAuth 客户端", description: "启用 client_credentials 和 iac.invoke scope。" },
  { title: "登记接入应用", description: "绑定客户端 ID，选择已发布的智能体版本，配置配额并启用。" },
  { title: "获取令牌并联调", description: "先获取访问令牌，再通过网关调用智能体，保存响应中的请求 ID。" },
];
const internalSteps = [
  { title: "配置服务身份", description: "将来源服务加入 IAC 调用方允许名单，使用受信签发方签发、受众为 iac-platform 的内部令牌。" },
  { title: "读取冻结版本", description: "通过受信网络访问 IAC（默认端口 8050），读取指定版本的原始 configJson。" },
  { title: "调用模型", description: "把冻结配置和消息放入请求体，以 x-client-token 请求头携带内部令牌。" },
];

async function copyExample(value: string) {
  try {
    await copyToClipboard(value);
    message.success("已复制");
  } catch {
    message.error("复制失败，请手动复制");
  }
}

const endpoints = [
  { method: "GET", path: "/internal/iac/agents/{id}", purpose: "读取智能体配置和当前版本信息" },
  { method: "GET", path: "/internal/iac/agents/{id}/versions/{versionNo}", purpose: "读取指定版本及其 configJson" },
  { method: "POST", path: "/internal/iac/assets/validate", purpose: "提交智能体配置，验证引用资产" },
  { method: "POST", path: "/internal/iac/assets/snapshot", purpose: "提交智能体配置，生成资产快照" },
  { method: "POST", path: "/internal/iac/model/invoke", purpose: "使用冻结版本和消息调用模型" },
];
const tokenCurl = [
  'curl --fail-with-body "$IAC_AUTH_URL/oauth2/token"',
  '--user "$IAC_CLIENT_ID:$IAC_CLIENT_SECRET"',
  "--data-urlencode 'grant_type=client_credentials'",
  "--data-urlencode 'scope=iac.invoke'",
].join(" ");
const oauthRequest = JSON.stringify({ versionNo: 3, input: "请用一句话介绍你的能力" }, null, 2);
const oauthCurl = [
  'curl --fail-with-body "$IAC_GATEWAY_URL/api/iac/v1/agents/$IAC_AGENT_ID/invoke"',
  '-H "Authorization: Bearer $IAC_ACCESS_TOKEN"',
  "-H 'Content-Type: application/json'",
  '--data @request.json',
].join(" ");
const internalCurl = [
  'curl --fail-with-body "$IAC_SERVICE_URL/internal/iac/model/invoke"',
  '-H "x-client-token: $IAC_INTERNAL_TOKEN"',
  "-H 'Content-Type: application/json'",
  '--data @request.json',
].join(" ");
const invocation = JSON.stringify({
  snapshot: { agentId: "agent-123", versionNo: 3, configJson: "<来自版本接口的原始 configJson>" },
  messages: [{ role: "user", content: "请概括这段文本。" }],
  toolsEnabled: false,
  businessReference: "task-123",
}, null, 2);
</script>

<template>
  <div class="guide-page">
    <section class="page-intro">
      <div><h2>智能体接入</h2><p>外部应用通过 OAuth 调用已发布智能体，内部服务可使用冻结配置调用模型。</p></div>
    </section>
    <a-tabs>
      <a-tab-pane key="oauth" tab="OAuth 应用接入">
        <div class="guide-content">
          <a-row :gutter="[16, 16]">
            <a-col :xs="24" :xl="15">
              <a-card title="接口契约" :bordered="false">
                <p><code>POST /api/iac/v1/agents/{agentId}/invoke</code></p>
                <p>通过已启用 OAuth 调用入口的环境网关发送请求。使用授权服务的 <code>POST /oauth2/token</code> 获取令牌，表单提交 <code>grant_type=client_credentials</code> 和 <code>scope=iac.invoke</code>，客户端凭据用 HTTP Basic 认证。</p>
                <div class="parameter-table">
                <table>
                <thead><tr><th>参数</th><th>位置 · 类型</th><th>必填</th><th>说明</th></tr></thead>
                <tbody>
                <tr><td><code>agentId</code></td><td>路径 · 字符串</td><td>是</td><td>接入应用获准调用的智能体 ID。</td></tr>
                <tr><td><code>Authorization</code></td><td>请求头</td><td>是</td><td><code>Bearer &lt;access_token&gt;</code>。</td></tr>
                <tr><td><code>Content-Type</code></td><td>请求头</td><td>是</td><td><code>application/json</code>。</td></tr>
                <tr><td><code>versionNo</code></td><td>请求体 · 整数</td><td>是</td><td>获准调用的已发布版本号，必须大于零。</td></tr>
                <tr><td><code>input</code></td><td>请求体 · 字符串</td><td>是</td><td>本轮用户输入，不能为空白，最长 32,000 字符。</td></tr>
                </tbody>
                </table>
                </div>
                <p>每次请求独立执行一轮。成功时 <code>code</code> 为 <code>000000</code>，<code>data</code> 返回请求 ID <code>requestId</code>、会话 ID <code>sessionId</code>、执行版本 <code>versionNo</code>、回复 <code>content</code>、模型 <code>model</code> 和总耗时 <code>latencyMillis</code>（毫秒）。</p>
                <p>常见 HTTP 状态包括 400 参数错误、401/403 鉴权失败、404 智能体或版本不存在、409 当前不可调用、429 配额或授权约束、502 执行失败。执行失败时，响应头 <code>X-IAC-Request-Id</code> 提供请求 ID。</p>
              </a-card>
            </a-col>
            <a-col :xs="24" :xl="9">
              <a-card title="对接步骤" :bordered="false">
                <a-steps direction="vertical" :current="-1" :items="oauthSteps" />
              </a-card>
            </a-col>
          </a-row>
          <a-card title="调用示例" :bordered="false">
            <p>使用对接环境的授权服务和网关地址，将令牌响应中的 access_token 设置为 IAC_ACCESS_TOKEN，并将请求 JSON 保存为 request.json。</p>
            <a-tabs>
              <a-tab-pane key="token" tab="获取令牌">
                <a-button class="copy-example" size="small" @click="copyExample(tokenCurl)"><CopyOutlined /> 复制</a-button>
                <pre><code>{{ tokenCurl }}</code></pre>
              </a-tab-pane>
              <a-tab-pane key="json" tab="请求 JSON">
                <a-button class="copy-example" size="small" @click="copyExample(oauthRequest)"><CopyOutlined /> 复制</a-button>
                <pre><code>{{ oauthRequest }}</code></pre>
              </a-tab-pane>
              <a-tab-pane key="curl" tab="调用 cURL">
                <a-button class="copy-example" size="small" @click="copyExample(oauthCurl)"><CopyOutlined /> 复制</a-button>
                <pre><code>{{ oauthCurl }}</code></pre>
              </a-tab-pane>
            </a-tabs>
          </a-card>

        </div>
      </a-tab-pane>
      <a-tab-pane key="internal" tab="内部服务接入">
        <div class="guide-content">
          <a-row :gutter="[16, 16]">
            <a-col :xs="24" :xl="15">
              <a-card title="接口契约" :bordered="false">
                <p><code>POST /internal/iac/model/invoke</code></p>
                <p>请求头使用 <code>x-client-token: &lt;内部令牌&gt;</code> 和 <code>Content-Type: application/json</code>。向 IAC 服务地址发起请求。</p>
                <div class="parameter-table">
                <table>
                <thead><tr><th>参数</th><th>类型</th><th>必填</th><th>说明</th></tr></thead>
                <tbody>
                <tr><td><code>snapshot</code></td><td>对象</td><td>是</td><td>冻结版本快照，序列化后最多 250,000 字符。</td></tr>
                <tr><td><code>snapshot.configJson</code></td><td>字符串或对象</td><td>是</td><td>保留版本接口返回值，要求 <code>schemaVersion</code> 为 <code>3.0</code>，且 <code>assetSnapshots.primaryModel</code> 为对象。</td></tr>
                <tr><td><code>snapshot.agentId</code> / <code>snapshot.id</code></td><td>字符串</td><td>否</td><td>关联执行记录，优先使用 <code>agentId</code>；支持 1–64 位英文字母、数字、下划线和连字符。</td></tr>
                <tr><td><code>snapshot.versionNo</code></td><td>整数</td><td>否</td><td>用于在执行记录中标识版本，模型与工具配置来自冻结快照。</td></tr>
                <tr><td><code>messages</code></td><td>对象数组</td><td>是</td><td>按对话顺序传 1–40 条消息。每条必须含 <code>role</code>（<code>system</code>、<code>user</code> 或 <code>assistant</code>）和字符串 <code>content</code>。正文合计最多 1,000,000 字符。</td></tr>
                <tr><td><code>toolsEnabled</code></td><td>布尔值</td><td>否</td><td>默认 <code>false</code>。显式传 <code>true</code> 时使用冻结快照配置的工具。</td></tr>
                <tr><td><code>businessReference</code></td><td>字符串</td><td>否</td><td>用于按业务任务查询，支持 1–128 位英文字母、数字、下划线和连字符。</td></tr>
                </tbody>
                </table>
                </div>
                <p>成功响应的 <code>data</code> 包含回复 <code>content</code>、模型 <code>model</code>、输入和输出 Token <code>inputTokens</code> / <code>outputTokens</code> 及 <code>requestId</code>。供应商未上报的用量为空。</p>
                <p>同时检查 HTTP 状态与业务 <code>code</code>。<code>IAC-1003</code> 表示请求参数不合法，<code>IAC-1005</code> 表示无权访问。</p>
              </a-card>
            </a-col>
            <a-col :xs="24" :xl="9">
              <a-card title="对接步骤" :bordered="false">
                <a-steps direction="vertical" :current="-1" :items="internalSteps" />
              </a-card>
            </a-col>
          </a-row>
          <a-card title="调用示例" :bordered="false">
            <p>将 configJson 占位值替换为版本接口返回的冻结配置，把请求 JSON 保存为 request.json。</p>
            <a-tabs>
              <a-tab-pane key="json" tab="请求 JSON">
                <a-button class="copy-example" size="small" @click="copyExample(invocation)"><CopyOutlined /> 复制</a-button>
                <pre><code>{{ invocation }}</code></pre>
              </a-tab-pane>
              <a-tab-pane key="curl" tab="调用 cURL">
                <a-button class="copy-example" size="small" @click="copyExample(internalCurl)"><CopyOutlined /> 复制</a-button>
                <pre><code>{{ internalCurl }}</code></pre>
              </a-tab-pane>
            </a-tabs>
          </a-card>
          <a-card title="接口清单" :bordered="false">
            <a-table :data-source="endpoints" row-key="path" :pagination="false" :scroll="{ x: 650 }">
              <a-table-column title="方法" data-index="method" :width="90"/>
              <a-table-column title="路径" data-index="path"/>
              <a-table-column title="用途" data-index="purpose"/>
            </a-table>
          </a-card>
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<style scoped>
.guide-page, .guide-content { display: flex; flex-direction: column; gap: 16px; }
.guide-page .page-intro { margin-bottom: 0; }
.copy-example { margin-bottom: 8px; }
.parameter-table { overflow-x: auto; margin: 12px 0; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: start; vertical-align: top; padding: 9px 12px; border-bottom: 1px solid rgba(127,127,127,.22); }
th { background: rgba(127,127,127,.08); }
td:nth-child(3) { white-space: nowrap; }
pre { margin: 0; overflow: auto; padding: 16px; border-radius: 10px; background: #0f172a; color: #dbeafe; line-height: 1.6; }
</style>
