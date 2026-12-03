<script setup lang="ts">
import { computed, ref } from "vue";
import type { SkillPackageDetail } from "@/api/config";

const props = defineProps<{ detail: SkillPackageDetail; preview?: boolean }>();

interface FileNode {
  key: string;
  title: string;
  isLeaf: boolean;
  selectable: boolean;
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
        node = { key: path, title: segment, isLeaf, selectable: isLeaf };
        nodes.set(path, node);
        siblings.push(node);
      }
      if (!node.isLeaf) siblings = node.children ??= [];
    }
  }
  return roots;
});

const selectedPath = ref("SKILL.md");
const selectedFile = computed(() => props.detail.files.find(file =>
  !file.directory && file.path === selectedPath.value));
const fileText = computed(() => selectedPath.value === "SKILL.md"
  ? props.detail.skillMarkdown
  : selectedFile.value?.text);
const previewMessage = computed(() => {
  switch (selectedFile.value?.previewStatus) {
    case "BINARY": return "此文件不是 UTF-8 文本，无法预览。";
    case "TOO_LARGE": return "此文件超过 128 KiB，无法预览。";
    case "PACKAGE_LIMIT": return "此 Skill 包的文本预览已达大小上限。";
    default: return "暂无此文件的预览内容。";
  }
});

function selectFile(keys: (string | number)[]) {
  if (typeof keys[0] === "string") selectedPath.value = keys[0];
}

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
    <section v-if="tree.length" class="file-directory" aria-label="文件目录">
      <h3>文件目录</h3>
      <a-tree :tree-data="tree" :selected-keys="[selectedPath]" block-node default-expand-all show-line
        @select="selectFile" />
    </section>
    <section class="file-preview" aria-label="文件预览">
      <header class="file-header">
        <h3>{{ selectedPath }}</h3>
        <span v-if="selectedFile">{{ selectedFile.size.toLocaleString() }} B</span>
      </header>
      <div :key="selectedPath" class="file-body" tabindex="0">
        <pre v-if="fileText">{{ fileText }}</pre>
        <a-empty v-else :description="fileText === '' ? '空文件' : previewMessage" />
      </div>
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
  grid-template-columns: minmax(200px, 1fr) minmax(0, 3fr);
  margin-top: 16px;
}
.package-content > section:only-child {
  grid-column: 1 / -1;
}
.file-directory, .file-preview {
  min-width: 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}
.file-directory {
  padding: 12px;
  max-height: 58dvh;
  overflow: auto;
}
.file-directory h3, .file-header h3 { margin: 0; }
.file-directory h3 { margin-bottom: 8px; }
.file-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid #e5e7eb;
  overflow-wrap: anywhere;
}
.file-header span { color: #64748b; white-space: nowrap; }
.file-body {
  max-height: 50dvh;
  min-height: min(42dvh, 420px);
  overflow: auto;
  background: #f6f8fa;
  border-radius: 0 0 8px 8px;
}
.file-body pre { margin: 0; padding: 14px; }
@media (max-width: 680px) {
  .package-content { grid-template-columns: minmax(0, 1fr); }
  .file-directory { max-height: 24dvh; }
  .file-body { min-height: min(180px, 36dvh); }
}
</style>
