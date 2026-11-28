import {MEDIA} from './core.js';
import {stopFeedbackReason} from './activity-intent.js';

export const DEMO_CONTEXT = Object.freeze({
  emotion: '可能有些沮丧',
  situation: '实验报告还没写完，结果分析还没开始。',
  need: '可能需要缩小任务'
});
export const DIALOGUE_ACTIVITIES = ['break', 'task_split', 'grounding'];
export const dialogueLines = {
  opening: '你想先听会儿音乐，还是一起把任务拆成一小步？如果脑子有点乱，也可以做一段简短引导。',
  demo: '刚才的模拟摘要提到，实验报告还没写完。要是情况有出入，你可以告诉我。现在想听会儿音乐，拆个小步骤，还是做段引导？',
  score: '开始前，想请你给现在的困扰程度打个分。零分是完全不困扰，十分是非常困扰。',
  review: '这轮到这里。现在的困扰程度是零到十分中的几分？也可以说跳过。',
  helpful: '这次有帮助、没什么变化，还是更不舒服？还不确定也可以。'
};
const phases = ['choose', 'score', 'running', 'review_score', 'review_help', 'review_goal'];
const normalize = text => text.normalize('NFKC').trim().replace(/[。！!？?]+$/u, '');
const trackMatchers = {
  guitar: /windswept|弦乐|吉他/i,
  piano: /meditation impromptu|钢琴|舒缓/i,
  carefree: /carefree|欢快|尤克里里|明快/i,
  bossa: /bossa|巴萨诺瓦|爵士|轻摇/i,
  dream: /dream culture|梦幻|慢拍/i
};
const act = (action, fields = {}) => ({action, ...fields});

