export const relayMessages = {
  en: {
    from: 'Compare with', contributor: 'Contributor', scrub: 'Move between photos', play: 'Play transition',
    pause: 'Pause', swap: 'Switch photo', loading: 'Loading the other class photo…',
    counting: 'Counting contributions for the other photo…', failed: 'Couldn’t load the other class photo.',
    retry: 'Try again', solo: 'A second published release is needed to compare class photos.',
    canvas: 'Contributors moving between two ranked class photos', empty: 'Neither release has attributed commits.',
    status: (both, outgoing, incoming) => `${both} in both photos · ${outgoing} only in the comparison release · ${incoming} only in this release`,
    commits: n => `${n} ${n === 1 ? 'commit' : 'commits'}`,
    cooldown: n => `GitHub is limiting requests. Retrying in about ${n} min.`
  },
  'zh-CN': {
    from: '对比版本', contributor: '贡献者', scrub: '在两张合影之间移动', play: '播放变化',
    pause: '暂停', swap: '切换合影', loading: '正在加载另一张合影…',
    counting: '正在统计另一版本的贡献…', failed: '未能加载另一张合影。',
    retry: '重新加载', solo: '需要至少两个已发布版本才能比较合影。',
    canvas: '贡献者在两个版本的毕业照站位间移动', empty: '两个版本均没有可归属的提交。',
    status: (both, outgoing, incoming) => `${both} 人参与两版 · ${outgoing} 人仅在对比版本 · ${incoming} 人仅在当前版本`,
    commits: n => `${n} 次提交`,
    cooldown: n => `GitHub 暂时限制请求，约 ${n} 分钟后自动重试。`
  },
  ja: {
    from: '比較するバージョン', contributor: 'コントリビューター', scrub: '2枚の写真を切り替える', play: '移動を再生',
    pause: '一時停止', swap: '写真を切り替える', loading: 'もう一方の集合写真を読み込み中…',
    counting: 'もう一方のバージョンの貢献を集計中…', failed: 'もう一方の集合写真を読み込めませんでした。',
    retry: '再試行', solo: '集合写真を比較するには2つ以上の公開リリースが必要です。',
    canvas: '2つのバージョンの集合写真の間を移動するコントリビューター', empty: 'どちらのリリースにもアカウントに紐づいたコミットはありません。',
    status: (both, outgoing, incoming) => `両方に参加 ${both}人 · 比較先のみ ${outgoing}人 · このバージョンのみ ${incoming}人`,
    commits: n => `${n}件のコミット`,
    cooldown: n => `GitHub のリクエスト制限のため、約${n}分後に再試行します。`
  }
}
