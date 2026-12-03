export const roundtableMessages = {
  en: {
    title: 'Review roundtable', close: 'Close review roundtable', author: 'PR author', unknown: 'Unavailable account',
    previous: 'Previous review', next: 'Next review', play: 'Play reviews', pause: 'Pause', timeline: 'Review timeline',
    prSource: 'View PR on GitHub', reviewSource: 'View review on GitHub', empty: 'No submitted reviews for this pull request.', noBody: 'No review summary was submitted.',
    loading: 'Loading submitted reviews…', retry: 'Try again', failed: 'Couldn’t load the reviews.',
    submitted: 'Submitted', cached: 'Showing saved reviews.',
    wait: seconds => `GitHub will be checked again in ${seconds} s.`,
    total: n => `${n} submitted ${n === 1 ? 'review' : 'reviews'}`,
    APPROVED: 'Approved', COMMENTED: 'Commented', CHANGES_REQUESTED: 'Requested changes', DISMISSED: 'Review dismissed'
  },
  'zh-CN': {
    title: '评审圆桌', close: '关闭评审圆桌', author: 'PR 作者', unknown: '账号不可用',
    previous: '上一条评审', next: '下一条评审', play: '播放评审', pause: '暂停', timeline: '评审时间轴',
    prSource: '查看 GitHub PR 原文', reviewSource: '查看 GitHub 评审原文', empty: '这条 PR 没有已提交的评审。', noBody: '这条评审没有填写总结。',
    loading: '正在读取评审…', retry: '重新加载', failed: '暂时无法读取评审。',
    submitted: '提交于', cached: '正在显示缓存的评审记录。',
    wait: seconds => `${seconds} 秒后重试。`, total: n => `共 ${n} 条评审`,
    APPROVED: '已批准', COMMENTED: '已评论', CHANGES_REQUESTED: '要求修改', DISMISSED: '评审已撤销'
  },
  ja: {
    title: 'レビュー円卓', close: 'レビュー円卓を閉じる', author: 'PR 作成者', unknown: '不明なアカウント',
    previous: '前のレビュー', next: '次のレビュー', play: 'レビューを再生', pause: '一時停止', timeline: 'レビューのタイムライン',
    prSource: 'GitHub で PR を見る', reviewSource: 'GitHub でレビューを見る', empty: 'この PR には提出済みのレビューがありません。', noBody: 'レビューの要約はありません。',
    loading: 'レビューを読み込み中…', retry: '再読み込み', failed: 'レビューを読み込めませんでした。',
    submitted: '提出日時', cached: '保存済みのレビューを表示しています。',
    wait: seconds => `${seconds} 秒後に再試行します。`, total: n => `レビュー ${n} 件`,
    APPROVED: '承認', COMMENTED: 'コメント', CHANGES_REQUESTED: '変更を依頼', DISMISSED: 'レビューを取り消し'
  }
}
