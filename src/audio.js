export class AudioPlayer {
  constructor(status) { this.status = status; this.context = null; this.source = null; this.gain = null; this.voice = null; this.generation = 0; this.volume = 0.15; }
  stop() {
    this.generation++; speechSynthesis.cancel();
    if (this.voice) { this.voice.pause(); this.voice.src=''; this.voice=null; }
    if (this.source) { this.source.stop(); this.source.disconnect(); this.source=null; }
    if (this.context) { this.context.close().catch(()=>{}); this.context=null; }
    this.status('声音已停止');
  }
  setVolume(v) { this.volume=v; if (this.gain) this.gain.gain.value=v; if(this.voice) this.voice.volume=v; }
  async play(id) {
    this.stop(); if(id==='quiet') {this.status('安静休息中'); return;}
    const gen=this.generation;
    this.context = new AudioContext();
    const ctx=this.context; await ctx.resume(); if(gen!==this.generation) return;
    const buffer=ctx.createBuffer(1,ctx.sampleRate*12,ctx.sampleRate); const out=buffer.getChannelData(0);
    let last=0, smooth=0;
    for(let i=0;i<out.length;i++) {
      const white=Math.random()*2-1; last=(last+0.02*white)/1.02; smooth=0.85*smooth+0.15*white;
      const wave=0.45+0.35*Math.sin(2*Math.PI*i/out.length);
      out[i]=id==='pink' ? smooth*1.5 : last*3*(id==='waves'?wave:1);
    }
    this.source=ctx.createBufferSource(); this.source.buffer=buffer; this.source.loop=true;
    this.gain=ctx.createGain(); this.gain.gain.value=this.volume;
    this.source.connect(this.gain).connect(ctx.destination); this.source.start(); this.status('环境声正在播放');
  }
  async speak(text, cloud) {
    this.stop(); const gen=this.generation;
    if(cloud) {
      this.status('正在合成当前一段…'); const response=await window.desktop.speech({text});
      if(gen!==this.generation) return;
      this.voice=new Audio('data:'+response.mime+';base64,'+response.audio); this.voice.volume=this.volume;
      this.voice.onended=()=>{if(gen===this.generation)this.status('已播完，等待你决定下一步');};
      await this.voice.play(); this.status('正在播放云端引导');
    } else {
      const voices=speechSynthesis.getVoices().filter(v=>v.localService && /zh/i.test(v.lang));
      if(!voices.length) throw Error('未找到本机中文语音。可阅读文字，或在设置中启用云端语音。');
      const utterance=new SpeechSynthesisUtterance(text); utterance.lang='zh-CN'; utterance.voice=voices[0]; utterance.rate=0.85; utterance.volume=this.volume;
      utterance.onend=()=>{if(gen===this.generation)this.status('已播完，等待你决定下一步');};
      utterance.onerror=()=>{if(gen===this.generation)this.status('语音播放中断，文字仍可使用');};
      speechSynthesis.speak(utterance); this.status('正在播放系统语音');
    }
  }
}
