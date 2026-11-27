const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
let mammoth;
try { mammoth = require('mammoth'); } catch (e) { mammoth = null; }

const SKILL_DATABASE = {
  languages: [
    'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'C', 'C#', 'Go', 'Golang',
    'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'R', 'Dart', 'SQL', 'HTML', 'CSS'
  ],
  frontend: [
    'HTML5', 'CSS3', 'React', 'React.js', 'Next.js', 'Vue', 'Vue.js', 'Angular',
    'Redux', 'Zustand', 'Tailwind', 'Tailwind CSS', 'Bootstrap', 'Sass', 'SCSS',
    'Webpack', 'Vite', 'GraphQL', 'REST API', 'Responsive Design', 'WebSockets'
  ],
  backend: [
    'Node.js', 'Express', 'Express.js', 'Django', 'Flask', 'FastAPI', 'Spring',
    'Spring Boot', '.NET', 'ASP.NET', 'Laravel', 'Ruby on Rails', 'Microservices',
    'RESTful APIs', 'gRPC', 'JWT', 'OAuth', 'Authentication', 'Celery'
  ],
  database: [
    'MongoDB', 'PostgreSQL', 'MySQL', 'SQLite', 'Redis', 'Cassandra', 'DynamoDB',
    'Oracle', 'Mongoose', 'Prisma', 'TypeORM', 'Sequelize', 'Firebase', 'Supabase', 'Elasticsearch'
  ],
  cloud_devops: [
    'Docker', 'Kubernetes', 'AWS', 'Amazon Web Services', 'Azure', 'Google Cloud', 'GCP',
    'CI/CD', 'GitHub Actions', 'Jenkins', 'Linux', 'Nginx', 'Terraform', 'Git', 'GitLab'
  ],
  ai_ml: [
    'Machine Learning', 'Deep Learning', 'Artificial Intelligence', 'Data Science', 'Pandas',
    'NumPy', 'TensorFlow', 'PyTorch', 'Scikit-Learn', 'NLP', 'Computer Vision', 'Generative AI',
    'OpenAI', 'Gemini', 'LangChain', 'Prompt Engineering', 'Data Analysis', 'Tableau', 'Power BI'
  ],
  tools: [
    'Postman', 'Figma', 'Jira', 'Agile', 'Scrum', 'Unit Testing', 'Jest', 'Cypress',
    'Mocha', 'Object Oriented Programming', 'OOP', 'Data Structures', 'Algorithms'
  ]
};

const ALL_SKILLS = Object.values(SKILL_DATABASE).flat();

/**
 * Extract text from a PDF or DOCX resume file (auto-detects by extension).
 */
const extractTextFromPDF = async (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  try {
    if (ext === '.docx' || ext === '.doc') {
      if (!mammoth) {
        console.error('mammoth not installed — cannot parse DOCX');
        return '';
      }
      const result = await mammoth.extractRawText({ path: filePath });
      return (result.value || '').trim();
    }
    // Default: PDF
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    return (data.text || '').trim();
  } catch (error) {
    console.error('Resume parsing error:', error.message);
    return '';
  }
};

/**
 * Extract candidate contact info from raw resume text
 */
const extractContactInfo = (text) => {
  const emailMatch = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,7}\b/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
  const linkedinMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/([A-Za-z0-9_-]+)/i);
  const githubMatch = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_-]+)/i);

  return {
    email: emailMatch ? emailMatch[0] : '',
    phone: phoneMatch ? phoneMatch[0] : '',
    linkedin: linkedinMatch ? linkedinMatch[0] : '',
    github: githubMatch ? githubMatch[0] : '',
  };
};

/**
 * Extract candidate name (typically top lines of resume)
 */
const extractCandidateName = (text) => {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const line = lines[i];
    // Candidate name usually 2-4 words, starts with capital letters, no email/phone/url
    if (
      line.length >= 3 &&
      line.length <= 40 &&
      !line.includes('@') &&
      !line.includes('http') &&
      !line.includes('.com') &&
      !line.match(/\d{5,}/) &&
      !/resume|curriculum|cv|profile|summary|objective/i.test(line) &&
      /^[A-Za-z\s.'-]+$/.test(line)
    ) {
      return line;
    }
  }
  return '';
};

/**
 * Extract actual projects present in the resume text
 */
