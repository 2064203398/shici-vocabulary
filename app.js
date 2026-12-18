const COURSE_STORAGE_KEY = 'shici-active-course-v2';
const COURSES = {
  cet4: {
    name: '大学英语四级',
    shortName: 'CET-4',
    label: '四级',
    icon: '4',
    eyebrow: 'CET-4 VOCABULARY',
    storageKey: 'shici-cet4-progress-v1',
    words: window.CET4_WORDS,
  },
  networking: {
    name: '网络工程常见词汇',
    shortName: 'NETWORKING',
    label: '网络工程',
    icon: '网',
    eyebrow: 'NETWORK ENGINEERING VOCABULARY',
    storageKey: 'shici-networking-progress-v1',
    words: window.NETWORKING_WORDS,
  },
};
const DAILY_GOAL = 20;
const PAGE_SIZE = 60;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const elements = {
  courseName: document.querySelector('#course-name'),
  cet4WordCount: document.querySelector('#cet4-word-count'),
  networkingWordCount: document.querySelector('#networking-word-count'),
  libraryEyebrow: document.querySelector('#library-eyebrow'),
  libraryCourseLabel: document.querySelector('#library-course-label'),
  footerCourseName: document.querySelector('#footer-course-name'),
  streakCount: document.querySelector('#streak-count'),
  breadcrumbCurrent: document.querySelector('#breadcrumb-current'),
  studyView: document.querySelector('#study-view'),
  libraryView: document.querySelector('#library-view'),
  todayDate: document.querySelector('#today-date'),
  todayCount: document.querySelector('#today-count'),
  dailyGoal: document.querySelector('#daily-goal'),
  progressTrack: document.querySelector('.progress-track'),
  progressFill: document.querySelector('#progress-fill'),
  dueCount: document.querySelector('#due-count'),
  newCount: document.querySelector('#new-count'),
  sessionLabel: document.querySelector('#session-label'),
  wordCategory: document.querySelector('#word-category'),
  wordText: document.querySelector('#word-text'),
  wordPrompt: document.querySelector('#word-prompt'),
  answerArea: document.querySelector('#answer-area'),
  wordMeaning: document.querySelector('#word-meaning'),
  cardIndex: document.querySelector('#card-index'),
  cardTotal: document.querySelector('#card-total'),
  revealButton: document.querySelector('#reveal-button'),
  ratingRow: document.querySelector('#rating-row'),
  keyboardHelp: document.querySelector('#keyboard-help'),
  learnedCount: document.querySelector('#learned-count'),
  masteredCount: document.querySelector('#mastered-count'),
  collectionFill: document.querySelector('#collection-fill'),
  collectionPercent: document.querySelector('#collection-percent'),
  libraryCount: document.querySelector('#library-count'),
  libraryLearned: document.querySelector('#library-learned'),
  searchInput: document.querySelector('#search-input'),
  wordList: document.querySelector('#word-list'),
  emptyState: document.querySelector('#empty-state'),
  listResultCount: document.querySelector('#list-result-count'),
  loadMore: document.querySelector('#load-more'),
  filterAllCount: document.querySelector('#filter-all-count'),
  filterNewCount: document.querySelector('#filter-new-count'),
  filterLearningCount: document.querySelector('#filter-learning-count'),
  filterMasteredCount: document.querySelector('#filter-mastered-count'),
  toast: document.querySelector('#toast'),
};

let words = [];
let currentCourseId = 'cet4';
let progress = { words: {}, days: {} };
let currentWord = null;
let currentView = 'study';
let activeFilter = 'all';
let visibleWordCount = PAGE_SIZE;
let toastTimeout;

function loadProgress(storageKey) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && typeof saved === 'object') {
      return {
        words: saved.words && typeof saved.words === 'object' ? saved.words : {},
        days: saved.days && typeof saved.days === 'object' ? saved.days : {},
      };
    }
  } catch {
    // A damaged or unavailable saved state starts with a clean study history.
  }
  return { words: {}, days: {} };
}

function saveProgress() {
  try {
    localStorage.setItem(COURSES[currentCourseId].storageKey, JSON.stringify(progress));
  } catch {
    showToast('浏览器无法保存进度，请检查本地存储设置');
  }
}

