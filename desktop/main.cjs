const {app, BrowserWindow, ipcMain, dialog, safeStorage} = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
if (process.env.STUDIO_TEST_DATA) app.setPath('userData', path.resolve(process.env.STUDIO_TEST_DATA));
let state, window, pending = new Map(), queue = Promise.resolve();
const voiceModes = ['local','gateway','system'];
const localVoiceUrl = 'http://127.0.0.1:8801/v1/audio/speech';
const localVoiceStyle = 'Use a warm Mandarin speaking voice as if talking gently to a close friend. Ask with light curiosity, pause briefly, and end softly.';
const defaults = () => ({records: [], memories: [], settings: {
  gateway: 'http://127.0.0.1:8787', token: '', cloud: false, persist: false, voiceMode: 'local'
}});
const dataPath = () => path.join(app.getPath('userData'), 'studio.json');
const sessionOnlyRecords = new Set();
const sessionOnlyMemories = new Set();
function visible() { return {...state, settings: {...state.settings, token: '', hasToken: !!state.settings.token, sessionOnlyRecordIds:[...sessionOnlyRecords], sessionOnlyMemoryIds:[...sessionOnlyMemories]}}; }
function persist() {
  if (!state.settings.persist) {
    for (const r of state.records) sessionOnlyRecords.add(r.id);
    for (const m of state.memories) sessionOnlyMemories.add(m.id);
  }
  const records = state.settings.persist ? state.records.filter(r => !sessionOnlyRecords.has(r.id)).map(r => {
    const copy = {...r};
    if (sessionOnlyRecords.has(copy.previousId)) delete copy.previousId;
    if (sessionOnlyRecords.has(copy.rootId)) delete copy.rootId;
    return copy;
  }) : [];
  const memories = state.settings.persist ? state.memories.filter(m => !sessionOnlyMemories.has(m.id) && !sessionOnlyRecords.has(m.recordId)) : [];
  const payload = JSON.stringify({...state, records, memories});
  queue = queue.catch(()=>{}).then(async () => {
    await fs.mkdir(path.dirname(dataPath()), {recursive: true});
    await fs.writeFile(dataPath()+'.tmp', payload, {mode: 0o600});
    await fs.rename(dataPath()+'.tmp', dataPath());
  }); return queue;
}
async function remote(route, payload, scope = route) {
  if (!state.settings.cloud) throw Error('请先在设置中允许云端处理');
  const url = new URL(state.settings.gateway);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) throw Error('远程网关必须使用 HTTPS');
  const controller = new AbortController(); pending.set(controller, scope);
  const timeout = setTimeout(()=>controller.abort(new Error('网关响应超时')), 45000);
  try {
    const token = state.settings.token ? safeStorage.decryptString(Buffer.from(state.settings.token, 'base64')) : '';
    let response;
    try {
      response = await fetch(new URL(route, url), {method: 'POST', headers: {'Content-Type': 'application/json', ...(token ? {Authorization: `Bearer ${token}`} : {})}, body: JSON.stringify(payload), signal: controller.signal});
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason;
      throw Error('无法连接规划网关，请检查网关是否运行及网络连接', {cause:error});
    }
    if (!response.ok) throw Error(`网关请求失败（${response.status}），请检查服务与配置`);
    const body = await response.text(); if (body.length > 12000000) throw Error('网关响应过大');
    return JSON.parse(body);
  } finally { clearTimeout(timeout); pending.delete(controller); }
}
function cancelRequests(route) {
  for (const [controller, pendingRoute] of pending) {
    if (!route || pendingRoute === route) controller.abort();
  }
}

