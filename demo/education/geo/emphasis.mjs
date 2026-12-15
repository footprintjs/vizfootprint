import { createRecordLinks } from 'vizfootprint-ui/compose';
import { LINGER_MS } from 'vizfootprint-ui/pointer';
import { unspecified } from './picture.mjs';

// The source's region key joins both views. A translated or abbreviated
// bar label is only resolved once at the boundary of a verified screen call.
export function linkLocations(rows, hint) {
  const byRegion = new Map(rows.map(row => [row.region, row]));
  let timer;
  const links = createRecordLinks({
    onChange(key) {
      clearTimeout(timer);
      const row = byRegion.get(key);
      if (hint.current) hint.current.textContent = row ?
        (key === unspecified ? 'No emirate specified' : key) + ' · ' + row.count : '';
    },
  });
  return {
    bar: row => links.bind('comparison', row.region),
    region: name => links.bind('emirate-map', name),
    clear: links.clear,
    endPoint: links.endPoint,
    point(label, region) {
      const matches = rows.filter(row => row.category === label);
      if (matches.length !== 1 || (region !== undefined && region !== matches[0].region)) return;
      const source = region === undefined ? 'comparison' : 'emirate-map';
      if (links.point(source, matches[0].region)) timer = setTimeout(links.endPoint, LINGER_MS);
    },
  };
}