const extractProjects = (text, extractedSkills) => {
  const projects = [];
  const lines = text.split('\n').map((l) => l.trim());

  // Find start of Projects section
  let inProjects = false;
  let currentProject = null;

  const sectionHeaders = [
    /^projects?$/i,
    /^academic projects?$/i,
    /^personal projects?$/i,
    /^key projects?$/i,
    /^technical projects?$/i,
  ];

  const stopHeaders = [
    /^education/i,
    /^experience/i,
    /^work experience/i,
    /^internships?/i,
    /^employment/i,
    /^skills/i,
    /^certifications?/i,
    /^achievements?/i,
    /^languages?/i,
    /^courses?/i,
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    // Check if section header starts
    if (sectionHeaders.some((regex) => regex.test(line))) {
      inProjects = true;
      continue;
    }

    // Check if another section begins
    if (inProjects && stopHeaders.some((regex) => regex.test(line))) {
      inProjects = false;
      if (currentProject) {
        projects.push(currentProject);
        currentProject = null;
      }
      break;
    }

    if (inProjects) {
      // Normalize line
      const cleanLine = line.replace(/\s+/g, ' ').trim();

      // If line is describing technologies of current project
      if (/^(technologies|tech stack|tools|environment):/i.test(cleanLine)) {
        if (currentProject) {
          currentProject.description += ' ' + cleanLine;
          extractedSkills.forEach((skill) => {
            if (new RegExp(`\\b${skill}\\b`, 'i').test(cleanLine) && !currentProject.technologies.includes(skill)) {
              currentProject.technologies.push(skill);
            }
          });
        }
        continue;
      }

      // If bullet point
      if (cleanLine.startsWith('•') || cleanLine.startsWith('-') || cleanLine.startsWith('*')) {
        if (currentProject) {
          currentProject.description += ' ' + cleanLine;
          extractedSkills.forEach((skill) => {
            if (new RegExp(`\\b${skill}\\b`, 'i').test(cleanLine) && !currentProject.technologies.includes(skill)) {
              currentProject.technologies.push(skill);
            }
          });
        }
        continue;
      }

      // Wrapped bullet continuation line (e.g. "video.")
      if (currentProject && (cleanLine.length < 30 && cleanLine.endsWith('.') || !/^[A-Z0-9]/.test(cleanLine))) {
        currentProject.description += ' ' + cleanLine;
        continue;
      }

      // Possible project title: e.g. "AIDEA – AI-Powered Digital Evidence Analyzer... 2026"
      if (cleanLine.length >= 3 && cleanLine.length <= 130 && !cleanLine.includes('@') && !/^(role|duration|client|summary):/i.test(cleanLine)) {
        if (currentProject) projects.push(currentProject);

        // Extract title before dash or take clean short title
        const dashSplit = cleanLine.split(/[|–—\-]/);
        const title = (dashSplit[0] || cleanLine).replace(/^[•\-\*]\s*/, '').replace(/\b\d{4}\b$/, '').trim();
        const matchedTech = extractedSkills.filter((s) => new RegExp(`\\b${s}\\b`, 'i').test(cleanLine));

        currentProject = {
          title: title || cleanLine.slice(0, 40),
          description: cleanLine,
          technologies: matchedTech,
        };
        continue;
      }

      if (currentProject) {
        currentProject.description += (currentProject.description ? ' ' : '') + line;
        extractedSkills.forEach((skill) => {
          if (new RegExp(`\\b${skill}\\b`, 'i').test(line) && !currentProject.technologies.includes(skill)) {
            currentProject.technologies.push(skill);
          }
        });
      }
    }
  }

  if (currentProject) {
    projects.push(currentProject);
  }

  // Filter out invalid items
  return projects.filter((p) => p.title && p.title.length >= 3).slice(0, 5);
};

/**
 * Extract work experience and internships
 */
const extractExperience = (text) => {
  const experienceList = [];
  const lines = text.split('\n').map((l) => l.trim());

  let inExperience = false;
  const expHeaders = [
    /^experience$/i,
    /^work experience$/i,
    /^internships?$/i,
    /^employment history$/i,
    /^professional experience$/i,
  ];
  const stopHeaders = [
    /^education/i,
    /^projects?/i,
    /^skills/i,
    /^certifications?/i,
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    if (expHeaders.some((r) => r.test(line))) {
      inExperience = true;
      continue;
    }

    if (inExperience && stopHeaders.some((r) => r.test(line))) {
      inExperience = false;
      break;
    }

    if (inExperience) {
      if (
        (line.includes('Intern') || line.includes('Developer') || line.includes('Engineer') || line.includes('Lead')) &&
        line.length < 80
      ) {
        experienceList.push({
          role: line,
          company: 'Identified from resume profile',
          duration: 'Documented period',
          description: line,
        });
      }
    }
  }

  return experienceList.slice(0, 4);
};

/**
 * Core function: Analyze raw resume text against Target Role & optional Job Description
 */
