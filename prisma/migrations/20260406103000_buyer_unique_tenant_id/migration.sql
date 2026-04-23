-- Drop non-unique index on Buyer.tenant_id (replaced by unique constraint)
DROP INDEX IF EXISTS "Buyer_tenant_id_idx";

-- Enforce: at most one Buyer row per Tenant
CREATE UNIQUE INDEX "Buyer_tenant_id_key" ON "Buyer"("tenant_id");
