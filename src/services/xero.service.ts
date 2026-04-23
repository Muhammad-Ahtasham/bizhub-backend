import { Currency, CurrencyCode, XeroClient, TokenSet, Contact } from "xero-node";
import { prisma } from "../prisma.js";

const clientId = process.env.XERO_CLIENT_ID || "";
const clientSecret = process.env.XERO_CLIENT_SECRET || "";
const redirectUris = [process.env.XERO_REDIRECT_URI || "http://localhost:3000/api/xero/callback"];

const scopes = [
  "openid",
  "profile",
  "email",
  "accounting.contacts.read",
  "accounting.settings.read",
  "accounting.settings",
  "accounting.invoices.read",
  "accounting.invoices",
  "accounting.contacts",
  "offline_access"
];

const getXeroClient = () => {
  return new XeroClient({
    clientId,
    clientSecret,
    redirectUris,
    scopes,
  });
};

export const getConsentUrl = async (tenantId: string) => {
  const xero = getXeroClient();
  return await xero.buildConsentUrl();
};

// We will use a custom function for buildConsentUrlWithState since 'buildConsentUrl' doesn't easily accept state in xero-node without overriding. Let's do it manually if needed, or rely on a generic consent url and handle state differently (e.g. cookie overlay).
// Actually, xero-node doesn't officially expose state on buildConsentUrl but we can construct the url manually. 
export const buildXeroAuthUrl = (state: string) => {
    const authUrl = `https://login.xero.com/identity/connect/authorize?response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUris[0] ?? "")}&scope=${encodeURIComponent(scopes.join(" "))}&state=${state}`;
    console.log("DEBUG: Generated Xero Auth URL:", authUrl);
    return authUrl;
};

export const handleCallback = async (reqUrl: string, expectedState: string) => {
  try {
    const url = new URL(reqUrl);
    const returnedState = url.searchParams.get("state");

    if (returnedState !== expectedState) {
        throw new Error("State mismatch: potential CSRF attack or session mismatch.");
    }

    // Since xero-node's apiCallback doesn't easily allow passing the 'checks' object in some versions,
    // we verify the state ourselves above and then remove it from the URL so openid-client 
    // doesn't try to perform an internal check that would fail.
    url.searchParams.delete("state");
    
    const xero = getXeroClient();
    const tokenSet: TokenSet = await xero.apiCallback(url.toString());
    await xero.updateTenants();
    
    // Get the connected tenant (assuming they chose one)
    const activeTenant = xero.tenants[0];
    const xeroTenantId = activeTenant.tenantId;

    // Decode User Profile from ID Token
    let xeroUserProfile = null;
    if (tokenSet.id_token) {
      const parts = tokenSet.id_token.split('.');
      if (parts[1]) {
        const payload = parts[1];
        const decodedPayload = JSON.parse(Buffer.from(payload, 'base64').toString());
        xeroUserProfile = {
          name: `${decodedPayload.given_name} ${decodedPayload.family_name}`,
          email: decodedPayload.email
        };
      }
    }

    return {
      tokenSet,
      xeroTenantId,
      xeroUserProfile
    };
  } catch (error) {
    console.error("Xero Callback Error: ", error);
    throw new Error("Failed to integrate with Xero.");
  }
};

/**
 * CREATE INVOICE IN XERO
 */
export const createInvoiceInXero = async (tenantId: string, payload: any) => {
    const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
    const response = await xeroClient.accountingApi.createInvoices(xeroTenantId, {
        invoices: [{
            ...payload,
            lineAmountTypes: payload.lineAmountTypes || "Exclusive"
        }]
    });
    return response.body.invoices?.[0];
};

/**
 * UPDATE INVOICE IN XERO
 */
export const updateInvoiceInXero = async (tenantId: string, xeroInvoiceId: string, payload: any) => {
    const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
    // Xero update often uses the same POST endpoint but requires the InvoiceID in the object
    const response = await xeroClient.accountingApi.updateInvoice(xeroTenantId, xeroInvoiceId, {
        invoices: [{ ...payload, invoiceID: xeroInvoiceId }]
    });
    return response.body.invoices?.[0];
};

