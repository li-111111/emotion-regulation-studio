import assert from 'node:assert/strict';
import test from 'node:test';
import {createGateway} from '../gateway/server.js';

test('SoulChat 需勾选且仅负责陪聊文字，失败可识别并回退',async t=>{
  const env={MODEL_API_KEY:'base-test',SOULCHAT_API_KEY:'special-test'};
  const special=[];
  let action='support', fail=false, topicChanged=false;
  const server=createGateway(env,async(url,options)=>{
    const body=JSON.parse(options.body);
    const candidate=url.startsWith('https://trial.example/');
    if(candidate){
      special.push(body);
      assert.equal(options.headers.Authorization,'Bearer special-test');
      if(fail)return new Response(null,{status:503});
    }
    const content=candidate?'你愿意从今天说起，我听着。':JSON.stringify({action,topicChanged,
      activity:action==='choose'?'break':null,situation:'当前话题',reply:'我们可以接着聊。'});
    return Response.json({choices:[{finish_reason:'stop',message:{content}}]});
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  const send=async supportModel=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/dialogue',{method:'POST',
      body:JSON.stringify({supportModel,text:'今天有点难受。',phase:'choose',recent:[{role:'user',text:'先前的话题'}]})});
    assert.equal(r.status,200);return r.json();
  };
  assert.equal((await send('soulchat')).replySource,'not_configured');
  env.SOULCHAT_BASE_URL='https://trial.example/v1';
  assert.equal((await send()).replySource,undefined);
  action='choose';assert.equal((await send('soulchat')).activity,'break');
  assert.equal(special.length,0);
  action='support';topicChanged=true;
  const data=await send('soulchat');
  assert.equal(data.replySource,'soulchat');
  assert.equal(data.reply,'你愿意从今天说起，我听着。');
  assert.equal(special[0].messages.some(m=>m.content.includes('先前的话题')),false);
  fail=true;
  const fallback=await send('soulchat');
  assert.equal(fallback.replySource,'fallback');
  assert.equal(fallback.reply,'我们可以接着聊。');
});
