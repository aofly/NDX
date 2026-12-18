import * as ec from 'echarts/core'
import { LineChart, BarChart, TreemapChart, PieChart } from 'echarts/charts'
import {
  TooltipComponent,
  LegendComponent,
  GridComponent,
  MarkPointComponent,
  DataZoomComponent,
  MarkLineComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { last, type Series } from './finance.ts'
ec.use([
  LineChart,
  BarChart,
  TreemapChart,
  PieChart,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  MarkPointComponent,
  DataZoomComponent,
  MarkLineComponent,
  CanvasRenderer,
])
export const num = (v: number, n = 2) =>
  Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n }) : '—'
export const percent = (v: number, n = 2) =>
  Number.isFinite(v) ? (v > 0 ? '+' : '') + num(100 * v, n) + '%' : '—'
export const tone = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : '')
export const palette = [
  '#3268ff',
  '#ec9c26',
  '#8d64ea',
  '#00a99b',
  '#ed6887',
  '#53a7da',
  '#ad7e5b',
  '#7b84ba',
  '#809b3c',
  '#cc53be',
  '#678aae',
  '#686e81',
]
export const css = (s: string) =>
  getComputedStyle(document.documentElement)
    .getPropertyValue('--' + s)
    .trim()
export const esc = (x: unknown) =>
  String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
type Option = ec.EChartsCoreOption
let jobs: (() => Option)[] = []
let charts: ec.ECharts[] = []
const observer = new ResizeObserver((items) => {
  for (const el of items) ec.getInstanceByDom(el.target as HTMLElement)?.resize()
})
export function clearCharts() {
  observer.disconnect()
  charts.forEach((c) => c.dispose())
  charts = []
  jobs = []
}
export function plot(job: () => Option, cls = 'plot') {
  const id = jobs.push(job) - 1
  return '<div class="' + cls + '" data-chart="' + id + '"></div>'
}
export function paint() {
  document.querySelectorAll<HTMLElement>('[data-chart]').forEach((el) => {
    const c = ec.init(el, undefined, {
      renderer: 'canvas',
      devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
    })
    charts.push(c)
    c.setOption({
      animation: false,
      color: palette,
      textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: css('text') },
      ...jobs[+el.dataset.chart!](),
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
export function spark(xs: Series, cls: string) {
  return plot(() => {
    const color = css(cls || 'muted')
    return {
      grid: { left: 1, right: 1, top: 4, bottom: 1 },
      xAxis: { type: 'category', show: false, boundaryGap: false },
      yAxis: { show: false, scale: true },
      series: [
        {
          type: 'line',
          silent: true,
          data: xs.map((r) => r[1]),
          symbol: 'none',
          lineStyle: { width: 1.55, color },
          areaStyle: {
            color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: color + '47' },
              { offset: 1, color: color + '00' },
            ]),
          },
        },
      ],
    }
  }, 'spark')
}
export function tooltip() {
  return {
    confine: true,
    backgroundColor: css('panel'),
    borderColor: css('border'),
    textStyle: { color: css('text'), fontSize: 12 },
    extraCssText: 'box-shadow:0 6px 24px #14275614;border-radius:10px',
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
  return plot(() => {
    const small = innerWidth < 640
    const step = Math.ceil(dates.length / (small ? 4 : 8))
    const span = +last(dates).slice(0, 4) - +dates[0].slice(0, 4)
    const showLegend = items.length > 1
    return {
      grid: {
        left: small ? 8 : 19,
        right: small ? 7 : 18,
        top: showLegend ? 50 : 24,
        bottom: 30,
        containLabel: true,
        outerBoundsMode: 'none',
      },
      legend: {
        show: showLegend,
        type: 'scroll',
        top: 2,
        left: 8,
        itemWidth: 17,
        itemHeight: 7,
        textStyle: { color: css('muted'), fontSize: 11 },
      },
      tooltip: {
        ...tooltip(),
        trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: css('muted'), type: 'dashed' } },
        valueFormatter: (n: number) => (n == null ? '—' : fmt(n)),
      },
      xAxis: {
        type: 'category',
        data: dates,
        boundaryGap: false,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: {
          color: css('muted'),
          fontSize: 11,
          margin: 16,
          hideOverlap: true,
          interval: step - 1,
          formatter: (s: string) => (span > 6 ? s.slice(0, 4) : span > 0 ? s.slice(0, 7) : s.slice(5)),
        },
      },
      yAxis: {
        type: opts.log ? 'log' : 'value',
        scale: !opts.zero,
        splitNumber: 5,
        position: 'right',
        axisLabel: {
          color: css('muted'),
          fontSize: 11,
          margin: 10,
          formatter: (v: number) =>
            opts.pct
              ? num(v * 100, Math.abs(v) < 0.1 ? 1 : 0) + '%'
              : num(v, Math.abs(v) < 10 ? 2 : Math.abs(v) < 100 ? 1 : 0),
        },
        splitLine: { lineStyle: { color: css('line'), type: 'dashed' } },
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
        const c = color || palette[i % palette.length],
          byDate = xs.length === dates.length ? null : new Map(xs)
        return {
          type: 'line',
          name: label,
          data: byDate ? dates.map((d) => byDate.get(d) ?? null) : xs.map((r) => r[1]),
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: false,
          itemStyle: { color: c },
          lineStyle: { width: i ? 1.55 : 2.1, color: c },
          emphasis: { focus: 'series' },
          areaStyle:
            i || (!opts.main && items.length > 1)
              ? undefined
              : {
                  color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: c + '58' },
                    { offset: 1, color: c + '03' },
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
                      symbolSize: 9,
                      itemStyle: {
                        color: c,
                        borderWidth: 2,
                        borderColor: css('panel'),
                        shadowColor: c + '55',
                        shadowBlur: 7,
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
      grid: { left: 48, right: 15, bottom: 38, top: 20 },
      tooltip: { ...tooltip(), trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: bins.map((_, i) => percent(min + i * width, 1) + ' ～ ' + percent(min + (i + 1) * width, 1)),
        axisLabel: { formatter: (s: string) => s.split(' ')[0], color: css('muted') },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: css('muted') },
        splitLine: { lineStyle: { color: css('line') } },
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
