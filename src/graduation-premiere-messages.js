export const premiereMessages = {
  en: {
    canvas: 'Release premiere', play: seconds => `Play · ${seconds}s`, pause: 'Pause', resume: 'Resume', replay: 'Play again',
    timeline: 'Premiere timeline', previous: 'Previous chapter', next: 'Next chapter', speed: 'Playback speed',
    reviews: 'Review roundtable', chapter: (i, n) => `Chapter ${i} of ${n}`, finale: 'Class photo',
    count: n => `${n} merged ${n === 1 ? 'PR' : 'PRs'}`, browse: 'Browse PRs', search: 'Search this release by PR, title or author',
    emptySearch: 'No matching PRs.', retry: 'Retry',
    loading: 'Checking merged PRs…', pending: n => `${n} PRs verified. Preparing the premiere…`,
    cooldown: m => `GitHub is busy. Checking again in ${m} min.`,
    empty: 'This release has no verified merged PRs.', error: 'Couldn’t load the merge timeline.'
  },
  'zh-CN': {
    canvas: '版本首映', play: seconds => `播放 · ${seconds} 秒`, pause: '暂停', resume: '继续播放', replay: '重播',
    timeline: '首映时间轴', previous: '上一幕', next: '下一幕', speed: '播放速度',
    reviews: '评审圆桌', chapter: (i, n) => `第 ${i} / ${n} 幕`, finale: '版本合影',
    count: n => `${n} 条合并 PR`, browse: '浏览 PR', search: '在本版中搜索 PR 编号、标题或作者',
    emptySearch: '没有找到匹配的 PR。', retry: '重试',
    loading: '正在核对本版合并的 PR…', pending: n => `已核实 ${n} 条 PR，正在准备首映…`,
    cooldown: m => `GitHub 暂时限流，约 ${m} 分钟后再次检查。`,
    empty: '此版本没有已核实的合并 PR。', error: '未能加载合并时间轴。'
  },
  ja: {
    canvas: 'リリース上映会', play: seconds => `再生 · ${seconds}秒`, pause: '一時停止', resume: '再開', replay: 'もう一度再生',
    timeline: '上映タイムライン', previous: '前の章', next: '次の章', speed: '再生速度',
    reviews: 'レビュー円卓', chapter: (i, n) => `全${n}章の第${i}章`, finale: '集合写真',
    count: n => `マージ済み PR ${n} 件`, browse: 'PR 一覧', search: 'このリリースの PR 番号、タイトル、作成者で検索',
    emptySearch: '一致する PR がありません。', retry: '再試行',
    loading: 'マージ済みの PR を確認中…', pending: n => `${n} 件の PR を確認しました。上映を準備しています…`,
    cooldown: m => `GitHub の制限により、約 ${m} 分後に再確認します。`,
    empty: 'このリリースには確認済みのマージ PR がありません。', error: 'マージのタイムラインを読み込めませんでした。'
  }
}
