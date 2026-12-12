import { afterEach, describe, expect, it, vi } from "vitest";
import { isProductionDeploy } from "@/lib/deploy-env";
import { testRoutesEnabled } from "@/lib/test-mode";

afterEach(() => vi.unstubAllEnvs());

function clearDeployEnv() {
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("CONTEXT", "");
  vi.stubEnv("DEPLOY_ENV", "");
}

describe("isProductionDeploy", () => {
  it("is false locally", () => {
    clearDeployEnv();
    expect(isProductionDeploy()).toBe(false);
  });

  it("is true on a Vercel production deploy", () => {
    clearDeployEnv();
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isProductionDeploy()).toBe(true);
  });

  it("is true on a Netlify production build or when DEPLOY_ENV is set", () => {
    clearDeployEnv();
    vi.stubEnv("CONTEXT", "production");
    expect(isProductionDeploy()).toBe(true);
    clearDeployEnv();
    vi.stubEnv("DEPLOY_ENV", "production");
    expect(isProductionDeploy()).toBe(true);
  });

  it("is false on Netlify deploy previews", () => {
    clearDeployEnv();
    vi.stubEnv("CONTEXT", "deploy-preview");
    expect(isProductionDeploy()).toBe(false);
  });

  it("switches the test routes off in production even with the memory adapter", () => {
    clearDeployEnv();
    vi.stubEnv("DATA_ADAPTER", "memory");
    expect(testRoutesEnabled()).toBe(true);
    vi.stubEnv("DEPLOY_ENV", "production");
    expect(testRoutesEnabled()).toBe(false);
  });
});
