// ejdict（パブリックドメインの英和辞書）の src フォルダから、dict/ejdict.txt を作る。
// 使い方: node scripts/build-dict.mjs <EJDict の src フォルダ>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) {
  console.error('使い方: node scripts/build-dict.mjs <EJDict の src フォルダ>')
  process.exit(1)
}
const lines = []
for (const name of readdirSync(dir).filter((n) => /^[a-z]\.txt$/.test(n)).sort()) {
  for (const line of readFileSync(join(dir, name), 'utf8').split('\n')) {
    if (line.includes('\t')) lines.push(line.trimEnd())
  }
}
const out = new URL('../dict/ejdict.txt', import.meta.url)
writeFileSync(out, lines.join('\n') + '\n')
console.log(`${lines.length} 行を書きました`)
