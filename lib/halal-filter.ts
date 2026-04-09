// Shariah compliance layer — AAOIFI methodology for stocks, utility-token criteria for crypto
// Static curated whitelists with explicit haram blocking

// Halal stocks: debt ratio <33%, interest income <5%, haram revenue <5%
const HALAL_STOCKS: Set<string> = new Set([
  // US Tech (low debt, halal revenue)
  "AAPL", "MSFT", "GOOGL", "GOOG", "AMZN", "NVDA", "META", "TSLA", "AVGO", "ADBE",
  "CRM", "ORCL", "CSCO", "ACN", "INTC", "AMD", "TXN", "QCOM", "AMAT", "NOW",
  "INTU", "SNPS", "CDNS", "PANW", "CRWD", "FTNT", "DDOG", "ZS", "NET", "SHOP",
  // Healthcare (pharma — generally halal)
  "UNH", "JNJ", "LLY", "PFE", "ABBV", "MRK", "TMO", "ABT", "DHR", "BMY",
  // Consumer / Industrial
  "PG", "KO", "PEP", "COST", "NKE", "DIS", "NFLX", "ABNB", "BKNG",
  "V", "MA", "HD", "LOW", "CAT", "DE", "BA", "UPS", "FDX", "HON",
  // Energy (halal — commodity based)
  "XOM", "CVX", "COP",
  // Telecom
  "T", "VZ", "TMUS",
])

// Halal cryptos: utility tokens with real use cases (not interest/lending tokens)
const HALAL_CRYPTOS: Set<string> = new Set([
  "BTC", "ETH", "SOL", "ADA", "XRP", "DOT", "LINK", "AVAX", "ALGO", "NEAR",
  "MATIC", "ATOM", "FTM", "ONE", "VET", "HBAR", "XLM", "THETA", "ICP",
])

// Explicitly haram with reasons
const HARAM_REASONS: Record<string, string> = {
  // Banking / Interest-based finance
  JPM: "Interest-based banking (riba)",
  BAC: "Interest-based banking (riba)",
  WFC: "Interest-based banking (riba)",
  GS: "Interest-based banking (riba)",
  MS: "Interest-based banking (riba)",
  C: "Interest-based banking (riba)",
  SCHW: "Interest-based brokerage",
  BLK: "Interest-based asset management",
  // Alcohol
  BUD: "Alcohol manufacturer",
  DEO: "Alcohol manufacturer",
  STZ: "Alcohol manufacturer/distributor",
  SAM: "Alcohol manufacturer",
  // Gambling
  MGM: "Gambling operations",
  LVS: "Gambling operations",
  WYNN: "Gambling operations",
  DKNG: "Online gambling platform",
  FLUT: "Gambling/betting platform",
  // Tobacco
  PM: "Tobacco manufacturer",
  MO: "Tobacco manufacturer",
  BTI: "Tobacco manufacturer",
  // Weapons
  LMT: "Weapons/defense manufacturer",
  RTX: "Weapons/defense manufacturer",
  NOC: "Weapons/defense manufacturer",
  GD: "Weapons/defense manufacturer",
  // Adult entertainment
  PLBY: "Adult entertainment",
  // Cannabis
  TLRY: "Cannabis producer",
  CGC: "Cannabis producer",
}

export function isHalalStock(symbol: string): { halal: boolean; reason?: string } {
  const upper = symbol.toUpperCase()
  if (HALAL_STOCKS.has(upper)) return { halal: true }
  if (HARAM_REASONS[upper]) return { halal: false, reason: HARAM_REASONS[upper] }
  return { halal: false, reason: "Not in verified halal whitelist. Shariah compliance unconfirmed." }
}

export function isHalalCrypto(symbol: string): { halal: boolean; reason?: string } {
  const clean = symbol.toUpperCase().replace("USDT", "").replace("USD", "")
  if (HALAL_CRYPTOS.has(clean)) return { halal: true }
  return { halal: false, reason: "Not in verified halal crypto whitelist." }
}

export function isHalal(
  symbol: string,
  assetType: "stock" | "crypto"
): { halal: boolean; reason?: string } {
  return assetType === "crypto" ? isHalalCrypto(symbol) : isHalalStock(symbol)
}

export function getHalalStocks(): string[] {
  return [...HALAL_STOCKS].sort()
}

export function getHalalCryptos(): string[] {
  return [...HALAL_CRYPTOS].sort()
}

export function getAllHalalSymbols(): { stocks: string[]; cryptos: string[] } {
  return { stocks: getHalalStocks(), cryptos: getHalalCryptos() }
}