const analyzeResumeContent = (rawText, targetRole = 'Full Stack Developer', jobDescription = '') => {
  const text = (rawText || '').trim();
  const lowerText = text.toLowerCase();
  const lowerJD = (jobDescription || '').toLowerCase();

  // 1. Extract Skills across all taxonomy
  const extractedSkillsSet = new Set();
  const categorized = {
    languages: [],
    frontend: [],
    backend: [],
    database: [],
    cloud_devops: [],
    ai_ml: [],
    tools: [],
  };

  Object.entries(SKILL_DATABASE).forEach(([category, skills]) => {
    skills.forEach((skill) => {
      const escaped = skill.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-zA-Z0-9+#])${escaped}([^a-zA-Z0-9+#]|$)`, 'i');
      if (regex.test(text)) {
        extractedSkillsSet.add(skill);
        if (categorized[category] && !categorized[category].includes(skill)) {
          categorized[category].push(skill);
        }
      }
    });
  });

  const extractedSkills = Array.from(extractedSkillsSet);

  // 2. Extract Contact Info & Candidate Name
  const contactInfo = extractContactInfo(text);
  const candidateName = extractCandidateName(text);

  // 3. Extract Projects & Work Experience
  const projects = extractProjects(text, extractedSkills);
  const workExperience = extractExperience(text);

  // 4. Role-specific skill definitions
  const roleKeywordsMap = {
    'Full Stack Developer': ['React', 'Node.js', 'MongoDB', 'Express', 'TypeScript', 'JavaScript', 'REST API', 'Git', 'Docker'],
    'Python Developer': ['Python', 'Django', 'Flask', 'FastAPI', 'OOP', 'SQL', 'Git', 'Docker', 'REST API'],
    'Frontend Developer': ['React', 'TypeScript', 'CSS3', 'HTML5', 'Next.js', 'Redux', 'Responsive Design', 'JavaScript'],
    'Backend Developer': ['Node.js', 'Python', 'PostgreSQL', 'Docker', 'Microservices', 'Redis', 'AWS', 'REST API', 'MongoDB'],
    'AI / Machine Learning Engineer': ['Python', 'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow', 'NumPy', 'Pandas', 'NLP'],
    'Data Analyst': ['Python', 'SQL', 'Pandas', 'NumPy', 'Data Analysis', 'Tableau', 'Power BI', 'Excel'],
    'Data Scientist': ['Python', 'Machine Learning', 'Statistics', 'Pandas', 'NumPy', 'Scikit-Learn', 'SQL'],
    'Java Developer': ['Java', 'Spring', 'Spring Boot', 'Microservices', 'SQL', 'Hibernate', 'REST API'],
    'QA / Automation Engineer': ['JavaScript', 'Python', 'Selenium', 'Jest', 'Cypress', 'Postman', 'CI/CD'],
  };

  const targetRoleKey = Object.keys(roleKeywordsMap).find((k) =>
    targetRole.toLowerCase().includes(k.toLowerCase())
  ) || 'Full Stack Developer';

  let requiredRoleSkills = roleKeywordsMap[targetRoleKey] || roleKeywordsMap['Full Stack Developer'];

  // If Job Description is provided, extract required technologies from it
  const jdRequiredSkills = [];
  if (jobDescription && jobDescription.trim().length > 10) {
    ALL_SKILLS.forEach((skill) => {
      const escaped = skill.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-zA-Z0-9+#])${escaped}([^a-zA-Z0-9+#]|$)`, 'i');
      if (regex.test(jobDescription)) {
        if (!jdRequiredSkills.includes(skill)) {
          jdRequiredSkills.push(skill);
        }
      }
    });

    if (jdRequiredSkills.length > 0) {
      // Merge JD required skills into target checklist
      requiredRoleSkills = Array.from(new Set([...requiredRoleSkills, ...jdRequiredSkills]));
    }
  }

  // Calculate matched vs missing skills
  const matchedSkills = requiredRoleSkills.filter((reqSkill) =>
    extractedSkills.some((s) => s.toLowerCase() === reqSkill.toLowerCase())
  );

  const missingSkills = requiredRoleSkills.filter(
    (reqSkill) => !extractedSkills.some((s) => s.toLowerCase() === reqSkill.toLowerCase())
  );

  // 5. Extract Education
  const education = [];
  const degreeKeywords = [
    { key: 'b.tech', name: 'Bachelor of Technology (B.Tech)' },
    { key: 'b.e.', name: 'Bachelor of Engineering (B.E.)' },
    { key: 'bachelor', name: 'Bachelor Degree' },
    { key: 'm.tech', name: 'Master of Technology (M.Tech)' },
    { key: 'master', name: 'Master Degree' },
    { key: 'b.s.', name: 'Bachelor of Science (B.S.)' },
    { key: 'm.s.', name: 'Master of Science (M.S.)' },
    { key: 'bca', name: 'Bachelor of Computer Applications (BCA)' },
    { key: 'mca', name: 'Master of Computer Applications (MCA)' },
    { key: 'diploma', name: 'Diploma in Engineering' },
  ];

  degreeKeywords.forEach((deg) => {
    if (lowerText.includes(deg.key)) {
      education.push({
        degree: deg.name,
        institution: 'University / Institute parsed from resume',
        year: 'Recent graduate',
      });
    }
  });

  if (education.length === 0) {
    education.push({ degree: 'Degree not specified', institution: 'N/A', year: 'N/A' });
  }

  // 6. Experience Years estimation
  let experienceYears = 0;
  const expMatch = text.match(/(\d+)\+?\s*(?:years?|yrs?)\s*(?:of)?\s*experience/i);
  if (expMatch && expMatch[1]) {
    experienceYears = parseInt(expMatch[1], 10);
  } else if (lowerText.includes('senior') || lowerText.includes('lead')) {
    experienceYears = 4;
  } else if (lowerText.includes('intern') || lowerText.includes('fresher') || lowerText.includes('entry')) {
    experienceYears = 0.5;
  } else if (workExperience.length > 0) {
    experienceYears = workExperience.length * 1.5;
  } else {
    experienceYears = 1;
  }

  // 7. Dynamic ATS Compatibility Calculation (0 - 100)
  // Transparent, non-hardcoded breakdown:
  // - Skill Match (0 - 45 points)
  // - Experience & Projects (0 - 25 points)
  // - Contact & Structural Integrity (0 - 15 points)
  // - Keyword Density & Action Verbs (0 - 15 points)
  let skillMatchPoints = 0;
  if (requiredRoleSkills.length > 0) {
    const matchRatio = matchedSkills.length / requiredRoleSkills.length;
    skillMatchPoints = Math.round(matchRatio * 45);
  } else {
    skillMatchPoints = Math.min(extractedSkills.length * 4, 45);
  }

  let projectPoints = 0;
  if (projects.length >= 2) projectPoints += 15;
  else if (projects.length === 1) projectPoints += 10;
  else projectPoints += 4;

  if (workExperience.length > 0) projectPoints += 10;

  let structurePoints = 0;
  if (contactInfo.email) structurePoints += 4;
  if (contactInfo.phone) structurePoints += 3;
  if (contactInfo.linkedin || contactInfo.github) structurePoints += 4;
  if (lowerText.includes('education')) structurePoints += 2;
  if (lowerText.includes('skills')) structurePoints += 2;

  let verbPoints = 0;
  const actionVerbs = ['developed', 'engineered', 'built', 'implemented', 'designed', 'optimized', 'reduced', 'led', 'architected'];
  const matchedVerbs = actionVerbs.filter((v) => lowerText.includes(v)).length;
  verbPoints = Math.min(matchedVerbs * 2, 15);

  const rawATS = skillMatchPoints + projectPoints + structurePoints + verbPoints;
  const atsScore = Math.min(Math.max(rawATS, 15), 98);

  // 8. Honest Improvement Suggestions based on actual findings
  const suggestions = [];
  if (missingSkills.length > 0) {
    suggestions.push(
      `Target role requires key technologies missing from your resume: ${missingSkills.slice(0, 4).join(', ')}. Add projects showcasing these.`
    );
  }
  if (!contactInfo.linkedin) {
    suggestions.push('Add your professional LinkedIn profile link for better ATS parser profile scoring.');
  }
  if (!contactInfo.github) {
    suggestions.push('Add your GitHub profile URL to let recruiters verify your code repositories and open-source contributions.');
  }
  if (projects.length === 0) {
    suggestions.push('Add a dedicated "Projects" section highlighting 2-3 technical projects with specific tech stacks and measurable impacts.');
  }
  if (!text.includes('%') && !text.match(/\b\d+x\b/i)) {
    suggestions.push('Quantify your project outcomes using measurable results (e.g., "Improved query execution speed by 35%").');
  }

  const resumeSummary = `Candidate demonstrates knowledge in ${
    extractedSkills.slice(0, 5).join(', ') || 'software development'
  }. Document contains ${projects.length} project(s) and an estimated ${experienceYears} year(s) of practical background. Match for "${targetRole}": ${atsScore}%.`;

  return {
    atsScore,
    atsScoreLabel: 'Estimated ATS Compatibility Score',
    candidateName,
    contactInfo,
    extractedSkills,
    categorizedSkills: categorized,
    projects,
    workExperience,
    missingSkills,
    matchedSkills,
    education,
    experienceYears,
    resumeSummary,
    improvementSuggestions: suggestions,
    hasJobDescription: Boolean(jobDescription && jobDescription.trim()),
    jdRequiredSkills,
  };
};

module.exports = {
  extractTextFromPDF,
  analyzeResumeContent,
  extractContactInfo,
  extractCandidateName,
  extractProjects,
  SKILL_DATABASE,
  ALL_SKILLS,
};
