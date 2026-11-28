const DIRECTIONS = ['negative','neutral','positive','uncertain','missing'];
const SOURCES = {session:'历史会话', file:'本地文件检测', demo:'模拟或演示数据'};
const LABELS = {negative:'偏负向',neutral:'偏中性',positive:'偏正向',uncertain:'线索不明确',missing:'此段未提供可用线索'};
const INTENSITY = {low:'低', moderate:'中', high:'高'};
const isRange = ({t_start:start,t_end:end} = {}) => Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start;

function direction(scores) {
  const ranked = DIRECTIONS.slice(0,4).map(label => [label,scores?.[label]]);
  if (ranked.some(([,score])=>!Number.isFinite(score) || score<0 || score>1)) return 'uncertain';
  ranked.sort((a,b)=>b[1]-a[1]);
  return ranked[0][1]-ranked[1][1]<0.10 ? 'uncertain' : ranked[0][0];
}

function packet(source, start, end, audio, visual, combined = null, conflict = false) {
  return {kind:'regulation-observation', schemaVersion:1, source, start, end, audio, visual, combined, conflict};
}

export function normalizeObservation(input) {
  if (!input || typeof input !== 'object') throw Error('请选择有效的检测结果 JSON');
  if (input.kind === 'regulation-observation') {
    if (input.schemaVersion !== 1 || !Object.hasOwn(SOURCES,input.source) ||
      !isRange({t_start:input.start,t_end:input.end}) || !DIRECTIONS.includes(input.audio) || !DIRECTIONS.includes(input.visual) ||
      (input.combined != null && !DIRECTIONS.slice(0,4).includes(input.combined))) throw Error('检测摘要版本或字段无效');
    const observation = packet(input.source,input.start,input.end,input.audio,input.visual,input.combined ?? null,input.conflict===true);
    if (input.distressEstimate != null) {
      const {level,confidence} = input.distressEstimate;
      if (!Object.hasOwn(INTENSITY,level) || (confidence != null &&
        (!Number.isFinite(confidence) || confidence < 0 || confidence > 1))) throw Error('上游困扰估计字段无效');
      observation.distressEstimate = {level,...(confidence == null ? {} : {confidence})};
    }
    return observation;
  }
  if (input.schema_version === 1 && input.session && Array.isArray(input.observations)) {
    const rows = input.observations.filter(row => row && isRange(row));
    const end = rows.reduce((last,row)=>Math.max(last,row.t_end),0);
    if (!end) throw Error('这个会话没有可导入的观察时间段');
    const start = Math.max(0,end-30);
    const recent = rows.filter(row => row.t_end>start).sort((a,b)=>b.t_end-a.t_end);
    const channel = name => {
      const valid = recent.find(row=>row.modality===name && row.valid===true && Number.isFinite(row.quality) && row.quality>=0.2);
      return valid ? direction(valid.scores) : 'missing';
    };
    const fused = recent.find(row=>row.modality==='joint' || row.modality==='fusion');
    const simulation = ['simulation','demo','replay'].includes(input.session.mode) || recent.some(row=>row.simulation===true);
    const explicitUncertainty = fused?.decision==='abstain' || fused?.conflict===true;
    return packet(simulation?'demo':'session',start,end,channel('audio'),channel('visual'),explicitUncertainty?'uncertain':null,fused?.conflict===true);
  }
  if (['audio','image','video','text'].includes(input.kind) && Array.isArray(input.fusion_intervals)) {
    const row = input.fusion_intervals.filter(row=>row && isRange(row)).sort((a,b)=>b.t_end-a.t_end)[0];
    if (!row) throw Error('这份检测结果没有声画观察时间段');
    const available = Array.isArray(row.available_modalities) ? row.available_modalities
      : row.status==='joint' ? ['audio','visual'] : row.status==='audio_only' ? ['audio'] : row.status==='visual_only' ? ['visual'] : [];
    const channel = name => available.includes(name)
      ? direction(row.per_modality_output_scores?.[name] ?? row.per_modality_scores?.[name]) : 'missing';
    const combined = row.decision==='abstain' || row.conflict===true || !available.length ? 'uncertain' : direction(row.scores);
    return packet('file',row.t_start,row.t_end,channel('audio'),channel('visual'),combined,row.conflict===true);
  }
  throw Error('无法识别此格式。请选择原系统的会话记录、带声画区间的检测结果，或 v1 检测摘要。');
}

export function observationText(observation) {
  const {source,start,end,audio,visual,combined,conflict} = observation;
  const time = value => value.toLocaleString('zh-CN',{maximumFractionDigits:1,useGrouping:false});
  const prefix = `${SOURCES[source]} · 源记录第 ${time(start)}–${time(end)} 秒`;
  const cues = `声音${LABELS[audio]}，画面${LABELS[visual]}。`;
  const note = conflict ? '两路线索有分歧。' : combined ? `综合观察：${LABELS[combined]}。` : '';
  const estimate = observation.distressEstimate;
  const intensity = estimate ? `上游估计困扰程度为${INTENSITY[estimate.level]}${estimate.confidence == null ? '' : `（模型置信度 ${Math.round(estimate.confidence * 100)}%）`}。` : '';
  return `${prefix}。${cues}${note}${intensity}`;
}
