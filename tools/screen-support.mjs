// 用法：node tools/screen-support.mjs <期刊附件解压后的 JSON>。仅输出统计和抽样索引。
import fs from 'node:fs';
import {createHash} from 'node:crypto';

const raw = fs.readFileSync(process.argv[2]);
const rows = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/u,''));
const excluded = {scope:0,format:0,content:0,duplicate:0};
const seen = new Set(), groups = new Map(), topics = new Set();
let total = 0, eligible = 0;
for (const row of rows) {
  const messages = row.messages ?? [];
  const outOfScope = messages.some(m => /自杀|自残|轻生|伤害自己|不想活|强奸|家暴|处方|服药|药量|确诊/u.test(m.content));
  for (const [i,m] of messages.entries()) {
    if (m.role !== 'assistant') continue;
    total++;
    if (outOfScope) {excluded.scope++;continue;}
    const tags = m.empathy_strategies ?? [], previous = messages[i-1];
    if (previous?.role !== 'user' || !['探索','安慰','行动'].includes(tags[0]) || !['澄清','支持','挑战'].includes(tags[1])) {excluded.format++;continue;}
    const reply = m.content.trim();
    if (reply.length<8 || reply.length>150 || /加微信|你必须|你应该|你就是|你一定是|保证会|保证能|我也经历过|我永远|https?:|\d{7,}/u.test(reply)) {excluded.content++;continue;}
    const key = reply.replace(/[\s\p{P}]/gu,'');
    if (seen.has(key)) {excluded.duplicate++;continue;}
    seen.add(key);eligible++;topics.add(row.theme);
    const group = tags.slice(0,2).join('/');
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push({id:row.id,turn:i,theme:row.theme});
  }
}
const strata = [...groups].map(([group,entries])=>({group,count:entries.length,
  sample:[.16,.5,.84].map(f=>entries[Math.floor((entries.length-1)*f)])}));
console.log(JSON.stringify({fileSHA256:createHash('sha256').update(raw).digest('hex'),dialogues:rows.length,total,excluded,eligible,topics:topics.size,strata},null,2));
