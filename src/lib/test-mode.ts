// Switches for automated tests. They only work on the in-memory adapter,
// which never holds real data, and are refused on any production deploy.

import { isProductionDeploy } from "./deploy-env";

export function testRoutesEnabled(): boolean {
  return process.env.DATA_ADAPTER === "memory" && !isProductionDeploy();
}

/** Lets Playwright sign in to /admin without Supabase. */
export function testAuthBypassEnabled(): boolean {
  return testRoutesEnabled() && process.env.E2E_AUTH_BYPASS === "1" && !process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export const TEST_ADMIN_COOKIE = "cbe_test_admin";
