<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { type AuthorizedMenu } from "@/api/permissions";
import {
  ArrowDownOutlined,
  AuditOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ClusterOutlined,
  CommentOutlined,
  FileTextOutlined,
  OrderedListOutlined,
  TagsOutlined,
  SettingOutlined,
  DownOutlined,
} from "@ant-design/icons-vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

type MenuItem = { key: string; path?: string; label: string; icon?: unknown; permission?: string; children?: MenuItem[] };
const menuItems: MenuItem[] = [
  { key: "dashboard", path: "/dashboard", label: "睿检总览", icon: BarChartOutlined, permission: "iqc:dashboard:view" },
  { key: "conversations", label: "会话中心", icon: CommentOutlined, children: [
    { key: "conversations-api", path: "/conversations/api", label: "接口对接", permission: "iqc:conversation:view" },
    { key: "conversations-list", path: "/conversations/list", label: "会话列表", permission: "iqc:conversation:view" },
    { key: "conversations-upload", path: "/conversations/upload", label: "文本上传", permission: "iqc:conversation:view" },
  ] },
  { key: "tasks", path: "/tasks", label: "任务中心", icon: OrderedListOutlined, permission: "iqc:task:view" },
  { key: "labels", label: "标签管理", icon: TagsOutlined, children: [
    { key: "labels-tree", path: "/labels/tree", label: "标签树", permission: "iqc:label:view" },
    { key: "labels-collections", path: "/labels/collections", label: "标签集合", permission: "iqc:label-collection:view" },
    { key: "labels-candidates", path: "/labels/candidates", label: "候选标签", permission: "iqc:label-candidate:view" },
  ] },
  { key: "results", path: "/results", label: "结果中心", icon: CheckCircleOutlined, permission: "iqc:result:view" },
  { key: "quality-operations", path: "/quality-operations", label: "质量运营", icon: CheckCircleOutlined, permission: "iqc:review:view" },
  { key: "agents", label: "智能体管理", icon: ClusterOutlined, children: [
    { key: "agents-list", path: "/agents", label: "智能体列表", permission: "iqc:agent:view" },
    { key: "agent-applications", path: "/agent-applications", label: "接入应用", permission: "iac:consumer:list" },
    { key: "agent-sessions", path: "/agent-sessions", label: "会话记录", permission: "iqc:agent:view" },
    { key: "agent-integrations", path: "/agent-integrations", label: "智能体接入", permission: "iqc:agent:view" },
    { key: "agent-prompts", path: "/agent-prompts", label: "提示词管理", permission: "iac:prompt:list" },
    { key: "agent-skills", path: "/agent-skills", label: "Skills 管理", permission: "iqc:skill:view" },
    { key: "agent-monitoring", path: "/agent-monitoring", label: "智能体监控", permission: "iqc:model:view" },
    { key: "agent-models", path: "/agent-models", label: "模型管理", permission: "iqc:model:view" },
    { key: "agent-mcps", path: "/agent-mcps", label: "MCP管理", permission: "iqc:mcp:view" },
  ] },
  { key: "rules", label: "规则中心", icon: SettingOutlined, children: [
    { key: "rules-library", path: "/rules/library", label: "规则库", permission: "iqc:rule:view" },
    { key: "rules-conversation", path: "/rules/conversation", label: "会话规则", permission: "iqc:rule:view" },
    { key: "rules-sets", path: "/rules/sets", label: "规则集", permission: "iqc:rule:view" },
    { key: "rules-test", path: "/rules/test-center", label: "测试中心", permission: "iqc:rule:test" },
    { key: "rules-approvals", path: "/rules/approvals", label: "审批与发布", permission: "iqc:rule:approve" },
  ] },
  { key: "templates", path: "/templates", label: "模板中心", icon: FileTextOutlined, permission: "iqc:template:view" },
  { key: "settings", path: "/settings", label: "系统设置", icon: SettingOutlined, permission: "iqc:settings:view" },
  { key: "audit-logs", path: "/audit-logs", label: "操作日志", icon: FileTextOutlined, permission: "iqc:settings:view" },
];
const iconMap: Record<string, unknown> = { audit: AuditOutlined, dashboard: BarChartOutlined, message: CommentOutlined, schedule: OrderedListOutlined, "file-search": CheckCircleOutlined, robot: ClusterOutlined, setting: SettingOutlined, book: FileTextOutlined, "file-text": FileTextOutlined };
const routePaths = new Set(router.getRoutes().map((record) => `/${String(record.path).replace(/^\//, "")}`));
const canonicalLabels: Record<string, string> = {
  "/dashboard": "睿检总览", "/profile": "个人中心", "/conversations/api": "接口对接", "/conversations/list": "会话列表", "/conversations/upload": "文本上传",
  "/tasks": "任务中心", "/labels/tree": "标签树", "/labels/collections": "标签集合", "/labels/candidates": "候选标签", "/results": "结果中心", "/agents": "智能体列表", "/agent-models": "模型配置",
  "/agent-sessions": "会话记录", "/agent-applications": "接入应用", "/agent-integrations": "智能体接入",
  "/agent-prompts": "提示词管理", "/agent-mcps": "MCP管理", "/agent-skills": "Skills 管理", "/rules/library": "规则库", "/rules/conversation": "会话规则",
  "/rules/sets": "规则集", "/rules/test-center": "测试中心", "/rules/approvals": "审批与发布",
  "/templates": "模板中心", "/settings": "系统设置", "/audit-logs": "操作日志",
};
const menuPermission = (item: AuthorizedMenu) => {
  if (item.perm) return item.perm;
  if (!item.description) return undefined;
  try { return (JSON.parse(item.description) as { perm?: string }).perm; } catch { return undefined; }
};
function localPath(href?: string) {
  if (!href) return undefined;
  const path = href.replace(/^\/iqc(?=\/|$)/, "") || "/dashboard";
  return routePaths.has(path) ? path : undefined;
}
function fromAuthorized(item: AuthorizedMenu): MenuItem | null {
  if (item.href === "/iqc/conversations" || item.href === "/conversations") {
    return menuItems.find((menu) => menu.key === "conversations") || null;
  }
  const children = (item.children || []).map(fromAuthorized).filter((child): child is MenuItem => Boolean(child));
  const path = localPath(item.href);
  const isMenu = item.type === "MENU" || children.length > 0;
  if (!isMenu || (!path && children.length === 0)) return null;
  const agentPaths = ["/agents", "/agent-monitoring", "/agent-sessions", "/agent-applications", "/agent-models", "/agent-mcps", "/agent-skills", "/agent-integrations", "/agent-prompts"];
  if (children.some(child => child.path === "/agents")) {
    const agentItems = menuItems.find(menu => menu.key === "agents")?.children ?? [];
    for (const item of agentItems.filter(item => ["agent-monitoring", "agent-sessions", "agent-integrations"].includes(item.key))) {
      if (!children.some(child => child.path === item.path)) children.push(item);
    }
  }
  const agentMenu = children.some(child => agentPaths.includes(child.path || ""));
  if (agentMenu) {
    children.sort((a, b) => (agentPaths.indexOf(a.path || "") + 1 || 99) - (agentPaths.indexOf(b.path || "") + 1 || 99));
  }
  return { key: String(item.id ?? item.href ?? item.name), path, label: (agentMenu ? "智能体管理" : undefined) || (path && canonicalLabels[path]) || item.name || "未命名菜单", icon: iconMap[item.icon || ""], permission: menuPermission(item), children: children.length ? children : undefined };
}
function dynamicMenuItems() {
  const iqcRoot = auth.menus.find((item) => item.href === "/iqc" || item.name === "IQC 质检平台");
  const roots = [...(iqcRoot?.children || []), ...auth.menus.filter((item) => item !== iqcRoot)];
  return roots.map(fromAuthorized).filter((item): item is MenuItem => Boolean(item));
}
function dedupeMenuItems(items: MenuItem[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const identity = item.path || item.key;
    if (seen.has(identity)) return false;
    seen.add(identity);
    if (item.children) item.children = dedupeMenuItems(item.children);
    return true;
  });
}
const visibleMenuItems = computed(() => {
  const dynamic = dynamicMenuItems();
  const source = dynamic.length ? dynamic : (import.meta.env.DEV ? menuItems : []);
  const uniqueSource = dedupeMenuItems(source);
  if (!auth.permissionsReady) return uniqueSource;
  return uniqueSource.map((item) => item.children
    ? { ...item, children: item.children.filter((child) => child.permission && auth.permissions.includes(child.permission)) }
    : item).filter((item) => item.children ? item.children.length > 0 : (!item.permission || auth.permissions.includes(item.permission)));
});

