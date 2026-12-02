import { icon } from './icons.js'

const base = import.meta.env.BASE_URL

document.querySelector('#app').innerHTML = `
  <a class="skip-link" href="#main">跳到正文</a>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="${base}"><img src="${base}brand/dify.svg" alt="Dify"><span>贡献者广场</span></a>
      <nav aria-label="主导航">
        <a href="${base}#studio">捏人</a>
        <a href="${base}#plaza">广场</a>
        <a href="graduation.html" aria-current="page">版本毕业照</a>
      </nav>
    </div>
  </header>
  <main class="page graduation" id="main" tabindex="-1">
    <div class="workbench-header graduation-toolbar">
      <div class="section-heading">
        <h1>版本毕业照</h1>
        <p id="summary"></p>
      </div>
      <div class="studio-buttons">
        <label class="result-meta" for="release">历史版本</label>
        <span class="languages">
          ${icon('globe', 17)}
          <select id="release" disabled></select><i aria-hidden="true"></i>
        </span>
        <button class="primary" type="button" id="download" disabled>${icon('download', 17)}下载合影</button>
      </div>
    </div>
    <p class="lookup-help" id="status" role="status"></p>
    <div id="photo-panel" class="studio-grid graduation-grid" hidden>
      <figure class="graduation-photo">
        <div class="workbench-header graduation-scene-tools">
          <div id="scene-tabs" class="picker-tabs" role="tablist" aria-label="展示方式">
            <button type="button" class="picker-tab" role="tab" id="wander-tab" aria-controls="wander-view" aria-selected="true">自由广场</button>
            <button type="button" class="picker-tab" role="tab" id="photo-tab" aria-controls="photo-view" aria-selected="false" tabindex="-1">合影站位</button>
          </div>
          <button type="button" class="soft" id="open-house" disabled>${icon('house', 17)}贡献小屋</button>
        </div>
        <div role="tabpanel" id="wander-view" aria-labelledby="wander-tab">
          <canvas id="wander-stage" width="1200" height="700" aria-label="贡献者游走的广场，可通过名册选人，也可进入贡献小屋">通过名册查看成员，或通过贡献小屋按钮查看已合并 PR。</canvas>
        </div>
        <div role="tabpanel" id="photo-view" aria-labelledby="photo-tab" hidden>
          <canvas id="stage" width="1800" height="1040" aria-label="按贡献量排位的版本合影">通过名册查看成员及其提交记录。</canvas>
        </div>
        <figcaption class="graduation-caption">
          <span id="scene-hint" class="lookup-help">点击公仔查看贡献，点击小屋查看本版合并的 PR。</span>
          <button type="button" class="text-button" id="toggle-walk" disabled>暂停游走</button>
        </figcaption>
      </figure>
      <aside class="workbench graduation-roster" aria-labelledby="roster-title">
        <div class="workbench-header">
          <h2 id="roster-title">贡献者名册</h2><span id="total" class="result-meta"></span>
        </div>
        <div class="graduation-selection" aria-live="polite" hidden>
          <canvas class="portrait" width="144" height="168" aria-hidden="true"></canvas>
          <div><strong id="name"></strong><p class="result-meta" id="position"></p><a class="text-link" id="commit">查看一条提交</a></div>
        </div>
        <label class="handle-field">
          <span aria-hidden="true">@</span>
          <input id="search" type="search" disabled aria-label="搜索 GitHub 用户名" placeholder="搜索 GitHub 用户名" autocomplete="off">
        </label>
        <div class="workbench-header result-meta"><span>名次 / 用户名</span><span>提交数</span></div>
        <div id="list" role="group" aria-label="按提交数排序的成员"></div>
      </aside>
    </div>
    <div id="release-notes" class="hero-links" hidden>
      <details>
        <summary>合影怎么排？</summary>
        <p class="lookup-help" id="method"></p>
        <p class="lookup-help">提交按 GitHub 主作者计数，包含合并提交。仅通过评审、Issue 或共同署名参与的贡献不计入此排名。同数并列，组内按用户名安排座位。</p>
      </details>
      <details id="release-prs" hidden>
        <summary id="release-pr-count"></summary>
        <p class="lookup-help" id="release-pr-links"></p>
      </details>
      <a class="text-link" id="compare">核对版本差异</a>
      <a class="text-link" id="release-link">GitHub 发布说明</a>
    </div>
  </main>`
