/**
 * AI Resume Analyzer & Dynamic ATS Optimizer
 * Real extraction, transparent scoring, and user-isolated data.
 */

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.guard(['candidate'])) return;

  setupUploadZone();
  setupRescanButton();
  await loadExistingAnalysis();
});

const setupUploadZone = () => {
  const dropZone = document.getElementById('resume-drop-zone');
  const fileInput = document.getElementById('resume-file-input');
  const uploadForm = document.getElementById('resume-upload-form');

  if (!dropZone || !fileInput) return;

  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('border-info');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('border-info');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('border-info');
    if (e.dataTransfer.files.length > 0) {
      fileInput.files = e.dataTransfer.files;
      handleFileSelected(fileInput.files[0]);
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      handleFileSelected(fileInput.files[0]);
    }
  });

  if (uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!fileInput.files || fileInput.files.length === 0) {
        showToast('Please select a PDF resume to analyze.', 'warning');
        return;
      }
      await uploadResumeFile(fileInput.files[0]);
    });
  }
};

const setupRescanButton = () => {
  const rescanBtn = document.getElementById('btn-rescan-existing');
  if (!rescanBtn) return;

  rescanBtn.addEventListener('click', async () => {
    const targetRole = document.getElementById('resume-target-role')?.value || 'Full Stack Developer';
    const jobDescription = document.getElementById('resume-jd-input')?.value || '';

    try {
      rescanBtn.disabled = true;
      rescanBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Rescanning...';

      const res = await API.post('/resume/rescan', {
        targetRole,
        jobDescription,
      });

      showToast(`Resume re-evaluated for ${targetRole}!`, 'success');
      renderAnalysisResults(res.analysis);
    } catch (err) {
      showToast(`Rescan failed: ${err.message}`, 'error');
    } finally {
      rescanBtn.disabled = false;
      rescanBtn.innerHTML = '<i class="fa-solid fa-arrows-rotate me-1"></i> Rescan';
    }
  });
};

const handleFileSelected = (file) => {
  const ext = file.name.split('.').pop().toLowerCase();
  const allowed = ['pdf', 'docx', 'doc'];
  if (!allowed.includes(ext)) {
    showToast('Invalid file format. Please upload a PDF or DOCX file.', 'error');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showToast('File size exceeds the 10MB limit.', 'error');
    return;
  }

  const nameEl = document.getElementById('selected-file-name');
  if (nameEl) {
    nameEl.textContent = `${file.name} (${Math.round(file.size / 1024)} KB)`;
    nameEl.classList.remove('d-none');
  }

  const btn = document.getElementById('btn-analyze-resume');
  if (btn) btn.disabled = false;
};

const uploadResumeFile = async (file) => {
  const submitBtn = document.getElementById('btn-analyze-resume');
  const targetRole = document.getElementById('resume-target-role')?.value || 'Full Stack Developer';
  const jobDescription = document.getElementById('resume-jd-input')?.value || '';

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-brain fa-spin me-2"></i> Analyzing with AI...';
    }

    const formData = new FormData();
    formData.append('resume', file);
    formData.append('targetRole', targetRole);
    formData.append('jobDescription', jobDescription);

    const res = await API.upload('/resume/upload', formData);

    showToast('Resume analyzed successfully!', 'success');
    renderAnalysisResults(res.analysis);

    // Show rescan button once a resume is uploaded
    const rescanBtn = document.getElementById('btn-rescan-existing');
    if (rescanBtn) rescanBtn.classList.remove('d-none');
  } catch (err) {
    showToast(`Upload failed: ${err.message}`, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles me-2"></i> Analyze Resume';
    }
  }
};

const loadExistingAnalysis = async () => {
  try {
    const res = await API.get('/resume/analysis');
    if (res.hasResume && res.analysis) {
      renderAnalysisResults(res.analysis);
      const rescanBtn = document.getElementById('btn-rescan-existing');
      if (rescanBtn) rescanBtn.classList.remove('d-none');
    }
  } catch (err) {
    // console.warn('No prior resume found:', err.message);
  }
};

const renderAnalysisResults = (analysis) => {
  const resultsCard = document.getElementById('resume-results-card');
  if (!resultsCard) return;

  resultsCard.classList.remove('d-none');

  // Estimated ATS Score
  const scoreEl = document.getElementById('ats-score-value');
  if (scoreEl) scoreEl.textContent = `${analysis.atsScore}%`;

  const scoreBadge = document.getElementById('ats-rating-badge');
  if (scoreBadge) {
    if (analysis.atsScore >= 80) {
      scoreBadge.className = 'badge badge-glass-success fs-6';
      scoreBadge.textContent = 'High ATS Match';
    } else if (analysis.atsScore >= 60) {
      scoreBadge.className = 'badge badge-glass-cyan fs-6';
      scoreBadge.textContent = 'Moderate Match';
    } else {
      scoreBadge.className = 'badge badge-glass-purple fs-6';
      scoreBadge.textContent = 'Needs Optimization';
    }
  }

  // Summary
  const summaryEl = document.getElementById('resume-summary-text');
  if (summaryEl) summaryEl.textContent = analysis.resumeSummary;

  // Extracted Skills
  const extractedContainer = document.getElementById('extracted-skills-list');
  if (extractedContainer) {
    extractedContainer.innerHTML = (analysis.extractedSkills || []).map((skill) => `
      <span class="badge badge-glass-cyan me-1 mb-1">${skill}</span>
    `).join('') || '<span class="text-muted">No technical skills detected in document</span>';
  }

  // Missing Skills
  const missingContainer = document.getElementById('missing-skills-list');
  if (missingContainer) {
    missingContainer.innerHTML = (analysis.missingSkills || []).map((skill) => `
      <span class="badge badge-glass-purple me-1 mb-1">+ ${skill}</span>
    `).join('') || '<span class="text-success small"><i class="fa-solid fa-check me-1"></i>All core target role skills identified!</span>';
  }

  // Extracted Projects
  const projectsContainer = document.getElementById('resume-projects-container');
  const projectsList = document.getElementById('resume-projects-list');
  if (projectsContainer && projectsList) {
    const projs = analysis.projects || [];
    if (projs.length > 0) {
      projectsContainer.classList.remove('d-none');
      projectsList.innerHTML = projs.map((p) => `
        <div class="p-2 mb-2 rounded bg-dark border border-secondary border-opacity-25">
          <div class="fw-semibold text-white small">${p.title}</div>
          <p class="text-muted small mb-1">${p.description}</p>
          ${(p.technologies || []).map((t) => `<span class="badge badge-glass-cyan me-1 font-xs">${t}</span>`).join('')}
        </div>
      `).join('');
    } else {
      projectsContainer.classList.add('d-none');
    }
  }

  // Actionable Suggestions
  const tipsContainer = document.getElementById('resume-suggestions-list');
  if (tipsContainer) {
    tipsContainer.innerHTML = (analysis.improvementSuggestions || []).map((tip) => `
      <li class="mb-2 text-light"><i class="fa-solid fa-arrow-right text-cyan me-2"></i>${tip}</li>
    `).join('');
  }

  // Smooth scroll into results view
  resultsCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};
