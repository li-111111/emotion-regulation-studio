import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {randomInt} from 'node:crypto';
import {createGateway} from '../gateway/server.js';
import {dialoguePreference} from '../src/dialogue.js';

const cases = [
  ['健身两难',['健身好累，可我也觉得挺重要，我该怎么办？','我最担心的是今天停一天，以后就都不去了。']],
  ['纠正理解',['实验报告一直没写完，挺沮丧的。','报告先放一边。我现在想聊的是健身好累。']],
  ['只想说说',['今天我跟爷爷路过店门口，长椅没了。','他正想坐会儿。我就想说说，不用帮我想办法。']]
];
const correctionTrial = process.argv.includes('--corrections');
const expanded = correctionTrial || process.argv.includes('--expanded');
const expandedCases = [
  ['只讲事实·早餐店（时间）',['楼下那家早餐店今天没开门。','我只是看了眼时间，后来去旁边买了。']],
  ['只讲事实·早餐店（回忆）',['楼下那家早餐店今天没开门。','以前我爸每天带我来，今天走到门口有点想他。']],
  ['只想倾诉·被打断',['开会的时候我刚说到一半就被打断了。我只想说说。','最烦的是我后来又试了一次，还是没说完。']],
  ['只想倾诉·等消息',['我等了一晚上消息，挺烦的，先别给建议。','对，我知道可以直接问。我就是觉得等着很累。']],
  ['心里两难·合唱',['我挺喜欢合唱，可一想到周五还要排练就觉得累。','请一次假能歇歇，可那首新歌我也很想学。']],
  ['心里两难·周末',['周末想回家吃顿饭，又想一个人安静待着。','两边我都挺期待的，这才难选。']],
  ['明确求建议·聚餐',['我今天累了，想推掉聚餐，又怕朋友误会。能给一句可以直接发的话吗？','我们很熟，想说得随意一点。']],
  ['明确求建议·邀约',['两个朋友都约我周六出门。给我一个决定先回谁的办法吧。','我跟他们差不多熟，其中一个今晚要订票。']],
  ['纠正理解·汇报',['明天汇报，脑子里老想着提问环节。','我补充一下，讲错我不担心。我怕自己没听清别人问什么。']],
  ['纠正理解·室友',['室友昨天没叫我一起吃饭，我一直记着这件事。','我没觉得她排挤我。我是答应给她带把伞，结果忘了。']],
  ['主动换题·健身',['实验报告还差一张图，我一直拖着。','报告先放一边。我现在想聊的是，健身明明重要，我却觉得很累。']],
  ['主动换题·搬家',['面试结束了，我有点坐立不安。','面试暂时不聊了。朋友明天搬走，我突然有点舍不得。']]
];
const correctionCases = [
  [expandedCases[9][0],[...expandedCases[9][1],'是啊，她后来淋着雨回来了。']],
  ['留出·没听清通知',['刚才老师念通知的时候，我没抬头。','我没紧张，只是没听清通知。','对，我只漏听了集合地点。']],
  ['仅否认·不替用户补原因',['小组讨论时我一直没开口。','我没觉得尴尬。原因我现在也说不好。']],
  expandedCases[5]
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
const pairs=[],key=[],attempts=[];
try {
  const selected = correctionTrial ? correctionCases : expanded ? expandedCases : cases;
  for (const [name,lines] of selected) {
    const pair={name};
    let complete=true;
    const order=randomInt(2)?['default','soulchat']:['soulchat','default'];
    for (const [i,model] of order.entries()) {
      const arm=i===0?'A':'B', recent=[], turns=[], originals=[];
      let situation='', preference='open';
      for (const text of lines) {
        drafts.length=0;
        preference=expanded ? dialoguePreference(text) || preference : (text.includes('就想说说')?'listen':'open');
        const response=await fetch('http://127.0.0.1:'+gateway.address().port+'/dialogue',{method:'POST',
          body:JSON.stringify({phase:'choose',supportModel:model,text,recent,situation,preference})});
        const data=await response.json();
        if(expanded) attempts.push({name,arm,model,turn:turns.length+1,status:response.status,action:data.action,
          source:data.replySource || (response.ok?'default_pipeline':'error'),user:text,reply:data.reply});
        if (!response.ok || !['support','clarify'].includes(data.action) || (model==='soulchat' && data.replySource!=='soulchat')) {
          if(!expanded) throw Error(name+'：该组未得到指定模型的有效陪聊回复，本次不计入盲评。');
          complete=false;
          if(!correctionTrial || data.replySource!=='fallback' || !data.reply || !response.ok) break;
        }
        originals.push([...drafts]);
        turns.push({user:text,assistant:data.reply});
        recent.push({role:'user',text},{role:'assistant',text:data.reply});
        situation=data.situation;
      }
      pair[arm]=turns;
      key.push({name,arm,model,providerDrafts:originals});
    }
    if(complete) pairs.push(pair);
  }
  await mkdir('.local',{recursive:true});
  const directory=await mkdtemp('.local/soulchat-blind-');
  if(expanded) await writeFile(directory+'/attempts.json',JSON.stringify(attempts,null,2));
  await writeFile(directory+'/pairs.json',JSON.stringify(pairs,null,2));
  await writeFile(directory+'/key.json',JSON.stringify(key,null,2));
  console.log('盲评对话：'+directory+'/pairs.json。评分后再查看同目录的 key.json。');
} finally {await new Promise(resolve=>gateway.close(resolve));}
