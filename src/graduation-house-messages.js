const minuteCount = n => `${n} ${n === 1 ? 'minute' : 'minutes'}`

export const houseMessages = {
  en: {
    title: 'Contribution cottage', roundtable: 'Review roundtable', github: 'View on GitHub', close: 'Close contribution cottage',
    missing: n => `PR #${n} was not found among this release’s verified merges.`,
    search: 'Search merged pull requests', placeholder: 'PR #, title, or author', clear: 'Clear search',
    retry: 'Try again', list: 'Pull requests by merge time', notes: 'GitHub release notes',
    source: 'Each PR is matched to the release by its merge commit.',
    release: version => `Dify ${version} · Choose a merged PR to enter its review roundtable.`,
    mergedAt: 'Merged ', total: n => `${n} merged pull ${n === 1 ? 'request' : 'requests'}`,
    matches: (found, total) => `Showing ${found} of ${total}`,
    noMatches: 'No pull requests match that search.',
    empty: 'No merged pull requests were found for this release.',
    loading: 'Loading merged pull requests…',
    preparing: 'The merge list is still being prepared.',
    preparingMore: 'More records are being checked.',
    unavailable: 'Couldn’t load the merged pull requests.',
    refreshFailed: 'Couldn’t refresh the list. The records collected so far are still here.',
    resume: n => `Checking resumes in about ${minuteCount(n)}.`
  },
  'zh-CN': {
    title: '贡献小屋', roundtable: '进入评审圆桌', github: '查看 GitHub 原文', close: '关闭贡献小屋',
    missing: n => `本版已核实的合并记录中没有 PR #${n}。`,
    search: '搜索合并记录', placeholder: 'PR 编号、标题或作者', clear: '清除搜索',
    retry: '重新加载', list: '按合并时间排序的 PR', notes: 'GitHub 发布说明',
    source: '按 PR 的合并提交核对版本归属。',
    release: version => `Dify ${version} · 选择一条已合并的 PR，进入评审圆桌。`,
    mergedAt: '合并于 ', total: n => `${n} 条合并记录`,
    matches: (found, total) => `找到 ${found} 条，共 ${total} 条`,
    noMatches: '没找到符合搜索条件的 PR。',
    empty: '这个版本没有查到已合并的 PR。',
    loading: '正在读取合并记录…',
    preparing: '合并记录还在准备中。',
    preparingMore: '其余记录还在核对。',
    unavailable: '暂时未能加载合并记录。',
    refreshFailed: '暂时无法更新，仍可查看已核对的记录。',
    resume: n => `约 ${n} 分钟后继续核对。`
  },
  ja: {
    title: '貢献の小屋', roundtable: 'レビュー円卓を開く', github: 'GitHub で見る', close: '貢献の小屋を閉じる',
    missing: n => `このリリースの確認済みマージに PR #${n} は見つかりませんでした。`,
    search: 'マージ済み PR を検索', placeholder: '番号・件名・作成者', clear: '検索をクリア',
    retry: '再読み込み', list: 'マージ日時順の PR', notes: 'GitHub リリースノート',
    source: 'マージコミットを照合し、このリリースに含まれる PR を表示します。',
    release: version => `Dify ${version} · マージ済みの PR を選ぶとレビュー円卓が開きます。`,
    mergedAt: 'マージ日時 ', total: n => `マージ済み PR ${n} 件`,
    matches: (found, total) => `${total} 件中 ${found} 件を表示`,
    noMatches: '検索条件に一致する PR がありません。',
    empty: 'このリリースにはマージ済みの PR が見つかりませんでした。',
    loading: 'マージ済みの PR を読み込んでいます…',
    preparing: 'マージ済み PR の一覧を準備しています。',
    preparingMore: '残りの PR を確認しています。',
    unavailable: 'マージ済みの PR を読み込めませんでした。',
    refreshFailed: '一覧を更新できませんでした。確認済みの PR は引き続きご覧いただけます。',
    resume: n => `約 ${n} 分後に確認を再開します。`
  }
}
