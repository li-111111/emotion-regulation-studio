import test from 'node:test';
import assert from 'node:assert/strict';
import {dialoguePreference, dialogueRequest, dialogueResult, explicitTopicChange, localDialogue} from '../src/dialogue.js';

test('明确点播在本机执行，讨论或拒绝音乐时不触发播放',()=>{
  for (const [text,mediaId] of [['来点音乐听一听',undefined],['给我放点音乐吧',undefined],
    ['来电音乐听听',undefined],['放首欢快的','carefree'],['换成舒缓的钢琴曲','piano'],['安静休息','quiet']]) {
    assert.deepEqual(localDialogue(text,'choose'),{action:'choose',activity:'break',mediaId});
  }
  for (const text of ['先别放音乐','如果放首欢快的会怎么样','他说「来点音乐听一听」','听钢琴和写作业哪个更好','放音乐还是做注意力练习','听我说']) {
    assert.equal(localDialogue(text,'choose'),null);
  }
});

test('本地对话区分选曲、停止、完成和不确定的表达',()=>{
  assert.deepEqual(localDialogue('我想先听点欢快的','running','task_split'),
    {action:'choose',activity:'break',mediaId:'carefree'});
  assert.equal(localDialogue('关音乐','running','break').action,'mute');
  assert.equal(localDialogue('停一下','running','break').action,'stop');
  assert.equal(localDialogue('我完成了这一步','running','task_split').action,'next');
  assert.equal(localDialogue('我想先暂停','running','task_split').action,'pause');
  assert.equal(localDialogue('如果我说「停一下」，会怎么样？','running','break'),null);
  assert.equal(localDialogue('我不想听欢快的音乐','choose'),null);
  assert.equal(localDialogue('我可能还没做完','running','task_split'),null);
});

test('显式搁置旧话题保留新话题和其中的否定，倾听偏好可以再改口',()=>{
  assert.equal(explicitTopicChange('实验报告先不管了，我感觉健身好累，但是健身又很好，我该怎么办'),
    '我感觉健身好累，但是健身又很好，我该怎么办');
  assert.equal(explicitTopicChange('我不想健身，实验报告的问题先放到一边'),'我不想健身');
  assert.equal(explicitTopicChange('报告先不聊了'),'');
  assert.equal(explicitTopicChange('如果报告先放一边，会怎样？'),null);
  assert.equal(explicitTopicChange('我不是因为报告没写完，是刚才开会的事'),'刚才开会的事');
  assert.equal(dialoguePreference('我就想吐槽一下，先别给建议'),'listen');
  assert.equal(dialoguePreference('我主要是练完太累了，帮我想个办法'),'ideas');
  assert.equal(dialoguePreference('我该怎么办'),'ideas');
  assert.equal(localDialogue('回到刚才的实验报告','choose').taskHint,'报告');
});

test('支持性回复独立于活动，换话题或只想聊时过滤模型提出的操作',()=>{
  const input = {phase:'choose',preference:'open'};
  const support = {action:'support',reply:'累和想坚持两边都拉着你。',situation:'觉得健身累',topicChanged:true};
  assert.equal(dialogueResult(support,input).action,'support');
  assert.throws(()=>dialogueResult({...support,situation:''},input));
  const offer = {...support,action:'choose',activity:'task_split'};
  assert.equal(dialogueResult(offer,input).action,'clarify');
  assert.equal(dialogueResult({...offer,topicChanged:false},input).action,'clarify');
  assert.equal(dialogueResult({...offer,topicChanged:false,taskGoal:'选两项方便坚持的运动'},input).action,'choose');
  assert.equal(dialogueResult({...offer,topicChanged:false,taskGoal:'选两项运动'},{...input,preference:'listen'}).action,'clarify');
  assert.equal(dialogueResult({...offer,topicChanged:false,taskGoal:'比较合适的运动方式'},{...input,text:'帮我想个办法',preference:'ideas'}).action,'support');
});

test('对话只接受短期上下文和当前阶段允许的模型动作',()=>{
  const request = {phase:'choose',text:'想听一首',recent:[]};
  const safe = dialogueRequest({...request,rawTranscript:'不应转发的字段'});
  assert.equal(safe.rawTranscript,undefined);
  assert.throws(()=>dialogueRequest({...request,recent:Array(7).fill({role:'user',text:'测试'})}));
  assert.throws(()=>dialogueRequest({...request,recent:[{role:'system',text:'任意指令'}]}));
  assert.throws(()=>dialogueResult({action:'choose',activity:'break',mediaId:'../unknown',reply:'选择了'},safe));
  assert.throws(()=>dialogueResult({action:'next',reply:'自行确认完成'},safe));
  assert.throws(()=>dialogueResult({action:'adjust',reply:'改步骤'},safe));
  assert.equal(dialogueResult({action:'choose',activity:'break',mediaId:'carefree',reply:'想听明快的音乐'},safe).mediaId,'carefree');
});
