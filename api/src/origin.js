// There are no user accounts, so nothing else would stop a page on another website from using a
// visitor's browser to load files here or to read the replay. Browsers say which website a request
// comes from in "Origin", and no page can change that. Programs such as curl send no "Origin" and
// are not affected. A service in front of this one, such as Codespaces, may replace "Host" and put
// the address that the browser used in "X-Forwarded-Host".
export function isFromOtherWebsite({ headers }) {
  if (headers.origin === undefined) return false;
  const from = URL.parse(headers.origin)?.host; // Undefined for "null", which hides the website.
  return from === undefined || ![headers.host, headers['x-forwarded-host']].includes(from);
}
