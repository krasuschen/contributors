import { houseMessages } from './graduation-house-messages.js'
import { aquariumMessages } from './graduation-aquarium/messages.js'

export const sceneMessages = {
  en: {
    roam: 'Free roam', classPhoto: 'Class photo', reviews: 'PR reviews',
    loadingView: 'Loading view…', viewUnavailable: 'Couldn’t load this view.', retry: 'Try again',
    timeline: 'Merge timeline', comparePhotos: 'Compare photos', aquarium: aquariumMessages.en.tab,
    house: houseMessages.en.title, pause: 'Pause', resume: 'Resume',
    plazaHint: 'Select a figure to find them in the roster.',
    deliveryHint: 'Watch authors toss their PRs to the cottage in merge order.',
    noDeliveries: 'No PRs to deliver from this release’s roaming contributors.',
    nearbyGathering: prs => `Nearby merges · ${prs} are meeting in the plaza. Their PRs merged within 30 minutes of each other.`,
    reviewGathering: (pr, author, reviewers) => `PR #${pr} review · ${author} is meeting ${reviewers}, who reviewed this PR before it merged.`,
    delivered: 'Delivered to the cottage',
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
    plazaHint: '点击公仔可在名单中找到这位贡献者。',
    deliveryHint: '公仔会按合并时间，把自己的 PR 抛向贡献小屋。',
    noDeliveries: '本版没有可由广场公仔投递的 PR。',
    nearbyGathering: prs => `接连合并 · ${prs} 的 PR 在 30 分钟内先后合并，几位作者正在广场碰面。`,
    reviewGathering: (pr, author, reviewers) => `评审碰面 · #${pr} 的作者 ${author} 正与合并前参与评审的 ${reviewers} 会合。`,
    delivered: '小屋已收到',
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
    plazaHint: 'フィギュアを選ぶと名簿でその人を探せます。',
    deliveryHint: '作者がマージ順に自分の PR を小屋に投げ入れます。',
    noDeliveries: 'このリリースでは、広場のフィギュアが届ける PR はありません。',
    nearbyGathering: prs => `近い時間のマージ · ${prs} の PR が30分以内にマージされ、作者たちが広場に集まります。`,
    reviewGathering: (pr, author, reviewers) => `PR #${pr} のレビュー · 作者の ${author} と、マージ前にレビューした ${reviewers} が合流します。`,
    delivered: '小屋に到着',
    photoHint: 'フィギュアを選ぶと名簿に移動します。コミット数の多い人が前列に並びます。',
    aquariumHint: aquariumMessages.ja.hint,
    photoTitle: tag => `バージョン ${tag} の集合写真`,
    totals: (authors, commits) => `コミットしたユーザー${authors.toLocaleString('ja')}人   /   コミット${commits.toLocaleString('ja')}件`,
    empty: 'このリリースにはコントリビューターに紐づくコミットがありません。',
    exportError: '集合写真をダウンロードできませんでした。もう一度お試しください。'
  }
}
