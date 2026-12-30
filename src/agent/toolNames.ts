export type VizToolNameStyle = 'dotted' | 'api-safe';

/** Encodes UTF-16 code units, so even distinct unpaired surrogates retain their identities. */
function providerPrefix(namespace: string): string {
  if (namespace === 'viz') return '';
  if (namespace.length > 64) throw new RangeError('Tool names must fit in 64 characters.');
  let prefix = 'v_';
  for (let i = 0; i < namespace.length; i++) {
    const char = namespace.charAt(i);
    if (/^[A-Za-z0-9-]$/.test(char)) prefix += char;
    else if (char === '_') prefix += '__';
    else prefix += '_u' + namespace.charCodeAt(i).toString(16).padStart(4, '0');
  }
  return prefix + '-';
}

export function createToolNameMap(namespace: string, style: VizToolNameStyle, descriptors: readonly { name: string }[]) {
  const forward = new Map<string, string>();
  const reverse = new Map<string, string>();
  const prefix = style === 'api-safe' ? providerPrefix(namespace) : '';
  for (const { name: suffix } of descriptors) {
    const canonical = namespace + '.' + suffix;
    const name = style === 'api-safe' ? prefix + suffix : canonical.replace(/[^A-Za-z0-9_.-]/g, '_');
    if (style === 'api-safe' && name.length > 64) throw new RangeError('Tool names must fit in 64 characters.');
    forward.set(canonical, name);
    reverse.set(name, canonical);
  }
  return {
    encode(canonical: string): string {
      const name = forward.get(canonical);
      if (name === undefined) throw new RangeError('Unknown Viz tool name.');
      return name;
    },
    decode(name: string): string | undefined {
      return reverse.get(name);
    },
  };
}

/** The name of a tool as the menu knows it, whatever the namespace or the style put before it. */
export const bareToolName = (name: string): string => name.slice(name.search(/[^.-]*$/));
