import { Empty, Tree } from "ant-design-vue";
import { afterEach, expect, it } from "vitest";
import { createApp, nextTick, type App } from "vue";
import SkillPackageDetail from "@/views/agent-skills/SkillPackageDetail.vue";

let app: App | undefined;
let host: HTMLElement | undefined;

afterEach(() => {
  app?.unmount();
  host?.remove();
});

it("switches from SKILL.md to a nested text file and shows the status of a binary file", async () => {
  host = document.createElement("div");
  document.body.append(host);
  app = createApp(SkillPackageDetail, {
    detail: {
      name: "example",
      description: "Example Skill",
      metadata: {},
      skillMarkdown: "Skill instructions",
      versionNo: 2,
      files: [
        { path: "SKILL.md", size: 18, directory: false },
        { path: "scripts/run.sh", size: 11, directory: false, text: "<script />" },
        { path: "data.bin", size: 1, directory: false, previewStatus: "BINARY" },
      ],
    },
  });
  app.component("ATree", Tree).component("AEmpty", Empty);
  app.component("ADescriptions", { template: "<div><slot /></div>" });
  app.component("ADescriptionsItem", { template: "<div><slot /></div>" });
  app.mount(host);
  expect(host.querySelector("pre")?.textContent).toBe("Skill instructions");

  const clickFile = async (name: string) => {
    const node = Array.from(host!.querySelectorAll<HTMLElement>(".ant-tree-title"))
      .find(node => node.textContent === name);
    expect(node).toBeDefined();
    node!.click();
    await nextTick();
  };

  await clickFile("run.sh");
  expect(host.querySelector(".file-header h3")?.textContent).toBe("scripts/run.sh");
  expect(host.querySelector("pre")?.textContent).toBe("<script />");

  await clickFile("data.bin");
  expect(host.querySelector("pre")).toBeNull();
  expect(host.querySelector(".file-body")?.textContent).toContain("无法预览");
});
