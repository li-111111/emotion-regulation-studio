import {ACTIVITIES, MEDIA} from './core.js';
import {bundledSpeech} from './audio.js';
import {DEMO_CONTEXT, dialogueLines, dialogueResult, localDialogue} from './dialogue.js';

const {opening, score:scorePrompt, helpful:helpPrompt} = dialogueLines;

export function mountDialogue({api, settings, state, voice, command}) {
  const $ = id => document.getElementById(id);
  const panel = $('dialogue');
  const transcript = $('dialogue-log');
  const input = $('dialogue-reply');
  let turns = [], situation = '', initialScore = null, pendingChoice = null, review = null;
  let revision = 0, waiting = false, speechRevision = 0;
  let spoken = '';

  function log(role, text) {
    const entry = document.createElement('li');
    entry.className = role;
    const speaker = document.createElement('strong');
    speaker.textContent = role === 'assistant' ? '缓一步' : '你';
    const message = document.createElement('p');
    message.textContent = text;
    entry.append(speaker, message);
    transcript.append(entry);
    turns.push({role,text});
    if (turns.length > 6) turns.shift();
    if (transcript.children.length > 40) transcript.firstElementChild.remove();
    transcript.scrollTop = transcript.scrollHeight;
  }

  function silence() {
    speechRevision++;
    api.cancelDialogueSpeech();
    voice.stop('');
  }

  async function read(text) {
    silence();
    if (!$('dialogue-read').checked || panel.hidden || $('home').hidden) return;
    const current = speechRevision;
    spoken = text;
    try {
      await voice.speak(text, {cloud:!bundledSpeech(text) && settings().cloud && $('dialogue-cloud-voice').checked, rate:0.96});
    } catch {
      if (current === speechRevision && !panel.hidden) {
        $('dialogue-voice-status').textContent = '云端朗读失败，改用本机语音。';
        await voice.speak(text,{rate:0.96}).catch(()=>{});
      }
    }
  }

  function say(text, readText = text) {
    log('assistant',text);
    spoken = readText;
    void read(readText);
  }

  function open(demo) {
    if (demo && state().record) return;
    close();
    panel.hidden = false;
    situation = demo ? DEMO_CONTEXT.situation : '';
    $('dialogue-demo-label').hidden = !demo;
    if (demo) {
      $('dialogue-demo-label').textContent = `模拟上游摘要 · ${DEMO_CONTEXT.emotion}。${DEMO_CONTEXT.situation}${DEMO_CONTEXT.need}。`;
    }
    $('dialogue-cloud-voice').disabled = !settings().cloud;
    if (state().record?.endedAt) startReview();
    else if (state().record?.status === 'running') say('你可以说说这一步怎么样，或者告诉我想怎么调整。');
    else say(demo ? dialogueLines.demo : opening);
    input.focus();
  }

  function close() {
    interrupt();
    panel.hidden = true;
    transcript.replaceChildren();
    turns = [];
    situation = '';
    initialScore = null;
    pendingChoice = null;
    review = null;
    spoken = '';
    input.value = '';
    $('dialogue-status').textContent = '';
  }

  function interrupt() {
    revision++;
    waiting = false;
    api.cancelDialogue();
    silence();
    $('dialogue-status').textContent = '';
  }

  function stepReply(record, prefix = '') {
    const step = record.plan.steps[record.index].text;
    say(prefix ? prefix + step : step, record.activity === 'grounding' ? step : prefix + step);
  }

  async function choose(result, token) {
    const {activity,mediaId} = result;
    const record = state().record;
    if (record?.status === 'running' && record.activity === 'break' && activity === 'break') {
      const tracks = MEDIA.filter(track=>track.file);
      const id = mediaId ?? tracks[(tracks.findIndex(track=>track.id===record.plan.mediaId)+1)%tracks.length].id;
      const played = await command('music', id);
      if (token === revision && played) {
        const track = MEDIA.find(item=>item.id===id);
        if (id === 'quiet') log('assistant','好，先安静歇一会儿。');
        else say('好，换成' + track.title.split(' · ')[0] + '。');
      }
      return;
    }
    if (record?.status === 'running' && record.activity === activity) {
      stepReply(record);
      return;
    }
    if (initialScore == null && record?.context.pre != null) initialScore = record.context.pre;
    if (initialScore == null) {
      pendingChoice = result;
      say(scorePrompt);
      return;
    }
    pendingChoice = null;
    const confirmation = await command('launch',{
      activity,mediaId,pre:initialScore,situation:situation || '想试试' + ACTIVITIES[activity].title,
      isCurrent:()=>token === revision && !panel.hidden
    });
    if (token !== revision) return;
    if (!confirmation) {say('这次还没开始。你可以继续回复，也可以在活动面板里操作。');return;}
    const running = state().record;
    if (activity === 'break') {
      const music = MEDIA.find(track=>track.id===running.plan.mediaId);
      if (!music.file) log('assistant','好，咱们先安静歇一会儿。');
      else say(confirmation.played === false ? '休息计时已开始，这首曲子没有播出来。你可以再选一首。'
        : '好，先听一会儿' + music.title.split(' · ')[0] + '。');
    } else stepReply(running);
  }

  function startReview(readAloud = true) {
    if (panel.hidden || review) return;
    review = {phase:'review_score'};
    const prompt = dialogueLines.review;
    if (readAloud) say(prompt);
    else log('assistant',prompt);
  }

  async function handle(result, text, token) {
    switch (result.action) {
      case 'clarify':
        say(result.reply);
        return;
      case 'choose':
        await choose(result, token);
        return;
      case 'score':
        if (review) {
          review.post = result.value;
          review.phase = 'review_help';
          say(helpPrompt);
        } else {
          initialScore = result.value;
          if (pendingChoice) await choose(pendingChoice, token);
          else say(opening);
        }
        return;
      case 'answer':
        if (review.phase === 'review_help') {
          review.helpfulness = result.value;
          review.phase = 'review_goal';
          say(state().goalQuestion + ' 可以说「明显有改善」「有一点改善」「没有变化」，也可以说跳过。');
          return;
        }
        await command('review', {...review,goal:result.value});
        if (token === revision) {review = null;say('本次反馈已记录。');}
        return;
      case 'skip_review': {
        const hasAnswers = review.post != null && review.helpfulness;
        await command(hasAnswers ? 'review' : 'skip_review', review);
        if (token === revision) {review = null;say(hasAnswers ? '已记录你刚才说的自评和帮助程度。' : '好，先到这里。');}
        return;
      }
      case 'stop':
        pendingChoice = null;
        review = null;
        await command('stop');
        if (token === revision) log('assistant','已停止。需要时可以继续输入，或回到手动操作。');
        return;
      case 'resume':
        if (await command('resume')) {
          if (token === revision) stepReply(state().record,'接着刚才这一步。');
        } else if (token === revision) say('当前没有暂停的任务。你可以说说想从哪里开始。');
        return;
      case 'pause':
        if (await command('pause') && token === revision) say('好，先停在这一步。想接着做时，告诉我继续刚才的任务。');
        return;
      case 'replay':
        if (state().record?.activity === 'grounding') stepReply(state().record);
        else if (spoken) void read(spoken);
        return;
      case 'next':
      case 'skip':
        if (!['task_split','grounding'].includes(state().record?.activity)) return;
        await command(result.action);
        if (token === revision && state().record?.status === 'running') stepReply(state().record);
        return;
      case 'adjust':
        if (await command('adjust',text) && token === revision) stepReply(state().record);
        return;
      case 'finish':
        await command('finish');
        return;
      case 'mute':
        if (await command('mute') && token === revision) log('assistant','音乐已关闭，休息计时继续。');
        return;
      case 'volume_down':
      case 'volume_up':
        await command(result.action);
        if (token === revision) log('assistant','音量已调整。');
        return;
    }
  }

  function currentPhase() {
    return review?.phase ?? (state().record?.status === 'running' ? 'running' : pendingChoice ? 'score' : 'choose');
  }

  function fallback(phase) {
    return {
      choose:opening, score:scorePrompt, running:'你可以直接说想换音乐、拆小一步、重听、结束并复测，或者停一下。',
      review_score:'可以直接回一个零到十的分数，或说跳过。',
      review_help:helpPrompt, review_goal:state().goalQuestion || '也可以说跳过。'
    }[phase];
  }

  async function submit(event) {
    event.preventDefault();
    if (event.isComposing) return;
    const text = input.value.trim();
    if (!text) return;
    const phase = currentPhase();
    const record = state().record;
    let result = localDialogue(text, phase, record?.activity);
    if (waiting && !['stop','mute'].includes(result?.action)) {
      $('dialogue-status').textContent = '正在处理上一句。可以回复「停一下」立即停止。';
      return;
    }
    const token = ++revision;
    if (waiting) api.cancelDialogue();
    const recordVersion = record?.version;
    const manualRevision = state().revision;
    waiting = true;
    input.value = '';
    const recent = turns.slice();
    log('user',text);
    silence();
    try {
      if (record?.activity === 'organizer' && phase === 'running' && result?.action !== 'stop') {
        say('整理工作台可以按照页面提示逐步填写。');
        return;
      }
      const speculative = /^(?:如果|假如|比如|例如|要是|他说|她说)|[“「『"]/u.test(text);
      if (!result && settings().cloud && ['choose','score','running'].includes(phase)) {
        $('dialogue-status').textContent = '正在理解你的回复…';
        const request = {text,phase,activity:record?.activity ?? null,situation,
          step:record?.plan.steps[record.index]?.text ?? '',recent};
        try {
          result = dialogueResult(await api.dialogue(request), request);
          if (speculative && result.action !== 'clarify') result = null;
        }
        catch {if (token === revision) $('dialogue-status').textContent = '云端对话暂不可用，可以继续用简短指令或手动操作。';}
        if (token !== revision || state().record !== record || record?.version !== recordVersion || state().revision !== manualRevision) return;
      }
      if (/^(?:我?不是因为|不是[，,]|不对?[，,]|其实|我的情况是)/u.test(text)) {
        situation = text.slice(0,400);
        pendingChoice = null;
        if (result?.action !== 'clarify') result = {action:'clarify',reply:'明白，按你刚才说的情况来。' + opening};
      } else if (result?.situation) {
        situation = result.situation;
      } else if (!result && phase==='choose' && !situation) {
        situation = text.slice(0,400);
      }
      if (result) await handle(result,text,token);
      else if (token === revision) say(fallback(phase));
    } catch {
      if (token === revision) $('dialogue-status').textContent = '这次操作未完成，请重试或使用手动操作。';
    } finally {
      if (token === revision) {
        waiting = false;
        if ($('dialogue-status').textContent.startsWith('正在')) $('dialogue-status').textContent = '';
      }
    }
  }

  $('dialogue-open').onclick = ()=>open(false);
  $('dialogue-demo').onclick = ()=>open(true);
  $('dialogue-close').onclick = close;
  $('dialogue-form').addEventListener('submit',submit);
  $('dialogue-read').onchange = ()=>{
    $('dialogue-replay').disabled = !$('dialogue-read').checked;
    if (!$('dialogue-read').checked) silence();
  };
  $('dialogue-cloud-voice').onchange = silence;
  $('dialogue-replay').onclick = ()=>{if (spoken) void read(spoken);};
  return {interrupt, silence, startReview, resetReview:()=>{review=null;}};
}
