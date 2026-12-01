export function load(url, context, nextLoad) {
  if (url.endsWith('.ttf')) {
    return { format: 'module', shortCircuit: true, source: 'export default "' + url + '";' };
  }
  return nextLoad(url, context);
}
