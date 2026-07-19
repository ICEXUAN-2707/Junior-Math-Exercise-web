const { knowledge, plan, exercises } = window.MATH_APP_DATA;

const state = {
  learned: readSet("math.learned"),
  checkedDays: readSet("math.checkedDays"),
  doneExercises: readSet("math.doneExercises"),
  wrongExercises: readSet("math.wrongExercises"),
  wrongOnly: false,
  selectedKnowledgeId: null,
};

const tips = [
  "先完成一个高频知识点，再做 3 道对应题。",
  "函数题先找点，再写解析式，最后看图像意义。",
  "几何证明先标已知，再找全等、相似或圆的半径。",
  "分式方程和实际应用题都要检验答案。",
  "错题不要只改答案，写出第一步该想到什么。",
];

function readSet(key) {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || "[]"));
  } catch {
    return new Set();
  }
}

function saveSet(key, set) {
  localStorage.setItem(key, JSON.stringify([...set]));
}

function $(selector) {
  return document.querySelector(selector);
}

function $all(selector) {
  return [...document.querySelectorAll(selector)];
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function init() {
  fillFilters();
  bindNav();
  bindFilters();
  renderAll();
  $("#dailyTip").textContent = tips[new Date().getDate() % tips.length];
}

function fillFilters() {
  const grades = ["all", ...new Set(knowledge.map((item) => item.grade))];
  const labels = { all: "全部分区" };
  $("#gradeFilter").innerHTML = grades.map((grade) => `<option value="${grade}">${labels[grade] || grade}</option>`).join("");
  $("#exerciseGradeFilter").innerHTML = grades.map((grade) => `<option value="${grade}">${labels[grade] || grade}</option>`).join("");
}

function bindNav() {
  $all(".nav-tab").forEach((button) => {
    button.addEventListener("click", () => showView(button.dataset.view));
  });
}

function showView(viewName) {
  $all(".nav-tab").forEach((item) => item.classList.toggle("active", item.dataset.view === viewName));
  $all(".view").forEach((view) => view.classList.remove("active"));
  $(`#${viewName}View`).classList.add("active");
  if (viewName !== "knowledgeDetail") {
    state.selectedKnowledgeId = null;
  }
}

function bindFilters() {
  ["knowledgeSearch", "gradeFilter", "frequencyFilter"].forEach((id) => {
    $(`#${id}`).addEventListener("input", renderKnowledge);
  });
  ["exerciseSearch", "exerciseGradeFilter", "exerciseDifficultyFilter"].forEach((id) => {
    $(`#${id}`).addEventListener("input", renderExercises);
  });
  $("#wrongOnlyButton").addEventListener("click", () => {
    state.wrongOnly = !state.wrongOnly;
    $("#wrongOnlyButton").classList.toggle("active", state.wrongOnly);
    renderExercises();
  });
  $("#resetPlanButton").addEventListener("click", () => {
    state.checkedDays.clear();
    saveSet("math.checkedDays", state.checkedDays);
    toast("打卡日历已重置");
    renderPlan();
    renderStats();
  });
  $("#backToKnowledgeButton").addEventListener("click", () => showView("knowledge"));
}

function renderAll() {
  renderKnowledge();
  renderPlan();
  renderExercises();
  renderStats();
}

function renderStats() {
  $("#statKnowledge").textContent = knowledge.length;
  $("#statExercises").textContent = exercises.length;
  $("#statDays").textContent = `${state.checkedDays.size}/14`;
  $("#learnedMetric").textContent = state.learned.size;
  $("#doneExerciseMetric").textContent = state.doneExercises.size;
  $("#wrongMetric").textContent = state.wrongExercises.size;
  $("#streakMetric").textContent = `${streak()} 天`;
}

function renderKnowledge() {
  const query = $("#knowledgeSearch").value.trim().toLowerCase();
  const grade = $("#gradeFilter").value;
  const frequency = $("#frequencyFilter").value;
  const filtered = knowledge.filter((item) => {
    const hay = `${item.title} ${item.chapter} ${item.excerpt} ${item.examFocus} ${item.detailContent || ""}`.toLowerCase();
    return (!query || hay.includes(query)) && (grade === "all" || item.grade === grade) && (frequency === "all" || item.frequency === frequency);
  });

  const groups = groupBy(filtered, "grade");
  $("#knowledgeGrid").innerHTML = Object.entries(groups)
    .map(([group, items]) => {
      const cards = items
        .map((item) => {
          const learned = state.learned.has(item.id);
          return `
            <article class="knowledge-card" data-open-knowledge="${item.id}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(item.title)} 的完整内容">
              <div class="card-top">
                <span class="badge ${item.frequency === "★★★" ? "hot" : ""}">${item.frequency} ${item.difficulty}</span>
                <span class="chapter">${escapeHtml(item.grade)}</span>
              </div>
              <h3>${escapeHtml(item.title)}</h3>
              <p class="chapter">${escapeHtml(item.chapter)}</p>
              <p class="excerpt">${escapeHtml(item.excerpt)}</p>
              <div class="meta-list">
                <p><strong>易错：</strong>${escapeHtml(item.commonMistake)}</p>
                <p><strong>考法：</strong>${escapeHtml(item.examFocus)}</p>
              </div>
              <div class="card-actions">
                <a href="${item.bilibiliSearch}" target="_blank" rel="noreferrer">B站讲解</a>
                <button class="primary" data-practice="${item.id}">去练习</button>
                <button data-learn="${item.id}">${learned ? "已学" : "标记已学"}</button>
              </div>
            </article>`;
        })
        .join("");
      return `<div class="grade-section"><div class="grade-title"><h3>${escapeHtml(group)}</h3><span>${items.length} 个知识点</span></div><div class="card-grid">${cards}</div></div>`;
    })
    .join("") || `<p class="meta-text">没有匹配的知识点。</p>`;

  $all("[data-open-knowledge]").forEach((card) => {
    card.addEventListener("click", () => openKnowledgeDetail(card.dataset.openKnowledge));
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openKnowledgeDetail(card.dataset.openKnowledge);
      }
    });
  });

  $all(".knowledge-card .card-actions a, .knowledge-card .card-actions button").forEach((control) => {
    control.addEventListener("click", (event) => event.stopPropagation());
  });

  $all("[data-learn]").forEach((button) => {
    button.addEventListener("click", () => {
      toggleSet(state.learned, button.dataset.learn, "math.learned");
      toast(state.learned.has(button.dataset.learn) ? "已标记学习完成" : "已取消学习标记");
      renderKnowledge();
      if (state.selectedKnowledgeId === button.dataset.learn) renderKnowledgeDetail(knowledge.find((item) => item.id === button.dataset.learn));
      renderStats();
    });
  });

  $all("[data-practice]").forEach((button) => {
    button.addEventListener("click", () => goPractice(button.dataset.practice));
  });
}

