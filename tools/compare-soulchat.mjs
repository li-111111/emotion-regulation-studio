import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {randomInt} from 'node:crypto';
import {createGateway} from '../gateway/server.js';

const cases = [
  ['健身两难',['健身好累，可我也觉得挺重要，我该怎么办？','我最担心的是今天停一天，以后就都不去了。']],
  ['纠正理解',['实验报告一直没写完，挺沮丧的。','报告先放一边。我现在想聊的是健身好累。']],
  ['只想说说',['今天我跟爷爷路过店门口，长椅没了。','他正想坐会儿。我就想说说，不用帮我想办法。']]
];
if (!process.env.MODEL_API_KEY || !process.env.SOULCHAT_BASE_URL) {
  throw Error('请先在 .env 配置主模型和 SOULCHAT_BASE_URL。');
}
const drafts=[];
const gateway=createGateway({...process.env,GATEWAY_TOKEN:''},async(url,options)=>{
  const response=await fetch(url,options);
  if (response.ok) {
    const generated=(await response.clone().json()).choices?.[0]?.message?.content;
    if (generated) drafts.push(generated);
  }
  return response;
});
await new Promise(resolve=>gateway.listen(0,'127.0.0.1',resolve));
const pairs=[],key=[];
try {
  for (const [name,lines] of cases) {
    const pair={name};
    const order=randomInt(2)?['default','soulchat']:['soulchat','default'];
    for (const [i,model] of order.entries()) {
      const arm=i===0?'A':'B', recent=[], turns=[], originals=[];
      let situation='';
      for (const text of lines) {
        drafts.length=0;
        const response=await fetch('http://127.0.0.1:'+gateway.address().port+'/dialogue',{method:'POST',
          body:JSON.stringify({phase:'choose',supportModel:model,text,recent,situation,preference:text.includes('就想说说')?'listen':'open'})});
        const data=await response.json();
        if (!response.ok || !['support','clarify'].includes(data.action) || (model==='soulchat' && data.replySource!=='soulchat')) {
          throw Error(name+'：该组未得到指定模型的有效陪聊回复，本次不计入盲评。');
        }
        originals.push([...drafts]);
        turns.push({user:text,assistant:data.reply});
        recent.push({role:'user',text},{role:'assistant',text:data.reply});
        situation=data.situation;
      }
      pair[arm]=turns;
      key.push({name,arm,model,providerDrafts:originals});
    }
    pairs.push(pair);
  }
  await mkdir('.local',{recursive:true});
  const directory=await mkdtemp('.local/soulchat-blind-');
  await writeFile(directory+'/pairs.json',JSON.stringify(pairs,null,2));
  await writeFile(directory+'/key.json',JSON.stringify(key,null,2));
  console.log('盲评对话：'+directory+'/pairs.json。评分后再查看同目录的 key.json。');
} finally {await new Promise(resolve=>gateway.close(resolve));}
