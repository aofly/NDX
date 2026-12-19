import * as ec from 'echarts/core'
import { LineChart, BarChart, TreemapChart } from 'echarts/charts'
import {
  TooltipComponent,
  LegendComponent,
  GridComponent,
  MarkAreaComponent,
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
  MarkAreaComponent,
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
const exportsByChart = new Map<number, Line[]>()
export function download(filename: string, content: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8' }))
  a.download = '远观-' + filename + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export function exportChart(id: number) {
  const items = exportsByChart.get(id)!
  const maps = items.map((x) => new Map(x.xs))
  download(
    items[0].label,
    [
      '日期,' + items.map((x) => x.label).join(','),
      ...items[0].xs.map(([day]) => [day, ...maps.map((m) => m.get(day) ?? '')].join(',')),
    ].join('\r\n'),
  )
}
export function zoomTo(startValue: string, endValue: string) {
  const el = document.querySelector<HTMLElement>('.plot')
  if (!el) return
  ec.getInstanceByDom(el)?.dispatchAction({ type: 'dataZoom', startValue, endValue })
  el.scrollIntoView({ block: 'center' })
}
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
  exportsByChart.clear()
  observer.disconnect()
  charts.forEach((c) => c.dispose())
  charts = []
  jobs = []
}
export function plot(job: PlotOptions, cls = 'plot') {
  const id = jobs.push(job) - 1
  return '<div class="' + cls + '" data-chart="' + id + '"></div>'
}
export function paint(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-chart]').forEach((el) => {
    const c = ec.init(el, undefined, {
      renderer: 'svg',
      width: el.clientWidth || el.closest('section')?.clientWidth || 320,
      height: el.clientHeight || 245,
    })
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
    high?: boolean
    shade?: [string, string]
    levels?: number[]
    highlight?: string
  } = {},
) {
  if (!items.length || items[0].xs.length < 2)
    return '<div class="empty">该区间的共同报价不足，请调整日期或资产。</div>'
  const dates = items[0].xs.map((r) => r[0])
  const annotations = new Map(
    opts.events
      ?.filter(([d]) => d >= dates[0] && d <= last(dates))
      .map(([d, event]) => [dates.find((x) => x >= d), event]),
  )
  const fmt = (p: number) => (opts.pct ? percent(p) : num(p, opts.digits ?? 2))
  const id = jobs.length
  exportsByChart.set(id, items)
  const points = items[0].xs
  const high = points.reduce((a, b) => (a[1] > b[1] ? a : b))
  const markup = plot((width) => {
    const small = width < 520
    const span = days(dates[0], last(dates))

    const axisText = { color: css('muted'), fontSize: small ? 11 : 12, fontWeight: 450 }
    const showLegend = items.length > 1
    return {
      grid: {
        left: opts.main ? 8 : 3,
        right: opts.main ? 10 : 2,
        top: (showLegend ? 36 : 12) + (opts.high ? 16 : 0),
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
        axisPointer: {
          type: 'cross',
          snap: true,
          label: { show: false },
          crossStyle: { color: css('muted'), opacity: 0.65 },
          lineStyle: { color: css('muted'), type: 'dashed' },
        },
        position: (
          pt: number[],
          _p: unknown,
          _el: unknown,
          _r: unknown,
          size: { contentSize: number[]; viewSize: number[] },
        ) => {
          const [w, h] = size.contentSize
          return [
            pt[0] + w + 22 < size.viewSize[0] ? pt[0] + 14 : Math.max(0, pt[0] - w - 14),
            Math.max(0, Math.min(pt[1] - h / 2, size.viewSize[1] - h - 4)),
          ]
        },
        formatter: (params: any[]) =>
          esc(params[0]?.axisValueLabel ?? '') +
          ' ' +
          esc(annotations.get(params[0]?.axisValue) ?? '') +
          params
            .map(
              (p) =>
                '<div class="tiprow">' +
                p.marker +
                esc(p.seriesName) +
                '<b>' +
                (p.value == null ? '—' : fmt(p.value)) +
                '</b></div>',
            )
            .join(''),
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
          alignMinLabel: 'left',
          interval: 'auto',
          hideOverlap: true,
          alignMaxLabel: 'right',
          showMinLabel: true,
          showMaxLabel: true,
          formatter: (s: string) => (span > 350 ? s.slice(0, 7) : s.slice(5)) + '　',
        },
      },
      yAxis: {
        type: opts.log ? 'log' : 'value',
        scale: !opts.zero,
        boundaryGap: opts.log || opts.zero ? undefined : ['3%', '6%'],
        splitNumber: small ? 4 : 6,
        ...(opts.main && !opts.log
          ? {
              min: ({ min, max }: { min: number; max: number }) => Math.max(0, min - (max - min) * 0.08),
              max: ({ min, max }: { min: number; max: number }) => max + (max - min) * 0.08,
            }
          : {}),
        position: 'right',
        axisLabel: {
          ...axisText,
          margin: small ? 8 : 12,
          showMinLabel: opts.main && !opts.log ? false : undefined,
          showMaxLabel: opts.main && !opts.log ? false : undefined,
          hideOverlap: true,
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
          moveOnMouseMove: true,
          minValueSpan: Math.min(5, dates.length - 1),
          preventDefaultMouseMove: false,
          filterMode: 'filter',
        },
      ],
      series: items.map(({ label, xs, color }, i) => {
        const c = color || seriesColor(i),
          byDate = xs.every(([day], j) => day === dates[j]) && xs.length === dates.length ? null : new Map(xs)
        return {
          type: 'line',
          name: label,
          smooth: false,
          sampling: 'none',
          z: opts.highlight === label ? 8 : 3,
          markArea:
            !i && opts.shade
              ? {
                  silent: true,
                  itemStyle: { color: css('down'), opacity: 0.09 },
                  data: [[{ xAxis: opts.shade[0] }, { xAxis: opts.shade[1] }]],
                }
              : undefined,
          data: byDate ? dates.map((d) => byDate.get(d) ?? null) : xs.map((r) => r[1]),
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: false,
          itemStyle: { color: c },
          lineStyle: {
            width:
              opts.highlight === label ? 3 : opts.main && !i ? 2.25 : opts.main ? 1.6 : small ? 1.85 : 2.05,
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
                    { offset: 0, color: c + '36' },
                    { offset: 1, color: c + '00' },
                  ]),
                },
          markPoint:
            !i && opts.main
              ? {
                  silent: true,
                  data: [
                    ...(opts.high
                      ? [
                          {
                            coord: high,
                            symbol: 'circle',
                            symbolSize: 7,
                            label: {
                              show: true,
                              position: 'top',
                              align: dates.indexOf(high[0]) < dates.length / 2 ? 'left' : 'right',
                              formatter: '高 ' + fmt(high[1]),
                              color: css('text'),
                              backgroundColor: css('panel'),
                              padding: 3,
                            },
                          },
                        ]
                      : []),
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
            !i && (opts.events || opts.levels)
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { color: css('muted') },
                  label: { position: 'insideEndBottom', fontSize: 10, color: css('muted'), formatter: '{b}' },
                  data:
                    opts.levels?.map((yAxis, j) => ({
                      yAxis,
                      label: { show: false },
                      lineStyle: { type: 'dashed', color: css(j === 1 ? 'series-1' : 'muted'), opacity: 0.8 },
                    })) ??
                    opts
                      .events!.filter(([d]) => d >= dates[0] && d <= last(dates))
                      .map(([d, name]) => ({
                        name,
                        xAxis: dates.find((x) => x >= d),
                        label: { show: !small && span < 5000 },
                      })),
                }
              : undefined,
        }
      }),
    }
  })
  return opts.main
    ? markup
    : markup + '<div class="export"><button data-export="' + id + '">导出 CSV ↓</button></div>'
}
export function histogram(values: number[], multiple = false, neutral = false) {
  if (!values.length) return ''
  const min = Math.min(...values),
    max = Math.max(...values),
    width = (max - min || 0.01) / 16
  const label = (x: number) => (multiple ? num(x, 1) + ' 倍' : percent(x, 1))
  const bins = Array(16).fill(0)
  values.forEach((v) => bins[Math.min(15, Math.floor((v - min) / width))]++)
  return plot(
    () => ({
      grid: { left: 2, right: 2, bottom: 12, top: 18, outerBoundsMode: 'same' },
      tooltip: { ...tooltip(), trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: bins.map((_, i) => label(min + i * width) + ' ～ ' + label(min + (i + 1) * width)),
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
              color: neutral ? seriesColor(0) : css(min + (i + 0.5) * width >= 0 ? 'up' : 'down'),
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
      ],
    }),
    'plot short',
  )
}
