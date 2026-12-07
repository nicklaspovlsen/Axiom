// Gratis kryptokurser fra CoinGecko (ingen nøgle, begrænset antal kald). Kun de mest almindelige mønter er kortlagt.
export const COINS: Record<string, string> = {
  BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', LTC: 'litecoin',
  DOT: 'polkadot', LINK: 'chainlink', USDT: 'tether', USDC: 'usd-coin', BNB: 'binancecoin', AVAX: 'avalanche-2', TRX: 'tron',
};
export async function cryptoPricesDkk(symbols: string[]): Promise<{ prices: Record<string, number>; at: number | null } | null> {
  const ids = [...new Set(symbols.map((s) => COINS[s.toUpperCase()]).filter(Boolean))];
  if (!ids.length) return { prices: {}, at: null };
  try {
    const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(',')}&vs_currencies=dkk&include_last_updated_at=true`, { next: { revalidate: 120 }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = (await r.json()) as Record<string, { dkk?: number; last_updated_at?: number }>;
    const prices: Record<string, number> = {}; let at: number | null = null;
    for (const [sym, id] of Object.entries(COINS)) if (j[id]?.dkk != null) { prices[sym] = j[id].dkk!; at = Math.max(at ?? 0, j[id].last_updated_at ?? 0) || at; }
    return { prices, at: at ? at * 1000 : null };
  } catch { return null; }
}
