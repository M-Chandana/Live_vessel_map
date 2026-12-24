export function readPort(value = '3000') {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(`API_PORT must be a whole number from 1 to 65535, but it is "${value}"`);
  }
  return port;
}
