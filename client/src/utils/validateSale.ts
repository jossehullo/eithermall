import type { InvoiceItem } from '@/types/product';

export interface ValidationResult {
  valid: boolean;
  message?: string;
}

export function validateSale(
  items: InvoiceItem[],
  total: number,
  paid: number,
  customer?: any
): ValidationResult {
  if (items.length === 0) {
    return {
      valid: false,
      message: 'Invoice has no items.',
    };
  }

  if (paid <= 0) {
    const canBuyOnCredit = customer && customer.creditAllowed === true;

    if (!canBuyOnCredit) {
      return {
        valid: false,
        message: 'No payment entered.',
      };
    }
  }

  if (paid < total) {
    const canBuyOnCredit = customer && customer.creditAllowed === true;

    if (!canBuyOnCredit) {
      return {
        valid: false,
        message: 'Payment is less than invoice total.',
      };
    }
  }
  return {
    valid: true,
  };
}
