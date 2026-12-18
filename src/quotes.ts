import { keys, names, type Key } from './data.ts'

export const symbols: Record<Key, string> = {
  NDX: 'NASDAQ:NDX',
  SPX: 'SP:SPX',
  CSI300: 'SSE:000300',
  A500: 'SSE:000510',
  CSI500: 'SSE:000905',
  STAR: 'SSE:000688',
  GOLD: 'OANDA:XAUUSD',
  SILVER: 'OANDA:XAGUSD',
  CNY: 'FX_IDC:USDCNY',
}

export const isMetal = (key: Key) => key === 'GOLD' || key === 'SILVER'
export const quoteSymbol = (key: Key, cny: boolean) =>
  cny && isMetal(key) ? (key === 'GOLD' ? 'FX_IDC:XAUCNY' : 'FX_IDC:XAGCNY') : symbols[key]
export const indexQuotes = {
  NDX: 'https://www.nasdaq.com/market-activity/index/ndx',
  SPX: 'https://www.spglobal.com/spdji/en/indices/equity/sp-500/',
}
export const quoteLink = (key: Key, cny: boolean) =>
  key === 'NDX' || key === 'SPX' ? indexQuotes[key] :
    'https://www.tradingview.com/symbols/' + quoteSymbol(key, cny).replace(':', '-') + '/'

// The URL and options mirror TradingView's published ticker-tape embed.
export function syncQuotes(cny: boolean) {
  const iframe = document.querySelector<HTMLIFrameElement>('#market-quotes')!
  const colorTheme = document.documentElement.dataset.theme
  const settings = {
    symbols: keys.filter((k) => !(k in indexQuotes)).map((k) => ({ proName: quoteSymbol(k, cny), title: names[k] })),
    displayMode: 'adaptive',
    showSymbolLogo: false,
    isTransparent: true,
    colorTheme,
    locale: 'zh_CN',
  }
  const url = 'https://www.tradingview-widget.com/embed-widget/ticker-tape/?locale=zh_CN#' +
    encodeURIComponent(JSON.stringify(settings))
  if (iframe.src === url || !navigator.onLine) return
  // A fragment-only navigation can leave the provider's old configuration active.
  const next = iframe.cloneNode() as HTMLIFrameElement
  next.src = url
  iframe.replaceWith(next)
}
