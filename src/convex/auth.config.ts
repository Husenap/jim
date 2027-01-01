// Convex reads this at deployment time; the domain is a
// Convex-deployment-only variable (not `.env.local`) — see
// docs/agent/env.md. Throw naming it instead of registering a
// provider with an `undefined` domain (#146).
const issuerDomain = process.env.CLERK_JWT_ISSUER_DOMAIN;
if (!issuerDomain) {
  throw new Error(
    "CLERK_JWT_ISSUER_DOMAIN is not set in the Convex deployment's environment. Set it in the Convex dashboard (see docs/agent/env.md).",
  );
}

const authConfig = {
  providers: [
    {
      domain: issuerDomain,
      applicationID: "convex",
    },
  ],
};

export default authConfig;
