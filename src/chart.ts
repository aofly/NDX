import * as ec from 'echarts/core'
import { LineChart, BarChart, TreemapChart } from 'echarts/charts'
import {
  TooltipComponent,
  LegendComponent,
  GridComponent,
  MarkPointComponent,
  DataZoomComponent,
  MarkLineComponent,
} from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { days, last, type Series } from './finance.ts'
ec.use([
  LineChart,
  BarChart,
  TreemapChart,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  MarkPointComponent,
  DataZoomComponent,
  MarkLineComponent,
  SVGRenderer,
])
export const num = (v: number, n = 2) =>
  Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n }) : '—'
export const percent = (v: number, n = 2) =>
  Number.isFinite(v) ? (v > 0 ? '+' : '') + num(100 * v, n) + '%' : '—'
export const tone = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : '')
export const css = (s: string) =>
  getComputedStyle(document.documentElement)
    .getPropertyValue('--' + s)
    .trim()
// The first three colours also identify the price, MA50 and MA200.
export const seriesColor = (i: number) => css('series-' + (i % 12))
const magnitudes = { day: 0.04, month: 0.08, year: 0.3 }

// Shared by the calendar and the ECharts treemap. Keep text readable even for outliers.
export function returnScale(period: keyof typeof magnitudes) {
  const panel = css('panel'),
    up = css('up'),
    down = css('down')
  const limit = parseFloat(css('heat-max')) / 100,
    neutral = css('soft')
  return (v: number) => {
    if (!v) return neutral
    const strength = 0.05 + (limit - 0.05) * (1 - Math.exp(-Math.abs(v) / magnitudes[period]))
    return ec.color.lerp(strength, [panel, v > 0 ? up : down])
  }
}
export const esc = (x: unknown) =>
  String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
