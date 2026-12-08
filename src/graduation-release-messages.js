const dictionaries = {
  en(number) {
    const count = (value, noun) => `${number(value)} ${noun}${value === 1 ? '' : 's'}`
    const rank = (place, tied) => `${tied ? 'Tied for rank' : 'Rank'} ${number(place)}`
    return {
      memberLabel: (login, commits, place, tied) => `@${login}, ${count(commits, 'commit')}, ${rank(place, tied)}`,
      position: (commits, place, tied) => `${count(commits, 'commit')} · ${rank(place, tied)}`,
      noMatchingLogin: 'No matching GitHub username.', found: n => count(n, 'matching contributor'),
      reviewUnavailable: 'Couldn’t open the PR review. Try again.',
      noAttributedCommits: 'This release has no commits linked to a contributor.',
      published: date => `Released ${date}`,
      commits: commits => count(commits, 'attributed commit'),
      releasePrs: prs => `PRs cited in release notes (${number(prs)})`,
      viewCommits: 'View release commits',
      compare: 'Commit diff on GitHub',
      method: ({ base, tag, totalCommits, botCommits, unattributedCommits }) => {
        const range = base === null ? `Through the first release (${tag})` : `From ${base} to ${tag}`
        return `${range}, GitHub recorded ${count(totalCommits, 'commit')} (${number(botCommits)} by bots, ${number(unattributedCommits)} with no linked account). Contributors with the most commits stand at the front center. The remaining places fill outward, then toward the back.`
      },
      retry: 'Try again',
      drawing: 'Loading figures…',
      cannotDraw: 'This browser cannot draw the figures. You can still explore commits in the roster.',
      simplified: 'This browser is showing the 2D class photo.',
      chooseRelease: 'Choose a release',
      followLatest: tag => `Latest (${tag})`,
      year: year => String(year),
      unknownRelease: tag => `We couldn’t find “${tag}” in the release history. Choose another release.`,
      noReleases: 'No published releases yet.',
      loadingRoster: 'Loading the contributor roster…',
      preparingPhoto: tag => `The ${tag} class photo is still being prepared. You can browse other releases in the meantime.`,
      refreshingPhoto: tag => `Showing the saved ${tag} class photo while it refreshes.`,
      updateFailed: tag => `Couldn’t refresh the class photo for ${tag}. Showing the last photo loaded.`,
      loadFailed: tag => `Couldn’t load the roster for ${tag}.`,
      loadingReleases: 'Loading release history…',
      catalogRetry: 'The release history is still loading. In the meantime, you can browse all releases on GitHub.',
      catalogFailed: 'Couldn’t load the release history.',
      missingLocalApi: 'The local release API is unavailable. Run npm run dev in the project and open the address printed in the terminal.',
      missingApi: 'The release history is temporarily unavailable.'
    }
  },
  'zh-CN'(number) {
    const rank = (place, tied) => `${tied ? '并列第' : '第'} ${number(place)} 名`
    return {
      memberLabel: (login, commits, place, tied) => `@${login}，${number(commits)} 次提交，${rank(place, tied)}`,
      position: (commits, place, tied) => `${number(commits)} 次提交 · ${rank(place, tied)}`,
      noMatchingLogin: '没有找到这个用户名。', found: n => `找到 ${number(n)} 位贡献者`,
      reviewUnavailable: '未能打开 PR 评审，请重试。',
      noAttributedCommits: '这个版本没有可归属的提交。',
      published: date => `${date}发布`,
      commits: commits => `${number(commits)} 次可归属提交`,
      releasePrs: prs => `发布说明提到的 PR（${number(prs)}）`,
      viewCommits: '查看版本提交',
      compare: '在 GitHub 查看提交差异',
      method: ({ base, tag, totalCommits, botCommits, unattributedCommits }) => {
        const range = base === null ? `截至首个版本 ${tag}` : `从 ${base} 到 ${tag}`
        return `${range}，共 ${number(totalCommits)} 条提交，其中 ${number(botCommits)} 条来自机器人，${number(unattributedCommits)} 条未关联到个人账号。按本版提交数降序，从前排中央向两侧、再向后排安排站位。`
      },
      retry: '重新加载',
      drawing: '正在加载公仔…',
      cannotDraw: '当前浏览器无法绘制公仔，可在名册中查看提交记录。',
      simplified: '当前浏览器使用二维公仔合影。',
      chooseRelease: '选择版本',
      followLatest: tag => `最新版本（${tag}）`,
      year: year => `${year} 年`,
      unknownRelease: tag => `历史目录中没有「${tag}」。请选择其他已发布版本。`,
      noReleases: '暂时没有已发布版本。',
      loadingRoster: '正在加载版本名册…',
      preparingPhoto: tag => `${tag} 的合影还在准备中，可以先看看其他版本。`,
      refreshingPhoto: tag => `正在更新 ${tag} 的合影，目前显示已保存的版本。`,
      updateFailed: tag => `更新失败，当前显示上次加载的 ${tag} 合影。`,
      loadFailed: tag => `未能加载 ${tag} 的版本名册。`,
      loadingReleases: '正在加载版本列表…',
      catalogRetry: '版本列表还在加载，可以先去 GitHub 看看历次发布。',
      catalogFailed: '未能加载版本列表。',
      missingLocalApi: '本地预览缺少版本接口。请在项目中运行 npm run dev，再打开终端显示的地址。',
      missingApi: '暂时无法加载版本列表。'
    }
  },
  ja(number) {
    const rank = (place, tied) => `${tied ? '同率' : ''}${number(place)}位`
    return {
      memberLabel: (login, commits, place, tied) => `@${login}、コミット${number(commits)}件、${rank(place, tied)}`,
      position: (commits, place, tied) => `コミット${number(commits)}件 · ${rank(place, tied)}`,
      noMatchingLogin: '一致するユーザー名がありません。', found: n => `${number(n)} 人が一致しました`,
      reviewUnavailable: 'PR レビューを開けませんでした。もう一度お試しください。',
      noAttributedCommits: 'このリリースには、ユーザーに紐づくコミットがありません。',
      published: date => `${date}公開`,
      commits: commits => `帰属を確認したコミット ${number(commits)}件`,
      releasePrs: prs => `ノート記載の PR（${number(prs)}件）`,
      viewCommits: 'リリースのコミットを見る',
      compare: 'GitHub で差分を見る',
      method: ({ base, tag, totalCommits, botCommits, unattributedCommits }) => {
        const range = base === null ? `最初のリリース ${tag} まで` : `${base} から ${tag} まで`
        return `${range}のコミットは計${number(totalCommits)}件です。うち${number(botCommits)}件はボットによるもので、${number(unattributedCommits)}件は個人のアカウントに紐づいていません。コミット数が多い順に、最前列の中央から両端へ、続いて後ろの列へと並びます。`
      },
      retry: '再読み込み',
      drawing: 'フィギュアを読み込んでいます…',
      cannotDraw: 'このブラウザではフィギュアを描画できません。コミット履歴は名簿から確認できます。',
      simplified: 'このブラウザでは集合写真を2Dで表示しています。',
      chooseRelease: 'リリースを選ぶ',
      followLatest: tag => `最新（${tag}）`,
      year: year => `${year}年`,
      unknownRelease: tag => `リリース履歴に「${tag}」が見つかりません。別のリリースを選んでください。`,
      noReleases: '公開済みのリリースはまだありません。',
      loadingRoster: '名簿を読み込んでいます…',
      preparingPhoto: tag => `${tag} の集合写真を準備しています。その間もほかのリリースをご覧いただけます。`,
      refreshingPhoto: tag => `${tag} の集合写真を更新しています。現在は前回保存した写真を表示しています。`,
      updateFailed: tag => `更新できなかったため、前回読み込んだ ${tag} の集合写真を表示しています。`,
      loadFailed: tag => `${tag} の名簿を読み込めませんでした。`,
      loadingReleases: 'リリース履歴を読み込んでいます…',
      catalogRetry: 'リリース履歴を読み込んでいます。その間は GitHub でリリースをご覧いただけます。',
      catalogFailed: 'リリース履歴を読み込めませんでした。',
      missingLocalApi: 'ローカルのリリース API に接続できません。プロジェクトで npm run dev を実行し、ターミナルに表示されたアドレスを開いてください。',
      missingApi: '現在、リリース履歴を読み込めません。'
    }
  }
}

export function graduationReleaseMessages(language) {
  const number = new Intl.NumberFormat(language).format
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format
  return { ...dictionaries[language](number), number, date }
}
