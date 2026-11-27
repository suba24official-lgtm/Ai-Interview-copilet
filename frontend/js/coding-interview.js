/**
 * Coding Interview IDE Controller with Multi-Language Runner & Test Case Suite
 */

let problems = [];
let currentProblem = null;
let currentLanguage = 'javascript';
let ideTimerSeconds = 45 * 60; // 45 minutes
let timerInterval = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.guard(['candidate'])) return;

  setupLineNumberSync();
  await loadProblems();
  setupEventListeners();
  startIDETimer();
});

const setupLineNumberSync = () => {
  const codeArea = document.getElementById('code-editor-textarea');
  const lineNumbers = document.getElementById('editor-line-numbers');

  if (!codeArea || !lineNumbers) return;

  const updateLines = () => {
    const lines = codeArea.value.split('\n').length;
    let lineStr = '';
    for (let i = 1; i <= Math.max(lines, 20); i++) {
      lineStr += `${i}\n`;
    }
    lineNumbers.textContent = lineStr;
  };

  codeArea.addEventListener('input', updateLines);
  codeArea.addEventListener('scroll', () => {
    lineNumbers.scrollTop = codeArea.scrollTop;
  });

  // Enable Tab indentation in textarea
  codeArea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = codeArea.selectionStart;
      const end = codeArea.selectionEnd;
      codeArea.value = codeArea.value.substring(0, start) + '  ' + codeArea.value.substring(end);
      codeArea.selectionStart = codeArea.selectionEnd = start + 2;
      updateLines();
    }
  });

  updateLines();
};

const loadProblems = async () => {
  try {
    const res = await API.get('/code/problems');
    problems = res.problems || [];

    const selectEl = document.getElementById('problem-select-dropdown');
    if (selectEl) {
      selectEl.innerHTML = problems.map((p, idx) => `
        <option value="${p.id}">${p.title} (${p.difficulty})</option>
      `).join('');
    }

    if (problems.length > 0) {
      selectProblem(problems[0].id);
    }
  } catch (err) {
    showToast(`Failed to load coding problems: ${err.message}`, 'error');
  }
};

const selectProblem = (problemId) => {
  currentProblem = problems.find((p) => p.id === problemId) || problems[0];
  if (!currentProblem) return;

  // Render Problem details
  const titleEl = document.getElementById('problem-title-display');
  const diffEl = document.getElementById('problem-diff-badge');
  const catEl = document.getElementById('problem-cat-badge');
  const descEl = document.getElementById('problem-description-body');
  const examplesEl = document.getElementById('problem-examples-body');

  if (titleEl) titleEl.textContent = currentProblem.title;
  if (diffEl) {
    diffEl.textContent = currentProblem.difficulty;
    diffEl.className = currentProblem.difficulty === 'Easy' ? 'badge badge-glass-success' : 'badge badge-glass-cyan';
  }
  if (catEl) catEl.textContent = currentProblem.category;
  if (descEl) descEl.innerHTML = currentProblem.description.replace(/\n/g, '<br>');

  if (examplesEl) {
    examplesEl.innerHTML = (currentProblem.examples || []).map((ex, idx) => `
      <div class="example-box">
        <strong>Example ${idx + 1}:</strong><br>
        <span class="text-info">Input:</span> ${ex.input}<br>
        <span class="text-success">Output:</span> ${ex.output}<br>
        ${ex.explanation ? `<small class="text-muted">${ex.explanation}</small>` : ''}
      </div>
    `).join('');
  }

  // Load starter code
  loadStarterCode();
};

const loadStarterCode = () => {
  if (!currentProblem) return;
  const codeArea = document.getElementById('code-editor-textarea');
  if (!codeArea) return;

  const starter = currentProblem.starterCode?.[currentLanguage] || `// Write your ${currentLanguage} solution here`;
  codeArea.value = starter;

  // Trigger line update
  codeArea.dispatchEvent(new Event('input'));
};

