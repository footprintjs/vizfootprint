import { select } from 'd3-selection';
import { networkSelected } from 'vizfootprint/ui/binding';

const points = corners => corners.map(({ x, y }) => `${x},${y}`).join(' ');

/** The network with D3's data joins. */
export function mountD3(parent, host, options) {
  const { width, height } = host.size;
  const svg = select(parent).append('svg').attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);
  const [edges, nodes, outline] = [svg.append('g'), svg.append('g'), svg.append('polygon').attr('class', 'area')];

  function draw({ picture, ...frame }, { pointed, focused, area }) {
    const selected = networkSelected({ picture, ...frame });
    const edge = edges.selectAll('g').data(picture.edges, d => d.edge).join(enter => {
      const g = enter.append('g');
      g.append('path');
      g.append('polygon');
      return g;
    }).attr('class', 'edge').classed('selected', selected).classed('pointed', d => pointed?.edge === d.edge).classed('focused', d => focused?.edge === d.edge);
    edge.select('path').attr('d', d => d.path);
    edge.select('polygon').attr('points', d => points(d.arrow));

    const node = nodes.selectAll('g').data(picture.nodes, d => d.node).join(enter => {
      const g = enter.append('g');
      g.append('rect').attr('rx', 6);
      g.append('text');
      return g;
    }).attr('class', 'node').attr('transform', d => `translate(${d.x},${d.y})`)
      .classed('selected', selected).classed('pointed', d => pointed?.node === d.node).classed('focused', d => focused?.node === d.node);
    node.select('rect').attr('x', d => -d.width / 2).attr('y', d => -d.height / 2).attr('width', d => d.width).attr('height', d => d.height);
    node.select('text').text(d => host.nameOf(d.key));
    outline.attr('points', points(area));
  }
  return host.paint(svg.node(), options, draw);
}
