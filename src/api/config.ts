import http from "@/api/http";

export interface QualityAgent { id: string; name: string; code: string; description?: string; configJson?: string; versionNo?: number; status: string; }
export interface AgentModelConfig { id: string; provider: string; model: string; endpoint: string; temperature: number; enabled: boolean; }
export interface AgentMcpConfig { name: string; transport: string; endpoint: string; enabled: boolean; }
export interface AgentSkillConfig { name: string; description: string; instructions: string; enabled: boolean; }
export interface AgentRuntimeConfig { schemaVersion: "3.0"; systemPrompt: string; primaryModelProfileId?: string; fallbackModelProfileIds?: string[]; mcpServerIds?: string[]; skillIds?: string[]; }
export interface QualityAgentVersion { id: string; agentId: string; versionNo: number; name: string; code: string; description?: string; configJson?: string; status: string; createdTime?: string; }
export interface AgentVersionComparison { fromVersion: number; toVersion: number; changedFields: string[]; changedConfigPaths: string[]; }
export interface AgentEffectReport { agentId: string; versionNo: number; taskCount: number; resultCount: number; averageScore: number | null; hitRate: number; highRiskRate: number; errorRate: number; }
export interface IqcSkill { id: string; name: string; code: string; description?: string; instructions: string; inputSchemaJson?: string; outputSchemaJson?: string; status: "ENABLED" | "DISABLED"; versionNo: number; updatedTime?: string; }
export interface SkillPackageDetail {
  name: string;
  description: string;
  metadata: Record<string, unknown>;
  skillMarkdown: string;
  files: {
    path: string;
    size: number;
    directory: boolean;
    text?: string | null;
    previewStatus?: "TOO_LARGE" | "PACKAGE_LIMIT" | "BINARY" | null;
  }[];
  versionNo: number;
}
export interface IqcMcpServer { id: string; name: string; code: string; description?: string; transport: string; endpoint: string; authType: string; secretRef?: string; timeoutSeconds: number; allowedToolsJson?: string; status: "ENABLED" | "DISABLED"; healthStatus: string; versionNo: number; }
export type IqcMcpServerRequest = Omit<IqcMcpServer, "id" | "status" | "healthStatus" | "versionNo">;
export interface IqcModelProfile { id:string; name:string; code:string; description?:string; provider:string; modelName:string; endpoint?:string; secretRef?:string; secretConfigured?:boolean; temperature:number; timeoutSeconds:number; maxRetries:number; status:"ENABLED"|"DISABLED"; versionNo:number; }
export type IqcModelProfileRequest = Omit<IqcModelProfile, "id"|"status"|"versionNo">;
export interface ModelConnectionTestResult { success:boolean; message:string; latencyMillis:number; provider:string; modelName:string; code?:string; }
export interface QualityRule { id: string; name: string; code: string; category?: string; ruleType: string; targetRole?: string; expression?: string; description?: string; deduction?: number; riskLevel?: string; veto?: boolean; versionNo?: number; status: string; }
export interface QualityRuleVersion { id: string; ruleId: string; versionNo: number; name: string; code: string; category?: string; ruleType: string; targetRole?: string; expression?: string; description?: string; deduction?: number; riskLevel?: string; veto?: boolean; status: string; createdTime?: string; }
export interface QualityRuleSet { id:string; name:string; code:string; description?:string; ruleIdsJson:string; aggregationMode:"ALL"|"ANY"; versionNo:number; status:string; }
export interface QualityRuleSetRequest { name:string; code:string; description?:string; ruleIds:string[]; aggregationMode:"ALL"|"ANY"; }
export const listAgents = () => http.get<QualityAgent[]>("/iac/config/agents").then((response) => response.data);
export const createAgent = (data: Partial<QualityAgent>) => http.post<QualityAgent>("/iac/config/agents", data).then((response) => response.data);
export const submitAgent = (id: string) => http.post<QualityAgent>(`/iac/config/agents/${id}/submit`).then((response) => response.data);
export const approveAgent = (id: string) => http.post<QualityAgent>(`/iac/config/agents/${id}/approve`).then((response) => response.data);
export const rejectAgent = (id: string) => http.post<QualityAgent>(`/iac/config/agents/${id}/reject`).then((response) => response.data);
export const deleteAgent = (id: string) => http.delete<void>(`/iac/config/agents/${encodeURIComponent(id)}`);
export const disableAgent = (id: string) => http.post<QualityAgent>(`/iac/config/agents/${id}/disable`).then((response) => response.data);
export const listAgentVersions = (id: string) => http.get<QualityAgentVersion[]>(`/iac/config/agents/${id}/versions`).then((response) => response.data);
export const createAgentVersion = (id: string, data: Partial<QualityAgent>) => http.post<QualityAgentVersion>(`/iac/config/agents/${id}/versions`, data).then((response) => response.data);
export const rollbackAgentVersion = (id: string, versionNo: number) => http.post<QualityAgentVersion>(`/iac/config/agents/${id}/versions/${versionNo}/rollback`).then((response) => response.data);
export const compareAgentVersions = (id: string, fromVersion: number, toVersion: number) => http.get<AgentVersionComparison>(`/iac/config/agents/${id}/versions/compare`, { params: { fromVersion, toVersion } }).then((response) => response.data);
export const getAgentVersionEffect = (id: string, versionNo: number) => http.get<AgentEffectReport>(`/iqc/config/agents/${id}/versions/${versionNo}/effect`).then((response) => response.data);
export const listSkills = () => http.get<IqcSkill[]>("/iac/agent-assets/skills").then((response) => response.data);
export const getSkillVersion = (id: string, versionNo: number) =>
  http.get<SkillPackageDetail>(`/iac/agent-assets/skills/${id}/versions/${versionNo}`).then((response) => response.data);
