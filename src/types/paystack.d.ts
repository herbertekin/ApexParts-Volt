export interface PaystackMetadataCustomField {
  display_name: string;
  variable_name: string;
  value: string;
}

export interface PaystackTransactionResponse {
  reference: string;
  status?: string;
  trans?: string;
  transaction?: string;
  message?: string;
}

export interface PaystackSetupConfig {
  key: string;
  email: string;
  amount: number;
  currency?: 'USD' | 'KES' | 'NGN' | 'GHS' | 'ZAR';
  channels?: Array<'card' | 'bank' | 'ussd' | 'qr' | 'mobile_money' | 'bank_transfer' | 'eft'>;
  ref?: string;
  metadata?: {
    custom_fields?: PaystackMetadataCustomField[];
    customer_name?: string;
    customer_email?: string;
    shipping_address?: {
      street: string;
      city: string;
      state: string;
      zip: string;
    };
    shipping_carrier?: string;
    items?: Array<{
      product_id: string;
      sku: string;
      title: string;
      quantity: number;
      unit_price_usd: number;
    }>;
  };
  callback: (response: PaystackTransactionResponse) => void;
  onClose: () => void;
}

export interface PaystackHandler {
  openIframe: () => void;
}

declare global {
  interface Window {
    PaystackPop?: {
      setup: (config: PaystackSetupConfig) => PaystackHandler;
    };
  }
}