function openKnowledgeDetail(id) {
  const item = knowledge.find((entry) => entry.id === id);
  if (!item) return;
  state.selectedKnowledgeId = id;
  renderKnowledgeDetail(item);
  showView("knowledgeDetail");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderKnowledgeDetail(item) {
  const learned = state.learned.has(item.id);
  const related = exercises.filter((exercise) => item.exerciseIds.includes(exercise.id));
  $("#knowledgeDetail").innerHTML = `
    <article class="knowledge-detail">
      <div class="detail-head">
        <div>
          <p class="eyebrow">${escapeHtml(item.grade)} · ${escapeHtml(item.chapter)}</p>
          <h2>${escapeHtml(item.title)}</h2>
        </div>
        <span class="badge ${item.frequency === "★★★" ? "hot" : ""}">${item.frequency} ${item.difficulty}</span>
      </div>
      <div class="detail-content">${formatDetailContent(item.detailContent || item.excerpt)}</div>
      <div class="detail-meta-grid">
        <section>
          <h3>易错点</h3>
          <p>${escapeHtml(item.commonMistake)}</p>
        </section>
        <section>
          <h3>中考考法</h3>
          <p>${escapeHtml(item.examFocus)}</p>
        </section>
      </div>
      <div class="card-actions detail-actions">
        <a href="${item.bilibiliSearch}" target="_blank" rel="noreferrer">B站讲解</a>
        <button class="primary" data-detail-practice="${item.id}">去练习</button>
        <button data-detail-learn="${item.id}">${learned ? "已学" : "标记已学"}</button>
      </div>
      ${renderRelatedExercises(related)}
    </article>`;

  $("[data-detail-practice]").addEventListener("click", () => goPractice(item.id));
  $("[data-detail-learn]").addEventListener("click", () => {
    toggleSet(state.learned, item.id, "math.learned");
    toast(state.learned.has(item.id) ? "已标记学习完成" : "已取消学习标记");
    renderKnowledge();
    renderKnowledgeDetail(item);
    renderStats();
  });
}

function formatDetailContent(value) {
  const text = String(value || "").trim();
  if (!text) return `<p>暂无更详细内容。</p>`;
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escapeHtml(part).replaceAll("\n", "<br />")}</p>`)
    .join("");
}

function renderRelatedExercises(related) {
  if (!related.length) return "";
  return `
    <section class="related-exercises">
      <div class="grade-title"><h3>对应练习</h3><span>${related.length} 道</span></div>
      <div class="related-list">
        ${related
          .map(
            (item) => `
              <article>
                <span class="badge">${escapeHtml(item.difficulty)}</span>
                <p>${escapeHtml(item.question)}</p>
              </article>`
          )
          .join("")}
      </div>
    </section>`;
}

function goPractice(knowledgeId) {
  const item = knowledge.find((entry) => entry.id === knowledgeId);
  if (!item) return;
  showView("practice");
  $("#exerciseSearch").value = item.title;
  renderExercises();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderPlan() {
  const done = state.checkedDays.size;
  const percent = Math.round((done / plan.length) * 100);
  $("#planProgressText").textContent = `${percent}%`;
  $("#planProgressBar").style.width = `${percent}%`;
  $("#planGrid").innerHTML = plan
    .map((item) => {
      const checked = state.checkedDays.has(String(item.day));
      return `
        <article class="day-card ${checked ? "done" : ""}">
          <div class="day-number"><span>第 ${item.day} 天</span><span>${item.minutes} 分钟</span></div>
          <h3>${escapeHtml(item.theme)}</h3>
          <p>${escapeHtml(item.content)}</p>
          <p><strong>必做：</strong>${escapeHtml(item.tasks)}</p>
          <button class="pill-button ${checked ? "active" : ""}" data-day="${item.day}">${checked ? "已打卡" : "完成打卡"}</button>
        </article>`;
    })
    .join("");
  $all("[data-day]").forEach((button) => {
    button.addEventListener("click", () => {
      const day = button.dataset.day;
      const wasDone = state.checkedDays.has(day);
      toggleSet(state.checkedDays, day, "math.checkedDays");
      if (!wasDone) {
        celebrate(Number(day));
      } else {
        toast("已取消今日打卡");
      }
      renderPlan();
      renderStats();
    });
  });
}

function renderExercises() {
  const query = $("#exerciseSearch").value.trim().toLowerCase();
  const grade = $("#exerciseGradeFilter").value;
  const difficulty = $("#exerciseDifficultyFilter").value;
  const filtered = exercises.filter((item) => {
    const hay = `${item.title} ${item.question}`.toLowerCase();
    return (!query || hay.includes(query)) && (grade === "all" || item.grade === grade) && (difficulty === "all" || item.difficulty === difficulty) && (!state.wrongOnly || state.wrongExercises.has(item.id));
  });
  $("#exerciseList").innerHTML = filtered
    .map((item) => {
      const done = state.doneExercises.has(item.id);
      const wrong = state.wrongExercises.has(item.id);
      return `
        <article class="exercise-card">
          <div class="exercise-head">
            <div>
              <span class="badge">${escapeHtml(item.grade)} · ${escapeHtml(item.difficulty)}</span>
              <h3>${escapeHtml(item.title)}</h3>
            </div>
            <span class="chapter">${escapeHtml(item.source)}</span>
          </div>
          <p class="question">${escapeHtml(item.question)}</p>
          <div class="card-actions">
            <button data-answer="${item.id}">提示/答案</button>
            <button class="${done ? "active" : ""}" data-done-ex="${item.id}">${done ? "已完成" : "标记完成"}</button>
            <button class="${wrong ? "active" : ""}" data-wrong-ex="${item.id}">${wrong ? "已入错题" : "加入错题"}</button>
          </div>
          <div class="answer-box" id="answer-${item.id}">
            <strong>提示：</strong>${escapeHtml(item.hint)}<br />
            <strong>答案：</strong>${escapeHtml(item.answer)}
          </div>
        </article>`;
    })
    .join("") || `<p class="meta-text">没有匹配的练习。</p>`;

  $all("[data-answer]").forEach((button) => {
    button.addEventListener("click", () => $(`#answer-${button.dataset.answer}`).classList.toggle("open"));
  });
  $all("[data-done-ex]").forEach((button) => {
    button.addEventListener("click", () => {
      toggleSet(state.doneExercises, button.dataset.doneEx, "math.doneExercises");
      toast(state.doneExercises.has(button.dataset.doneEx) ? "练习完成，进度已保存" : "已取消完成标记");
      renderExercises();
      renderStats();
    });
  });
  $all("[data-wrong-ex]").forEach((button) => {
    button.addEventListener("click", () => {
      toggleSet(state.wrongExercises, button.dataset.wrongEx, "math.wrongExercises");
      toast(state.wrongExercises.has(button.dataset.wrongEx) ? "已加入错题本" : "已移出错题本");
      renderExercises();
      renderStats();
    });
  });
}

function groupBy(items, key) {
  return items.reduce((acc, item) => {
    acc[item[key]] ||= [];
    acc[item[key]].push(item);
    return acc;
  }, {});
}

function toggleSet(set, value, key) {
  if (set.has(value)) {
    set.delete(value);
  } else {
    set.add(value);
  }
  saveSet(key, set);
}

function streak() {
  let count = 0;
  for (let day = 1; day <= plan.length; day += 1) {
    if (state.checkedDays.has(String(day))) count += 1;
    else break;
  }
  return count;
}

function celebrate(day) {
  const current = streak();
  let message = `第 ${day} 天打卡成功`;
  if (state.checkedDays.size === 14) message = "完成一轮初中数学复习，隐藏徽章已解锁";
  else if (current >= 7) message = "连续 7 天，稳定复习中徽章已解锁";
  else if (current >= 3) message = "连续 3 天，小彩蛋：今天多做一道圆或函数题";
  toast(message);
  const layer = document.createElement("div");
  layer.className = "confetti";
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 760);
}

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove("show"), 2200);
}

init();