export const importSkillPackage = (file: File, preview: boolean) => {
  const data = new FormData();
  data.append("file", file);
  return http.post<SkillPackageDetail>("/iac/agent-assets/skills", data, { params: { preview } }).then((response) => response.data);
};
export const enableSkill = (id: string) => http.post<IqcSkill>(`/iac/agent-assets/skills/${id}/enable`).then((response) => response.data);
export const disableSkill = (id: string) => http.post<IqcSkill>(`/iac/agent-assets/skills/${id}/disable`).then((response) => response.data);
export const listMcpServers = () => http.get<IqcMcpServer[]>("/iac/agent-assets/mcps").then((response) => response.data);
export const createMcpServer = (data: IqcMcpServerRequest) => http.post<IqcMcpServer>("/iac/agent-assets/mcps", data).then((response) => response.data);
export const updateMcpServer = (id: string, data: IqcMcpServerRequest) => http.put<IqcMcpServer>(`/iac/agent-assets/mcps/${id}`, data).then((response) => response.data);
export const enableMcpServer = (id: string) => http.post<IqcMcpServer>(`/iac/agent-assets/mcps/${id}/enable`).then((response) => response.data);
export const disableMcpServer = (id: string) => http.post<IqcMcpServer>(`/iac/agent-assets/mcps/${id}/disable`).then((response) => response.data);
export interface ModelAttemptStats {
  route: "primary" | "fallback";
  outcome: "success" | "error" | "empty";
  count: number;
  meanMillis: number;
}
export const getModelAttemptStats = () =>
  http.get<ModelAttemptStats[]>("/iac/agent-assets/models/monitoring").then(response => response.data);
