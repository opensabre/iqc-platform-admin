import { createApp, defineComponent, h, nextTick, reactive } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import AppLayout from "./AppLayout.vue";

const { auth } = vi.hoisted(() => ({
  auth: {
    menus: [{
      id: "agents", name: "智能体管理", type: "MENU",
      children: [
        { id: "list", name: "智能体", href: "/iqc/agents", type: "MENU", perm: "iqc:agent:view" },
        { id: "prompts", name: "提示词管理", href: "/iqc/agent-prompts", type: "MENU", perm: "iac:prompt:list" },
      ],
    }],
    permissionsReady: true,
    permissions: ["iqc:agent:view"],
  },
}));

vi.mock("@/stores/auth", () => ({ useAuthStore: () => reactive(auth) }));
vi.mock("vue-router", () => ({
  useRoute: () => ({ path: "/agent-integrations", meta: {} }),
  useRouter: () => ({
    getRoutes: () => ["/agents", "/agent-sessions", "/agent-integrations", "/agent-prompts"].map(path => ({ path })),
  }),
}));

let app: ReturnType<typeof createApp> | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  app?.unmount();
  host?.remove();
  localStorage.clear();
});

it.each([[true, false], [false, true], [true, true], [false, false]])(
  "gates agent links (%s) and the prompt library (%s) independently", async (authorized, promptAuthorized) => {
  auth.permissions = [
    ...(authorized ? ["iqc:agent:view"] : []),
    ...(promptAuthorized ? ["iac:prompt:list"] : []),
  ];
  host = document.createElement("div");
  document.body.append(host);
  localStorage.setItem("iqc-menu-expanded", "[]");
  app = createApp(AppLayout);
  const passthrough = defineComponent({ setup(_, { slots }) { return () => h("div", slots.default?.()); } });
  for (const name of ["AButton", "ADropdown", "AMenu", "AMenuItem", "AMenuDivider", "RouterView"]) app.component(name, passthrough);
  app.component("RouterLink", defineComponent({
    props: { to: String },
    setup(props, { slots }) { return () => h("a", { href: props.to }, slots.default?.()); },
  }));
  app.mount(host);
  await nextTick();

  expect(Boolean(host.querySelector('a[href="/agent-sessions"]'))).toBe(authorized);
  expect(Boolean(host.querySelector('a[href="/agent-integrations"]'))).toBe(authorized);
  expect(Boolean(host.querySelector('a[href="/agent-prompts"]'))).toBe(promptAuthorized);
  if (authorized) expect(host.querySelector(".nav-group-title")?.getAttribute("aria-expanded")).toBe("true");
});