async function speech(payload, scope) {
  const {text} = payload ?? {};
  if (typeof text !== 'string' || !text.trim() || text.length > 500) throw Error('语音文本无效');
  if (state.settings.voiceMode === 'gateway') return remote('/speech', {text}, scope);
  if (state.settings.voiceMode !== 'local') throw Error('当前使用系统语音');

  const controller = new AbortController();
  pending.set(controller, scope);
  const timeout = setTimeout(()=>controller.abort(), 25000);
  try {
    const response = await fetch(localVoiceUrl,{
      method:'POST', redirect:'error', signal:controller.signal,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        model:'qwen3-tts-customvoice', voice:'serena', language:'zh',
        input:text, instructions:localVoiceStyle, response_format:'mp3'
      })
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) {
      controller.abort();
      throw Error('本机 Serena 返回了无效音频');
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > 8000000) {
        controller.abort();
        throw Error('本机语音响应过大');
      }
      chunks.push(chunk);
    }
    if (!bytes) throw Error('本机语音响应为空');
    return {audio:Buffer.concat(chunks).toString('base64'),mime:'audio/mpeg'};
  } finally {
    clearTimeout(timeout);
    pending.delete(controller);
  }
}

app.whenReady().then(async () => {
  state = defaults();
  try {
    const saved = JSON.parse(await fs.readFile(dataPath(), 'utf8'));
    state = {...state, ...saved, settings:{...state.settings, ...saved.settings}};
    if (!voiceModes.includes(state.settings.voiceMode)) state.settings.voiceMode = 'local';
  }
  catch (e) { if (e.code !== 'ENOENT') dialog.showErrorBox('记录读取失败', '原文件已保留。请先备份用户目录中的 studio.json。应用将退出，避免覆盖。'); if (e.code !== 'ENOENT') return app.quit(); }
  // 未结束活动恢复为中止，不自动播放或把关闭应用视为完成。
  for (const r of state.records) if (['ready','running'].includes(r.status)) { delete r.suspendedAt; r.status='cancelled'; r.endedAt=new Date().toISOString(); r.version++; r.events.push({at:r.endedAt,type:'interrupted_by_exit'}); }
  ipcMain.handle('load', () => visible());
  ipcMain.handle('save', async (_, data) => {
    if (!Array.isArray(data.records) || !Array.isArray(data.memories) || JSON.stringify(data).length > 5000000) throw Error('记录格式或大小不合法');
    state.records = data.records; state.memories = data.memories; await persist(); return true;
  });
  ipcMain.handle('configure', async (_, settings) => {
    const next = {...state.settings, gateway: String(settings.gateway || '').trim(), cloud: settings.cloud === true, persist: settings.persist === true};
    if (voiceModes.includes(settings.voiceMode)) next.voiceMode = settings.voiceMode;
    if (settings.token) {
      if (!safeStorage.isEncryptionAvailable()) throw Error('系统凭据加密不可用');
      next.token = safeStorage.encryptString(settings.token).toString('base64');
    }
    if (settings.clearToken) next.token = '';
    state.settings = next; await persist(); return visible().settings;
  });
  ipcMain.handle('plan', (_, payload) => remote('/plan', payload));
  ipcMain.handle('speech', (_, payload) => speech(payload, '/speech'));
  ipcMain.handle('memory', (_, payload) => remote('/memory', payload));
  ipcMain.handle('organize', (_, payload) => remote('/organize', payload));
  ipcMain.handle('dialogue', (_, payload) => remote('/dialogue', payload));
  ipcMain.handle('dialogue-speech', (_, payload) => speech(payload, 'dialogue-speech'));
  ipcMain.on('cancel', () => cancelRequests());
  ipcMain.on('cancel-speech', () => cancelRequests('/speech'));
  ipcMain.on('cancel-organize', () => cancelRequests('/organize'));
  ipcMain.on('cancel-dialogue', () => cancelRequests('/dialogue'));
  ipcMain.on('cancel-dialogue-speech', () => cancelRequests('dialogue-speech'));
  ipcMain.handle('export', async () => {
    const result = await dialog.showSaveDialog(window, {defaultPath: 'regulation-records.json', filters:[{name:'JSON',extensions:['json']}]});
    if (result.canceled) return false;
    await fs.writeFile(result.filePath, JSON.stringify({records:state.records,memories:state.memories},null,2)); return true;
  });
  window = new BrowserWindow({width:1180,height:830,minWidth:940,minHeight:700,backgroundColor:'#f6f7f3',autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate', e=>e.preventDefault());
  await window.loadFile(path.join(__dirname,'../src/index.html'));
});
app.on('window-all-closed', () => { cancelRequests(); app.quit(); });