function selectCourse(courseId) {
  if (!Object.hasOwn(COURSES, courseId)) return;
  const course = COURSES[courseId];
  if (!Array.isArray(course.words) || course.words.length === 0) {
    showToast('这个词库暂时无法读取，请重新打开程序');
    return;
  }

  currentCourseId = courseId;
  words = course.words;
  progress = loadProgress(course.storageKey);
  activeFilter = 'all';
  visibleWordCount = PAGE_SIZE;
  elements.searchInput.value = '';
  elements.wordMeaning.textContent = '';
  document.querySelectorAll('[data-course-option]').forEach((button) => {
    const isCurrent = button.dataset.courseOption === courseId;
    button.classList.toggle('is-current', isCurrent);
    button.setAttribute('aria-pressed', String(isCurrent));
  });
  document.querySelectorAll('[data-course-select]').forEach((select) => { select.value = courseId; });
  document.querySelectorAll('[data-filter]').forEach((button) => button.classList.toggle('is-selected', button.dataset.filter === 'all'));
  elements.libraryEyebrow.textContent = course.eyebrow;
  elements.libraryCourseLabel.textContent = course.label;
  elements.footerCourseName.textContent = '拾词 · ' + course.label + '词汇';
  elements.courseName.textContent = course.name;
  document.title = '拾词 · ' + course.label + '词汇';
  updateOverview();
  renderCard();

  try {
    localStorage.setItem(COURSE_STORAGE_KEY, courseId);
  } catch {
    showToast('浏览器无法保存词库选择，请检查本地存储设置');
  }
}

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function getWordProgress(word) {
  return progress.words[word] || null;
}

function getTodaySeen() {
  const today = localDate();
  return new Set(words.filter((word) => getWordProgress(word.word)?.seenOn === today).map((word) => word.word));
}

function getLearningCounts() {
  const records = words.map((word) => getWordProgress(word.word)).filter(Boolean);
  const mastered = records.filter((record) => record.level === 'mastered').length;
  return { learned: records.length, mastered };
}

function getDueWords(seenToday) {
  const now = Date.now();
  return words.filter((word) => {
    const record = getWordProgress(word.word);
    return record && record.nextReview <= now && !seenToday.has(word.word);
  }).sort((a, b) => getWordProgress(a.word).nextReview - getWordProgress(b.word).nextReview);
}

function getNewWords(seenToday) {
  return words.filter((word) => !getWordProgress(word.word) && !seenToday.has(word.word));
}

function getNextWord(seenToday = getTodaySeen()) {
  return getDueWords(seenToday)[0] || getNewWords(seenToday)[0] || null;
}

function getDailyPlan(seenToday) {
  const due = getDueWords(seenToday).length;
  const fresh = getNewWords(seenToday).length;
  return { due, fresh, remaining: Math.min(DAILY_GOAL - seenToday.size, due + fresh) };
}

function getStreak() {
  let streak = 0;
  const date = new Date();
  if (!progress.days[localDate(date)]) date.setDate(date.getDate() - 1);
  while (progress.days[localDate(date)]) {
    streak += 1;
    date.setDate(date.getDate() - 1);
  }
  return streak;
}

function updateOverview() {
  const seenToday = getTodaySeen();
  const plan = getDailyPlan(seenToday);
  const counts = getLearningCounts();
  const percent = Math.round((counts.learned / words.length) * 100);
  const dailyProgress = Math.min(seenToday.size, DAILY_GOAL);

  elements.todayCount.textContent = dailyProgress;
  elements.dailyGoal.textContent = DAILY_GOAL;
  elements.dueCount.textContent = plan.due;
  elements.newCount.textContent = plan.fresh;
  elements.progressFill.style.width = Math.round((dailyProgress / DAILY_GOAL) * 100) + '%';
  elements.progressTrack.setAttribute('aria-valuenow', dailyProgress);
  elements.progressTrack.setAttribute('aria-valuemax', DAILY_GOAL);
  elements.learnedCount.textContent = counts.learned;
  elements.masteredCount.textContent = counts.mastered;
  elements.collectionFill.style.width = percent + '%';
  elements.collectionPercent.textContent = percent + '%';
  elements.libraryLearned.textContent = counts.learned;
  elements.streakCount.textContent = getStreak();
  elements.sessionLabel.textContent = plan.remaining > 0 ? (plan.due ? '复习与新词' : '开始今天的学习') + ' · 剩余 ' + plan.remaining + ' 词' : '今日计划已完成';
  elements.cardIndex.textContent = String(Math.min(seenToday.size + 1, DAILY_GOAL)).padStart(2, '0');
  elements.cardTotal.textContent = String(DAILY_GOAL).padStart(2, '0');
  updateLibraryCounts();
  renderWordList();
}