/**
 * VOID INVOICE IN XERO
 */
export const voidInvoiceInXero = async (tenantId: string, xeroInvoiceId: string) => {
    const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
    const response = await xeroClient.accountingApi.updateInvoice(xeroTenantId, xeroInvoiceId, {
        invoices: [{ status: "VOIDED" as any, invoiceID: xeroInvoiceId }]
    });
    return response.body.invoices?.[0];
};

/**
 * POST /Invoices/{InvoiceID}/Email — empty body; Xero returns 204 on success.
 * Invoice must be ACCREC and SUBMITTED, AUTHORISED, or PAID (enforced in invoice.service before call).
 */
export const sendInvoiceEmailViaXero = async (tenantId: string, xeroInvoiceId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
  await xeroClient.accountingApi.emailInvoice(xeroTenantId, xeroInvoiceId, {});
  return true;
};

/**
 * CREATE CONTACT IN XERO
 */
export const createContactInXero = async (tenantId: string, contactData: Record<string, unknown>) => {
    const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
    const response = await xeroClient.accountingApi.createContacts(xeroTenantId, {
        contacts: [contactData],
    });
    return response.body.contacts?.[0];
};

/** Xero does not hard-delete contacts via API; archiving removes them from active use. */
export const archiveContactInXero = async (tenantId: string, xeroContactId: string) => {
    const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
    const response = await xeroClient.accountingApi.updateContact(
        xeroTenantId,
        xeroContactId,
        {
            contacts: [
                {
                    contactID: xeroContactId,
                    contactStatus: Contact.ContactStatusEnum.ARCHIVED,
                },
            ],
        },
        undefined
    );
    return response.body.contacts?.[0];
};

/**
 * FETCH TRACKING CATEGORIES
 */
export const fetchTrackingCategories = async (bizhubTenantId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const response = await xeroClient.accountingApi.getTrackingCategories(xeroTenantId);
  return response.body.trackingCategories;
};

/**
 * FETCH INVOICES (Summary only)
 */
export const fetchInvoices = async (bizhubTenantId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  // We fetch high level summaries. You can filter by status or date if needed.
  const response = await xeroClient.accountingApi.getInvoices(xeroTenantId);
  return response.body.invoices;
};

/**
 * FETCH LIVE INVOICE DETAILS (Does NOT save to DB)
 */
export const fetchInvoiceLiveDetails = async (bizhubTenantId: string, xeroInvoiceId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const response = await xeroClient.accountingApi.getInvoice(xeroTenantId, xeroInvoiceId);
  return response.body.invoices?.[0];
};

/**
 * FETCH LIVE PDF URL (Online Invoice link)
 */
export const fetchOnlineInvoiceUrl = async (bizhubTenantId: string, xeroInvoiceId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const response = await xeroClient.accountingApi.getOnlineInvoice(xeroTenantId, xeroInvoiceId);
  return response.body.onlineInvoices?.[0]?.onlineInvoiceUrl;
};

/**
 * FETCH RAW PDF BUFFER
 */
export const fetchInvoicePdfBuffer = async (bizhubTenantId: string, xeroInvoiceId: string): Promise<Buffer> => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const response = await xeroClient.accountingApi.getInvoiceAsPdf(xeroTenantId, xeroInvoiceId, {
    headers: { 'Accept': 'application/pdf' }
  });
  return response.body as Buffer;
};

/**
 * Validates and refreshes the token if needed
 */
