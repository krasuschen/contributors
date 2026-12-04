import { houseMessages } from './graduation-house-messages.js'
import { aquariumMessages } from './graduation-aquarium/messages.js'

export const sceneMessages = {
  en: {
    roam: 'Free roam', classPhoto: 'Class photo', reviews: 'PR reviews',
    loadingView: 'Loading view…', viewUnavailable: 'Couldn’t load this view.', retry: 'Try again',
    timeline: 'Merge timeline', comparePhotos: 'Compare photos', aquarium: aquariumMessages.en.tab,
    house: houseMessages.en.title, pause: 'Pause', resume: 'Resume',
    plazaHint: 'Select a figure to find them in the roster.',
    photoHint: 'Select a figure to find them in the roster. The highest commit counts are in front.',
    aquariumHint: aquariumMessages.en.hint,
    photoTitle: tag => `Class of ${tag}`,
    totals: (authors, commits) => `${authors.toLocaleString('en')} ${authors === 1 ? 'author' : 'authors'}   /   ${commits.toLocaleString('en')} ${commits === 1 ? 'commit' : 'commits'}`,
    empty: 'No commits were attributed to contributors for this version.',
    exportError: 'Couldn’t download the class photo. Please try again.'
  },
  'zh-CN': {
    roam: '自由广场', classPhoto: '版本合影', reviews: 'PR 评审',
    loadingView: '正在加载视图…', viewUnavailable: '未能加载此视图。', retry: '重试',
    timeline: '合并时间线', comparePhotos: '合影对比', aquarium: aquariumMessages['zh-CN'].tab,
    house: houseMessages['zh-CN'].title, pause: '暂停游走', resume: '继续游走',
    plazaHint: '点击公仔，在名单中定位贡献者。',
    photoHint: '点击公仔可定位贡献者。提交最多的人站在前排中央。',
    aquariumHint: aquariumMessages['zh-CN'].hint,
    photoTitle: tag => `${tag} 版本毕业照`,
    totals: (authors, commits) => `${authors.toLocaleString('zh-CN')} 位作者   /   ${commits.toLocaleString('zh-CN')} 次提交`,
    empty: '这个版本没有可归属给贡献者的提交。',
    exportError: '合影导出失败，请重试。'
  },
  ja: {
    roam: '自由広場', classPhoto: '集合写真', reviews: 'PR レビュー',
    loadingView: '表示を読み込み中…', viewUnavailable: 'この表示を読み込めませんでした。', retry: '再試行',
    timeline: 'マージ履歴', comparePhotos: '写真を比較', aquarium: aquariumMessages.ja.tab,
    house: houseMessages.ja.title, pause: '動きを停止', resume: '動きを再開',
    plazaHint: 'フィギュアを選ぶと、名簿からその人を探せます。',
    photoHint: 'フィギュアを選ぶと名簿に移動します。コミット数の多い人が前列に並びます。',
    aquariumHint: aquariumMessages.ja.hint,
    photoTitle: tag => `バージョン ${tag} の集合写真`,
    totals: (authors, commits) => `コミットしたユーザー${authors.toLocaleString('ja')}人   /   コミット${commits.toLocaleString('ja')}件`,
    empty: 'このリリースにはコントリビューターに紐づくコミットがありません。',
    exportError: '集合写真をダウンロードできませんでした。もう一度お試しください。'
  }
}
