const extensionApi = globalThis.browser || chrome;
const seasonalIcon = (key) => {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    path = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    width: 14,
    height: 14,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.7,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(k, v);
  path.setAttribute(
    'd',
    key === 'snow'
      ? 'M12 1v22M9 4l3 3 3-3M9 20l3-3 3 3M2.5 6.5l19 11M3 11l4-1-1-4M18 18l-1-4 4-1M2.5 17.5l19-11M3 13l4 1-1 4M18 6l-1 4 4 1'
      : 'M12 1 6 9h3l-5 6h4l-5 5h18l-5-5h4l-5-6h3Z M12 20v3',
  );
  svg.append(path);
  return svg;
};