function renderCard() {
  const seenToday = getTodaySeen();
  const plan = getDailyPlan(seenToday);
  currentWord = plan.remaining > 0 ? getNextWord(seenToday) : null;
  elements.answerArea.hidden = true;
  elements.ratingRow.hidden = true;
  elements.revealButton.hidden = false;
  elements.keyboardHelp.hidden = false;
  elements.keyboardHelp.innerHTML = '<span>也可以按 <kbd>空格</kbd> 查看释义</span><span>使用 <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 标记记忆程度</span>';

  if (!currentWord) {
    elements.wordCategory.textContent = 'TODAY COMPLETE';
    elements.wordText.textContent = '今天就到这里。';
    elements.wordPrompt.textContent = seenToday.size >= DAILY_GOAL ? '今日计划已完成，明天再继续。' : '今天的待复习和新词已经学完。';
    elements.revealButton.hidden = true;
    elements.keyboardHelp.hidden = true;
    return;
  }

  const record = getWordProgress(currentWord.word);
  elements.wordCategory.textContent = record ? 'DUE FOR REVIEW' : 'NEW WORD';
  elements.wordText.textContent = currentWord.word;
  elements.wordPrompt.textContent = record ? '先回想一下，再翻开查看释义。' : '先想想它的意思，再翻开单词卡。';
}

function revealAnswer() {
  if (!currentWord || !elements.answerArea.hidden) return;
  elements.wordMeaning.textContent = currentWord.meaning;
  elements.wordPrompt.textContent = '根据刚才的回想，选择记忆程度。';
  elements.answerArea.hidden = false;
  elements.revealButton.hidden = true;
  elements.ratingRow.hidden = false;
  elements.keyboardHelp.innerHTML = '按 <kbd>1</kbd> 没记住 <span>·</span> <kbd>2</kbd> 有点印象 <span>·</span> <kbd>3</kbd> 记住了';
}

function rateCurrentWord(rating) {
  if (!currentWord || elements.answerArea.hidden) return;
  const word = currentWord.word;
  const previous = getWordProgress(word) || { repetitions: 0 };
  const now = Date.now();
  const interval = rating === 'again' ? 10 * MINUTE : rating === 'hard' ? DAY : 3 * DAY;
  const repetitions = rating === 'again' ? 0 : previous.repetitions + 1;
  const level = rating === 'good' && repetitions >= 2 ? 'mastered' : 'learning';

  progress.words[word] = {
    repetitions,
    level,
    nextReview: now + interval,
    seenOn: localDate(),
    lastRating: rating,
  };
  const today = localDate();
  progress.days[today] = (progress.days[today] || 0) + 1;
  saveProgress();
  updateOverview();
  renderCard();
}

function switchView(view) {
  currentView = view;
  const library = view === 'library';
  elements.studyView.hidden = library;
  elements.libraryView.hidden = !library;
  elements.breadcrumbCurrent.textContent = library ? '全部词汇' : '今日学习';
  document.querySelectorAll('.nav-item').forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (library) elements.searchInput.focus({ preventScroll: true });
}

function updateLibraryCounts() {
  const counts = getLearningCounts();
  const fresh = words.length - counts.learned;
  const learning = words.filter((word) => getWordProgress(word.word)?.level === 'learning').length;
  elements.libraryCount.textContent = words.length.toLocaleString('zh-CN');
  elements.filterAllCount.textContent = words.length.toLocaleString('zh-CN');
  elements.filterNewCount.textContent = fresh.toLocaleString('zh-CN');
  elements.filterLearningCount.textContent = learning.toLocaleString('zh-CN');
  elements.filterMasteredCount.textContent = counts.mastered.toLocaleString('zh-CN');
}

function getFilteredWords() {
  const query = elements.searchInput.value.trim().toLocaleLowerCase();
  return words.filter((word) => {
    const record = getWordProgress(word.word);
    const matchesFilter = activeFilter === 'all'
      || (activeFilter === 'new' && !record)
      || (activeFilter === 'learning' && record?.level === 'learning')
      || (activeFilter === 'mastered' && record?.level === 'mastered');
    const matchesQuery = !query || word.word.toLocaleLowerCase().includes(query) || word.meaning.toLocaleLowerCase().includes(query);
    return matchesFilter && matchesQuery;
  });
}

function makeStatus(record) {
  const status = document.createElement('span');
  if (!record) {
    status.className = 'word-status';
    status.textContent = '未学习';
  } else if (record.level === 'mastered') {
    status.className = 'word-status status-mastered';
    status.textContent = '已熟悉';
  } else {
    status.className = 'word-status status-learning';
    status.textContent = '学习中';
  }
  return status;
}

