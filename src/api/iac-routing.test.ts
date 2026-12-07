import { beforeEach, describe, expect, it, vi } from "vitest";
import http from "./http";
import { listAgents, listAgentVersions, listModelProfiles, getModelAttemptStats, getRuntimeMonitoring, listMcpServers, listSkills, getSkillVersion, importSkillPackage, getAgentVersionEffect, listRules } from "./config";
import { queryAgentSessions, listAgentSessions, getAgentSession, queryAgentFailures } from "./agent-sessions";
vi.mock("./http", () => ({ default: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn().mockResolvedValue({ data: {} }) } }));

describe("existing frontend routes to each backend owner", () => {
  beforeEach(() => vi.clearAllMocks());
  it("queries IAC capabilities through the existing frontend", async () => {
    await listAgents(); await listAgentVersions("a"); await listModelProfiles(); await getModelAttemptStats(); await listMcpServers(); await listSkills();
    expect(vi.mocked(http.get).mock.calls.map(call => call[0])).toEqual([
      "/iac/config/agents", "/iac/config/agents/a/versions", "/iac/agent-assets/models", "/iac/agent-assets/models/monitoring", "/iac/agent-assets/mcps", "/iac/agent-assets/skills",
    ]);
  });
  it("previews Skill ZIPs before importing and loads immutable version details", async () => {
    const file = new File(["zip"], "example.zip", { type: "application/zip" });
    await importSkillPackage(file, true);
    await importSkillPackage(file, false);
    await getSkillVersion("skill-id", 2);

    const [preview, commit] = vi.mocked(http.post).mock.calls;
    expect(preview[0]).toBe("/iac/agent-assets/skills");
    expect(commit[0]).toBe(preview[0]);
    expect((preview[1] as FormData).get("file")).toEqual(file);
    expect((commit[1] as FormData).get("file")).toEqual(file);
    expect(preview[2]).toEqual({ params: { preview: true } });
    expect(commit[2]).toEqual({ params: { preview: false } });
    expect(http.get).toHaveBeenCalledWith("/iac/agent-assets/skills/skill-id/versions/2");
  });
  it("reuses the model monitoring permission route for historical runtime reports", async () => {
    const filters = { kind: "agent", window: "24h", source: "debug", trend: "tokens", agentId: "agent-1", version: 2 } as const;
    await getRuntimeMonitoring(filters);
    expect(http.get).toHaveBeenCalledWith("/iac/agent-assets/models/monitoring", { params: { view: "runtime", ...filters } });
  });
  it("loads scoped failure records using the existing execution permission route", async () => {
    const filters = { failureWindow: "7d", source: "business", agentId: "agent-1", version: 2, current: 2, size: 10 } as const;
    await queryAgentFailures(filters);
    expect(http.get).toHaveBeenCalledWith("/iac/config/agent-sessions/executions", { params: filters });
  });
  it("queries global and agent-specific histories through IAC", async () => {
    const filters = { current: 1, size: 20, owner: "alice" };
    await queryAgentSessions(filters); await listAgentSessions("a", filters); await getAgentSession("a", "s");
    expect(http.get).toHaveBeenNthCalledWith(1, "/iac/config/agent-sessions", { params: filters });
    expect(http.get).toHaveBeenNthCalledWith(2, "/iac/config/agents/a/sessions", { params: filters });
    expect(http.get).toHaveBeenNthCalledWith(3, "/iac/config/agents/a/sessions/s");
  });
  it("retains inspection rules and business effect statistics in IQC", async () => {
    await listRules(); await getAgentVersionEffect("a", 2);
    expect(http.get).toHaveBeenNthCalledWith(1, "/iqc/config/rules");
    expect(http.get).toHaveBeenNthCalledWith(2, "/iqc/config/agents/a/versions/2/effect");
  });
});
