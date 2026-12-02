import test from 'node:test';
import assert from 'node:assert/strict';
import {createGateway} from '../gateway/server.js';
import {reflectFeeling} from '../gateway/support-guide.js';

test('倾听保留原句中的否定和程度，连续回应不重复邀请，尊重不想解释',()=>{
  const input={text:'看到公告我并没有觉得失落。',preference:'listen',recent:[]};
  assert.equal(reflectFeeling(input,'失落'),'看到公告，你并没有觉得失落。我听着。');
  input.recent=[{role:'assistant',text:'我听着。'}];
  assert.equal(reflectFeeling(input,'失落'),'看到公告，你并没有觉得失落。');
  input.text='我有点开心，不想解释。';
  assert.equal(reflectFeeling(input,'有点开心'),'你有点开心。我们先不追问为什么。');
});

test('倾诉和求建议走同一网关；示范与用户发言分开，生成依据不返回桌面',async t=>{
  const calls=[];
  const server=createGateway({MODEL_API_KEY:'test'},async (_url,options)=>{
    calls.push(JSON.parse(options.body).messages);
    return Response.json({choices:[{message:{content:JSON.stringify({action:'support',reply:'好，我听着。',evidence:['测试文本'],calculation:'内部依据'})}}]});
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  for(const preference of ['listen','ideas']){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/dialogue',{method:'POST',body:JSON.stringify({phase:'choose',preference,text:'测试文本',recent:[]})});
    assert.equal(res.status,200);
    const data=await res.json();
    assert.equal(data.reply,'好，我听着。');
    assert.equal(data.evidence,undefined);
    assert.equal(data.calculation,undefined);
  }
  assert.doesNotMatch(calls[0][0].content,/求办法且已有硬约束/);
  assert.match(calls[1][0].content,/求办法且已有硬约束/);
  assert.doesNotMatch(calls[0][0].content,/测试文本/);
  assert.equal(JSON.parse(calls[0][1].content).text,'测试文本');
});

test('纯事件邀请用户继续，未出现在输入中的事物不能进入回复；已表达的担心直接回应',async t=>{
  const cases = [
    ['门前的花架搬走了。',true,'花架','说到花架，你想从哪儿说起？'],
    ['值班表换了。',true,'爸爸','你想从哪儿说起？'],
    ['我怕爷爷没地方坐。',false,'爷爷','你担心爷爷来了没地方坐。']
  ];
  const server=createGateway({MODEL_API_KEY:'test'},async (_url,options)=>{
    const input=JSON.parse(JSON.parse(options.body).messages[1].content);
    const [,eventOnly,eventSubject]=cases.find(([text])=>text===input.text);
    const reply=eventOnly?'你每天都很想念那里。':'你担心爷爷来了没地方坐。';
    return Response.json({choices:[{message:{content:JSON.stringify({action:'support',eventOnly,eventSubject,reply,situation:reply})}}]});
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  for(const [text,eventOnly,,expected] of cases){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/dialogue',{method:'POST',body:JSON.stringify({phase:'choose',text,recent:[]})});
    assert.equal(res.status,200);
    const data=await res.json();
    assert.equal(data.reply,expected);
    if(eventOnly) assert.equal(data.situation,text);
  }
});

test('感受可以直接回应，缘由须来自当前话题的用户发言',async t=>{
  const text='结果出来了，我松了口气。';
  const reply='是因为奶奶也能来了。';
  const server=createGateway({MODEL_API_KEY:'test'},async()=>Response.json({choices:[{message:{
    content:JSON.stringify({action:'support',feelingQuote:'松了口气',causeQuote:'奶奶也能来',reply,situation:reply})
  }}]}));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  for(const role of ['assistant','user']){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/dialogue',{method:'POST',
      body:JSON.stringify({phase:'choose',text,recent:[{role,text:'奶奶也能来。'}]})});
    assert.equal(res.status,200);
    const data=await res.json();
    if(role==='user') assert.equal(data.reply,reply);
    else {
      assert.match(data.reply,/松了口气/u);
      assert.doesNotMatch(data.reply,/奶奶/u);
      assert.equal(data.situation,text);
    }
  }
});

test('单句解释打算时，网关不会把愿望改写成已经办到',async t=>{
  let everydayIntention=true;
  const server=createGateway({MODEL_API_KEY:'test'},async()=>Response.json({choices:[{message:{
    content:JSON.stringify({action:'support',everydayIntention,reply:'你一定能按时赶回去。',situation:'已经赶回家了。'})
  }}]}));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  for(const text of ['是因为我那天想赶回家给猫喂药。','因为我希望明天见到她。']){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/dialogue',{method:'POST',
      body:JSON.stringify({phase:'choose',text,recent:[]})});
    assert.equal(res.status,200);
    const data=await res.json();
    assert.doesNotMatch(data.reply,/一定|已经|按时/u);
    assert.equal(data.situation,text);
    everydayIntention=false;
  }
});
