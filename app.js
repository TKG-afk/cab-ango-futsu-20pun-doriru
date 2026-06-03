const EXAM_SECONDS = 20 * 60;
const WARNING_SECONDS = 5 * 60;
const QUESTION_COUNT = 39;
const QUESTION_BANK_SIZE = 100;
const QUESTION_TYPES = ["1暗号変換", "2暗号変換", "暗号推定", "暗号列推定", "3暗号変換"];

const SYMBOLS = ["α", "β", "γ", "δ", "ε"];
const DIRECTIONS = ["up", "right", "down", "left"];
const DIRECTION_LABELS = { up: "上", right: "右", down: "下", left: "左" };
const TONE_LABELS = { black: "黒", white: "白" };
const SIZE_LABELS = { small: "小", normal: "中", large: "大" };

const OP_DEFS = {
  color: {
    label: "白黒反転",
    apply: (state) => ({ ...state, tone: state.tone === "black" ? "white" : "black" })
  },
  rotateR: {
    label: "右90度回転",
    apply: (state) => ({ ...state, dir: rotateDir(state.dir, 1) })
  },
  rotateL: {
    label: "左90度回転",
    apply: (state) => ({ ...state, dir: rotateDir(state.dir, -1) })
  },
  mirror: {
    label: "左右反転",
    apply: (state) => ({ ...state, dir: { left: "right", right: "left", up: "up", down: "down" }[state.dir] })
  },
  sizeDown: {
    label: "小さくする",
    apply: (state) => ({ ...state, size: state.size === "large" ? "normal" : "small" })
  },
  sizeUp: {
    label: "大きくする",
    apply: (state) => ({ ...state, size: state.size === "small" ? "normal" : "large" })
  }
};

const OP_KEYS = Object.keys(OP_DEFS);

const app = document.querySelector("#app");

const state = {
  current: 0,
  answers: {},
  startedAt: Date.now(),
  timerId: null
};