const expandedKeys = ref<string[]>([]);
try { expandedKeys.value = JSON.parse(localStorage.getItem("iqc-menu-expanded") || "[]"); } catch { expandedKeys.value = []; }
function isActive(item: MenuItem) { return Boolean(item.path && (route.path === item.path || route.path.startsWith(`${item.path}/`))); }
function toggle(item: MenuItem) {
  const key = item.key;
  expandedKeys.value = expandedKeys.value.includes(key) ? expandedKeys.value.filter((value) => value !== key) : [...expandedKeys.value, key];
  localStorage.setItem("iqc-menu-expanded", JSON.stringify(expandedKeys.value));
}
watch([() => route.path, visibleMenuItems], () => {
  const active = visibleMenuItems.value.find((item) => item.children?.some(isActive));
  if (active && !expandedKeys.value.includes(active.key)) expandedKeys.value = [...expandedKeys.value, active.key];
}, { immediate: true });

const pageTitle = computed(() => canonicalLabels[route.path] || (route.meta.title as string) || "睿检总览");
const LOGOUT_SESSION_SETTLE_DELAY_MS = 400;

async function logout() {
  try {
    // 退出业务由认证服务负责；经 gateway 的 auth 路由转发到 DELETE /logout。
    await fetch("/api/auth/logout", { method: "DELETE", credentials: "include" });
    // Auth clears the shared gateway session asynchronously after the response is finalized.
    // Wait for that cleanup before the login guard checks the session again.
    await new Promise((resolve) => window.setTimeout(resolve, LOGOUT_SESSION_SETTLE_DELAY_MS));
  } finally {
    auth.clear();
    await router.push("/login");
  }
}

