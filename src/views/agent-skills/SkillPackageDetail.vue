<script setup lang="ts">
import { computed } from "vue";
import type { SkillPackageDetail } from "@/api/config";

const props = defineProps<{ detail: SkillPackageDetail; preview?: boolean }>();

interface FileNode {
  key: string;
  title: string;
  isLeaf: boolean;
  children?: FileNode[];
}

const tree = computed(() => {
  const roots: FileNode[] = [];
  const nodes = new Map<string, FileNode>();
  for (const file of props.detail.files) {
    const segments = file.path.split("/").filter(Boolean);
    let siblings = roots;
    let path = "";
    for (const [index, segment] of segments.entries()) {
      path = path ? `${path}/${segment}` : segment;
      const isLeaf = index === segments.length - 1 && !file.directory;
      let node = nodes.get(path);
      if (!node) {
        node = { key: path, title: isLeaf ? `${segment} (${file.size} B)` : segment, isLeaf };
        nodes.set(path, node);
        siblings.push(node);
      }
      if (!node.isLeaf) siblings = node.children ??= [];
    }
  }
  return roots;
});

const additionalMetadata = computed(() => Object.entries(props.detail.metadata)
  .filter(([key]) => key !== "name" && key !== "description"));

function formatMetadata(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}
</script>

<template>
  <a-descriptions bordered :column="1" size="small">
    <a-descriptions-item label="名称">{{ detail.name }}</a-descriptions-item>
    <a-descriptions-item label="说明">{{ detail.description }}</a-descriptions-item>
    <a-descriptions-item :label="preview ? '预计版本' : '版本'">V{{ detail.versionNo }}</a-descriptions-item>
    <a-descriptions-item v-for="[key, value] in additionalMetadata" :key="key" :label="key">
      <span class="metadata-value">{{ formatMetadata(value) }}</span>
    </a-descriptions-item>
  </a-descriptions>
  <div class="package-content">
    <section v-if="tree.length">
      <h3>文件目录</h3>
      <a-tree :tree-data="tree" :selectable="false" default-expand-all show-line />
    </section>
    <section>
      <h3>SKILL.md</h3>
      <pre>{{ detail.skillMarkdown }}</pre>
    </section>
  </div>
</template>

<style scoped>
.metadata-value, pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.package-content {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  margin-top: 16px;
}
.package-content > section:only-child {
  grid-column: 1 / -1;
}
.package-content pre {
  margin: 0;
  padding: 12px;
  background: #f6f8fa;
}
@media (max-width: 600px) {
  .package-content { grid-template-columns: minmax(0, 1fr); }
}
</style>
