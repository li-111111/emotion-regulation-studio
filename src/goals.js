const changeAnswers = {
  yes: '明显有改善', some: '有一点改善', no: '没有变化', worse: '比之前更不舒服或更困难', unsure: '还不确定'
};

export const GOALS = {
  start_task: {
    activity: 'task_split', label: '更容易开始一小步',
    now: '和开始前相比，现在更容易开始下一小步了吗？',
    later: '后来，你开始做那一小步了吗？',
    laterAnswers: {yes: '做完了', some: '开始了，还没做完', no: '还没开始', unsure: '不确定或已不适用'}
  },
  recover: {
    activity: 'break', label: '休息一下，恢复一点精力',
    now: '和休息前相比，现在觉得恢复了一点吗？',
    later: '回到日常活动后，和休息前相比，你觉得恢复了一点吗？'
  },
  reduce_sound: {
    activity: 'break', label: '减少声音带来的打扰',
    now: '调整声音后，和活动前相比，你觉得被打扰的程度变了吗？',
    later: '过了一段时间，和活动前相比，声音带来的打扰有减少吗？'
  },
  refocus: {
    activity: 'grounding', label: '把注意力放回眼前',
    now: '和引导前相比，现在更容易把注意力放回眼前了吗？',
    later: '后来继续做事时，更容易把注意力放回眼前了吗？'
  }
};

export function goalFor(activity, goalId) {
  return Object.hasOwn(GOALS, goalId) && GOALS[goalId].activity === activity ? GOALS[goalId] : null;
}

export function goalAnswers(goal, phase) {
  return phase === 'later' && goal.laterAnswers ? goal.laterAnswers : changeAnswers;
}

export function goalAnswer(record, phase, answer) {
  if (answer == null || answer === '') return null;
  const goal = goalFor(record.activity, record.context.goalId);
  if (!goal || !Object.hasOwn(goalAnswers(goal, phase), answer)) throw Error('目标复测选项无效');
  return answer;
}