function rotateDir(dir, step) {
  const index = DIRECTIONS.indexOf(dir);
  return DIRECTIONS[(index + step + DIRECTIONS.length) % DIRECTIONS.length];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function symbolMap(seed) {
  const start = seed % OP_KEYS.length;
  return Object.fromEntries(SYMBOLS.map((symbol, index) => [symbol, OP_KEYS[(start + index) % OP_KEYS.length]]));
}

function makeState(seed, offset = 0) {
  return {
    dir: DIRECTIONS[(seed + offset * 2) % DIRECTIONS.length],
    tone: (seed + offset) % 2 === 0 ? "black" : "white",
    size: ["small", "normal", "large"][(seed + offset * 3) % 3]
  };
}

function applyCodes(start, codes, map) {
  return codes.reduce((current, code) => OP_DEFS[map[code]].apply(current), clone(start));
}

function stateLabel(item) {
  return `${SIZE_LABELS[item.size]}・${DIRECTION_LABELS[item.dir]}向き・${TONE_LABELS[item.tone]}矢印`;
}

function stateSignature(item) {
  return `${item.dir}:${item.tone}:${item.size}`;
}

function outcomeSignature(start, codes, map) {
  return stateSignature(applyCodes(start, codes, map));
}

function codeSequences(length) {
  if (length === 1) return SYMBOLS.map((symbol) => [symbol]);
  return SYMBOLS.flatMap((symbol) => codeSequences(length - 1).map((rest) => [symbol, ...rest]));
}

function hasVisibleStepEffect(start, codes, map) {
  let current = clone(start);
  return codes.every((code) => {
    const next = OP_DEFS[map[code]].apply(current);
    const changed = stateSignature(next) !== stateSignature(current);
    current = next;
    return changed;
  });
}

function uniqueOutcomeCount(start, map, length) {
  return new Set(codeSequences(length).map((codes) => outcomeSignature(start, codes, map))).size;
}

function hasUniqueOutcome(start, codes, map, length) {
  const correct = outcomeSignature(start, codes, map);
  return codeSequences(length).filter((sequence) => outcomeSignature(start, sequence, map) === correct).length === 1;
}

function chooseTargetStart(seed, codes, map, choiceLength = 1, requireUnique = false) {
  for (let offset = 0; offset < 80; offset += 1) {
    const candidate = makeState(seed + 41 + offset, offset);
    const visible = hasVisibleStepEffect(candidate, codes, map);
    const enoughChoices = uniqueOutcomeCount(candidate, map, choiceLength) >= 5;
    const unique = !requireUnique || hasUniqueOutcome(candidate, codes, map, choiceLength);
    if (visible && enoughChoices && unique) {
      return candidate;
    }
  }
  return { dir: "right", tone: seed % 2 ? "white" : "black", size: "normal" };
}

function chooseExampleStart(seed, symbol, map, offsetSeed = 0) {
  for (let offset = 0; offset < 80; offset += 1) {
    const candidate = makeState(seed + offsetSeed + offset * 3, offset);
    if (hasVisibleStepEffect(candidate, [symbol], map)) {
      return candidate;
    }
  }
  return { dir: "right", tone: seed % 2 ? "white" : "black", size: "normal" };
}

function codeLabel(codes) {
  return codes.join(" → ");
}

function renderState(item, extraClass = "") {
  return `<div class="rule-card code-card ${extraClass}">
    <span class="code-arrow ${item.tone} ${item.size} dir-${item.dir}">${{ up: "↑", right: "→", down: "↓", left: "←" }[item.dir]}</span>
  </div>`;
}

function renderCode(code) {
  return `<span class="code-token" aria-label="暗号 ${code}">${code}</span>`;
}

function renderCodePath(codes) {
  return codes.map((code) => renderCode(code)).join('<span class="rule-arrow code-link-arrow">&rarr;</span>');
}

function renderExampleRow(start, codes, end) {
  return `<div class="code-row code-example-row">
    ${renderState(start)}
    <span class="rule-arrow code-link-arrow">&rarr;</span>
    ${renderCodePath(codes)}
    <span class="rule-arrow code-link-arrow">&rarr;</span>
    ${renderState(end, "code-result-card")}
  </div>`;
}

function renderGuideDiagram(examples) {
  if (Array.isArray(examples)) {
    return examples.join("");
  }

  const miniRows = examples.singles
    .slice(0, 3)
    .map((item) => renderExampleRow(item.start, item.codes, item.end))
    .join("");

  return `<div class="code-diagram">
    <div class="code-main-line">
      ${renderState(examples.pair.start)}
      <span class="rule-arrow code-link-arrow">&rarr;</span>
      ${renderCode(examples.pair.codes[0])}
      <span class="rule-arrow code-link-arrow">&rarr;</span>
      ${renderCode(examples.pair.codes[1])}
      <span class="rule-arrow code-link-arrow">&rarr;</span>
      ${renderState(examples.pair.end, "code-result-card code-main-result")}
    </div>
    <div class="code-branch-arrow" aria-hidden="true">
      <span>&darr;</span>
    </div>
    <div class="code-branch-line">
      <span class="code-branch-spacer" aria-hidden="true"></span>
      ${renderCode(examples.branch.code)}
      <span class="rule-arrow code-link-arrow">&rarr;</span>
      ${renderState(examples.branch.end, "code-result-card")}
    </div>
    <div class="code-mini-examples">${miniRows}</div>
  </div>`;
}

function renderBoard(exampleRows, targetStart, targetCodes, targetEnd = null) {
  return `<div class="code-board">
    <div class="code-instruction">下の暗号図は、左の図形に対して暗号記号を順に実行したときの変化を表しています。</div>
    ${renderGuideDiagram(exampleRows)}
    <div class="code-instruction">以下の暗号図から暗号の意味を解読し、空欄に入る結果または暗号を選んでください。</div>
    <div class="code-board-title">問題</div>
    <div class="code-row code-target code-problem-line">
      ${renderState(targetStart)}
      <span class="rule-arrow code-link-arrow">&rarr;</span>
      ${renderCodePath(targetCodes)}
      <span class="rule-arrow code-link-arrow">&rarr;</span>
      ${targetEnd ? renderState(targetEnd, "code-result-card code-problem-result") : '<div class="rule-card missing-card code-problem-result"><span class="missing-mark">?</span></div>'}
    </div>
  </div>`;
}

function makeResultChoices(correct, seed) {
  const candidates = [correct];
  const variations = [
    { ...correct, tone: correct.tone === "black" ? "white" : "black" },
    { ...correct, dir: rotateDir(correct.dir, 1) },
    { ...correct, dir: rotateDir(correct.dir, -1) },
    { ...correct, size: correct.size === "large" ? "small" : "large" },
    { ...correct, tone: correct.tone === "black" ? "white" : "black", dir: rotateDir(correct.dir, 1) },
    makeState(seed + 17, 2)
  ];
  const seen = new Set([stateSignature(correct)]);

  variations.forEach((item) => {
    const sig = stateSignature(item);
    if (candidates.length < 5 && !seen.has(sig)) {
      candidates.push(item);
      seen.add(sig);
    }
  });

  const shuffled = shuffleRandom(candidates);
  return {
    choices: shuffled.map(stateLabel),
    choiceVisuals: shuffled.map(renderState),
    answer: shuffled.findIndex((item) => stateSignature(item) === stateSignature(correct))
  };
}

function makeCodeChoices(correctCodes, map, seed, length, targetStart) {
  const candidates = [correctCodes];
  const seen = new Set([correctCodes.join("")]);
  const seenOutcomes = new Set([outcomeSignature(targetStart, correctCodes, map)]);
  const allSequences = shuffleRandom(codeSequences(length));

  allSequences.forEach((next) => {
    const sig = next.join("");
    const outcome = outcomeSignature(targetStart, next, map);
    if (candidates.length < 5 && !seen.has(sig) && !seenOutcomes.has(outcome) && hasVisibleStepEffect(targetStart, next, map)) {
      candidates.push(next);
      seen.add(sig);
      seenOutcomes.add(outcome);
    }
  });

  allSequences.forEach((next) => {
    const sig = next.join("");
    if (candidates.length < 5 && !seen.has(sig)) {
      candidates.push(next);
      seen.add(sig);
    }
  });

  const shuffled = shuffleRandom(candidates);
  return {
    choices: shuffled.map(codeLabel),
    answer: shuffled.findIndex((codes) => codes.join("") === correctCodes.join(""))
  };
}

function buildExamples(map, seed) {
  const singles = SYMBOLS.slice(0, 4).map((symbol, index) => {
    const start = chooseExampleStart(seed, symbol, map, index * 11);
    const end = applyCodes(start, [symbol], map);
    return { start, codes: [symbol], end };
  });

  const pairCodes = [SYMBOLS[1], SYMBOLS[3]];
  const pairStart = chooseTargetStart(seed + 31, pairCodes, map, 2);
  const pairEnd = applyCodes(pairStart, pairCodes, map);
  const branchCode = SYMBOLS[2];
  const branchStart = applyCodes(pairStart, [pairCodes[0]], map);
  const branchEnd = applyCodes(branchStart, [branchCode], map);

  return {
    singles,
    pair: { start: pairStart, codes: pairCodes, end: pairEnd },
    branch: { code: branchCode, end: branchEnd }
  };
}

function buildQuestion(id, type, seed) {
  const map = symbolMap(seed);
  const examples = buildExamples(map, seed);
  let targetStart;
  let codes;
  let targetEnd;
  let choiceSet;
  let title;
  let text;
  let explanation;

  if (type === "1暗号変換") {
    codes = [SYMBOLS[seed % 5]];
    targetStart = chooseTargetStart(seed, codes, map, 1);
    targetEnd = applyCodes(targetStart, codes, map);
    choiceSet = makeResultChoices(targetEnd, seed);
    title = "1つの暗号を適用";
    text = "暗号表から記号の意味を読み取り、問題の図形に1つの暗号を適用した結果を選びなさい。";
  }

  if (type === "2暗号変換") {
    codes = [SYMBOLS[seed % 5], SYMBOLS[(seed + 2) % 5]];
    targetStart = chooseTargetStart(seed, codes, map, 2);
    targetEnd = applyCodes(targetStart, codes, map);
    choiceSet = makeResultChoices(targetEnd, seed + 3);
    title = "2つの暗号を順番に適用";
    text = "暗号表から記号の意味を読み取り、左から順に2つの暗号を処理した結果を選びなさい。";
  }

  if (type === "暗号推定") {
    codes = [SYMBOLS[(seed + 1) % 5]];
    targetStart = chooseTargetStart(seed, codes, map, 1);
    targetEnd = applyCodes(targetStart, codes, map);
    choiceSet = makeCodeChoices(codes, map, seed, 1, targetStart);
    title = "不足している暗号を推定";
    text = "始まりと終わりの図形を比べ、間に入る暗号記号を選びなさい。";
  }

  if (type === "暗号列推定") {
    codes = [SYMBOLS[(seed + 1) % 5], SYMBOLS[(seed + 3) % 5]];
    targetStart = chooseTargetStart(seed, codes, map, 2);
    targetEnd = applyCodes(targetStart, codes, map);
    choiceSet = makeCodeChoices(codes, map, seed, 2, targetStart);
    title = "2つの暗号列を推定";
    text = "始まりと終わりの図形を比べ、必要な2つの暗号列を左から順に選びなさい。";
  }

  if (type === "3暗号変換") {
    codes = [SYMBOLS[seed % 5], SYMBOLS[(seed + 1) % 5], SYMBOLS[(seed + 4) % 5]];
    targetStart = chooseTargetStart(seed, codes, map, 3);
    targetEnd = applyCodes(targetStart, codes, map);
    choiceSet = makeResultChoices(targetEnd, seed + 9);
    title = "3つの暗号を順番に適用";
    text = "暗号表から記号の意味を読み取り、左から順に3つの暗号を処理した結果を選びなさい。";
  }

  const visual = type.includes("推定")
    ? renderBoard(examples, targetStart, codes.map(() => "?"), targetEnd)
    : renderBoard(examples, targetStart, codes, null);

  explanation = `${codeLabel(codes)} を左から順に処理します。${codes.map((code) => `${code} は「${OP_DEFS[map[code]].label}」`).join("、")}。したがって答えは「${type.includes("推定") ? codeLabel(codes) : stateLabel(targetEnd)}」です。`;

  return {
    id: `q${String(id).padStart(3, "0")}`,
    category: `${type} / 普通`,
    type,
    difficulty: "普通",
    title,
    text,
    visual,
    codeMap: map,
    codeSequence: codes,
    targetStart,
    targetEnd,
    choices: choiceSet.choices,
    choiceVisuals: choiceSet.choiceVisuals || null,
    answer: choiceSet.answer,
    explanation
  };
}

function buildQuestionBank() {
  return Array.from({ length: QUESTION_BANK_SIZE }, (_, index) => {
    const type = QUESTION_TYPES[index % QUESTION_TYPES.length];
    return buildQuestion(index + 1, type, index + 7);
  });
}

function shuffleRandom(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function selectBalancedQuestions(bank) {
  const baseCount = Math.floor(QUESTION_COUNT / QUESTION_TYPES.length);
  const remainder = QUESTION_COUNT % QUESTION_TYPES.length;
  const selected = [];

  shuffleRandom(QUESTION_TYPES).forEach((type, index) => {
    const take = baseCount + (index < remainder ? 1 : 0);
    const candidates = bank.filter((question) => question.type === type);
    selected.push(...shuffleRandom(candidates).slice(0, take));
  });

  return shuffleRandom(selected).slice(0, QUESTION_COUNT);
}

const questionBank = buildQuestionBank();
let questions = selectBalancedQuestions(questionBank);

function cloneTemplate(selector) {
  return document.querySelector(selector).content.cloneNode(true);
}

function route() {
  const hash = window.location.hash || "#exam";
  clearInterval(state.timerId);

  if (hash.startsWith("#review")) {
    renderReview();
    return;
  }

  if (hash === "#result") {
    renderResult();
    return;
  }

  renderExam();
}

function renderExam() {
  app.replaceChildren(cloneTemplate("#exam-template"));
  state.timerId = setInterval(updateTimer, 1000);
  paintQuestion();
  updateTimer();

  app.querySelector("[data-choice-form]").addEventListener("change", (event) => {
    state.answers[questions[state.current].id] = Number(event.target.value);
  });
  app.querySelector("[data-prev]").addEventListener("click", goPrev);
  app.querySelector("[data-next]").addEventListener("click", goNext);
  app.querySelector("[data-reset]").addEventListener("click", resetExam);
}

function paintQuestion() {
  const question = questions[state.current];
  app.querySelector("[data-current-question]").textContent = state.current + 1;
  app.querySelector("[data-progress-text]").textContent = `${state.current + 1} / ${questions.length}`;
  app.querySelector("[data-progress-bar]").style.width = `${((state.current + 1) / questions.length) * 100}%`;
  app.querySelector("[data-question-text]").textContent = question.text;
  const visual = app.querySelector("[data-question-visual]");
  visual.innerHTML = question.visual || "";
  visual.hidden = !question.visual;

  const form = app.querySelector("[data-choice-form]");
  form.replaceChildren();

  question.choices.forEach((choice, index) => {
    const id = `${question.id}-${index}`;
    const label = document.createElement("label");
    label.className = question.choiceVisuals ? "choice visual-choice" : "choice";
    label.htmlFor = id;
    label.innerHTML = `
      <input id="${id}" type="radio" name="answer" value="${index}" />
      <span class="choice-content">
        <strong>${String.fromCharCode(65 + index)}</strong>
        ${question.choiceVisuals ? question.choiceVisuals[index] : ""}
        ${question.choiceVisuals ? "" : `<span>${choice}</span>`}
      </span>
    `;
    form.append(label);
  });

  const selected = state.answers[question.id];
  if (selected !== undefined) {
    form.querySelector(`input[value="${selected}"]`).checked = true;
  }

  app.querySelector("[data-prev]").disabled = state.current === 0;
  app.querySelector("[data-next]").textContent =
    state.current === questions.length - 1 ? "回答して終了する" : "次へ進む";
}

function goNext() {
  if (state.current >= questions.length - 1) {
    window.location.hash = "#result";
    return;
  }
  state.current += 1;
  paintQuestion();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goPrev() {
  if (state.current === 0) return;
  state.current -= 1;
  paintQuestion();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetExam() {
  questions = selectBalancedQuestions(questionBank);
  state.current = 0;
  state.answers = {};
  state.startedAt = Date.now();
  window.location.hash = "#exam";
  if (app.querySelector("[data-choice-form]")) {
    paintQuestion();
    updateTimer();
  }
}

function updateTimer() {
  const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
  const left = EXAM_SECONDS - elapsed;
  const absLeft = Math.max(0, left);
  const minutes = String(Math.floor(absLeft / 60)).padStart(2, "0");
  const seconds = String(absLeft % 60).padStart(2, "0");
  const timer = app.querySelector(".floating-timer");
  const timeTarget = app.querySelector("[data-time-left]");
  const statusTarget = app.querySelector("[data-time-status]");

  if (!timer || !timeTarget || !statusTarget) return;

  timeTarget.textContent = `${minutes}:${seconds}`;
  if (left <= 0) {
    timer.dataset.timerState = "over";
    statusTarget.textContent = "終了してください";
  } else if (left <= WARNING_SECONDS) {
    timer.dataset.timerState = "warning";
    statusTarget.textContent = "残り5分以内";
  } else {
    timer.dataset.timerState = "safe";
    statusTarget.textContent = "";
  }
}

function getScore() {
  const correct = questions.filter((question) => state.answers[question.id] === question.answer).length;
  return {
    correct,
    total: questions.length,
    percent: Math.round((correct / questions.length) * 100)
  };
}

function renderResult() {
  app.replaceChildren(cloneTemplate("#result-template"));
  const score = getScore();
  const meter = app.querySelector(".score-meter");
  meter.style.setProperty("--score-deg", `${score.percent * 3.6}deg`);
  app.querySelector("[data-score-percent]").textContent = `${score.percent}%`;
  app.querySelector("[data-result-message]").textContent = `${score.correct} / ${score.total}問正解。${resultMessage(score.percent)}`;

  const list = app.querySelector("[data-result-list]");
  questions.forEach((question, index) => {
    const selected = state.answers[question.id];
    const isCorrect = selected === question.answer;
    const row = document.createElement("article");
    row.className = "result-row";
    row.innerHTML = `
      <span class="result-badge ${isCorrect ? "correct" : "wrong"}">${isCorrect ? "正解" : "復習"}</span>
      <div>
        <h3>問${index + 1} ${question.title}</h3>
        <p>${question.category} / あなたの回答: ${selectedText(question, selected)}</p>
      </div>
      <a class="primary-link" href="#review-${question.id}">解説</a>
    `;
    list.append(row);
  });

  app.querySelector("[data-review-all]").addEventListener("click", () => {
    window.location.hash = "#review";
  });
  app.querySelector("[data-retry]").addEventListener("click", resetExam);
}

function resultMessage(percent) {
  if (percent >= 80) return "CAB暗号を安定して処理できています。連続暗号も左から順に追えている状態です。";
  if (percent >= 60) return "基本の変換はつかめています。白黒、回転、左右反転、大小を別々に整理するとさらに安定します。";
  return "まずは1つの暗号が何を変えているかを特定する練習から始めましょう。解説で変換内容を確認してください。";
}

function renderReview() {
  app.replaceChildren(cloneTemplate("#review-template"));
  const list = app.querySelector("[data-review-list]");
  questions.forEach((question, index) => {
    const selected = state.answers[question.id];
    const isCorrect = selected === question.answer;
    const card = document.createElement("article");
    card.className = "review-card";
    card.id = `review-${question.id}`;
    card.innerHTML = `
      <div class="review-meta">
        <span>問${index + 1}</span>
        <span>${question.category}</span>
        <span class="${isCorrect ? "correct-text" : "wrong-text"}">${isCorrect ? "正解" : "要復習"}</span>
      </div>
      <h2>${question.title}</h2>
      <p class="question-text">${question.text}</p>
      <div class="rule-visual code-visual">${question.visual || ""}</div>
      <div class="answer-block">
        <div class="answer-box">
          <span class="answer-label">あなたの回答</span>
          <p>${selectedText(question, selected)}</p>
        </div>
        <div class="answer-box">
          <span class="answer-label">正解</span>
          <p class="correct-text">${question.choices[question.answer]}</p>
        </div>
        <div class="answer-box">
          <span class="answer-label">解説</span>
          <p>${question.explanation}</p>
        </div>
      </div>
    `;
    list.append(card);
  });

  const targetId = window.location.hash.replace("#", "");
  if (targetId.startsWith("review-")) {
    requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

function selectedText(question, selected) {
  return selected === undefined ? "未回答" : question.choices[selected];
}

window.addEventListener("hashchange", route);
route();
