/**
 * Extract the account HTML form that posts to `step=setachievements` (Display Character
 * Achievements). Parsing this fragment matches a full account page for achievement rows.
 */
export function extractAccountSetAchievementsFormHtml(fullPageHtml: string): string | null {
  const needle = 'step=setachievements'
  const ni = fullPageHtml.indexOf(needle)
  if (ni < 0) return null
  const formStart = fullPageHtml.lastIndexOf('<form', ni)
  if (formStart < 0) return null
  const formEnd = fullPageHtml.indexOf('</form>', ni)
  if (formEnd < 0) return null
  return fullPageHtml.slice(formStart, formEnd + '</form>'.length)
}