function renderWordList() {
  if (!elements.wordList) return;
  const filtered = getFilteredWords();
  const shown = filtered.slice(0, visibleWordCount);
  const rows = document.createDocumentFragment();

  shown.forEach((word) => {
    const row = document.createElement('tr');
    const wordCell = document.createElement('td');
    const meaningCell = document.createElement('td');
    const statusCell = document.createElement('td');
    const wordLabel = document.createElement('span');
    wordLabel.className = 'table-word';
    wordLabel.textContent = word.word;
    wordCell.append(wordLabel);
    meaningCell.textContent = word.meaning;
    statusCell.append(makeStatus(getWordProgress(word.word)));
    row.append(wordCell, meaningCell, statusCell);
    rows.append(row);
  });

  elements.wordList.replaceChildren(rows);
  elements.emptyState.hidden = filtered.length > 0;
  elements.listResultCount.textContent = filtered.length > shown.length
    ? '已显示 ' + shown.length.toLocaleString('zh-CN') + ' / ' + filtered.length.toLocaleString('zh-CN') + ' 个词条'
    : '显示 ' + shown.length.toLocaleString('zh-CN') + ' 个词条';
  elements.loadMore.hidden = filtered.length <= shown.length;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('is-visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => elements.toast.classList.remove('is-visible'), 2400);
}

function isTypingTarget(target) {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

function handleKeydown(event) {
  if (isTypingTarget(event.target)) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    switchView('library');
    return;
  }
  if (currentView !== 'study') return;
  if (event.code === 'Space') {
    event.preventDefault();
    revealAnswer();
  } else if (event.key === '1') {
    rateCurrentWord('again');
  } else if (event.key === '2') {
    rateCurrentWord('hard');
  } else if (event.key === '3') {
    rateCurrentWord('good');
  }
}

function attachEvents() {
  elements.cet4WordCount.textContent = COURSES.cet4.words.length.toLocaleString('zh-CN') + ' 词';
  elements.networkingWordCount.textContent = COURSES.networking.words.length.toLocaleString('zh-CN') + ' 个词汇';
  document.querySelectorAll('[data-course-option]').forEach((button) => button.addEventListener('click', () => selectCourse(button.dataset.courseOption)));
  document.querySelectorAll('[data-course-select]').forEach((select) => select.addEventListener('change', () => selectCourse(select.value)));
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.view)));
  elements.revealButton.addEventListener('click', revealAnswer);
  document.querySelectorAll('[data-rating]').forEach((button) => button.addEventListener('click', () => rateCurrentWord(button.dataset.rating)));
  document.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    visibleWordCount = PAGE_SIZE;
    document.querySelectorAll('[data-filter]').forEach((item) => item.classList.toggle('is-selected', item === button));
    renderWordList();
  }));
  elements.searchInput.addEventListener('input', () => {
    visibleWordCount = PAGE_SIZE;
    renderWordList();
  });
  elements.loadMore.addEventListener('click', () => {
    visibleWordCount += PAGE_SIZE;
    renderWordList();
  });
  document.addEventListener('keydown', handleKeydown);
}

function startApp() {
  elements.todayDate.textContent = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  }).format(new Date()).toUpperCase();
  let initialCourseId = 'networking';
  try {
    const savedCourseId = localStorage.getItem(COURSE_STORAGE_KEY);
    if (Object.hasOwn(COURSES, savedCourseId)) initialCourseId = savedCourseId;
  } catch {
    // The default course remains available when local storage is unavailable.
  }
  try {
    attachEvents();
    const availableCourseId = Object.keys(COURSES).find((courseId) => Array.isArray(COURSES[courseId].words) && COURSES[courseId].words.length > 0);
    if (!availableCourseId) throw new Error('词库内容为空');
    if (!Array.isArray(COURSES[initialCourseId].words) || COURSES[initialCourseId].words.length === 0) initialCourseId = availableCourseId;
    elements.dailyGoal.textContent = DAILY_GOAL;
    selectCourse(initialCourseId);
  } catch (error) {
    elements.wordCategory.textContent = '词库加载失败';
    elements.wordText.textContent = '暂时无法读取词库。';
    elements.wordPrompt.textContent = '词库文件没有加载，请重新打开项目文件夹中的 index.html。';
    elements.revealButton.hidden = true;
    elements.keyboardHelp.textContent = '请确认 data/cet4.js 和 data/networking.js 与程序保存在一起';
    console.error(error);
  }
}

startApp();
