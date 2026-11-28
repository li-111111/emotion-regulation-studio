const PREVIEW_SECONDS = 5;

export class AudioPlayer {
  constructor(status) {
    this.status = status;
    this.context = null;
    this.source = null;
    this.gain = null;
    this.voice = null;
    this.generation = 0;
    this.volume = 0.15;
  }

  stop(message = '声音已停止') {
    this.generation++;
    speechSynthesis.cancel();
    if (this.voice) {
      this.voice.pause();
      this.voice.removeAttribute('src');
      this.voice.load();
      this.voice = null;
    }
    if (this.source) {
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
    this.gain = null;
    if (this.context) {
      this.context.close().catch(()=>{});
      this.context = null;
    }
    this.status(message);
  }

  setVolume(volume) {
    this.volume = volume;
    if (this.gain) this.gain.gain.value = volume;
    if (this.voice) this.voice.volume = volume;
  }

  async play(id, {preview = false} = {}) {
    this.stop();
    if (id === 'quiet') {
      this.status(preview ? '安静模式不会播放声音' : '安静休息中');
      return true;
    }

    const generation = this.generation;
    const context = new AudioContext();
    this.context = context;
    try {
      await context.resume();
    } catch (error) {
      if (generation !== this.generation) return false;
      this.stop('环境声暂不可用，可选择安静休息。');
      throw error;
    }
    if (generation !== this.generation) return false;
    const buffer = context.createBuffer(1, context.sampleRate * 12, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let low = 0, smooth = 0;
    for (let i = 0; i < samples.length; i++) {
      const white = Math.random() * 2 - 1;
      low = (low + 0.02 * white) / 1.02;
      smooth = 0.85 * smooth + 0.15 * white;
      const wave = 0.45 + 0.35 * Math.sin(2 * Math.PI * i / samples.length);
      samples[i] = id === 'pink' ? smooth * 1.5 : low * 3 * (id === 'waves' ? wave : 1);
    }
    const source = context.createBufferSource();
    const envelope = context.createGain();
    this.source = source;
    this.gain = context.createGain();
    this.gain.gain.value = this.volume;
    source.buffer = buffer;
    source.loop = true;
    source.connect(envelope).connect(this.gain).connect(context.destination);
    const now = context.currentTime;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(1, now + 0.4);
    source.start(now);
    if (preview) {
      const end = now + PREVIEW_SECONDS;
      envelope.gain.setValueAtTime(1, end - 0.4);
      envelope.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
      source.onended = () => {
        if (generation === this.generation) {
          this.stop('试听结束，活动尚未开始');
        }
      };
    }
    this.status(preview ? '正在试听（5 秒），活动尚未开始' : '环境声正在播放');
    return true;
  }

  async speak(text, {cloud = false, rate = 1} = {}) {
    this.stop();
    const generation = this.generation;
    const ended = () => {
      if (generation === this.generation) this.status('已播完，等待你决定下一步');
    };
    if (cloud) {
      this.status('正在合成当前一段…');
      try {
        const {mime, audio} = await window.desktop.speech({text});
        if (generation !== this.generation) return false;
        const voice = new Audio(`data:${mime};base64,${audio}`);
        this.voice = voice;
        voice.volume = this.volume;
        voice.playbackRate = rate;
        voice.onended = ended;
        voice.onerror = () => {
          if (generation === this.generation) this.status('语音播放中断，文字仍可使用');
        };
        await voice.play();
        if (generation !== this.generation) return false;
        this.status('正在播放云端引导');
      } catch (error) {
        if (generation !== this.generation) return false;
        this.status('云端语音暂不可用，可使用本机语音或阅读文字。');
        throw error;
      }
    } else {
      const voice = speechSynthesis.getVoices().find(voice => voice.localService && /zh/i.test(voice.lang));
      if (!voice) {
        this.status('未找到本机中文语音，当前步骤仍可阅读。');
        return false;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voice.lang;
      utterance.voice = voice;
      utterance.rate = rate;
      utterance.volume = this.volume;
      utterance.onstart = () => {
        if (generation === this.generation) this.status('正在播放系统语音');
      };
      utterance.onend = ended;
      utterance.onerror = () => {
        if (generation === this.generation) this.status('语音播放中断，文字仍可使用');
      };
      this.status('正在朗读当前一段…');
      speechSynthesis.speak(utterance);
    }
    return true;
  }
}