export function localDialogue(text, phase, activity) {
  const phrase = normalize(text);
  if (stopFeedbackReason(phrase) || /^(?:不想聊了|先不做了|先别开始|暂时不用|不用了)$/u.test(phrase)) return act('stop');
  if (/^(?:请|帮我)?(?:先)?(?:关(?:掉|闭)?|停(?:掉|止)?|不要再?放)(?:一下)?(?:音乐|声音|背景音乐)(?:吧)?$/u.test(phrase)) return act('mute');
  if (phase === 'score' || phase === 'review_score') {
    const match = phrase.match(/^(?:现在|我选|大概|差不多)?\s*(10|[0-9]|[零〇一二两三四五六七八九十])\s*(?:分(?:左右)?|左右|吧)?$/u);
    if (match) {
      const number = match[1].replace('〇','零').replace('两','二');
      return act('score', {value:/^\d/u.test(number) ? Number(number) : '零一二三四五六七八九十'.indexOf(number)});
    }
  }
  if (phase.startsWith('review_')) {
    if (/^(?:先)?(?:跳过|不填|不想填|暂不填写|不用记录)(?:吧|了)?$/u.test(phrase)) return act('skip_review');
    const answers = phase === 'review_help'
      ? {helpful:/^(?:有帮助|有(?:一?点|一些)帮助|挺有帮助|有用)/, same:/^(?:没变化|没有变化|差不多|没什么变化)/, worse:/^(?:更难受|更不舒服|更困难)/, unsure:/^(?:不确定|还不确定)/}
      : {yes:/^(?:容易多了|好多了|有明显改善|明显有改善|更容易了|恢复了)/, some:/^(?:有一点改善|好一点|容易一点|有点改善)/, no:/^(?:没变化|没有变化|差不多)/, worse:/^(?:更难受|更不舒服|更困难)/, unsure:/^(?:不确定|还不确定)/};
    const value = Object.keys(answers).find(key=>answers[key].test(phrase));
    if (value && phase !== 'review_score') return act('answer', {value});
    return null;
  }

  if (/^(?:如果|假如|比如|例如|要是|他说|她说)|[“「『"]/u.test(phrase)) return null;
  if (/^(?:我)?(?:想|要)?(?:接着|继续|回去|回到)(?:做|写)?(?:刚才|之前|原来)(?:的)?(?:任务|报告|那一步)(?:吧|了)?$/u.test(phrase)) return act('resume');
  if (phase === 'running') {
    if (activity === 'task_split' && /^(?:我想|请|先)*暂停(?:一下|任务|这一步)?(?:吧)?$/u.test(phrase)) return act('pause');
    if (/^(?:请|我想)?(?:先)?(?:小声|轻一点|调低(?:音量)?|低一点|声音小一点|音量小一点)(?:一点|吧)?$/u.test(phrase)) return act('volume_down');
    if (/^(?:请|我想)?(?:先)?(?:大声|响一点|调高(?:音量)?|声音大一点|音量大一点)(?:一点|吧)?$/u.test(phrase)) return act('volume_up');
    if (/^(?:请|我想)?(?:再说一遍|重听(?:这一段)?|再读一遍)(?:吧)?$/u.test(phrase)) return act('replay');
    if (/^(?:请|我想)?(?:先)?(?:跳过(?:这一步)?|略过)(?:吧)?$/u.test(phrase)) return act('skip');
    if (/^(?:请|我想)?(?:先)?(?:结束并复测|开始复测|做个复测|结束休息|休息够了|今天就到这里)(?:吧)?$/u.test(phrase)) return act('finish');
    if (activity === 'task_split' && /^(?:这一步|我)?(?:已经|刚刚|刚才)?(?:完成|做完|找到)(?:了)?(?:这一步|这张图)?(?:了|吧)?(?:\s*,?\s*(?:继续|下一步))?$/u.test(phrase)) return act('next');
    if (activity === 'grounding' && /^(?:我)?(?:准备好了|好了|继续|下一步)(?:\s*,?\s*(?:继续|下一步))?$/u.test(phrase)) return act('next');
    if (activity === 'task_split' && /^(?:这一步|这步|步骤)?(?:还是)?(?:太大了?|太难了?|太复杂了?|再小一点|拆小一点|再具体一点|少说一点)$/u.test(phrase)) return act('adjust');
  }
  const want = /^(?:那|好[，,]?)?(?:我)?(?:现在)?(?:想|要|可以|能不能|请|帮我|咱们|我们)?(?:先|换成|改成|改播|一起|就)*\s*/u;
  const request = phrase.replace(want, '');
  if (/(?:不想|不要|不需要|先别|别再|没有|不确定)|(?:还是|或者|也许|吗)$/u.test(request)) return null;
  const trackId = Object.keys(trackMatchers).find(id=>trackMatchers[id].test(request));
  const asksForMusic = /^(?:听|放|播|换)(?:会儿|一会儿|一下|一首|点|个)?(?:.*(?:音乐|曲)(?:听)?|一首)?$/u.test(request)
    || (trackId && /^(?:听|放|播|换|来点)/u.test(request));
  if (asksForMusic || /^(?:声音休息|音乐休息|安静休息|安静坐一会儿)$/u.test(request)) {
    const mediaId = /^安静/u.test(request) ? 'quiet' : trackId;
    return act('choose', {activity:'break', mediaId});
  }
  if (/^(?:任务拆解(?:陪练)?|拆(?:解|一下)?(?:这个|那件|一下|这项)?任务|做一小步|找个(?:能开始的)?小步骤|开始写(?:报告)?|继续写(?:报告)?|继续做任务)$/u.test(request)) return act('choose',{activity:'task_split'});
  if (/^(?:(?:简短)?(?:语音|注意力|感官)引导|(?:做(?:个|一下)?)?(?:注意力|感官)练习|(?:把)?注意力(?:拉|带|收)回(?:来|眼前|此刻))$/u.test(request)) return act('choose',{activity:'grounding'});
  return null;
}

function textField(value, max) {
  if (typeof value !== 'string' || value.length > max) throw Error('对话文本格式无效');
  return value.trim();
}

export function dialogueRequest(raw) {
  if (!phases.includes(raw?.phase)) throw Error('对话阶段无效');
  if (raw.activity != null && !DIALOGUE_ACTIVITIES.includes(raw.activity)) throw Error('对话活动无效');
  if (!Array.isArray(raw.recent) || raw.recent.length > 6) throw Error('对话轮次过多');
  const text = textField(raw.text, 1000);
  if (!text) throw Error('请回复一句话');
  return {phase:raw.phase, activity:raw.activity ?? null, text,
    situation:textField(raw.situation ?? '', 1000), step:textField(raw.step ?? '', 500),
    recent:raw.recent.map(row=>{
      if (!['assistant','user'].includes(row?.role)) throw Error('对话角色无效');
      return {role:row.role,text:textField(row.text,1000)};
    }),
    music:MEDIA.filter(item=>item.file).map(({id,title})=>({id,title}))};
}

export function dialogueResult(raw, input) {
  const reply = textField(raw?.reply, 240);
  const situation = textField(raw.situation ?? '', 400);
  if (!['clarify','choose','adjust'].includes(raw.action)) throw Error('对话动作无效');
  if (!reply) throw Error('回复为空');
  if (raw.action === 'choose') {
    if (input.phase.startsWith('review_') || !DIALOGUE_ACTIVITIES.includes(raw.activity)) throw Error('当前无法切换活动');
    if (raw.mediaId != null && (raw.activity !== 'break' || !MEDIA.some(media=>media.id === raw.mediaId))) throw Error('曲目无效');
    return act('choose',{activity:raw.activity,mediaId:raw.mediaId ?? undefined,situation,reply});
  }
  if (raw.action === 'adjust' && (input.phase !== 'running' || input.activity !== 'task_split')) throw Error('当前无法调整步骤');
  return act(raw.action,{reply,situation});
}
