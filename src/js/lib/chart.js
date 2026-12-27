import { h, t } from './core.js';

// One series per chart, one hue, no legend needed. Every chart has a table for people who cannot use the drawing.
export async function barChart(title, labels, values, format = String, { horizontal = false } = {}) {
  const { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip } = await import('chart.js');
  Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);
  const canvas = h('canvas', { role: 'img', 'aria-label': title });
  const box = h('section', { class: 'chart-box panel' }, h('h3', null, title), h('div', { class: 'chart-canvas' }, canvas),
    h('details', null, h('summary', null, t('عرض كجدول', 'Show as table')), h('div', { class: 'table-wrap' }, h('table', null, h('tbody', null, labels.map((l, i) => h('tr', null, h('th', { scope: 'row' }, l), h('td', null, format(values[i])))))))));
  let chart;
  const draw = () => {
    const css = getComputedStyle(document.documentElement), c = (n) => css.getPropertyValue(n).trim(), rtl = document.dir === 'rtl';
    const value = { beginAtZero: true, border: { display: false }, grid: { color: c('--line') }, ticks: { color: c('--muted'), precision: 0, maxTicksLimit: 5 } };
    const cat = { border: { color: c('--line') }, grid: { display: false }, ticks: { color: c('--muted'), maxRotation: 0, autoSkipPadding: 14 } };
    chart?.destroy();
    Chart.defaults.font.family = c('--font');
    chart = new Chart(canvas, {
      type: 'bar',
      data: { labels, datasets: [{ data: values, backgroundColor: c('--chart'), borderRadius: 4, borderSkipped: 'start', maxBarThickness: 26 }] },
      options: {
        indexAxis: horizontal ? 'y' : 'x', maintainAspectRatio: false, animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 500 },
        interaction: { mode: 'index', intersect: false, axis: horizontal ? 'y' : 'x' },
        scales: horizontal ? { x: { ...value, reverse: rtl }, y: { ...cat, position: rtl ? 'right' : 'left' } } : { x: { ...cat, reverse: rtl }, y: { ...value, position: rtl ? 'right' : 'left' } },
        plugins: { tooltip: { rtl, displayColors: false, callbacks: { label: (x) => format(x.raw) } } },
      },
    });
  };
  requestAnimationFrame(draw);
  addEventListener('themechange', draw);
  return box;
}
