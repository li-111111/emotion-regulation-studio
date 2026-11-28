import test from 'node:test';
import assert from 'node:assert/strict';
import {Session,localPlan,validatePlan} from '../src/core.js';
const context={activity:'task_split',pre:6,seconds:180,situation:'报告写不出来',tried:'查过资料',preference:'少说一点'};
test('停止使迟到计划失效，也不会被当成完成',()=>{const s=new Session(context,localPlan(context));s.start();const token=s.token();s.finish('cancelled');assert.equal(s.revise(localPlan(context),token,'c1'),false);assert.equal(s.record.status,'cancelled');assert.equal(s.record.post,null);});
test('计划重试不能重复执行，步骤推进使旧计划失效',()=>{const s=new Session(context,localPlan(context));s.start();let token=s.token();assert.equal(s.revise(localPlan(context),token,'c1'),true);assert.equal(s.revise(localPlan(context),s.token(),'c1'),false);token=s.token();s.next(true);assert.equal(s.revise(localPlan(context),token,'c2'),false);});
test('时间经过不推断用户完成，跳过不记录完成',()=>{const s=new Session(context,localPlan(context));s.start();s.record.elapsed=999;assert.equal(s.record.status,'running');s.next(false);assert.equal(s.record.events.at(-1).type,'step_skipped');});
test('非法媒体、活动、过长步骤及自评被拒绝',()=>{const plan=localPlan(context);assert.throws(()=>validatePlan({...plan,mediaId:'../../secret'},context.activity));assert.throws(()=>validatePlan({...plan,activity:'break'},context.activity));assert.throws(()=>new Session({...context,pre:11},plan));assert.throws(()=>validatePlan({...plan,steps:[{title:'a',text:'a'.repeat(501)}]},context.activity));});
test('复测保留零分，未结束不能写结果',()=>{const s=new Session(context,localPlan(context));assert.throws(()=>s.assess(0,'helpful'));s.start();s.finish('completed');s.assess(0,'helpful',30);assert.equal(s.record.post,0);assert.equal(s.record.followup.status,'pending');});
