export function isGoogleMapsUrl(value: string): boolean {
  if (value === '') return true
  if (value.length > 2048 || /[\s\\]/u.test(value) || Array.from(value).some(c => c.charCodeAt(0) < 32 || (c.charCodeAt(0) >= 127 && c.charCodeAt(0) <= 159))) return false
  if (/%(?![0-9a-f]{2})/iu.test(value)) return false
  if (!/^https:\/\/(?:(?:maps\.google\.com|maps\.app\.goo\.gl)(?:[/?#]|$)|(?:www\.google\.com|goo\.gl)\/maps(?:[/?#]|$))/u.test(value)) return false
  if (/(?:^|\/)(?:\.{1,2}|%2e(?:%2e|\.)?|\.%2e)(?:\/|[?#]|$)/iu.test(value)) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}