type Option = ec.EChartsCoreOption
type PlotOptions = (width: number) => Option
let jobs: PlotOptions[] = []
let charts: ec.ECharts[] = []
const observer = new ResizeObserver((items) => {
  for (const { target } of items) {
    const el = target as HTMLElement
    const chart = ec.getInstanceByDom(el)
    if (!chart || !el.clientWidth || !el.clientHeight) continue
    const widthChanged = chart.getWidth() !== el.clientWidth
    if (!widthChanged && chart.getHeight() === el.clientHeight) continue
    chart.resize()
    if (widthChanged) chart.setOption(jobs[+el.dataset.chart!](el.clientWidth))
  }
})
export function clearCharts() {
  observer.disconnect()
  charts.forEach((c) => c.dispose())
  charts = []
  jobs = []
}
export function plot(job: PlotOptions, cls = 'plot') {
  const id = jobs.push(job) - 1
  return '<div class="' + cls + '" data-chart="' + id + '"></div>'
}
export function paint() {
  document.querySelectorAll<HTMLElement>('[data-chart]').forEach((el) => {
    const c = ec.init(el, undefined, { renderer: 'svg' })
    charts.push(c)
    c.setOption({
      animation: false,
      textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: css('text') },
      ...jobs[+el.dataset.chart!](el.clientWidth),
    })
    observer.observe(el)
    if (el.id === 'chart' || el.parentElement?.id === 'chart') {
      el.tabIndex = 0
      let index = Number(el.parentElement?.dataset.len) - 1
      el.onkeydown = (e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          index = Math.min(
            Number(el.parentElement?.dataset.len) - 1,
            Math.max(0, index + (e.key === 'ArrowLeft' ? -1 : 1)),
          )
          c.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: index })
        }
      }
    }
  })
}
// Passive miniatures share a viewBox. Keep every close without one chart instance per year.
export function spark(xs: Series, cls: string) {
  const values = xs.map((r) => r[1])
  const low = Math.min(...values),
    span = Math.max(...values) - low
  const points = values
    .map((v, i) => {
      const x = (200 * i) / Math.max(1, values.length - 1)
      const y = span ? 32 - (28 * (v - low)) / span : 18
      return x.toFixed(1) + ',' + y.toFixed(1)
    })
    .join(' ')
  return `<svg class="spark ${cls}" viewBox="0 0 200 36" preserveAspectRatio="none" aria-hidden="true">
  <path d="M${points} L200,36 H0 Z" fill="currentColor" fill-opacity=".09"/>
  <polyline points="${points}" fill="none" stroke="currentColor" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`
}
const gridLine = () => ({ color: css('line'), type: [3, 4], width: 1 })
export function tooltip() {
  return {
    confine: true,
    transitionDuration: 0,
    padding: [9, 12],
    axisPointer: { lineStyle: { color: css('muted'), type: [4, 3] } },
    backgroundColor: css('panel'),
    borderColor: css('border'),
    textStyle: { color: css('text'), fontSize: 12 },
    extraCssText: 'box-shadow:0 4px 18px #0d21481a;border-radius:9px;font-variant-numeric:tabular-nums',
  }
}
type Line = { label: string; xs: Series; color?: string }
export function lines(
  items: Line[],
  opts: {
    log?: boolean
    pct?: boolean
    main?: boolean
    zero?: boolean
    events?: string[][]
    digits?: number
  } = {},
) {
  if (!items.length || items[0].xs.length < 2)
    return '<div class="empty">该区间的共同报价不足，请调整日期或资产。</div>'
  const dates = items[0].xs.map((r) => r[0])
  const fmt = (p: number) => (opts.pct ? percent(p) : num(p, opts.digits ?? 2))
  return plot((width) => {
    const small = width < 520
    const span = days(dates[0], last(dates))
    const segments = Math.max(2, Math.min(9, Math.floor((width - 56) / 94)))
    const axisText = { color: css('muted'), fontSize: small ? 11 : 12, fontWeight: 450 }
    const showLegend = items.length > 1
    return {
      grid: {
        left: opts.main ? 8 : 3,
        right: opts.main ? 10 : 2,
        top: showLegend ? 34 : 16,
        bottom: 16,
        outerBoundsMode: 'same',
      },
      legend: {
        show: showLegend,
        type: 'scroll',
        top: 2,
        left: 8,
        itemWidth: 20,
        itemHeight: 7,
        textStyle: { color: css('sub'), fontSize: 12 },
        pageTextStyle: axisText,
        pageIconColor: css('sub'),
      },
      tooltip: {
        ...tooltip(),
        trigger: 'axis',
        valueFormatter: (n: number) => (n == null ? '—' : fmt(n)),
      },
      xAxis: {
        type: 'category',
        data: dates,
        boundaryGap: false,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: {
          ...axisText,
          margin: 13,
          hideOverlap: true,
          alignMinLabel: 'left',
          interval: Math.ceil((dates.length - 1) / segments) - 1,
          showMinLabel: true,
          showMaxLabel: true,
          formatter: (s: string) => (span > 350 ? s.slice(0, 7) : s.slice(5)),
        },
      },
      yAxis: {
        type: opts.log ? 'log' : 'value',
        scale: !opts.zero,
        boundaryGap: opts.log || opts.zero ? undefined : ['3%', '6%'],
        splitNumber: small ? 4 : 5,
        position: 'right',
        axisLabel: {
          ...axisText,
          margin: small ? 8 : 12,
          formatter: (v: number) => {
            if (v === 0) return opts.pct ? '0%' : '0'
            if (opts.pct) return num(v * 100, Math.abs(v) < 0.1 ? 1 : 0) + '%'
            const precision = Math.abs(v) < 10 ? (opts.digits ?? 2) : Math.abs(v) < 100 ? 1 : 0
            return num(v, precision)
          },
        },
        splitLine: { lineStyle: gridLine() },
      },
      dataZoom: [
        {
          type: 'inside',
          zoomOnMouseWheel: 'ctrl',
          moveOnMouseMove: 'shift',
          preventDefaultMouseMove: false,
          filterMode: 'none',
        },
      ],
      series: items.map(({ label, xs, color }, i) => {
        const c = color || seriesColor(i),
          byDate = xs.every(([day], j) => day === dates[j]) && xs.length === dates.length ? null : new Map(xs)
        return {
          type: 'line',
          name: label,
          data: byDate ? dates.map((d) => byDate.get(d) ?? null) : xs.map((r) => r[1]),
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: false,
          itemStyle: { color: c },
          lineStyle: {
            width: opts.main && !i ? 2.15 : small ? 1.65 : 1.9,
            color: c,
            join: 'round',
            cap: 'round',
          },
          emphasis: { focus: 'none', lineStyle: { width: 2.8 } },
          areaStyle:
            i || (!opts.main && items.length > 1)
              ? undefined
              : {
                  color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: c + '3d' },
                    { offset: 1, color: c + '00' },
                  ]),
                },
          markPoint:
            !i && opts.main
              ? {
                  silent: true,
                  data: [
                    {
                      coord: [last(dates), last(xs)[1]],
                      symbol: 'circle',
                      symbolSize: small ? 8 : 10,
                      itemStyle: {
                        color: c,
                        borderWidth: 2,
                        borderColor: css('panel'),
                      },
                    },
                  ],
                }
              : undefined,
          markLine:
            !i && opts.events
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { color: css('muted') },
                  label: { position: 'insideEndBottom', fontSize: 10, color: css('muted'), formatter: '{b}' },
                  data: opts.events
                    .filter(([d]) => d >= dates[0] && d <= last(dates))
                    .map(([d, name]) => ({ name, xAxis: dates.find((x) => x >= d) })),
                }
              : undefined,
        }
      }),
    }
  })
}
export function histogram(values: number[]) {
  if (!values.length) return ''
  const min = Math.min(...values),
    max = Math.max(...values),
    width = (max - min || 0.01) / 16
  const bins = Array(16).fill(0)
  values.forEach((v) => bins[Math.min(15, Math.floor((v - min) / width))]++)
  return plot(
    () => ({
      grid: { left: 2, right: 2, bottom: 12, top: 18, outerBoundsMode: 'same' },
      tooltip: { ...tooltip(), trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: bins.map((_, i) => percent(min + i * width, 1) + ' ～ ' + percent(min + (i + 1) * width, 1)),
        axisLabel: { formatter: (s: string) => s.split(' ')[0], color: css('muted'), hideOverlap: true },
        axisLine: { lineStyle: { color: css('line') } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: css('muted') },
        splitLine: { lineStyle: gridLine() },
      },
      series: [
        {
          type: 'bar',
          name: '样本数',
          data: bins.map((value, i) => ({
            value,
            itemStyle: {
              color: css(min + (i + 0.5) * width >= 0 ? 'up' : 'down'),
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
      ],
    }),
    'plot short',
  )
}
