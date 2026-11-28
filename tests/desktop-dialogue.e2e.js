import {_electron as electron,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createGateway} from '../gateway/server.js';
import {localPlan} from '../src/core.js';

const directory = path.resolve('.local/dialogue-'+Date.now());
await fs.mkdir(directory,{recursive:true});
let pendingReply;
let dialogueCalls = 0;
const server = createGateway({MODEL_API_KEY:'test'}, async (_url,options)=>{
  const request = JSON.parse(JSON.parse(options.body).messages[1].content);
  if (request.phase) {
    dialogueCalls++;
    if (request.text === '等等，我还需要想一下') await new Promise(resolve=>{pendingReply=resolve;});
    return Response.json({choices:[{message:{content:JSON.stringify({
      action:'clarify',reply:'你想试试先做一小步吗？',situation:'实验记录需要补图。'
    })}}]});
  }
  const plan = localPlan(request.context,request.feedback);
  return Response.json({choices:[{message:{content:JSON.stringify(plan)}}]});
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const env = {...process.env,STUDIO_TEST_DATA:directory};
delete env.ELECTRON_RUN_AS_NODE;
const executablePath = process.env.STUDIO_TEST_EXE;
let app;
let page;
try {
  app = await electron.launch(executablePath ? {executablePath,args:[],env} : {args:['.'],env});
  page = await app.firstWindow();
  const id = name=>page.locator('#'+name);
  const records = ()=>page.evaluate(async()=> (await window.desktop.load()).records);
  const answer = async text=>{
    await id('dialogue-reply').fill(text);
    await id('dialogue-reply').press('Enter');
  };
  const latest = ()=>page.locator('#dialogue-log .assistant').last();
  await page.locator('[data-view="settings"]').click();
  await id('gateway').fill('http://127.0.0.1:'+server.address().port);
  await id('cloud').check();
  await id('save-settings').click();
  await page.getByText('设置已保存。',{exact:true}).waitFor();
  await page.locator('[data-view="home"]').click();

  await id('dialogue-demo').click();
  await expect(latest()).toContainText('报告还没写完');
  await expect(id('dialogue-voice-status')).toHaveText('正在播放对话配音');
  await id('dialogue-read').uncheck();
  await answer('我有点不知道怎么开始，手边的实验记录还缺一张图。');
  await expect(latest()).toContainText('先做一小步吗');
  assert.equal(dialogueCalls,1);
  await answer('我不是因为报告没写完，是刚才开会的事');
  await expect(latest()).toContainText(/按你刚才|先做一小步/);
  await answer('任务拆解');
  await expect(latest()).toContainText('打个分');
  await answer('六分');
  await expect(id('step-label')).toHaveText('第 1 / 3 步');
  const first = (await records())[0];
  assert.equal(first.context.pre,6);
  assert.match(first.context.situation,/开会/);
  await answer('我完成了这一步');
  await expect(id('step-label')).toHaveText('第 2 / 3 步');
  const current = await id('step-text').textContent();

  await answer('我想先听点欢快的');
  await expect(id('audio-status')).toHaveText('正在播放纯音乐');
  await expect(latest()).toContainText('欢快');
  await expect.poll(async()=> (await records())[0].plan.mediaId).toBe('carefree');
  const pause = (await records()).find(record=>record.id===first.id);
  assert.equal(pause.index,1);
  assert.equal(pause.stepOutcomes[0],'completed');
  assert.ok(pause.suspendedAt);
  await answer('换一首舒缓的');
  await expect(latest()).toContainText('舒缓钢琴');
  await answer('关音乐');
  await expect(latest()).toContainText('计时继续');
  await answer('继续刚才的任务');
  await expect(id('step-text')).toHaveText(current);
  await expect(latest()).toContainText('接着刚才');
  assert.equal((await records()).find(record=>record.id===first.id).suspendedAt,undefined);

  await answer('注意力练习');
  await expect(latest()).toContainText('咱们先歇');
  await id('dialogue-read').check();
  await answer('再说一遍');
  await expect(id('dialogue-voice-status')).toHaveText('正在播放中文引导配音');
  await id('dialogue-read').uncheck();
  await answer('跳过这一步');
  await expect(id('step-label')).toHaveText('第 2 / 3 步');
  await answer('结束并复测');
  await expect(latest()).toContainText('零到十分');
  await answer('四分');
  await expect(latest()).toContainText('有帮助');
  await answer('有一点帮助');
  await expect(latest()).toContainText('把注意力放回眼前');
  await answer('有一点改善');
  await expect(latest()).toHaveText('缓一步本次反馈已记录。');
  const guide = (await records())[0];
  assert.equal(guide.post,4);
  assert.equal(guide.goalOutcome,'some');

  await answer('等等，我还需要想一下');
  await expect.poll(()=>Boolean(pendingReply)).toBe(true);
  await answer('停一下');
  await expect(latest()).toContainText('已停止');
  pendingReply();
  await expect(latest()).toContainText('已停止');
  await id('dialogue-close').click();
  await expect(id('setup')).toBeVisible();
  await expect(id('resume-paused')).toBeVisible();
  await id('resume-paused').click();
  await expect(id('step-text')).toHaveText(current);
  console.log('PASS: cloud dialogue, corrected context, direct choice, task pause and resume, local music, bundled speech, text review, late response cancellation, manual resume');
} catch (error) {
  if (page) {
    console.error('Dialogue calls:',dialogueCalls,'Status:',await page.locator('#dialogue-status').textContent());
  }
  throw error;
} finally {
  pendingReply?.();
  await app?.close();
  await new Promise(resolve=>server.close(resolve));
}
