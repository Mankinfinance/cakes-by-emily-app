// Works out whether this is a live production deploy, on Vercel or Netlify.
// Netlify sets CONTEXT at build time; DEPLOY_ENV is set explicitly in the
// Netlify site settings so the check also holds inside server functions.

export function isProductionDeploy(): boolean {
  return (
    process.env.VERCEL_ENV === "production" ||
    process.env.CONTEXT === "production" ||
    process.env.DEPLOY_ENV === "production"
  );
}
