import { networkSelected } from 'vizfootprint/ui/binding';

/** The network on a canvas. The pointer, the keys and the words are the same ones, because none of them reads the drawing. */
export function mountCanvas(parent, host, options) {
  const { width, height } = host.size, sharp = window.devicePixelRatio;
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: width * sharp, height: height * sharp });
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
  parent.append(canvas);
  const pen = canvas.getContext('2d');

  function shape(corners) {
    pen.beginPath();
    corners.forEach(({ x, y }) => pen.lineTo(x, y));
    pen.closePath();
  }

  function draw(frame, { pointed, focused, area }) {
    const { picture } = frame, selected = networkSelected(frame);
    const style = getComputedStyle(canvas), color = name => style.getPropertyValue(`--${name}`);
    const widthOf = (at, on) => (at(focused) ? 4 : at(pointed) || on ? 2.5 : 1.25);
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, width, height);
    for (const edge of picture.edges) {
      const on = selected(edge);
      pen.strokeStyle = pen.fillStyle = color(on ? 'chosen' : 'edge');
      pen.lineWidth = widthOf(mark => mark?.edge === edge.edge, on);
      pen.stroke(new Path2D(edge.path));
      shape(edge.arrow);
      pen.fill();
    }
    Object.assign(pen, { font: style.font, textAlign: 'center', textBaseline: 'middle' });
    for (const node of picture.nodes) {
      const on = selected(node);
      pen.beginPath();
      pen.roundRect(node.x - node.width / 2, node.y - node.height / 2, node.width, node.height, 6);
      pen.fillStyle = color(on ? 'chosen' : 'node');
      pen.strokeStyle = color(focused?.node === node.node ? 'ink' : 'edge');
      pen.lineWidth = widthOf(mark => mark?.node === node.node, on);
      pen.fill();
      pen.stroke();
      pen.fillStyle = color(on ? 'on-chosen' : 'ink');
      pen.fillText(host.nameOf(node.key), node.x, node.y);
    }
    if (area.length) {
      shape(area);
      pen.strokeStyle = color('ink');
      pen.lineWidth = 1;
      pen.stroke();
    }
  }
  return host.paint(canvas, options, draw);
}
