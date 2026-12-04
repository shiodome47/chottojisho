// まわりの文字から、選んだ語句のある 1 文を切り出す。計算だけ。

const MAX = 300

/**
 * @param {string} context まわりの文字（段落など）
 * @param {number} offset 選んだ語句が始まる場所（context の中で何文字目か）
 * @param {number} length 選んだ語句の長さ
 * @returns {string} 1 文。取れなければ空
 */
export function cutSentence(context, offset, length) {
  if (typeof context !== 'string' || !context) return ''
  offset = Math.max(0, Math.min(Number(offset) || 0, context.length))
  const endOfWord = Math.min(context.length, offset + (Number(length) || 0))
  // 文の切れ目: 改行、または「. ! ?」のあとの空白
  let start = 0
  const before = context.slice(0, offset)
  for (const m of before.matchAll(/[\n\r]+|[.!?]["')\]]*\s+/g)) start = m.index + m[0].length
  const after = context.slice(endOfWord)
  const m = after.match(/[\n\r]|[.!?]["')\]]*(?=\s|$)/)
  let end = m ? endOfWord + m.index + (m[0].trim() ? m[0].length : 0) : context.length
  // 長すぎるときは、語句のまわりだけ残す
  if (end - start > MAX) {
    start = Math.max(start, offset - MAX / 2)
    end = Math.min(end, start + MAX)
  }
  return context.slice(start, end).replace(/\s+/g, ' ').trim()
}
