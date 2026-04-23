import { prisma } from "../prisma.js";
import { fetchContacts, fetchAccounts, ensureValidToken, fetchTrackingCategories, fetchInvoices } from "./xero.service.js";

/**
 * Service to handle the synchronization of data from Xero to Bizhub.
 */

export const syncAll = async (tenantId: string) => {
  console.log(`🔄 Starting Initial Xero Sync for Tenant: ${tenantId}`);
  try {
    // 1. Sync Organisation Details
    await syncOrganisation(tenantId);
    
    // 2. Sync Chart of Accounts
    await syncAccounts(tenantId);
    
    // 3. Sync Contacts (Buyers)
    await syncContacts(tenantId);

    // 4. Sync Tracking Categories
    await syncTrackingCategories(tenantId);

    // 5. Sync Invoices
    await syncInvoices(tenantId);

    // 6. Sync BizHub Invoices (specific to our local creations)
    await syncBizHubInvoices(tenantId);

    console.log(`✅ Xero Sync Complete for Tenant: ${tenantId}`);
  } catch (error: any) {
    console.error(`❌ Xero Sync Failed for Tenant: ${tenantId}`, error.message);
  }
};

// ... existing functions ...

/**
 * SYNC BIZHUB INVOICES (Status updates for invoices created via BizHub)
 */
export const syncBizHubInvoices = async (tenantId: string) => {
  const bizInvoices = await prisma.bizHubInvoice.findMany({
    where: { tenant_id: tenantId, fulfillment_path: "xero", xero_invoice_id: { not: null } }
  });

  if (bizInvoices.length === 0) return;

  const xeroInvoices = await fetchInvoices(tenantId);
  
  if (xeroInvoices && xeroInvoices.length > 0) {
    for (const bizInv of bizInvoices) {
      const match = xeroInvoices.find(xi => xi.invoiceID === bizInv.xero_invoice_id);
      if (match) {
        await prisma.bizHubInvoice.update({
          where: { id: bizInv.id },
          data: {
            status: mapXeroStatusToBizHub(match.status?.toString() || "DRAFT"),
            invoice_number: match.invoiceNumber || bizInv.invoice_number,
            total: match.total || bizInv.total,
            amount_due: match.amountDue || bizInv.amount_due,
            updated_at: new Date()
          }
        });
      }
    }
    console.log(`🧾 Synced Status for ${bizInvoices.length} BizHub Invoices.`);
  }
};

const mapXeroStatusToBizHub = (xeroStatus: string): any => {
    switch (xeroStatus.toUpperCase()) {
        case 'DRAFT': return 'DRAFT';
        case 'SUBMITTED': return 'SUBMITTED';
        case 'AUTHORISED': return 'AUTHORISED';
        case 'SENT': return 'SENT';
        case 'PAID': return 'PAID';
        case 'VOIDED': return 'VOIDED';
        case 'DELETED': return 'DELETED';
        default: return 'DRAFT';
    }
};


export const syncOrganisation = async (tenantId: string) => {
  const { xeroClient, xeroTenantId } = await ensureValidToken(tenantId);
  const response = await xeroClient.accountingApi.getOrganisations(xeroTenantId);
  const org = response.body.organisations?.[0];

  if (org && org.name) {
    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        name: org.name,
      }
    });
  }
};

export const syncAccounts = async (tenantId: string) => {
  const accounts = await fetchAccounts(tenantId);
  
  if (accounts && accounts.length > 0) {
    // Upsert each account
    for (const acc of accounts) {
      if (!acc.accountID) continue;
      
      await prisma.xeroAccount.upsert({
        where: {
          tenant_id_xero_account_id: {
            tenant_id: tenantId,
            xero_account_id: acc.accountID
          }
        },
        update: {
          code: acc.code || "",
          name: acc.name || "",
          type: acc.type?.toString() || "OTHER",
          status: acc.status?.toString() || "ACTIVE",
          updated_at: new Date()
        },
        create: {
          tenant_id: tenantId,
          xero_account_id: acc.accountID,
          code: acc.code || "",
          name: acc.name || "",
          type: acc.type?.toString() || "OTHER",
          status: acc.status?.toString() || "ACTIVE"
        }
      });
    }
    console.log(`📊 Synced ${accounts.length} Accounts from Xero.`);
  }
};

