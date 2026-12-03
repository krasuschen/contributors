export const premiereMessages = {
  en: {
    play: seconds => `Play · ${seconds}s`, pause: 'Pause', resume: 'Resume', replay: 'Play again',
    timeline: 'Playback position', previous: 'Previous chapter', next: 'Next chapter', speed: 'Playback speed',
    chapterPRs: 'PRs in this chapter', chapter: (i, n) => `Chapter ${i} of ${n}`, finale: 'Class photo',
    count: n => `${n} merged ${n === 1 ? 'PR' : 'PRs'}`,
    retry: 'Retry',
    loading: 'Checking merged PRs…', pending: n => `${n} PRs verified. Preparing the timeline…`,
    cooldown: m => `GitHub is busy. Checking again in ${m} min.`,
    empty: 'This release has no verified merged PRs.', error: 'Couldn’t load the merge timeline.'
  },
  'zh-CN': {
    play: seconds => `播放 · ${seconds} 秒`, pause: '暂停', resume: '继续播放', replay: '重播',
    timeline: '播放进度', previous: '上一幕', next: '下一幕', speed: '播放速度',
    chapterPRs: '本章 PR', chapter: (i, n) => `第 ${i} / ${n} 幕`, finale: '版本合影',
    count: n => `${n} 条合并 PR`,
    retry: '重试',
    loading: '正在核对本版合并的 PR…', pending: n => `已核实 ${n} 条 PR，正在准备时间线…`,
    cooldown: m => `GitHub 暂时限流，约 ${m} 分钟后再次检查。`,
    empty: '此版本没有已核实的合并 PR。', error: '未能加载合并时间轴。'
  },
  ja: {
    play: seconds => `再生 · ${seconds}秒`, pause: '一時停止', resume: '再開', replay: 'もう一度再生',
    timeline: '再生位置', previous: '前の章', next: '次の章', speed: '再生速度',
    chapterPRs: 'この章の PR', chapter: (i, n) => `全${n}章の第${i}章`, finale: '集合写真',
    count: n => `マージ済み PR ${n} 件`,
    retry: '再試行',
    loading: 'マージ済みの PR を確認中…', pending: n => `${n} 件の PR を確認しました。マージ履歴を準備しています…`,
    cooldown: m => `GitHub の制限により、約 ${m} 分後に再確認します。`,
    empty: 'このリリースには確認済みのマージ PR がありません。', error: 'マージのタイムラインを読み込めませんでした。'
  }
}
