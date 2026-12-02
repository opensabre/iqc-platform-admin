import http from "@/api/http";

export interface PromptContent {
  name: string;
  description?: string;
  content: string;
}

export interface AgentPrompt extends PromptContent {
  id: string;
  code: string;
  status: "ENABLED" | "DISABLED";
  versionNo: number;
  createdTime?: string;
}

const base = "/iac/agent-assets/prompts";
const promptPath = (id: string) => `${base}/${encodeURIComponent(id)}`;

export const listPrompts = () => http.get<AgentPrompt[]>(base).then(response => response.data);
export const createPrompt = (data: PromptContent & { code: string }) => http.post<AgentPrompt>(base, data);
export const editPrompt = (id: string, data: PromptContent & { expectedVersion: number }) =>
  http.put<AgentPrompt>(promptPath(id), data);
export const setPromptAvailability = (id: string, expectedVersion: number, enabled: boolean) =>
  http.put<AgentPrompt>(`${promptPath(id)}/availability`, { expectedVersion, enabled });
export const listPromptVersions = (id: string) =>
  http.get<AgentPrompt[]>(`${promptPath(id)}/versions`).then(response => response.data);
export const restorePrompt = (id: string, versionNo: number, expectedVersion: number) =>
  http.post<AgentPrompt>(`${promptPath(id)}/versions/${versionNo}/restore`, { expectedVersion });