const displayName = computed(() => auth.user?.name || auth.user?.nickname || auth.user?.username || "质检管理员");
const avatarText = computed(() => displayName.value.trim().slice(0, 1) || "检");
const productName = computed(() => auth.product?.shortName || "睿检");
const productDescription = computed(() => auth.product?.description || "SMART QA");
const productLogo = computed(() => auth.product?.logoUrl);
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <img v-if="productLogo" :src="productLogo" class="brand-mark brand-image" alt="产品 Logo" />
        <div v-else class="brand-mark">{{ productName.slice(0, 1) }}</div>
        <div>
          <strong>{{ productName }}</strong>
          <span>{{ productDescription }}</span>
        </div>
      </div>
      <div class="workspace-label">质检工作台</div>
      <nav class="nav-list" aria-label="主导航">
        <template v-for="item in visibleMenuItems" :key="item.key">
          <div v-if="item.children" class="nav-group">
            <button type="button" class="nav-group-title" :aria-expanded="expandedKeys.includes(item.key)" @click="toggle(item)"><component :is="item.icon" /><span>{{ item.label }}</span><DownOutlined class="nav-group-chevron" :class="{ rotated: expandedKeys.includes(item.key) }" /></button>
            <div v-show="expandedKeys.includes(item.key)" class="nav-group-children">
              <RouterLink v-for="child in item.children" :key="child.key" :to="child.path!" class="nav-item nav-child">{{ child.label }}</RouterLink>
            </div>
          </div>
          <RouterLink v-else-if="item.path" :to="item.path" class="nav-item"><component :is="item.icon" /><span>{{ item.label }}</span></RouterLink>
        </template>
      </nav>
      <div class="sidebar-footer">
        <span class="status-dot" /> OpenSabre 已连接
      </div>
    </aside>

    <main class="main-content">
      <header class="topbar">
        <div>
          <p class="eyebrow">SMART QUALITY ASSURANCE</p>
          <h1>{{ pageTitle }}</h1>
        </div>
        <div class="topbar-actions">
          <a-button type="text" @click="router.push('/templates')">帮助与模板</a-button>
          <a-dropdown :trigger="['click']">
            <button class="user-menu" type="button">
              <img v-if="auth.user?.avatar" :src="auth.user.avatar" class="avatar avatar-image" alt="用户头像" />
              <span v-else class="avatar">{{ avatarText }}</span>
              <span>{{ displayName }}</span>
              <ArrowDownOutlined />
            </button>
            <template #overlay>
              <a-menu>
                <a-menu-item key="profile" @click="router.push('/profile')">个人中心</a-menu-item>
                <a-menu-divider />
                <a-menu-item key="logout" @click="logout">退出登录</a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>
        </div>
      </header>
      <div class="page-container"><RouterView /></div>
    </main>
  </div>
</template>
