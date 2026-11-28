import { _electron as electron, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createGateway} from '../gateway/server.js';
import {localPlan} from '../src/core.js';
const dir=path.resolve('.local/e2e-'+Date.now());await fs.mkdir(dir,{recursive:true});
const env={...process.env,STUDIO_TEST_DATA:dir};delete env.ELECTRON_RUN_AS_NODE;
let instance, server, errors=[];
const launch=async()=>{
  instance=await electron.launch({args:['.'],env});
  instance.process().stderr.on('data',chunk=>process.stderr.write(chunk));
  const page=await instance.firstWindow();page.on('pageerror',e=>errors.push(e.message));
  await page.waitForSelector('#plan');return page;
};
try{
  let page=await launch();
  await page.screenshot({path:'.local/home.png',fullPage:true});
  await page.locator('[data-view="settings"]').click();await page.locator('#persist').check();await page.locator('#save-settings').click();
  await page.locator('[data-view="home"]').click();
  await page.locator('#situation').fill('报告写不出来，先找到一个能开始的小步骤');await page.locator('#pre').selectOption('6');
  await page.locator('#plan').click();await page.locator('#start').click();
  await page.locator('[data-feedback="这一步太大，请缩小"]').click();
  await page.getByRole('heading',{name:'只找到一个入口',exact:true}).waitFor();
  await page.locator('#next').click();await page.locator('#finish').click();
  await page.locator('#post').selectOption('0');await page.locator('#helpfulness').selectOption('helpful');await page.locator('#followup').check();
  await page.locator('#note').fill('写报告时希望减少语音提示');await page.locator('#save-assessment').click();
  await page.locator('.record').waitFor();assert.match(await page.locator('#history-list').innerText(),/6 → 0/);
  await page.locator('[data-view="memory"]').click();await page.getByRole('button',{name:'确认这条偏好'}).click();
  await page.getByRole('button',{name:'保存修改'}).waitFor();
  assert.match(await page.locator('#memory-list').innerText(),/已确认/);
  await instance.close();page=await launch();
  await page.locator('[data-view="history"]').click();assert.match(await page.locator('#history-list').innerText(),/6 → 0/);
  await page.getByLabel('稍后困扰度').selectOption('2');await page.getByLabel('稍后帮助程度').selectOption('same');await page.getByRole('button',{name:'提交复测'}).click();
  await page.getByText('稍后自评：2 / 10 · 已更新原活动').waitFor();
  // 本地音频真正启动，再停止；这里检查 AudioContext 与可见执行状态。
  await page.locator('[data-view="home"]').click();await page.locator('[data-activity="break"]').click();
  await page.locator('#situation').fill('想安静休息');await page.locator('#pre').selectOption('5');await page.locator('#plan').click();await page.locator('#start').click();
  await page.locator('#media').selectOption('brown');await page.locator('#play-media').click();await page.getByText('环境声正在播放',{exact:true}).waitFor();
  await page.locator('#stop').click();assert.equal(await page.locator('#session').isVisible(),false);await page.locator('#skip-assessment').click();
  // 通过真实本地HTTP模拟供应商，验证云端计划及停止与迟到响应竞态。
  let delay=false, planRequests=0;
  server=createGateway({MODEL_API_KEY:'test'},async(_url,opts)=>{
    const input=JSON.parse(JSON.parse(opts.body).messages[1].content);
    if(delay)await new Promise(r=>setTimeout(r,1500));
    return Response.json({choices:[{message:{content:JSON.stringify(localPlan(input.context,input.feedback))}}]});
  });
  server.on('request', req=>{if(req.method==='POST' && req.url==='/plan')planRequests++;});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  await page.locator('[data-view="settings"]').click();await page.locator('#gateway').fill(`http://127.0.0.1:${server.address().port}`);await page.locator('#cloud').check();await page.locator('#save-settings').click();
  await page.locator('[data-view="home"]').click();await page.locator('[data-activity="grounding"]').click();await page.locator('#plan').click();await page.locator('#start').click();
  assert.equal(await page.locator('#session-source').textContent(),'云端 AI 计划');
  delay=true;await page.locator('#feedback').fill('少说一点');await page.locator('#adjust').click();
  await expect.poll(()=>planRequests).toBe(2);
  await page.locator('#feedback').fill('这个声音让我不舒服，请停下');await page.locator('#adjust').click();
  await expect(page.locator('#assessment')).toBeVisible({timeout:1000});
  await expect(page.locator('#notice')).toHaveText('活动已停止。');
  await page.waitForTimeout(1600);assert.equal(await page.locator('#session').isVisible(),false);
  assert.equal(planRequests,2,'停止指令不得发往网关');
  const stored=await page.evaluate(()=>window.desktop.load());assert.equal(stored.records[0].status,'cancelled');
  assert.equal(stored.records[0].events.find(e=>e.type==='cancelled').reason, 'uncomfortable');
  assert.equal(stored.records[0].events.some(e=>e.type==='plan_revised'),false);
  // 云端已开启时，明确要求只休息仍直接生成一张安静卡。
  delay=false;
  await page.locator('#skip-assessment').click();await page.locator('[data-activity="break"]').click();
  await page.locator('#situation').fill('写完实验很累。只要安静休息。');
  await page.locator('#plan').click();await page.locator('#start').click();
  await expect(page.locator('#step-label')).toHaveText('第 1 / 1 步');
  await expect(page.locator('#audio-status')).toHaveText('安静休息中');
  await page.locator('#media').selectOption('brown');await page.locator('#play-media').click();
  await expect(page.locator('#audio-status')).toHaveText('环境声正在播放');
  await page.locator('#feedback').fill('请把声音关掉，我只想安静休息');await page.locator('#adjust').click();
  await expect(page.locator('#audio-status')).toHaveText('安静休息中');
  await expect(page.locator('#feedback-box')).toBeVisible();
  assert.equal(planRequests,2,'安静休息和关声音指令不得发往网关');
  await page.locator('#stop').click();
  // 撤销保存许可后磁盘不留内容。
  await page.locator('#skip-assessment').click();await page.locator('[data-view="settings"]').click();await page.locator('#persist').uncheck();await page.locator('#save-settings').click();
  await expect.poll(async()=> (await page.evaluate(()=>window.desktop.load())).settings.persist).toBe(false);
  const disk=JSON.parse(await fs.readFile(path.join(dir,'studio.json'),'utf8'));assert.equal(disk.records.length,0);assert.equal(disk.memories.length,0);
  assert.deepEqual(errors,[]);console.log('PASS: desktop workflow, zero rating, memory, restart, followup, audio, cloud routing, stale response rejection, consent revocation');
}finally{if(instance)await instance.close();if(server)await new Promise(r=>server.close(r));}
