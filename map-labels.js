/* Label placement in SVG coordinates; no geographic geometry is altered. */
const MapLabels = (() => {
  function overlaps(a, b, gap = 0) {
    return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x &&
      a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
  }

  function arrange(labels, frame, gap) {
    const placed = [];
    const hidden = [];
    const sorted = [...labels].sort((a, b) => b.priority - a.priority);

    for (const label of sorted) {
      const step = label.height + gap * 2;
      const candidates = [[0, 0], [0, -step], [0, step],
        [-label.width * .6, -step], [label.width * .6, -step],
        [-label.width * .6, step], [label.width * .6, step]];
      let found = false;

      for (const [dx, dy] of candidates) {
        const box = {
          ...label,
          x: label.anchorX + dx - label.width / 2,
          y: label.anchorY + dy - label.height / 2,
          shifted: dx !== 0 || dy !== 0
        };
        const within = box.x >= frame.x && box.y >= frame.y &&
          box.x + box.width <= frame.x + frame.width &&
          box.y + box.height <= frame.y + frame.height;
        if (within && !placed.some(other => overlaps(box, other, gap))) {
          placed.push(box);
          found = true;
          break;
        }
      }
      if (!found) hidden.push(label);
    }
    return { placed, hidden };
  }

  return { arrange, overlaps };
})();
if (typeof module !== 'undefined') module.exports = MapLabels;