export const listModelProfiles = () => http.get<IqcModelProfile[]>("/iac/agent-assets/models").then((response) => response.data);
export const createModelProfile = (data:IqcModelProfileRequest) => http.post<IqcModelProfile>("/iac/agent-assets/models", data).then((response) => response.data);
export const updateModelProfile = (id:string,data:IqcModelProfileRequest) => http.put<IqcModelProfile>(`/iac/agent-assets/models/${id}`,data).then((response) => response.data);
export const enableModelProfile = (id:string) => http.post<IqcModelProfile>(`/iac/agent-assets/models/${id}/enable`).then((response) => response.data);
export const disableModelProfile = (id:string) => http.post<IqcModelProfile>(`/iac/agent-assets/models/${id}/disable`).then((response) => response.data);
export const deleteModelProfile = (id:string) => http.delete<void>(`/iac/agent-assets/models/${id}`);
export const testModelProfile = (id:string) => http.post<ModelConnectionTestResult>(`/iac/agent-assets/models/${id}/test`).then((response) => response.data);
export const listRules = () => http.get<QualityRule[]>("/iqc/config/rules").then((response) => response.data);
export const createRule = (data: Partial<QualityRule>) => http.post<QualityRule>("/iqc/config/rules", data).then((response) => response.data);
export const submitRule = (id: string) => http.post<QualityRule>(`/iqc/config/rules/${id}/submit`).then((response) => response.data);
export const approveRule = (id: string) => http.post<QualityRule>(`/iqc/config/rules/${id}/approve`).then((response) => response.data);
export const rejectRule = (id: string) => http.post<QualityRule>(`/iqc/config/rules/${id}/reject`).then((response) => response.data);
export const enableRule = (id: string) => http.post<QualityRule>(`/iqc/config/rules/${encodeURIComponent(id)}/enable`).then(response => response.data);
export const disableRule = (id: string) => http.post<QualityRule>(`/iqc/config/rules/${encodeURIComponent(id)}/disable`).then(response => response.data);
export const deleteRule = (id: string) => http.delete(`/iqc/config/rules/${encodeURIComponent(id)}`).then(() => undefined);
export const listRuleVersions = (id: string) => http.get<QualityRuleVersion[]>(`/iqc/config/rules/${id}/versions`).then((response) => response.data);
export const createRuleVersion = (id: string, data: Partial<QualityRule>) => http.post<QualityRuleVersion>(`/iqc/config/rules/${id}/versions`, data).then((response) => response.data);
export interface RuleTestMessage { id?:string; sequenceNo:number; speakerRole:"agent"|"user"; content:string; }
export interface DlsTestEvidence { definition:string; messageId:string; sequenceNo:number; text:string; start:number; end:number; }
export interface RuleTestResult { matched:boolean; resultStatus:string; matchedText?:string; reason:string; evidence?:DlsTestEvidence[]; }
export const testRule = (id:string, content:string, messages:RuleTestMessage[] = []) => http.post<RuleTestResult>(`/iqc/config/rules/${id}/test`, { content, messages }).then((response) => response.data);
export interface DlsImportItem { sheetName:string; ruleName:string; ruleCode:string; status:"VALID"|"CREATED"|"SKIPPED"|"FAILED"; ruleId?:string; definitionCount:number; executableRuleCount:number; warnings:string[]; message:string; }
export interface DlsImportResult { fileName:string; preview:boolean; sheetCount:number; createdCount:number; validCount:number; skippedCount:number; failedCount:number; items:DlsImportItem[]; }
export const importDlsRules = (file:File, preview:boolean, excludeTests = true) => {
  const data = new FormData(); data.append("file", file);
  return http.post<DlsImportResult>("/iqc/config/rules/import-dls", data, { params:{ preview, excludeTests } }).then(response => response.data);
};
export const listRuleSets = () => http.get<QualityRuleSet[]>("/iqc/config/rule-sets").then((response) => response.data);
export const createRuleSet = (data:QualityRuleSetRequest) => http.post<QualityRuleSet>("/iqc/config/rule-sets",data).then(response=>response.data);
export const submitRuleSet = (id:string) => http.post<QualityRuleSet>(`/iqc/config/rule-sets/${id}/submit`).then(response=>response.data);
export const approveRuleSet = (id:string) => http.post<QualityRuleSet>(`/iqc/config/rule-sets/${id}/approve`).then(response=>response.data);
export const rejectRuleSet = (id:string) => http.post<QualityRuleSet>(`/iqc/config/rule-sets/${id}/reject`).then(response=>response.data);

export interface RuntimeMonitoringRow {
  asset: string;
  version: string;
  stats: Partial<Record<"count" | "success" | "errors" | "inputTokens" | "outputTokens" | "meanMillis" | "p95Millis" | "completeUsage" | "attempts" | "fallback", number>>;
}

export interface RuntimeMonitoringPoint { time: number; value: number | null }

export interface RuntimeMonitoringReport {
  rows: RuntimeMonitoringRow[];
  totals?: RuntimeMonitoringRow["stats"] & { targets?: number; targetsUp?: number };
  points: RuntimeMonitoringPoint[];
  trends?: Partial<Record<RuntimeMonitoringFilters["trend"], RuntimeMonitoringPoint[]>>;
}

export interface RuntimeMonitoringFilters {
  kind: "model" | "agent";
  window: "1h" | "24h" | "7d";
  source: "business" | "debug" | "connection" | "all";
  trend: "count" | "errors" | "tokens" | "inputTokens" | "outputTokens" | "meanMillis" | "p95Millis";
  agentId?: string;
  version?: number;
}

export const getRuntimeMonitoring = (params: RuntimeMonitoringFilters) =>
  http.get<RuntimeMonitoringReport>("/iac/agent-assets/models/monitoring", { params: { view: "runtime", ...params } })
    .then(response => response.data);
