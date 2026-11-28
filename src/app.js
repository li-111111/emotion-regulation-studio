import {ACTIVITIES, MEDIA, Session, completeFollowup, localPlan} from './core.js';
import {quietRestPlan, stopFeedbackReason} from './activity-intent.js';
import {AudioPlayer} from './audio.js';
import {GOALS, goalFor, goalAnswers} from './goals.js';
const $=id=>document.getElementById(id), api=window.desktop;
let data=await api.load(), selected='task_split', session=null, request=0, busy=false, startedAt=0, savedElapsed=0, previousActivity=null;
let suggestedNeed = null, acceptedNeed = null;
const activityChoices = {...ACTIVITIES, unsure: {title:'我还不确定', short:'先回答一个问题', icon:'?'}};
const needs = {
  rest: {label:'先歇一歇', activity:'break', reason:'可以先留几分钟休息，手头的事暂时放一放。'},
  action: {label:'先做一小步', activity:'task_split', reason:'可以把卡点缩成眼前一个能开始的动作。'},
  attention: {label:'把注意力放回眼前', activity:'grounding', reason:'可以从看一眼周围的物品开始。'},
  undecided: {label:'还是说不清', activity:'break', reason:'可以先安静休息一会儿，等准备好了再决定。'}
};
const player=new AudioPlayer(text=>{$('audio-status').textContent=text;});
speechSynthesis.getVoices();
function notice(text) { $('notice').textContent=text; $('notice').hidden=!text; }
function safe(handler) { return async (...args)=>{try{await handler(...args);}catch(e){notice(e.message || '操作失败，请重试');}}; }
function on(id,event,handler) { $(id).addEventListener(event,safe(handler)); }
function show(view) {
  document.querySelectorAll('.view').forEach(e=>e.hidden=e.id!==view);
  document.querySelectorAll('.nav').forEach(e=>e.classList.toggle('active',e.dataset.view===view));
  $('breadcrumb').textContent='你的调节空间 / '+({home:'本次调节',history:'记录与复测',memory:'我的偏好',settings:'连接与隐私'}[view]);
  if(view==='history') renderHistory(); if(view==='memory') renderMemory();
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>show(b.dataset.view));
function element(tag,text,className) { const e=document.createElement(tag); if(text!==undefined)e.textContent=text; if(className)e.className=className; return e; }
function button(text,fn,className) { const b=element('button',text,className); b.onclick=safe(fn); return b; }
const summarizeMemory=button('用 AI 整理为偏好候选',async()=>{
  if(!data.settings.cloud)throw Error('AI 整理需要先允许并配置云端处理；也可以直接填写偏好。');
  const feedback=$('note').value.trim();if(!feedback)throw Error('请先写下这次的具体体验或偏好');
  const current=session,seq=++request;summarizeMemory.disabled=true;
  try{const result=await api.memory({activity:current.record.activity,situation:current.record.context.situation,feedback});
    if(seq!==request || session!==current)return;
    if(!result.text){notice('没有提取到明确偏好，可以保留自己的说法。');return;}
    $('note').value=result.text;notice('已生成候选，请先检查或修改；记录反馈后还需要在“我的偏好”确认。');
    current.event('memory_candidate_generated',{feedback,candidate:result.text});
  }finally{summarizeMemory.disabled=false;}
},'text-btn');$('note').after(summarizeMemory);
for(const [id,a] of Object.entries(activityChoices)) {
  const b=button('',()=>chooseActivity(id),'activity'); b.dataset.activity=id;
  b.append(element('span',a.icon,'icon'),element('b',a.title),element('small',a.short)); $('activity-options').append(b);
}
for (const [id, need] of Object.entries(needs)) {
  const option = button(need.label, () => {suggestedNeed = id; renderSelection();});
  option.dataset.need = id;
  $('need-options').append(option);
}
function fillSelect(select, options) {
  select.replaceChildren(...Object.entries(options).map(([value,label]) => {
    const option = element('option', label);
    option.value = value;
    return option;
  }));
}
function chooseActivity(activity, need = null) {
  selected = activity;
  suggestedNeed = null;
  acceptedNeed = need;
  renderSelection();
}
function renderSelection() {
  document.querySelectorAll('[data-activity]').forEach(b=>{
    const active = b.dataset.activity === selected;
    b.classList.toggle('selected', active);
    b.setAttribute('aria-pressed', String(active));
    b.disabled = busy;
  });
  document.querySelectorAll('[data-need]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.need === suggestedNeed)));
  const unresolved = selected === 'unsure';
  $('need-panel').hidden = !unresolved;
  $('need-suggestion').hidden = !unresolved || !suggestedNeed;
  if (unresolved && suggestedNeed) {
    const need = needs[suggestedNeed];
    $('suggestion-text').textContent = `可以试试「${ACTIVITIES[need.activity].title}」。${need.reason}`;
  }
  $('plan').disabled = unresolved || busy;
  $('goal-picker').hidden = unresolved;
  const previousGoal = $('goal').value;
  fillSelect($('goal'), Object.fromEntries(Object.entries(GOALS)
    .filter(([,goal]) => goal.activity === selected).map(([id,goal]) => [id,goal.label])));
  if (goalFor(selected, previousGoal)) $('goal').value = previousGoal;
}
on('use-suggestion','click',()=>{
  const need = needs[suggestedNeed];
  if (!need || selected !== 'unsure') return;
  chooseActivity(need.activity, suggestedNeed);
  $('situation').focus();
});
on('decline-suggestion','click',()=>{suggestedNeed = null; renderSelection(); $('need-options').querySelector('button').focus();});
for(const id of ['pre','post']) for(let i=0;i<=10;i++) {const o=element('option',`${i}${i===0?' · 完全不困扰':i===10?' · 非常困扰':''}`);o.value=i;$(id).append(o);}
for(const m of MEDIA){const o=element('option',m.title);o.value=m.id;$('media').append(o);}
async function save() {
  if(session){const r=structuredClone(session.record); const idx=data.records.findIndex(x=>x.id===r.id); if(idx<0)data.records.unshift(r);else data.records[idx]=r;}
  try{await api.save({records:data.records,memories:data.memories});$('retry-save').hidden=true;}
  catch(e){$('retry-save').hidden=false;notice('本次记录尚未保存成功，请保留应用并在记录页重试。'+e.message);throw e;}
  updateDue();
}
function updateDue(){const n=data.records.filter(r=>r.followup?.status==='pending' && Date.parse(r.followup.dueAt)<=Date.now()).length;$('due-count').textContent=n?`(${n})`:'';}
function settingsUI(){
  $('gateway').value=data.settings.gateway;$('cloud').checked=data.settings.cloud;$('persist').checked=data.settings.persist;
  $('token').placeholder=data.settings.hasToken?'已有加密令牌，留空保留':'没有令牌';
  $('mode-badge').textContent=data.settings.cloud?'云端规划已启用':'本地固定流程';
  $('privacy-caption').textContent=(data.settings.cloud?'生成计划时会向已配置网关发送本次情境。':'当前使用本地固定流程。')+(data.settings.persist?'记录保存在本机。':'记录仅在本次使用中保留。');
}
on('save-settings','click',async()=>{
  invalidate();renderSelection();$('cancel-plan').hidden=true;
  data.settings=await api.configure({gateway:$('gateway').value,token:$('token').value,clearToken:$('clear-token').checked,cloud:$('cloud').checked,persist:$('persist').checked});
  $('token').value='';$('clear-token').checked=false;settingsUI();renderSession();notice('设置已保存。');
});
function context(){
  if(!goalFor(selected, $('goal').value))throw Error('请先确认活动和本次目标');
  if(!$('pre').value)throw Error('请先选择当前困扰程度');
  const situation = $('situation').value.trim() || (acceptedNeed ? `当前选择：${needs[acceptedNeed].label}` : '');
  if(!situation)throw Error('请简单说说当前情况，或写下你希望获得的帮助');
  return {activity:selected,goalId:$('goal').value,quietStart:acceptedNeed==='undecided',situation,tried:$('tried').value.trim(),preference:$('preference').value.trim(),seconds:Number($('duration').value),pre:Number($('pre').value)};
}
function memories(activity){return data.memories.filter(m=>m.confirmed && m.activity===activity).slice(-3).map(m=>({text:m.text,date:m.date}));}
async function plan(c,feedback='',currentPlan=null){
  const quiet = quietRestPlan(c.quietStart && !currentPlan ? {...c, preference:'只要安静休息'} : c, feedback);
  if (quiet) return {plan: quiet, source: 'local'};
  const currentStep = currentPlan ? session.record.index : 0;
  if(!data.settings.cloud)return {plan:localPlan(c,feedback,currentPlan,currentStep),source:'local'};
  const stepOutcomes = currentPlan ? session.record.stepOutcomes.slice(0,currentStep) : [];
  return api.plan({context:c,feedback,currentPlan,currentStep,stepOutcomes,memories:memories(c.activity)});
}
on('plan','click',async()=>{
  const c=context(), seq=++request; busy=true;notice('');renderSelection();$('cancel-plan').hidden=false;
  try{const result=await plan(c);if(seq!==request)return;
    session=new Session(c,result.plan,result.source);
    if(previousActivity){session.record.previousId=previousActivity.id;session.record.rootId=previousActivity.rootId;previousActivity=null;}
    $('setup').hidden=true;$('session').hidden=false;$('assessment').hidden=true;
    $('media').value=session.record.plan.mediaId; renderSession();await save();
  }catch(e){if(seq===request)throw e;}finally{if(seq===request){busy=false;renderSelection();$('cancel-plan').hidden=true;}}
});
on('cancel-plan','click',()=>{request++;api.cancel();busy=false;renderSelection();$('cancel-plan').hidden=true;notice('已取消计划请求。');});
function progressItems(record) {
  return record.plan.steps.map((step, index) => {
    const outcome = record.stepOutcomes?.[index];
    const current = !outcome && record.status === 'running' && index === record.index;
    const status = outcome === 'completed' ? '已完成' : outcome === 'skipped' ? '已跳过' : current ? '当前步骤' : '未处理';
    const item = element('li', `${status} · ${step.title}`);
    if (current) item.setAttribute('aria-current', 'step');
    return item;
  });
}
function renderSession(){
  if(!session)return;const r=session.record, running=r.status==='running',ready=r.status==='ready', step=r.plan.steps[r.index];
  $('session-source').textContent=r.source==='cloud'?'云端 AI 计划':'本地固定流程 · 非 AI 生成';
  $('step-label').textContent=ready?'等待你确认':`第 ${r.index+1} / ${r.plan.steps.length} 步`;
  $('step-title').textContent=ready?ACTIVITIES[r.activity].title:step.title;
  const goal = goalFor(r.activity, r.context.goalId);
  $('plan-goal').textContent = goal ? `本次目标 · ${goal.label}` : '';
  $('reason').textContent=r.plan.reason;$('step-text').textContent=ready?'看一看下面的计划。愿意尝试时，再点击开始。':step.text;
  $('plan-list').replaceChildren(...r.plan.steps.map(s=>element('li',s.title+'：'+s.text)));$('plan-list').hidden=!ready;
  $('task-progress').hidden = !running || r.activity !== 'task_split';
  $('progress-list').replaceChildren(...progressItems(r));
  $('start').hidden=!ready;for(const id of ['next','skip','finish','feedback-box'])$(id).hidden=!running;
  $('next').textContent=r.activity==='task_split'?'我完成了这一步':'这一步好了，继续';
  $('media-controls').hidden=!(running && r.activity==='break');
  $('voice-controls').hidden=!(running && r.activity==='grounding');
  $('sound-controls').hidden=!(running && r.activity!=='task_split');
  $('edit-step').value=step.text;updateFeedbackButton();updateTimer();
}
function updateFeedbackButton() {
  const feedback = $('feedback').value;
  const localControl = stopFeedbackReason(feedback) || (session && quietRestPlan(session.record.context, feedback));
  $('adjust').disabled = busy && !localControl;
}
on('feedback','input',updateFeedbackButton);
function elapsed(){if(session?.record.status==='running')session.record.elapsed=savedElapsed+Math.floor((Date.now()-startedAt)/1000);}
function updateTimer() {
  if (!session) return;
  const left = Math.max(0, session.record.context.seconds - session.record.elapsed);
  $('timer').textContent = left ? `${String(Math.floor(left/60)).padStart(2,'0')}:${String(left%60).padStart(2,'0')}` : '预留时间已到 · 由你决定结束';
}
setInterval(()=>{elapsed();updateTimer();updateDue();},1000);
on('start','click',async()=>{session.start();startedAt=Date.now();savedElapsed=0;renderSession();await save();if(session.record.activity==='break')await playMedia();});
function invalidate(){request++;busy=false;api.cancel();player.stop();}
async function end(status,reason){
  if(!session)return;
  elapsed();invalidate();session.finish(status,reason);
  notice(status==='cancelled'?'活动已停止。':'');
  $('session').hidden=true;$('assessment').hidden=false;$('post').value='';$('helpfulness').value='';$('note').value='';$('followup').checked=false;
  const goal = goalFor(session.record.activity, session.record.context.goalId);
  $('goal-check').hidden = !goal;
  $('goal-question').textContent = goal?.now ?? '';
  if (goal) fillSelect($('goal-result'), {'':'选填 · 暂不回答', ...goalAnswers(goal,'now')});
  else $('goal-result').replaceChildren();
  await save();
}
on('stop','click',()=>end('cancelled','user_stop'));
on('uncomfortable','click',()=>end('cancelled','uncomfortable'));
on('finish','click',()=>end('completed','user_finished'));
async function advance(completed){elapsed();invalidate();session.next(completed);if(session.record.status==='completed'){await end('completed','steps_finished');}else{renderSession();await save();}}
on('next','click',()=>advance(true));on('skip','click',()=>advance(false));
async function adjust(feedback){
  if(!session || session.record.status!=='running' || !feedback.trim())return;
  const stopReason = stopFeedbackReason(feedback);
  if (stopReason) {
    session.event('user_feedback', {text: feedback});
    await end('cancelled', stopReason);
    return;
  }
  const quiet = quietRestPlan(session.record.context, feedback);
  if (quiet) invalidate();
  else if (busy) return;
  player.stop();const current=session, token=current.token(), seq=++request;busy=true;renderSession();
  current.event('user_feedback',{text:feedback});notice('正在根据你的反馈调整…');
  try{const result=await plan(current.record.context,feedback,current.record.plan);
    if(seq!==request || session!==current)return;
    if(current.revise(result.plan,token,crypto.randomUUID())){current.record.source=result.source;
      notice(current.record.activity==='task_split' && current.record.index>0?'后续步骤已调整，前面的进度已保留。':'计划已调整，请确认当前步骤。');renderSession();
      await save();
      if(seq!==request || session!==current)return;
      if(current.record.activity==='break'){
        $('media').value=current.record.plan.mediaId;
        await playMedia();
      }}
  }catch(e){if(seq===request)throw e;}finally{if(seq===request){busy=false;renderSession();}}
}
on('adjust','click',()=>adjust($('feedback').value));
document.querySelectorAll('[data-feedback]').forEach(b=>b.onclick=safe(()=>adjust(b.dataset.feedback)));
on('save-step','click',async()=>{const text=$('edit-step').value.trim();if(!text)throw Error('请先填写步骤');invalidate();const s=session.record.plan.steps[session.record.index];s.text=text;session.record.version++;session.event('step_edited_by_user',{index:session.record.index,text});renderSession();await save();});
on('switch','click',async()=>{previousActivity={id:session.record.id,rootId:session.record.rootId || session.record.id};await end('cancelled','switch');notice('已停止并记录上一项活动。可以填写本次反馈，再选择另一种活动；两条记录将建立关联。');});
async function playMedia(){
  const current = session;
  if (current?.record.status !== 'running') return;
  const token = current.token(), mediaId = $('media').value;
  await player.play(mediaId);
  if (session !== current || !current.matches(token)) return;
  current.record.plan.mediaId = mediaId;
  current.event('media_played', {mediaId});
  await save();
}
on('play-media','click',async()=>{
  if (busy) {
    invalidate();
    notice('已采用你选择的声音。');
    renderSession();
  }
  await playMedia();
});
on('stop-media','click',async()=>{
  if (session?.record.status !== 'running') return;
  invalidate();
  session.record.plan.mediaId = 'quiet';
  $('media').value = 'quiet';
  notice('已关声，休息计时继续。');
  renderSession();
  session.event('media_stopped');
  await save();
});
on('volume','input',()=>player.setVolume(Number($('volume').value)/100));
on('speak','click',async()=>{const current=session,token=current.token();try{await player.speak(current.record.plan.steps[current.record.index].text,$('cloud-voice').checked);if(current.matches(token)){current.event('speech_requested');await save();}}catch(e){if(current.matches(token))throw e;}});
on('stop-voice','click',()=>{player.stop();api.cancel();});
function reset(){invalidate();session=null;$('feedback').value='';$('setup').hidden=false;$('session').hidden=true;$('assessment').hidden=true;renderSelection();}
on('save-assessment','click',async()=>{
  if(!$('post').value || !$('helpfulness').value)throw Error('请填写自评与帮助程度');
  if($('followup').checked && !data.settings.persist)throw Error('稍后复测需要先在设置中允许本地保存');
  session.assess(Number($('post').value),$('helpfulness').value,$('followup').checked?30:0,$('goal-result').value);
  const note=$('note').value.trim();if(note){data.memories.push({id:crypto.randomUUID(),activity:session.record.activity,recordId:session.record.id,date:new Date().toISOString(),text:note,confirmed:false,source:session.record.events.some(e=>e.type==='memory_candidate_generated')?'ai_assisted_user_review':'user'});$('note').value='';}
  await save();reset();notice('本次反馈已记录。偏好候选可以在“我的偏好”里确认。');show('history');
});
on('skip-assessment','click',async()=>{session.event('assessment_skipped');await save();reset();notice('已保留活动记录，后自评为空。');});
on('retry-save','click',save);on('export','click',async()=>{if(await api.export())notice('记录已导出，不包含访问令牌。');});
function renderHistory(){
  $('history-list').replaceChildren();if(!data.records.length)$('history-list').append(element('p','还没有记录。从一次小小的尝试开始吧。','empty'));
  for(const r of data.records){
    const card=element('article',undefined,'panel record');
    card.append(element('div',new Date(r.createdAt).toLocaleString('zh-CN')+' · '+(r.source==='cloud'?'云端 AI':'本地固定流程'),'meta'),element('h3',ACTIVITIES[r.activity]?.title || r.activity),element('p',r.context.situation));
    card.append(element('div',`${r.context.pre} → ${r.post===null?'未填写':r.post}`,'scores'));
    card.append(element('p',`状态：${({ready:'待开始',running:'进行中',completed:'已结束',cancelled:'已中止'})[r.status]} · ${(r.post===null?'没有后自评，不判断变化。':'本人自评变化，不代表因果效果。')}`,'muted'));
    const goal = goalFor(r.activity, r.context.goalId);
    if (goal) {
      card.append(element('p', `本次目标 · ${goal.label}`));
      card.append(element('p', `即时目标反馈 · ${goalAnswers(goal,'now')[r.goalOutcome] ?? '未填写'}`));
    }
    if(r.followup?.status==='pending'){
      const due=Date.parse(r.followup.dueAt)<=Date.now();card.append(element('p',`${due?'已到复测时间':'待复测'}：${new Date(r.followup.dueAt).toLocaleString('zh-CN')}`));
      const row=element('div',undefined,'row'), select=element('select');select.setAttribute('aria-label','稍后困扰度');
      const empty=element('option','请选择稍后困扰度');empty.value='';select.append(empty);
      for(let i=0;i<=10;i++){const o=element('option',String(i));o.value=i;select.append(o);}
      const helpful=element('select');helpful.setAttribute('aria-label','稍后帮助程度');
      for(const [value,label] of Object.entries({'':'请选择稍后帮助程度',helpful:'有帮助',same:'没变化',worse:'更不舒服',unsure:'不确定'})){const o=element('option',label);o.value=value;helpful.append(o);}
      const goalResult = element('select');
      if (goal) {
        const goalPanel = element('div', undefined, 'goal-followup');
        const label = element('label', goal.later);
        goalResult.id = `goal-followup-${r.id}`;
        label.htmlFor = goalResult.id;
        fillSelect(goalResult, {'':'选填 · 暂不回答', ...goalAnswers(goal,'later')});
        goalPanel.append(label, goalResult);card.append(goalPanel);
      }
      row.append(select,helpful,button('提交复测',async()=>{
        if(select.value==='' || !helpful.value)throw Error('请填写稍后自评和帮助程度');
        if (completeFollowup(r, Number(select.value), helpful.value, goalResult.value)) {
          // 保存时正在内存中的活动可能覆盖记录页的副本。
          if (session?.record.id === r.id) {
            session.record.followup = structuredClone(r.followup);
            session.record.events.push(r.events.at(-1));
          }
          await save();renderHistory();
        }
      }));card.append(row);
    }else if(r.followup?.status==='completed') {
      card.append(element('p',`稍后自评：${r.followup.post} / 10 · 已更新原活动`));
      if (goal) card.append(element('p', `稍后目标反馈 · ${goalAnswers(goal,'later')[r.followup.goalOutcome] ?? '未填写'}`));
    }
    const details=element('details'),summary=element('summary','查看计划与执行记录');details.append(summary);
    if (r.activity==='task_split' && r.stepOutcomes?.length) {
      const progress = element('ol');progress.append(...progressItems(r));details.append(progress);
    }
    for(const s of r.plan.steps)details.append(element('p',s.title+'：'+s.text));
    details.append(element('pre',JSON.stringify(r.events,null,2)));card.append(details);
    card.append(button('删除此记录及关联偏好',async()=>{if(!confirm('删除这条活动及关联偏好？此操作不可撤销。'))return;
      if(session?.record.id===r.id)throw Error('请先完成本次活动和反馈');data.records=data.records.filter(x=>x.id!==r.id);data.memories=data.memories.filter(x=>x.recordId!==r.id);await save();renderHistory();},'text-btn'));
    $('history-list').append(card);
  }
}
function renderMemory(){
  $('memory-list').replaceChildren();if(!data.memories.length)$('memory-list').append(element('p','活动结束后，可以写下下次希望记住的偏好。','empty'));
  for(const m of data.memories){const card=element('article',undefined,'panel record');card.append(element('div',`${m.confirmed?'已确认':'待确认 · 尚未用于规划'} · ${new Date(m.date).toLocaleDateString('zh-CN')} · ${ACTIVITIES[m.activity].title}`,'meta'));
    const edit=element('textarea',m.text,'memory-edit');edit.maxLength=400;edit.setAttribute('aria-label','情境偏好');card.append(edit);
    card.append(button(m.confirmed?'保存修改':'确认这条偏好',async()=>{if(!data.settings.persist)throw Error('跨次使用偏好需要允许本地保存');if(!edit.value.trim())throw Error('偏好内容不能为空');m.text=edit.value.trim();m.confirmed=true;await save();renderMemory();}));
    card.append(button('删除',async()=>{if(!confirm('删除这条偏好？'))return;data.memories=data.memories.filter(x=>x.id!==m.id);await save();renderMemory();},'text-btn'));$('memory-list').append(card);
  }
}
settingsUI();renderSelection();updateDue();