export const syncContacts = async (tenantId: string) => {
  const contacts = await fetchContacts(tenantId);
  
  if (contacts && contacts.length > 0) {
    for (const con of contacts) {
      if (!con.contactID) continue;

      if (con.contactStatus?.toString() === "ARCHIVED") {
        await prisma.xeroContact.deleteMany({
          where: { tenant_id: tenantId, xero_contact_id: con.contactID },
        });
        continue;
      }

      await prisma.xeroContact.upsert({
        where: {
          tenant_id_xero_contact_id: {
            tenant_id: tenantId,
            xero_contact_id: con.contactID
          }
        },
        update: {
            name: con.name || "Unnamed Contact",
            email: con.emailAddress || null,
            phone: con.phones?.[0]?.phoneNumber || null,
            is_customer: con.isCustomer ?? true,
            is_supplier: con.isSupplier ?? false,
            updated_at: new Date()
        },
        create: {
            tenant_id: tenantId,
            xero_contact_id: con.contactID,
            name: con.name || "Unnamed Contact",
            email: con.emailAddress || null,
            phone: con.phones?.[0]?.phoneNumber || null,
            is_customer: con.isCustomer ?? true,
            is_supplier: con.isSupplier ?? false,
        }
      });
    }
    console.log(`👤 Synced ${contacts.length} Contacts from Xero.`);
  }
};

/**
 * SYNC TRACKING CATEGORIES
 */
export const syncTrackingCategories = async (tenantId: string) => {
  const categories = await fetchTrackingCategories(tenantId);
  
  if (categories && categories.length > 0) {
    for (const cat of categories) {
      if (!cat.trackingCategoryID) continue;
      
      const dbCat = await prisma.xeroTrackingCategory.upsert({
        where: {
          tenant_id_xero_tracking_id: {
            tenant_id: tenantId,
            xero_tracking_id: cat.trackingCategoryID
          }
        },
        update: {
            name: cat.name || "Unnamed Category",
            status: cat.status?.toString() || "ACTIVE",
            updated_at: new Date()
        },
        create: {
            tenant_id: tenantId,
            xero_tracking_id: cat.trackingCategoryID,
            name: cat.name || "Unnamed Category",
            status: cat.status?.toString() || "ACTIVE"
        }
      });
      
      // Update options
      if (cat.options && cat.options.length > 0) {
        for (const opt of cat.options) {
            if (!opt.trackingOptionID) continue;
            
            await prisma.xeroTrackingOption.upsert({
                where: {
                    tracking_category_id_xero_option_id: {
                        tracking_category_id: dbCat.id,
                        xero_option_id: opt.trackingOptionID
                    }
                },
                update: {
                    name: opt.name || "Unnamed Option",
                    status: opt.status?.toString() || "ACTIVE",
                    updated_at: new Date()
                },
                create: {
                    tracking_category_id: dbCat.id,
                    xero_option_id: opt.trackingOptionID,
                    name: opt.name || "Unnamed Option",
                    status: opt.status?.toString() || "ACTIVE"
                }
            });
        }
      }
    }
    console.log(`🏷️ Synced ${categories.length} Tracking Categories from Xero.`);
  }
};

/**
 * SYNC INVOICE SUMMARIES
 */
export const syncInvoices = async (tenantId: string) => {
  const invoices = await fetchInvoices(tenantId);
  
  if (invoices && invoices.length > 0) {
    for (const inv of invoices) {
      if (!inv.invoiceID) continue;
      
      await prisma.xeroInvoice.upsert({
        where: {
          tenant_id_xero_invoice_id: {
            tenant_id: tenantId,
            xero_invoice_id: inv.invoiceID
          }
        },
        update: {
            invoice_number: inv.invoiceNumber || null,
            total: inv.total || 0,
            amount_due: inv.amountDue || 0,
            status: inv.status?.toString() || "DRAFT",
            contact_name: inv.contact?.name || "Unknown Contact",
            date: inv.date ? new Date(inv.date) : null,
            due_date: inv.dueDate ? new Date(inv.dueDate) : null,
            updated_at: new Date()
        },
        create: {
            tenant_id: tenantId,
            xero_invoice_id: inv.invoiceID,
            invoice_number: inv.invoiceNumber || null,
            total: inv.total || 0,
            amount_due: inv.amountDue || 0,
            status: inv.status?.toString() || "DRAFT",
            contact_name: inv.contact?.name || "Unknown Contact",
            date: inv.date ? new Date(inv.date) : null,
            due_date: inv.dueDate ? new Date(inv.dueDate) : null,
        }
      });
    }
    console.log(`🧾 Synced ${invoices.length} Invoice Summaries from Xero.`);
  }
};
