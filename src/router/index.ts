import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { useAuthStore } from "@/stores/auth";

const routes: RouteRecordRaw[] = [
  { path: "/login", component: () => import("@/views/login/index.vue"), meta: { public: true } },
  { path: "/403", component: () => import("@/views/forbidden/index.vue"), meta: { public: true } },
  {
    path: "/",
    component: () => import("@/layouts/AppLayout.vue"),
    redirect: "/dashboard",
    children: [
      { path: "dashboard", component: () => import("@/views/dashboard/index.vue"), meta: { title: "睿检总览", permission: "iqc:dashboard:view" } },
      { path: "profile", component: () => import("@/views/profile/index.vue"), meta: { title: "个人中心" } },
      { path: "conversations", redirect: "/conversations/list" },
      { path: "conversations/api", component: () => import("@/views/conversations/api.vue"), meta: { title: "接口对接", permission: "iqc:conversation:view" } },
      { path: "conversations/upload", component: () => import("@/views/conversations/index.vue"), meta: { title: "文本上传", permission: "iqc:conversation:view" } },
      { path: "conversations/list", component: () => import("@/views/conversations/list.vue"), meta: { title: "会话列表", permission: "iqc:conversation:view" } },
      { path: "tasks/create", component: () => import("@/views/tasks/create.vue"), meta: { title: "创建任务", permission: "iqc:task:create" } },
      { path: "tasks", component: () => import("@/views/tasks/index.vue"), meta: { title: "任务中心", permission: "iqc:task:view" } },
      { path: "labels", redirect: "/labels/tree" },
      { path: "labels/tree", component: () => import("@/views/labels/tree.vue"), meta: { title: "标签树", permission: "iqc:label:view" } },
      { path: "labels/collections", component: () => import("@/views/labels/collections.vue"), meta: { title: "标签集合", permission: "iqc:label-collection:view" } },
      { path: "labels/candidates", component: () => import("@/views/labels/candidates.vue"), meta: { title: "候选标签", permission: "iqc:label-candidate:view" } },
      { path: "results", component: () => import("@/views/results/index.vue"), meta: { title: "结果中心", permission: "iqc:result:view" } },
      { path: "quality-operations", component: () => import("@/views/quality-operations/index.vue"), meta: { title: "质量运营", permission: "iqc:review:view" } },
      { path: "agents", component: () => import("@/views/agents/index.vue"), meta: { title: "智能体列表", permission: "iqc:agent:view" } },
      { path: "agent-applications", component: () => import("@/views/agent-applications/index.vue"), meta: { title: "接入应用", permission: "iac:consumer:list" } },
      { path: "agent-sessions", component: () => import("@/views/agent-sessions/index.vue"), meta: { title: "会话记录", permission: "iqc:agent:view" } },
      { path: "agent-integrations", component: () => import("@/views/agents/IntegrationGuide.vue"), meta: { title: "智能体接入", permission: "iqc:agent:view" } },
      { path: "agent-prompts", component: () => import("@/views/agent-prompts/index.vue"), meta: { title: "提示词管理", permission: "iac:prompt:list" } },
      { path: "agent-skills", component: () => import("@/views/agent-skills/index.vue"), meta: { title: "Skills 管理", permission: "iqc:skill:view" } },
      { path: "agent-mcps", component: () => import("@/views/agent-mcps/index.vue"), meta: { title: "MCP管理", permission: "iqc:mcp:view" } },
      { path: "agent-monitoring", component: () => import("@/views/agent-models/ModelMonitoring.vue"), props: { agentOnly: true }, meta: { title: "智能体监控", permission: "iqc:model:view" } },
      { path: "agent-models", component: () => import("@/views/agent-models/index.vue"), meta: { title: "模型管理", permission: "iqc:model:view" } },
      { path: "rules", redirect: "/rules/library" },
      { path: "rules/library", component: () => import("@/views/rules/index.vue"), meta: { title: "规则库", permission: "iqc:rule:view", ruleView: "library" } },
      { path: "rules/conversation", component: () => import("@/views/rules/index.vue"), meta: { title: "会话规则", permission: "iqc:rule:view", ruleView: "dls" } },
      { path: "rules/composite", redirect: "/rules/library" },
      { path: "rules/sets", component: () => import("@/views/rule-sets/index.vue"), meta: { title: "规则集", permission: "iqc:rule:view" } },
      { path: "rules/test-center", component: () => import("@/views/rules/index.vue"), meta: { title: "测试中心", permission: "iqc:rule:test", ruleView: "test" } },
      { path: "rules/approvals", component: () => import("@/views/rules/index.vue"), meta: { title: "审批与发布", permission: "iqc:rule:approve", ruleView: "approval" } },
      { path: "templates", component: () => import("@/views/templates/index.vue"), meta: { title: "模板中心", permission: "iqc:template:view" } },
      { path: "settings", component: () => import("@/views/settings/index.vue"), meta: { title: "系统设置", permission: "iqc:settings:view" } },
      { path: "audit-logs", component: () => import("@/views/audit-logs/index.vue"), meta: { title: "操作日志", permission: "iqc:settings:view" } },
    ],
  },
];

const router = createRouter({ history: createWebHistory(), routes });

function takeOAuthReturnPath() {
  const requestedPath = sessionStorage.getItem("iqc-oauth-return-to");
  if (!requestedPath) return null;
  sessionStorage.removeItem("iqc-oauth-return-to");
  return requestedPath.startsWith("/") && !requestedPath.startsWith("//") ? requestedPath : null;
}

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (to.meta.public) {
    if (to.path === "/login" && await auth.ensureAuthenticated()) {
      const redirect = typeof to.query.redirect === "string" && to.query.redirect.startsWith("/") && !to.query.redirect.startsWith("//")
        ? to.query.redirect
        : takeOAuthReturnPath() || "/dashboard";
      takeOAuthReturnPath();
      return redirect;
    }
    return true;
  }
  if (!await auth.ensureAuthenticated()) return { path: "/login", query: { redirect: to.fullPath } };
  const oauthReturnPath = takeOAuthReturnPath();
  if (oauthReturnPath && oauthReturnPath !== to.fullPath) return oauthReturnPath;
  const requiredPermission = to.meta.permission as string | undefined;
  if (requiredPermission && auth.permissionsReady && !auth.permissions.includes(requiredPermission)) return "/403";
  return true;
});

export default router;
