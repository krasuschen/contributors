import { pageLanguage } from './language-picker.js'

export const graduationLanguage = pageLanguage(new URL(location.href), 'zh-CN')

const viewMessages = {
  en: {
    version: 'Version', newer: 'Newer release', older: 'Older release', download: 'Download PNG', views: 'Release views', modes: 'Contributor view',
    community: 'People', plaza: 'Plaza',
    roster: 'Contributors',
    plazaCanvas: 'PRs follow each contributor in merge order, with the next PR closest to them. After the last PR arrives, everyone jumps together and their queues grow back when they land. Select someone in the roster to find their figure.',
    photoCanvas: 'Class photo arranged by commit count. Each blue or white cube represents a merged PR. Figures hold up to five, with the rest at their feet. Select a contributor in the roster to find their figure.',
    commit: 'View commit', search: 'Find a GitHub handle', rank: 'Rank / handle', commits: 'Commits',
    rosterLabel: 'Contributors ranked by commit count', seating: 'How we count commits',
    attribution: 'Each commit, including merge commits, counts toward its primary GitHub author. Reviews, issues and co-author credits are outside this ranking. Contributors with equal counts share a rank and are seated by username.',
    notes: 'Release notes', archive: 'GitHub archive'
  },
  'zh-CN': {
    version: '选择版本', newer: '较新版本', older: '较旧版本', download: '下载 PNG', views: '版本视图', modes: '贡献者视图',
    community: '贡献者', plaza: '广场',
    roster: '贡献者名单',
    plazaCanvas: '贡献者身后的 PR 按合并顺序排列，队首离作者最近。最后一个 PR 到达小屋时，大家一起跳起来欢呼，落地后重新长出队列。从名单选择名字即可定位小人。',
    photoCanvas: '按提交数排位的版本合影。每颗蓝白立方体代表一个已合并的 PR，小人怀里最多抱 5 个，其余的堆在脚边。从名单选择名字即可找到对应的小人。',
    commit: '查看提交', search: '搜索 GitHub 用户名', rank: '名次 / 用户名', commits: '提交数',
    rosterLabel: '按提交数排序的贡献者', seating: '提交统计规则',
    attribution: '提交按 GitHub 主作者计数，包含合并提交。仅通过评审、Issue 或共同署名参与的贡献不计入此排名。同数并列，组内按用户名安排座位。',
    notes: '发布说明', archive: 'GitHub 版本列表'
  },
  ja: {
    version: 'バージョン', newer: '新しいリリース', older: '古いリリース', download: 'PNG を保存', views: 'リリースの表示', modes: '参加者の表示',
    community: '参加者', plaza: '広場',
    roster: '参加者一覧',
    plazaCanvas: '未配達の PR は作者の後ろにマージ順に並びます。最後の PR が小屋に届くと全員がジャンプし、着地するとまた列が伸びます。名簿で名前を選ぶとその人を探せます。',
    photoCanvas: 'コミット数順に並んだ集合写真。青と白のキューブはマージされた PR を表します。各フィギュアは最大5個を抱え、残りは足元に積んでいます。名簿から名前を選ぶと、その人のフィギュアを探せます。',
    commit: 'コミットを見る', search: 'GitHub ユーザー名で検索', rank: '順位 / ユーザー名', commits: 'コミット数',
    rosterLabel: 'コミット数順のコントリビューター', seating: 'コミットの集計方法',
    attribution: 'マージコミットを含め、各コミットを GitHub 上の主著者に集計します。レビュー、Issue、共同著者としての参加は集計の対象外です。コミット数が同じ場合は同順位となり、ユーザー名順に並びます。',
    notes: 'リリースノート', archive: 'GitHub リリース一覧'
  }
}

export const viewStrings = viewMessages[graduationLanguage]
