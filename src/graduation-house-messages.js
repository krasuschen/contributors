const minuteCount = n => `${n} ${n === 1 ? 'minute' : 'minutes'}`

export const houseMessages = {
  en: {
    title: 'Contribution cottage', roundtable: 'Review roundtable', github: 'View on GitHub', close: 'Close contribution cottage',
    missing: n => `PR #${n} was not found among this release’s verified merges.`,
    search: 'Search merged pull requests', placeholder: 'Search by PR number, title, or author',
    retry: 'Try again', list: 'Pull requests by merge time',
    source: 'Each PR is matched to the release by its merge commit.',
    release: version => `Dify ${version} · Choose a merged PR to enter its review roundtable.`,
    mergedAt: 'Merged ', total: n => `${n} merged pull ${n === 1 ? 'request' : 'requests'}`,
    matches: (found, total) => `Showing ${found} of ${total}`,
    empty: 'No merged pull requests were found for this release.',
    loading: 'Loading merged pull requests…', checking: 'Checking PRs against the release…',
    unavailable: 'Couldn’t load the merged pull requests.',
    cooldown: n => `GitHub is temporarily unavailable. Retrying in about ${minuteCount(n)}.`,
    resume: n => `Checking resumes in about ${minuteCount(n)}.`
  },
  'zh-CN': {
    title: '贡献小屋', roundtable: '进入评审圆桌', github: '查看 GitHub 原文', close: '关闭贡献小屋',
    missing: n => `本版已核实的合并记录中没有 PR #${n}。`,
    search: '搜索合并记录', placeholder: '搜索 PR 编号、标题或作者',
    retry: '重新加载', list: '按合并时间排序的 PR',
    source: '按 PR 的合并提交核对版本归属。',
    release: version => `Dify ${version} · 选择一条已合并的 PR，进入评审圆桌。`,
    mergedAt: '合并于 ', total: n => `${n} 条合并记录`,
    matches: (found, total) => `找到 ${found} 条，共 ${total} 条`,
    empty: '这个版本没有查到已合并的 PR。',
    loading: '正在读取合并记录…', checking: '正在核对版本中的 PR…',
    unavailable: '暂时未能加载合并记录。',
    cooldown: n => `GitHub 暂时不可用，约 ${n} 分钟后重试。`,
    resume: n => `约 ${n} 分钟后继续核对。`
  },
  ja: {
    title: '貢献の小屋', roundtable: 'レビュー円卓を開く', github: 'GitHub で見る', close: '貢献の小屋を閉じる',
    missing: n => `このリリースの確認済みマージに PR #${n} は見つかりませんでした。`,
    search: 'マージ済み PR を検索', placeholder: 'PR 番号、タイトル、作成者で検索',
    retry: '再読み込み', list: 'マージ日時順の PR',
    source: 'マージコミットを照合し、このリリースに含まれる PR を表示します。',
    release: version => `Dify ${version} · マージ済みの PR を選ぶとレビュー円卓が開きます。`,
    mergedAt: 'マージ日時 ', total: n => `マージ済み PR ${n} 件`,
    matches: (found, total) => `${total} 件中 ${found} 件を表示`,
    empty: 'このリリースにはマージ済みの PR が見つかりませんでした。',
    loading: 'マージ済みの PR を読み込んでいます…', checking: 'リリースに含まれる PR を確認しています…',
    unavailable: 'マージ済みの PR を読み込めませんでした。',
    cooldown: n => `現在 GitHub に接続できません。約 ${n} 分後に再試行します。`,
    resume: n => `約 ${n} 分後に確認を再開します。`
  }
}
