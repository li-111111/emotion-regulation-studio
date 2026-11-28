import test from 'node:test';
import assert from 'node:assert/strict';
import {dialogueRequest, dialogueResult, localDialogue} from '../src/dialogue.js';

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
