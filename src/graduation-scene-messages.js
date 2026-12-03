import { houseMessages } from './graduation-house-messages.js'

export const sceneMessages = {
  en: {
    premiere: 'Release premiere', relay: 'Photo relay',
    house: houseMessages.en.title, pause: 'Pause walking', resume: 'Resume walking',
    plazaHint: 'Select a figure to see their contributions, or enter the cottage to see the PRs merged for this release.',
    photoHint: 'The contributors with the most commits stand in the front center. Select a figure to find them in the roster.',
    photoTitle: tag => `Class of ${tag}`,
    totals: (authors, commits) => `${authors.toLocaleString('en')} ${authors === 1 ? 'author' : 'authors'}   /   ${commits.toLocaleString('en')} ${commits === 1 ? 'commit' : 'commits'}`,
    exportError: 'Couldn’t download the class photo. Please try again.'
  },
  'zh-CN': {
    premiere: '版本首映', relay: '双版本接力照',
    house: houseMessages['zh-CN'].title, pause: '暂停游走', resume: '继续游走',
    plazaHint: '点击公仔查看贡献，点击小屋查看本版合并的 PR。',
    photoHint: '按提交数从前排中央向外排列。点击公仔可在名册中定位。',
    photoTitle: tag => `${tag} 版本毕业照`,
    totals: (authors, commits) => `${authors.toLocaleString('zh-CN')} 位作者   /   ${commits.toLocaleString('zh-CN')} 次提交`,
    exportError: '合影导出失败，请重试。'
  },
  ja: {
    premiere: 'リリース上映会', relay: '集合写真リレー',
    house: houseMessages.ja.title, pause: '散歩を一時停止', resume: '散歩を再開',
    plazaHint: 'フィギュアを選ぶと、その人の貢献を確認できます。小屋に入ると、このリリースでマージされた PR が表示されます。',
    photoHint: 'コミット数の多い人から最前列の中央を起点に並んでいます。フィギュアを選ぶと、名簿でその人を確認できます。',
    photoTitle: tag => `バージョン ${tag} の集合写真`,
    totals: (authors, commits) => `コミットしたユーザー${authors.toLocaleString('ja')}人   /   コミット${commits.toLocaleString('ja')}件`,
    exportError: '集合写真をダウンロードできませんでした。もう一度お試しください。'
  }
}