export const ensureValidToken = async (tenantId: string) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId }
  });

  if (!tenant || !tenant.xero_refresh_token || !tenant.xero_tenant_id) {
    throw new Error("Xero is not connected for this tenant.");
  }

  // Check if token is expired OR if access_token is missing
  const now = new Date();
  const isExpired = tenant.xero_token_expiry && tenant.xero_token_expiry < now;
  const isMissingAccess = !tenant.xero_access_token;

  if (isExpired || isMissingAccess) {
    console.log(`[XERO] Token for tenant ${tenantId} is ${isMissingAccess ? 'missing' : 'expired'}. Refreshing...`);
    
    const xero = getXeroClient();

    // xero-node's setTokenSet() always calls setAccessToken(), which throws if access_token
    // is missing — so we must not use setTokenSet({ refresh_token }) + refreshToken().
    // refreshWithRefreshToken exchanges the refresh token via the token endpoint directly.
    try {
      const newTokenSet = await xero.refreshWithRefreshToken(
        clientId,
        clientSecret,
        tenant.xero_refresh_token
      );
      
      const expiresAt = new Date(Date.now() + ((newTokenSet.expires_in || 1800) * 1000));
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          xero_access_token: newTokenSet.access_token ?? null,
          xero_refresh_token: newTokenSet.refresh_token ?? null,
          xero_token_expiry: expiresAt,
        }
      });

      xero.setTokenSet(newTokenSet);
      return { xeroClient: xero, xeroTenantId: tenant.xero_tenant_id };
    } catch (error: any) {
      console.error(`[XERO] Refresh failed for tenant ${tenantId}:`, error.message);
      throw new Error(`Xero session expired. Please reconnect your Xero account.`);
    }
  }

  // Token is still valid in DB — set it on a fresh client instance
  const xero = getXeroClient();
  xero.setTokenSet({
    access_token: tenant.xero_access_token!,
    refresh_token: tenant.xero_refresh_token!,
    token_type: "Bearer"
  });

  return { xeroClient: xero, xeroTenantId: tenant.xero_tenant_id };
};

/**
 * WIPES XERO CONNECTION
 */
export const disconnectXero = async (tenantId: string) => {
  return prisma.tenant.update({
    where: { id: tenantId },
    data: {
      xero_tenant_id: null,
      xero_access_token: null,
      xero_refresh_token: null,
      xero_token_expiry: null,
    }
  });
};

export const fetchContacts = async (bizhubTenantId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const response = await xeroClient.accountingApi.getContacts(xeroTenantId);
  return response.body.contacts;
};

export const createAttachmentInXero = async (
  tenantId: string,
  xeroInvoiceId: string,
  fileBuffer: Buffer,
  fileName: string,
  contentType: string
) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
  // Xero: PUT /Invoices/{id}/Attachments/{filename} with raw body; SDK uses PUT (POST also valid in Xero docs).
  const response = await xeroClient.accountingApi.createInvoiceAttachmentByFileName(
    xeroTenantId,
    xeroInvoiceId,
    fileName,
    fileBuffer,
    undefined,
    undefined,
    { headers: { "Content-Type": contentType || "application/octet-stream" } }
  );
  return response.body.attachments?.[0];
};

export const fetchAccounts = async (bizhubTenantId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const response = await xeroClient.accountingApi.getAccounts(xeroTenantId);
  return response.body.accounts;
};

/** Live list from Xero (GET /Currencies). Requires accounting.settings.read. */
export const fetchCurrencies = async (bizhubTenantId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const response = await xeroClient.accountingApi.getCurrencies(xeroTenantId);
  return response.body.currencies ?? [];
};

/**
 * Add a currency to the Xero org (maps to PUT Currencies). Cannot be removed after add.
 * Requires OAuth scope accounting.settings — reconnect Xero if token was issued without it.
 */
export const createCurrencyInXero = async (
  bizhubTenantId: string,
  code: string,
  description?: string
) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(bizhubTenantId);
  const currency = new Currency();
  currency.code = code as unknown as CurrencyCode;
  if (description) currency.description = description;
  const response = await xeroClient.accountingApi.createCurrency(xeroTenantId, currency);
  return response.body.currencies ?? [];
};
