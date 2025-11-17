interface CurrencyInfo {
  symbol: string;
  name: string;
}

class CurrencyService {
  private static currencies: { [key: string]: CurrencyInfo } = {
    'USD': { symbol: '$', name: 'US Dollar' },
    'EUR': { symbol: '€', name: 'Euro' },
    'GBP': { symbol: '£', name: 'British Pound' },
    'JPY': { symbol: '¥', name: 'Japanese Yen' },
    'CNY': { symbol: '¥', name: 'Chinese Yuan' },
    'INR': { symbol: '₹', name: 'Indian Rupee' },
    'BRL': { symbol: 'R$', name: 'Brazilian Real' },
    'TRY': { symbol: '₺', name: 'Turkish Lira' },
    'RUB': { symbol: '₽', name: 'Russian Ruble' },
    'KRW': { symbol: '₩', name: 'South Korean Won' },
    'THB': { symbol: '฿', name: 'Thai Baht' },
    'VND': { symbol: '₫', name: 'Vietnamese Dong' },
    'SEK': { symbol: 'kr', name: 'Swedish Krona' },
  };

  static getSupportedCurrencies(): { [key: string]: CurrencyInfo } {
    return this.currencies;
  }

  static getCurrencyInfo(currencyCode: string): CurrencyInfo {
    return this.currencies[currencyCode] || this.currencies['USD'];
  }

  static isValidCurrency(currencyCode: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.currencies, currencyCode);
  }

  static getDefaultCurrency(): string {
    return 'USD';
  }

  // Method to add new currency support
  static addCurrency(code: string, info: CurrencyInfo): void {
    this.currencies[code] = info;
  }

  // Method to get all currency codes
  static getSupportedCurrencyCodes(): string[] {
    return Object.keys(this.currencies);
  }
}

export default CurrencyService;
export type { CurrencyInfo };
