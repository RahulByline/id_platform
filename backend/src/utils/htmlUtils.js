/**
 * Strip HTML tags and convert to plain text.
 * Preserves structure by converting block elements to newlines.
 */
export function stripHtml(str) {
  if (!str || typeof str !== 'string') return str ?? '';
  return str
    .replace(/<\/(h[1-6]|p|div|li|ul|ol|tr)/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n /g, '\n')
    .trim();
}
