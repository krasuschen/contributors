import { pageLanguage } from './language-picker.js'

export const graduationLanguage = pageLanguage(new URL(location.href), 'zh-CN')

const viewMessages = {
  en: {
    releases: 'Release history', download: 'Download photo', views: 'Scene view', sources: 'Release sources',
    plaza: 'Free roam', photo: 'Class photo', roster: 'Contributors', reviewPicker: 'Cottage · PR roundtables',
    plazaCanvas: 'Plaza with roaming contributors. Use the roster to select someone or open the cottage to explore merged PRs.',
    photoCanvas: 'Class photo arranged by contribution. Use the roster to find a contributor and view their commits.',
    commit: 'View a commit', search: 'Search GitHub usernames', rank: 'Rank / username', commits: 'Commits',
    rosterLabel: 'Contributors ranked by commit count', seating: 'How are places assigned?',
    attribution: 'Each commit, including merge commits, counts toward its primary GitHub author. Reviews, issues and co-author credits are outside this ranking. Contributors with equal counts share a rank and are seated by username.',
    compare: 'Compare versions', notes: 'GitHub release notes', archive: 'All releases on GitHub'
  },
  'zh-CN': {
    releases: '历史版本', download: '下载合影', views: '展示方式', sources: '发布资料',
    plaza: '自由广场', photo: '合影站位', roster: '贡献者名册', reviewPicker: '贡献小屋 · PR 评审圆桌',
    plazaCanvas: '贡献者在广场自由游走。可通过名册选人，或进入贡献小屋查看本版已合并的 PR。',
    photoCanvas: '按贡献量排位的版本合影。可通过名册查看成员及其提交记录。',
    commit: '查看一条提交', search: '搜索 GitHub 用户名', rank: '名次 / 用户名', commits: '提交数',
    rosterLabel: '按提交数排序的成员', seating: '合影怎么排？',
    attribution: '提交按 GitHub 主作者计数，包含合并提交。仅通过评审、Issue 或共同署名参与的贡献不计入此排名。同数并列，组内按用户名安排座位。',
    compare: '核对版本差异', notes: 'GitHub 发布说明', archive: '在 GitHub 查看所有版本'
  },
  ja: {
    releases: '過去のリリース', download: '集合写真を保存', views: '表示の切り替え', sources: 'リリース情報へのリンク',
    plaza: '自由広場', photo: '集合写真', roster: 'コントリビューター名簿', reviewPicker: '貢献の小屋 · PR レビュー円卓',
    plazaCanvas: 'コントリビューターが歩き回る広場。名簿からメンバーを選べます。小屋ではマージ済みの PR を確認できます。',
    photoCanvas: '貢献度順に並んだ集合写真。名簿からメンバーとコミットを確認できます。',
    commit: 'コミットを見る', search: 'GitHub ユーザー名で検索', rank: '順位 / ユーザー名', commits: 'コミット数',
    rosterLabel: 'コミット数順のメンバー', seating: '並び順の決め方',
    attribution: 'マージコミットを含め、各コミットを GitHub 上の主著者に集計します。レビュー、Issue、共同著者としての参加は集計の対象外です。コミット数が同じ場合は同順位となり、ユーザー名順に並びます。',
    compare: 'バージョン間の差分', notes: 'GitHub リリースノート', archive: 'GitHub ですべてのリリースを見る'
  }
}

export const viewStrings = viewMessages[graduationLanguage]
