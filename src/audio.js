import {guidance} from './guidance.js';
import {MEDIA} from './core.js';

const PREVIEW_SECONDS = 5;

export class AudioPlayer {
  constructor(status) {
    this.status = status;
    this.voice = null;
    this.generation = 0;
    this.volume = 0.15;
  }

  stop(message = '声音已停止') {
    this.generation++;
    clearInterval(this.fadeTimer);
    clearTimeout(this.pauseTimer);
    this.musicEnvelope = 1;
    speechSynthesis.cancel();
    if (this.voice) {
      this.voice.pause();
      this.voice.removeAttribute('src');
      this.voice.load();
      this.voice = null;
    }
    this.status(message);
  }

  setVolume(volume) {
    this.volume = volume;
    if (this.voice) this.voice.volume = volume * (this.musicEnvelope ?? 1);
  }

  async playMusic(track, preview) {
    const generation = this.generation;
    const music = new Audio(new URL('./media/' + track.file, import.meta.url).href);
    this.voice = music;
    this.musicEnvelope = 0;
    music.volume = 0;
    music.loop = !preview;
    // 试听从旋律已经展开的位置开始，正式休息从曲首开始。
    if (preview) music.currentTime = 12;
    music.onerror = () => {
      if (generation === this.generation) this.stop('曲目读取失败，请换一首或选择安静休息。');
    };
    try {
      await music.play();
    } catch {
      if (generation === this.generation) this.stop('曲目无法播放，请换一首或选择安静休息。');
      return false;
    }
    if (generation !== this.generation) return false;
    const start = performance.now();
    this.fadeTimer = setInterval(() => {
      if (generation !== this.generation) return;
      const elapsed = (performance.now() - start) / 1000;
      if (preview && elapsed >= PREVIEW_SECONDS) {
        this.stop('试听结束，活动尚未开始');
        return;
      }
      this.musicEnvelope = Math.min(1, elapsed / 0.4, preview ? (PREVIEW_SECONDS - elapsed) / 0.4 : 1);
      music.volume = this.volume * this.musicEnvelope;
      if (!preview && this.musicEnvelope === 1) clearInterval(this.fadeTimer);
    }, 40);
    this.status(preview ? '正在试听（5 秒），活动尚未开始' : '正在播放纯音乐');
    return true;
  }

  async play(id, {preview = false} = {}) {
    this.stop();
    if (id === 'quiet') {
      this.status(preview ? '安静模式不会播放声音' : '安静休息中');
      return true;
    }
    const track = MEDIA.find(item => item.id === id);
    if (track?.file) return this.playMusic(track, preview);
    this.status('这段声音已下架，请选一首音乐或安静休息。');
    return false;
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
      const clip = guidance.find(step => step.text === text)?.clip;
      if (clip) {
        const recording = new Audio(new URL('./media/guide-' + clip + '.ogg', import.meta.url).href);
        this.voice = recording;
        recording.volume = this.volume;
        recording.playbackRate = rate;
        recording.onended = ended;
        recording.onerror = () => {
          if (generation === this.generation) this.status('引导音频无法播放，当前步骤仍可阅读。');
        };
        await recording.play();
        if (generation !== this.generation) return false;
        this.status('正在播放中文引导配音');
        return 'recording';
      }
      const voices = speechSynthesis.getVoices().filter(v => v.localService && /^zh/i.test(v.lang));
      const mandarin = voices.filter(v => !/HK|yue/i.test(v.lang));
      const voice = mandarin.find(v => /natural|neural|premium|自然/i.test(v.name)) || mandarin[0] || voices[0];
      if (!voice) {
        this.status('未找到本机中文语音，当前步骤仍可阅读。');
        return false;
      }
      const sentences = text.match(/[^。！？!?；;\n]+[。！？!?；;]*|[。！？!?；;]+/gu) || [text];
      const readSentence = index => {
        if (generation !== this.generation) return;
        const phrase = sentences[index];
        const utterance = new SpeechSynthesisUtterance(phrase);
        utterance.lang = voice.lang;
        utterance.voice = voice;
        const question = /[?？]/u.test(phrase);
        utterance.rate = rate * (question ? 0.94 : 0.97);
        utterance.pitch = question ? 1.06 : 1;
        utterance.volume = this.volume;
        utterance.onstart = () => {
          if (generation === this.generation) this.status('正在播放系统语音');
        };
        utterance.onend = () => {
          if (generation !== this.generation) return;
          if (index + 1 === sentences.length) ended();
          else this.pauseTimer = setTimeout(() => readSentence(index + 1), question ? 700 : 400);
        };
        utterance.onerror = () => {
          if (generation === this.generation) this.status('语音播放中断，文字仍可使用');
        };
        speechSynthesis.speak(utterance);
      };
      this.status('正在朗读当前一段…');
      readSentence(0);
    }
    return true;
  }
}
