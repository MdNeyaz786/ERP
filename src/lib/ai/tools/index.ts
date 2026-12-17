export type { FormItemDraft, FormDraftData } from './write/challanTools';

// Read Tools
export { checkStockTool, checkGroupItemsTool } from './read/stockTools';
export { searchPartyTool, checkPartyLedgerTool } from './read/partyTools';

// Write Tools
export { draftOutwardChallanTool, draftTaxInvoiceTool } from './write/challanTools';
export { draftEstimateTool } from './write/estimateTools';
export { draftInwardStockTool } from './write/inwardTools';
export { draftNewItemTool } from './write/itemTools';
export { draftNewPartyTool, draftRecordPaymentTool } from './write/partyTools';

/**
 * Tool schemas exposed to Groq LLM
 */
export const ERP_AI_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'check_stock',
      description: 'Check available quantity, price, and group for an item or shade code in godown stock.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The shade code or item name to check (e.g. FP412, LP306, Fluted Panel).',
          },
          category: {
            type: 'string',
            description: 'Optional category (e.g. Panel, L-Profile, U-Profile).',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_group_items',
      description: 'List all items and shades available in a product group (e.g. Fluted Panel, Luxe Panel, Charcoal Louvers).',
      parameters: {
        type: 'object',
        properties: {
          group_name: {
            type: 'string',
            description: 'Name of the product group to check.',
          },
          category: {
            type: 'string',
            description: 'Optional category filter.',
          },
        },
        required: ['group_name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_party',
      description: 'Search customer or dealer party by name, phone, address, or GSTIN.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Customer or dealer name or mobile number (e.g. Sharma Interior, Aditya).',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_party_ledger',
      description: 'Check customer account hisaab, total billed, total received, and outstanding balance due.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Customer or dealer name (e.g. Sharma, Aditya Sales).',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_outward_challan',
      description: 'Prepare an outward delivery challan draft for dispatches. Supports single or multi-item batches. ONLY call this tool if user provided both the customer party name AND at least one item with shade code and quantity. If missing, ask the user.',
      parameters: {
        type: 'object',
        properties: {
          party_name: {
            type: 'string',
            description: 'Name of the buyer/customer party.',
          },
          ship_to_name: {
            type: 'string',
            description: 'Consignee / recipient person name at delivery site (optional, defaults to party name).',
          },
          ship_to_mobile: {
            type: 'string',
            description: 'Recipient phone number at delivery site (optional).',
          },
          ship_to_address: {
            type: 'string',
            description: 'Physical site delivery address (optional, defaults to customer billing address).',
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shade_code: { type: 'string', description: 'Shade code (e.g. FP412)' },
                item_category: { type: 'string', description: 'Category (Panel, L-Profile, U-Profile, etc.)' },
                quantity: { type: 'number', description: 'Quantity in pieces (must be > 0)' },
                price_per_unit: { type: 'number', description: 'Price per piece (optional, can be 0 for challan)' },
                gst_rate: { type: 'number', description: 'GST rate percentage: 0, 5, 12, 18, or 28 (defaults to 18)' },
                hsn_sac: { type: 'string', description: 'HSN code override (optional)' },
              },
              required: ['shade_code', 'quantity'],
            },
            description: 'List of dispatched items.',
          },
          vehicle_no: { type: 'string', description: 'Vehicle number or tempo details (optional)' },
          is_invoice_required: { type: 'boolean', description: 'True if GST invoice is required' },
          notes: { type: 'string', description: 'Special delivery instructions or remarks' },
        },
        required: ['party_name', 'items'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_tax_invoice',
      description: 'Prepare a GST Tax Invoice (Pakka Bill) & Delivery Challan draft. ONLY call this tool if user provided customer name and items with shade code and quantity. If missing, ask the user.',
      parameters: {
        type: 'object',
        properties: {
          party_name: { type: 'string', description: 'Name of the buyer/customer party.' },
          ship_to_name: { type: 'string', description: 'Recipient name at site (optional)' },
          ship_to_mobile: { type: 'string', description: 'Recipient mobile at site (optional)' },
          ship_to_address: { type: 'string', description: 'Site delivery address (optional)' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shade_code: { type: 'string', description: 'Shade code (e.g. FP412)' },
                item_category: { type: 'string', description: 'Category (Panel, L-Profile, U-Profile, etc.)' },
                quantity: { type: 'number', description: 'Quantity in pieces' },
                price_per_unit: { type: 'number', description: 'Unit rate' },
                gst_rate: { type: 'number', description: 'GST rate percentage: 0, 5, 12, 18, or 28 (defaults to 18)' },
                hsn_sac: { type: 'string', description: 'HSN code override (optional)' },
              },
              required: ['shade_code', 'quantity'],
            },
            description: 'List of billed items.',
          },
          vehicle_no: { type: 'string', description: 'Vehicle number' },
          notes: { type: 'string', description: 'Invoice remarks' },
        },
        required: ['party_name', 'items'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_estimate',
      description: 'Draft a sales quotation / kaccha estimate for a client. Can include regular catalog shades, items not in godown stock, OR custom items/services (e.g. Labour, Transport, Fitting, custom profiles, adhesive, flooring). Godown stock is NOT required.',
      parameters: {
        type: 'object',
        properties: {
          party_name: { type: 'string', description: 'Name of the customer or prospective buyer.' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shade_code: { type: 'string', description: 'Shade code (e.g. FP412, NA420) or "CUSTOM" if it is a custom item/service' },
                item_name: { type: 'string', description: 'Descriptive item name (e.g. "Labour charge", "Fitting & Installation", "Fluted Panel - FP412", "Transport")' },
                item_category: { type: 'string', description: 'Category (Panel, L-Profile, U-Profile, Service, Custom, etc.)' },
                quantity: { type: 'number', description: 'Quantity in pieces, sqft, or units' },
                unit: { type: 'string', description: 'Unit: PCS, SQFT, BOX, RFT, MTR (defaults to PCS)' },
                price_per_unit: { type: 'number', description: 'Estimated unit rate / price' },
                gst_rate: { type: 'number', description: 'GST rate percentage: 0, 5, 12, 18, 28 (defaults to 18, or 0 for labour/transport)' },
                hsn_sac: { type: 'string', description: 'HSN / SAC code (optional)' },
              },
              required: ['quantity'],
            },
            description: 'List of quotation items.',
          },
          notes: { type: 'string', description: 'Quotation notes or validity' },
        },
        required: ['party_name', 'items'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_inward_stock',
      description: 'Draft an inward stock entry to add pieces to an EXISTING item/shade. If user does not specify which category (Panel, L-Profile, U-Profile) to add pieces to, first call check_stock to see and clarify existing categories to the user.',
      parameters: {
        type: 'object',
        properties: {
          shade_code: { type: 'string', description: 'Existing shade code (e.g. FP412)' },
          item_category: { type: 'string', description: 'Category to add pieces to (Panel, L-Profile, U-Profile)' },
          quantity: { type: 'number', description: 'Number of pieces to add' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                item_category: { type: 'string', description: 'Category name' },
                quantity: { type: 'number', description: 'Pieces to add' },
              },
              required: ['item_category', 'quantity'],
            },
            description: 'Optional multi-category piece addition (e.g. Panel: 50, L-Profile: 10)',
          },
          group_name: { type: 'string', description: 'Product group (e.g. Fluted Panel)' },
          price_per_unit: { type: 'number', description: 'Purchase or default price' },
          vendor_name: { type: 'string', description: 'Supplier or factory name' },
        },
        required: ['shade_code'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_new_item',
      description: 'Draft a NEW item/shade creation and multi-category initial stock setup. Automatically defaults omitted standard categories (Panel, L-Profile, U-Profile) to 0 pcs. If user has not provided shade code, ask for details instead of calling.',
      parameters: {
        type: 'object',
        properties: {
          shade_code: { type: 'string', description: 'New unique shade code (e.g. FP415, LP502)' },
          group_name: { type: 'string', description: 'Product group name (e.g. Fluted Panel, Luxe Panel)' },
          categories: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                item_category: { type: 'string', description: 'Category name (Panel, L-Profile, U-Profile, etc.)' },
                quantity: { type: 'number', description: 'Initial pieces (defaults to 0 if not specified)' },
                price_per_unit: { type: 'number', description: 'Unit rate (optional)' },
              },
              required: ['item_category'],
            },
            description: 'List of categories with initial pieces. Unprovided standard categories will be 0 pcs.',
          },
          default_price: { type: 'number', description: 'Default selling/purchase price per piece' },
          gst_rate: { type: 'number', description: 'GST rate percentage (e.g. 18)' },
          hsn_sac: { type: 'string', description: 'Optional HSN Code (e.g. 3918). Leave empty if user did not provide.' },
        },
        required: ['shade_code'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_new_party',
      description: 'Draft a new customer or business party registration record. ONLY call this tool if user provided a real, genuine customer or business name. NEVER call with dummy names or "?". If user says "new party add karo" without giving a name, ask for details instead of calling this tool.',
      parameters: {
        type: 'object',
        properties: {
          party_name: { type: 'string', description: 'Business or customer name (genuine name required)' },
          phone: { type: 'string', description: '10-digit mobile number' },
          address: { type: 'string', description: 'Shop or site address' },
          gstin: { type: 'string', description: '15-character GSTIN number (optional)' },
          state: { type: 'string', description: 'State (defaults to Haryana)' },
        },
        required: ['party_name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draft_record_payment',
      description: 'Draft a customer payment receipt. ONLY call if both customer name and amount are provided. If missing, ask the user.',
      parameters: {
        type: 'object',
        properties: {
          party_name: { type: 'string', description: 'Name of the paying customer.' },
          amount: { type: 'number', description: 'Amount in Rupees' },
          payment_mode: { type: 'string', enum: ['CASH', 'UPI', 'BANK', 'CHEQUE'], description: 'Payment method' },
          notes: { type: 'string', description: 'Payment remarks' },
        },
        required: ['party_name', 'amount'],
      },
    },
  },
];