const setupEventListeners = () => {
  // Problem Selector
  const problemSelect = document.getElementById('problem-select-dropdown');
  if (problemSelect) {
    problemSelect.addEventListener('change', (e) => {
      selectProblem(e.target.value);
    });
  }

  // Language Selector
  const langSelect = document.getElementById('language-select-dropdown');
  if (langSelect) {
    langSelect.addEventListener('change', (e) => {
      currentLanguage = e.target.value;
      loadStarterCode();
    });
  }

  // Run Code Button
  const runBtn = document.getElementById('btn-run-code');
  if (runBtn) {
    runBtn.addEventListener('click', handleRunCode);
  }

  // Submit Code Button
  const submitBtn = document.getElementById('btn-submit-code');
  if (submitBtn) {
    submitBtn.addEventListener('click', handleSubmitCode);
  }

  // Tab Switcher for output drawer
  document.querySelectorAll('.drawer-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.drawer-tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      const targetTab = btn.getAttribute('data-tab');
      document.querySelectorAll('.tab-content-pane').forEach((pane) => {
        pane.classList.toggle('d-none', pane.id !== targetTab);
      });
    });
  });
};

const handleRunCode = async () => {
  const codeArea = document.getElementById('code-editor-textarea');
  const code = codeArea?.value.trim() || '';
  const runBtn = document.getElementById('btn-run-code');

  try {
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Running...';
    }

    const res = await API.post('/code/run', {
      problemId: currentProblem.id,
      language: currentLanguage,
      code,
    });

    renderTestResults(res.results, res.passedCount, res.totalCount, res.executionTimeMs, 'Sample Test Cases');
    showToast(res.allPassed ? 'All sample test cases passed!' : 'Some test cases failed.', res.allPassed ? 'success' : 'warning');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (runBtn) {
      runBtn.disabled = false;
      runBtn.innerHTML = '<i class="fa-solid fa-play me-1"></i> Run Code';
    }
  }
};

const handleSubmitCode = async () => {
  const codeArea = document.getElementById('code-editor-textarea');
  const code = codeArea?.value.trim() || '';
  const submitBtn = document.getElementById('btn-submit-code');

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Submitting...';
    }

    const res = await API.post('/code/submit', {
      problemId: currentProblem.id,
      language: currentLanguage,
      code,
    });

    renderTestResults(res.results, res.passedCount, res.totalCount, res.executionTimeMs, 'Full Test Suite');
    showToast(`Submission score: ${res.score}% (${res.passedCount}/${res.totalCount} passed)`, res.score === 100 ? 'success' : 'info');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up me-1"></i> Submit Code';
    }
  }
};

const renderTestResults = (results, passedCount, totalCount, timeMs, label) => {
  const resultsContainer = document.getElementById('test-results-drawer-body');
  if (!resultsContainer) return;

  const allPassed = passedCount === totalCount;
  const statusColor = allPassed ? 'text-success' : 'text-danger';

  let html = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div>
        <strong class="${statusColor}">${allPassed ? 'Accepted' : 'Wrong Answer'}</strong>
        <span class="text-muted ms-2">(${passedCount}/${totalCount} test cases passed)</span>
      </div>
      <div class="text-muted font-sm">
        <i class="fa-regular fa-clock me-1"></i> Runtime: ${timeMs}ms
      </div>
    </div>
    <div class="mb-3">
  `;

  (results || []).forEach((r) => {
    html += `
      <div class="test-pill ${r.passed ? 'pill-pass' : 'pill-fail'}">
        <i class="fa-solid ${r.passed ? 'fa-check' : 'fa-xmark'}"></i> Case ${r.testCaseIndex}
      </div>
    `;
  });

  html += '</div>';

  // Details of first failed test case if any
  const failed = results.find((r) => !r.passed);
  if (failed) {
    html += `
      <div class="p-2 rounded bg-dark border border-danger border-opacity-50">
        <div class="text-danger small mb-1">Failed Test Case ${failed.testCaseIndex}:</div>
        <div class="small text-muted">Input: ${failed.input}</div>
        <div class="small text-info">Expected: ${failed.expectedOutput}</div>
        <div class="small text-warning">Actual: ${failed.actualOutput || failed.error}</div>
      </div>
    `;
  }

  resultsContainer.innerHTML = html;
};

const startIDETimer = () => {
  const timerEl = document.getElementById('ide-countdown-timer');
  timerInterval = setInterval(() => {
    if (ideTimerSeconds <= 0) {
      clearInterval(timerInterval);
      showToast('Interview timer expired! Submitting your current code...', 'warning');
      handleSubmitCode();
      return;
    }
    ideTimerSeconds--;
    const m = Math.floor(ideTimerSeconds / 60).toString().padStart(2, '0');
    const s = (ideTimerSeconds % 60).toString().padStart(2, '0');
    if (timerEl) timerEl.textContent = `${m}:${s}`;
  }, 1000);
};
