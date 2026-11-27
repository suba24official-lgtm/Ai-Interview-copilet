/**
 * AI Service for Interview Question Generation & Answer Evaluation
 * Features Resume Personalization, Target Role Matching, Job Description Alignment,
 * and Deterministic Rule-Based + Gemini API Evaluation Engine.
 */

const crypto = require('crypto');

// Comprehensive Question Banks for Core Roles across Difficulty Levels
const ROLE_QUESTION_BANKS = {
  'Full Stack Developer': {
    Easy: [
      {
        question: 'Explain the difference between client-side rendering (CSR) and server-side rendering (SSR), and when you would choose each.',
        category: 'technical',
        expectedKeywords: ['HTML', 'SEO', 'initial load', 'hydration', 'browser', 'server', 'Next.js', 'React'],
      },
      {
        question: 'What is the Document Object Model (DOM) and how does modern JavaScript interact with it efficiently?',
        category: 'technical',
        expectedKeywords: ['DOM', 'virtual DOM', 'nodes', 'event bubbling', 're-rendering', 'performance'],
      },
      {
        question: 'Explain the basic HTTP methods (GET, POST, PUT, DELETE, PATCH) and their idempotency characteristics.',
        category: 'technical',
        expectedKeywords: ['idempotent', 'GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'REST', 'headers'],
      },
    ],
    Medium: [
      {
        question: 'Explain how the Node.js Event Loop handles asynchronous I/O and how microtasks differ from macrotasks.',
        category: 'technical',
        expectedKeywords: ['call stack', 'libuv', 'event loop', 'microtask', 'process.nextTick', 'Promise', 'setImmediate', 'setTimeout'],
      },
      {
        question: 'Describe how you optimize state management and re-renders in a large-scale React single-page application.',
        category: 'technical',
        expectedKeywords: ['useMemo', 'useCallback', 'Redux', 'Zustand', 'Context API', 're-renders', 'virtual DOM', 'profiler'],
      },
      {
        question: 'Walk me through how you design and implement JWT authentication with Refresh Token rotation securely.',
        category: 'technical',
        expectedKeywords: ['access token', 'refresh token', 'httpOnly cookie', 'csrf', 'xss', 'expiry', 'rotation', 'blacklist'],
      },
      {
        question: 'How do you optimize slow MongoDB database queries and prevent N+1 query overhead in REST APIs?',
        category: 'technical',
        expectedKeywords: ['indexing', 'explain plan', 'aggregation', 'populate', 'caching', 'redis', 'projection'],
      },
    ],
    Hard: [
      {
        question: 'How would you architect a distributed microservices platform with high availability, database replication, and eventual consistency?',
        category: 'scenario',
        expectedKeywords: ['eventual consistency', 'CAP theorem', 'message broker', 'Kafka', 'RabbitMQ', 'load balancing', 'circuit breaker'],
      },
      {
        question: 'Explain how WebSocket connections maintain persistent full-duplex communication and how you scale them across multiple server clusters.',
        category: 'technical',
        expectedKeywords: ['handshake', 'TCP', 'sticky sessions', 'Redis pub/sub', 'socket.io', 'scaling', 'clustering'],
      },
    ],
  },
  'Python Developer': {
    Easy: [
      {
        question: 'Explain the difference between mutable and immutable data types in Python, giving examples of each.',
        category: 'technical',
        expectedKeywords: ['list', 'tuple', 'dict', 'int', 'string', 'memory address', 'id', 'mutation'],
      },
      {
        question: 'How does Python handle exceptions and what is the difference between except and finally blocks?',
        category: 'technical',
        expectedKeywords: ['try', 'except', 'finally', 'else', 'raise', 'cleanup', 'error handling'],
      },
    ],
    Medium: [
      {
        question: 'Explain Python memory management, GIL (Global Interpreter Lock), and how it affects CPU-bound vs I/O-bound tasks.',
        category: 'technical',
        expectedKeywords: ['GIL', 'reference counting', 'garbage collection', 'multiprocessing', 'threads', 'CPU bound', 'asyncio'],
      },
      {
        question: 'How do Python generators and decorators work under the hood? Walk through a practical use case for both.',
        category: 'technical',
        expectedKeywords: ['yield', 'iterator', 'memory efficient', 'wrapper', 'functools', 'higher order function'],
      },
      {
        question: 'How would you build a high-performance asynchronous REST API using FastAPI or Django, optimizing database connection pooling?',
        category: 'technical',
        expectedKeywords: ['asyncio', 'await', 'uvicorn', 'pydantic', 'ORM', 'connection pool', 'PostgreSQL', 'SQLAlchemy'],
      },
    ],
    Hard: [
      {
        question: 'Describe Python metaclasses, dunder methods, and how the Python object data model operates at a low level.',
        category: 'technical',
        expectedKeywords: ['metaclass', 'type', '__new__', '__init__', 'dunder', 'descriptor protocol', 'reflection'],
      },
    ],
  },
  'Frontend Developer': {
    Easy: [
      {
        question: 'Explain CSS Flexbox vs CSS Grid and when you would select one over the other for page layout.',
        category: 'technical',
        expectedKeywords: ['one-dimensional', 'two-dimensional', 'flex-direction', 'grid-template', 'alignment', 'responsive'],
      },
      {
        question: 'What is semantic HTML and why is it important for accessibility (a11y) and search engine optimization?',
        category: 'technical',
        expectedKeywords: ['header', 'nav', 'main', 'article', 'screen readers', 'ARIA', 'SEO'],
      },
    ],
    Medium: [
      {
        question: 'Explain the browser Critical Rendering Path and the techniques you use to optimize First Contentful Paint (FCP) and Largest Contentful Paint (LCP).',
        category: 'technical',
        expectedKeywords: ['DOM', 'CSSOM', 'render tree', 'reflow', 'repaint', 'defer', 'async', 'bundle size', 'lazy loading'],
      },
      {
        question: 'Describe how WebRTC establishes peer-to-peer audio/video connections, and the roles of STUN and TURN signaling servers.',
        category: 'technical',
        expectedKeywords: ['signaling', 'SDP', 'ICE candidate', 'NAT traversal', 'STUN', 'TURN', 'RTCPeerConnection'],
      },
    ],
    Hard: [
      {
        question: 'How do you design a high-performance design system with micro-frontends, module federation, and strict CSS isolation?',
        category: 'scenario',
        expectedKeywords: ['Webpack 5', 'Module Federation', 'Shadow DOM', 'tokens', 'shared dependencies', 'independent deployments'],
      },
    ],
  },
  'Backend Developer': {
    Easy: [
      {
        question: 'Explain the difference between relational (SQL) and non-relational (NoSQL) databases and when to use each.',
        category: 'technical',
        expectedKeywords: ['ACID', 'schema', 'PostgreSQL', 'MongoDB', 'normalization', 'scaling', 'flexibility'],
      },
      {
        question: 'What are the essential headers and status codes in REST APIs for successful resource creation and validation errors?',
        category: 'technical',
        expectedKeywords: ['200', '201 Created', '400 Bad Request', '401 Unauthorized', '404', '500', 'Content-Type'],
      },
    ],
    Medium: [
      {
        question: 'How do you design an API rate limiter using Redis and the Token Bucket or Leaky Bucket algorithm?',
        category: 'technical',
        expectedKeywords: ['Redis', 'sliding window', 'token bucket', 'leaky bucket', 'TTL', 'concurrency', 'DDoS'],
      },
      {
        question: 'Describe your approach to designing idempotent database operations and handling distributed transactions safely.',
        category: 'technical',
        expectedKeywords: ['idempotency key', 'transaction', 'two-phase commit', 'Saga pattern', 'rollback', 'consistency'],
      },
    ],
    Hard: [
      {
        question: 'Walk me through how you would architect a horizontally scalable event-driven backend processing millions of webhook events per day.',
        category: 'scenario',
        expectedKeywords: ['Kafka', 'message queue', 'worker pool', 'dead letter queue', 'backpressure', 'sharding', 'idempotent consumer'],
      },
    ],
  },
  'AI / Machine Learning Engineer': {
    Easy: [
      {
        question: 'Explain the difference between supervised, unsupervised, and reinforcement learning with real-world examples.',
        category: 'technical',
        expectedKeywords: ['labeled data', 'clustering', 'classification', 'regression', 'reward', 'agent', 'environment'],
      },
      {
        question: 'What is the difference between precision, recall, and F1-score, and when is recall more critical than precision?',
        category: 'technical',
        expectedKeywords: ['false positive', 'false negative', 'true positive', 'F1-score', 'trade-off', 'imbalanced data'],
      },
    ],
    Medium: [
      {
        question: 'How do you address overfitting and underfitting in neural networks, and how does Dropout prevent co-adaptation of neurons?',
        category: 'technical',
        expectedKeywords: ['bias', 'variance', 'regularization', 'dropout', 'data augmentation', 'early stopping', 'cross-validation'],
      },
      {
        question: 'Walk me through how Transformer architectures utilize Multi-Head Self-Attention mechanisms in Large Language Models (LLMs).',
        category: 'technical',
        expectedKeywords: ['attention', 'query', 'key', 'value', 'embeddings', 'multi-head', 'encoder', 'decoder', 'context'],
      },
    ],
    Hard: [
      {
        question: 'How do you architect an end-to-end MLOps pipeline for continuous training, model versioning, feature store management, and latency-optimized deployment?',
        category: 'scenario',
        expectedKeywords: ['feature store', 'model registry', 'data drift', 'MLflow', 'Kubeflow', 'ONNX', 'quantization', 'monitoring'],
      },
    ],
  },
  'Data Analyst': {
    Easy: [
      {
        question: 'What are the main types of SQL joins (INNER, LEFT, RIGHT, FULL) and how do NULL values affect query results?',
        category: 'technical',
        expectedKeywords: ['INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'NULL values', 'primary key', 'foreign key'],
      },
      {
        question: 'How do you handle missing values, duplicates, and inconsistent formats in a raw dataset using Pandas or SQL?',
        category: 'technical',
        expectedKeywords: ['fillna', 'dropna', 'drop_duplicates', 'imputation', 'cleaning', 'standardization'],
      },
    ],
    Medium: [
      {
        question: 'How do SQL Window Functions (ROW_NUMBER, RANK, DENSE_RANK, LAG, LEAD) differ from aggregate GROUP BY clauses?',
        category: 'technical',
        expectedKeywords: ['OVER', 'PARTITION BY', 'ORDER BY', 'ranking', 'moving average', 'analytical functions'],
      },
      {
        question: 'How do you measure correlation vs causation in exploratory data analysis and present ambiguous data insights to business stakeholders?',
        category: 'behavioral',
        expectedKeywords: ['correlation', 'causation', 'Pearson', 'storytelling', 'visualization', 'dashboards', 'KPIs'],
      },
    ],
    Hard: [
      {
        question: 'How would you design a normalized analytical data warehouse schema (Star vs Snowflake schema) to optimize business intelligence reporting speed?',
        category: 'scenario',
        expectedKeywords: ['star schema', 'snowflake schema', 'fact table', 'dimension table', 'denormalization', 'OLAP'],
      },
    ],
  },
};

// Generic Role-Specific Fallbacks
const DEFAULT_ROLE_KEY = 'Full Stack Developer';

/**
 * Generate personalized, explainable questions using:
 * 1. Uploaded resume (projects & skills)
 * 2. Target role
 * 3. Optional Job Description
 * 4. Experience level & Difficulty
 * 5. Exact question count requested
 */
const generatePersonalizedInterviewQuestions = async ({
  resume = null,
  targetRole = 'Full Stack Developer',
  jobDescription = '',
  experienceLevel = 'Entry Level / Fresher',
  difficulty = 'Medium',
  totalQuestions = 5,
}) => {
  const targetCount = Math.max(1, parseInt(totalQuestions, 10) || 5);
  const matchedRoleKey = Object.keys(ROLE_QUESTION_BANKS).find((k) =>
    targetRole.toLowerCase().includes(k.toLowerCase())
  ) || DEFAULT_ROLE_KEY;

  const roleBankForDiff =
    ROLE_QUESTION_BANKS[matchedRoleKey]?.[difficulty] ||
    ROLE_QUESTION_BANKS[matchedRoleKey]?.['Medium'] ||
    ROLE_QUESTION_BANKS[DEFAULT_ROLE_KEY]['Medium'];

  const generatedQuestions = [];

  // Extract candidate profile from resume
  const candidateProjects = (resume?.projects || []).filter((p) => p.title && p.title.length > 2);
  const candidateSkills = (resume?.extractedSkills || []).filter(Boolean);
  const candidateExperience = resume?.workExperience || [];

  let qIndex = 0;

  // -------------------------------------------------------------
  // Slot 1: RESUME PROJECT-BASED QUESTION (If resume contains real projects)
  // NEVER invent a project!
  // -------------------------------------------------------------
  if (candidateProjects.length > 0 && generatedQuestions.length < targetCount) {
    const proj = candidateProjects[0];
    const techMention =
      proj.technologies && proj.technologies.length > 0
        ? ` using ${proj.technologies.slice(0, 3).join(', ')}`
        : '';

    generatedQuestions.push({
      questionId: `q_${Date.now()}_${++qIndex}`,
      questionText: `In your project "${proj.title}"${techMention}, what was your specific technical role, what architectural decisions did you make, and what was the most difficult challenge you solved during implementation?`,
      questionSource: 'resume',
      category: 'project',
      difficulty,
      resumeReference: `Project: "${proj.title}"${techMention}`,
      roleReference: `Target Role: ${targetRole}`,
      jobDescriptionReference: '',
      expectedKeywords: [
        'architecture',
        'challenges',
        'implementation',
        ...(proj.technologies || []).map((t) => t.toLowerCase()),
      ],
    });
  }

  // -------------------------------------------------------------
  // Slot 2: RESUME SKILL-BASED QUESTION (Based on actual skills in resume)
  // -------------------------------------------------------------
  if (candidateSkills.length > 0 && generatedQuestions.length < targetCount) {
    // Pick candidate skill that aligns well or primary skill
    const primarySkill = candidateSkills[0];
    const secondarySkill = candidateSkills[1] || '';

    const skillText = secondarySkill
      ? `Based on your resume experience with ${primarySkill} and ${secondarySkill}, how have you utilized them together in practical applications, and what trade-offs did you encounter regarding performance or maintainability?`
      : `Your resume highlights proficiency in ${primarySkill}. Could you describe a production-grade problem you solved with it and how you structured the code for scalability?`;

    generatedQuestions.push({
      questionId: `q_${Date.now()}_${++qIndex}`,
      questionText: skillText,
      questionSource: 'resume',
      category: 'skills',
      difficulty,
      resumeReference: `Candidate Skill: ${primarySkill}${secondarySkill ? ', ' + secondarySkill : ''}`,
      roleReference: `Target Role: ${targetRole}`,
      jobDescriptionReference: '',
      expectedKeywords: [
        primarySkill.toLowerCase(),
        'performance',
        'scalability',
        'trade-offs',
        'best practices',
      ],
    });
  }

  // -------------------------------------------------------------
  // Slot 3: TARGET ROLE TECHNICAL QUESTION
  // -------------------------------------------------------------
  if (generatedQuestions.length < targetCount && roleBankForDiff.length > 0) {
    const roleQ = roleBankForDiff[0];
    generatedQuestions.push({
      questionId: `q_${Date.now()}_${++qIndex}`,
      questionText: roleQ.question,
      questionSource: 'role',
      category: roleQ.category || 'technical',
      difficulty,
      resumeReference: '',
      roleReference: `Target Role Requirement: ${targetRole}`,
      jobDescriptionReference: '',
      expectedKeywords: roleQ.expectedKeywords || [],
    });
  }

  // -------------------------------------------------------------
  // Slot 4: JOB DESCRIPTION BASED (If provided) OR ROLE SYSTEM DESIGN
  // -------------------------------------------------------------
  if (generatedQuestions.length < targetCount) {
    if (jobDescription && jobDescription.trim().length > 15) {
      // Extract key requirements from JD
      const jdWords = jobDescription
        .split(/\s+/)
        .map((w) => w.replace(/[^a-zA-Z0-9+#]/g, '').trim())
        .filter((w) => w.length > 3);
      const jdSkill = jdWords.find((w) => ['api', 'cloud', 'database', 'security', 'docker', 'python', 'react', 'pipeline', 'sql'].includes(w.toLowerCase())) || 'key requirement';

      generatedQuestions.push({
        questionId: `q_${Date.now()}_${++qIndex}`,
        questionText: `The job description emphasizes expertise in ${jdSkill}. How would you demonstrate competency in this area, and how does your existing background align with this specific requirement?`,
        questionSource: 'job_description',
        category: 'technical',
        difficulty,
        resumeReference: '',
        roleReference: `Target Role: ${targetRole}`,
        jobDescriptionReference: `Job Description Requirement: ${jdSkill}`,
        expectedKeywords: [jdSkill.toLowerCase(), 'experience', 'implementation', 'workflow', 'alignment'],
      });
    } else if (roleBankForDiff.length > 1) {
      const secondRoleQ = roleBankForDiff[1];
      generatedQuestions.push({
        questionId: `q_${Date.now()}_${++qIndex}`,
        questionText: secondRoleQ.question,
        questionSource: 'role',
        category: secondRoleQ.category || 'technical',
        difficulty,
        resumeReference: '',
        roleReference: `Target Role Core Skill: ${targetRole}`,
        jobDescriptionReference: '',
        expectedKeywords: secondRoleQ.expectedKeywords || [],
      });
    }
  }

  // -------------------------------------------------------------
  // Slot 5: BEHAVIORAL / SCENARIO / SECOND PROJECT OR SKILL
  // -------------------------------------------------------------
  if (generatedQuestions.length < targetCount) {
    if (candidateProjects.length > 1) {
      const proj2 = candidateProjects[1];
      generatedQuestions.push({
        questionId: `q_${Date.now()}_${++qIndex}`,
        questionText: `Discuss your project "${proj2.title}". What testing strategy and deployment pipeline did you set up, and what metrics did you use to evaluate its success?`,
        questionSource: 'resume',
        category: 'project',
        difficulty,
        resumeReference: `Project: "${proj2.title}"`,
        roleReference: `Target Role: ${targetRole}`,
        jobDescriptionReference: '',
        expectedKeywords: ['testing', 'deployment', 'pipeline', 'metrics', 'validation'],
      });
    } else {
      generatedQuestions.push({
        questionId: `q_${Date.now()}_${++qIndex}`,
        questionText: `Tell me about a complex technical roadblock or production incident you faced in a past project or academic assignment. What was your systematic methodology for debugging and resolving it?`,
        questionSource: 'mixed',
        category: 'behavioral',
        difficulty,
        resumeReference: '',
        roleReference: `Target Role: ${targetRole}`,
        jobDescriptionReference: '',
        expectedKeywords: ['debugging', 'root cause', 'logs', 'monitoring', 'reproduction', 'prevention'],
      });
    }
  }

  // -------------------------------------------------------------
  // Fill remaining slots if user requested > 5 questions (e.g. 10 questions)
  // -------------------------------------------------------------
  let bankCursor = 2;
  while (generatedQuestions.length < targetCount) {
    if (bankCursor < roleBankForDiff.length) {
      const extraQ = roleBankForDiff[bankCursor++];
      generatedQuestions.push({
        questionId: `q_${Date.now()}_${++qIndex}`,
        questionText: extraQ.question,
        questionSource: 'role',
        category: extraQ.category || 'technical',
        difficulty,
        resumeReference: '',
        roleReference: `Target Role Technical Domain: ${targetRole}`,
        jobDescriptionReference: '',
        expectedKeywords: extraQ.expectedKeywords || [],
      });
    } else if (candidateSkills.length > bankCursor) {
      const extraSkill = candidateSkills[bankCursor++];
      generatedQuestions.push({
        questionId: `q_${Date.now()}_${++qIndex}`,
        questionText: `You have listed ${extraSkill} on your resume. How do you handle debugging, error tracing, and performance profiling when developing with ${extraSkill}?`,
        questionSource: 'resume',
        category: 'skills',
        difficulty,
        resumeReference: `Resume Skill: ${extraSkill}`,
        roleReference: `Target Role: ${targetRole}`,
        jobDescriptionReference: '',
        expectedKeywords: [extraSkill.toLowerCase(), 'debugging', 'profiling', 'performance', 'error handling'],
      });
    } else {
      // General technical problem-solving scenario
      generatedQuestions.push({
        questionId: `q_${Date.now()}_${++qIndex}`,
        questionText: `When preparing for a production release as a ${targetRole}, what checklist and automated testing workflows do you enforce to prevent regressions?`,
        questionSource: 'role',
        category: 'scenario',
        difficulty,
        resumeReference: '',
        roleReference: `Target Role: ${targetRole}`,
        jobDescriptionReference: '',
        expectedKeywords: ['unit tests', 'integration tests', 'ci/cd', 'rollback', 'monitoring', 'staging'],
      });
    }
  }

  // Ensure backwards-compatible .question field is set
  return generatedQuestions.slice(0, targetCount).map((q) => ({
    ...q,
    question: q.questionText,
    answered: false,
    candidateAnswer: null,
    score: null,
  }));
};

/**
 * Optional Gemini generative evaluation helper if GEMINI_API_KEY is configured
 */
const evaluateWithGeminiAPI = async ({ question, candidateAnswer, roleCategory, expectedKeywords }) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;

  try {
    const prompt = `You are a senior technical interviewer evaluating a candidate for the role "${roleCategory}".
Question: "${question}"
Expected Key Concepts: ${expectedKeywords.join(', ')}
Candidate Answer: "${candidateAnswer}"

Evaluate objectively. Return ONLY a valid JSON object matching this structure:
{
  "score": <0-100>,
  "technicalScore": <0-100>,
  "relevanceScore": <0-100>,
  "communicationScore": <0-100>,
  "confidenceScore": <0-100>,
  "feedback": "<concise feedback on the answer>",
  "strengths": ["<strength 1>", "<strength 2>"],
  "weaknesses": ["<area 1>", "<area 2>"],
  "improvementSuggestions": ["<tip 1>", "<tip 2>"]
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });

    if (!response.ok) {
      console.warn(`Gemini API returned status ${response.status}. Falling back to deterministic engine.`);
      return null;
    }

    const data = await response.json();
    const candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (candidateText) {
      const parsed = JSON.parse(candidateText);
      return {
        ...parsed,
        evaluationSource: 'Google Gemini 1.5 Flash (Generative AI)',
        aiProviderNotice: 'Evaluated using Gemini 1.5 Flash',
        matchedKeywords: expectedKeywords.filter(k => candidateAnswer.toLowerCase().includes(k.toLowerCase())),
        missingKeywords: expectedKeywords.filter(k => !candidateAnswer.toLowerCase().includes(k.toLowerCase())),
        missingConcepts: expectedKeywords.filter(k => !candidateAnswer.toLowerCase().includes(k.toLowerCase())),
      };
    }
    return null;
  } catch (err) {
    console.warn('Gemini evaluation notice:', err.message);
    return null;
  }
};

/**
 * Real Answer Evaluation Engine
 * Evaluates:
 * - Technical Score (correctness, depth, domain concepts)
 * - Answer Relevance (actual alignment with question prompt, penalizes off-topic content)
 * - Communication Score (structure, length, fluency, clarity)
 * - AI Confidence Indicator (speech pace WPM, filler word frequency, certainty phrasing)
 * - Overall Question Score (weighted composite from answered content only)
 * - Strengths, Weaknesses, Missing Concepts, Actionable Tips
 */
const evaluateCandidateAnswer = async ({
  question,
  candidateAnswer,
  expectedKeywords = [],
  roleCategory = 'Full Stack',
  durationSeconds = 45,
  speechMetrics = {},
}) => {
  const text = (candidateAnswer || '').trim();
  const lowerAnswer = text.toLowerCase();
  const lowerQuestion = (question || '').toLowerCase();

  // If answer is empty or too short (< 5 chars)
  if (!text || text.length < 5) {
    return {
      score: 0,
      technicalScore: 0,
      relevanceScore: 0,
      communicationScore: 0,
      confidenceScore: 0,
      evaluationSource: 'Deterministic Rule Engine',
      aiProviderNotice: process.env.GEMINI_API_KEY ? 'Gemini configured' : 'API credentials not configured (GEMINI_API_KEY). Using transparent deterministic evaluation engine.',
      matchedKeywords: [],
      missingKeywords: expectedKeywords,
      feedback: 'No answer was provided or the answer was too brief to evaluate.',
      strengths: [],
      weaknesses: ['Response was missing or incomplete.'],
      missingConcepts: expectedKeywords,
      improvementSuggestions: ['Provide a complete spoken or written explanation addressing the prompt.'],
      tips: ['Structure your response with technical concepts and specific examples.'],
      grammarSuggestions: [],
    };
  }

  // Attempt Generative AI evaluation if configured
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    const geminiResult = await evaluateWithGeminiAPI({ question, candidateAnswer: text, roleCategory, expectedKeywords });
    if (geminiResult) {
      return geminiResult;
    }
  }

  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // 1. Keyword & Technical Concept Matching
  const matchedKeywords = [];
  const missingKeywords = [];

  expectedKeywords.forEach((kw) => {
    if (lowerAnswer.includes(kw.toLowerCase())) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  });

  const keywordRatio =
    expectedKeywords.length > 0 ? matchedKeywords.length / expectedKeywords.length : 0.6;

  // Technical Score calculation (0 - 100)
  let technicalScore = Math.round(40 + keywordRatio * 50);
  if (wordCount >= 50 && matchedKeywords.length >= 2) technicalScore += 8;
  if (wordCount < 20) technicalScore -= 15;
  technicalScore = Math.min(Math.max(technicalScore, 20), 98);

  // 2. Answer Relevance Score (0 - 100)
  // Checks if the user actually addressed the question rather than random text
  const questionWords = lowerQuestion
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ''))
    .filter((w) => w.length > 3 && !['what', 'when', 'where', 'which', 'explain', 'describe', 'your', 'with', 'from', 'have'].includes(w));

  const relevantWordMatches = questionWords.filter((qw) => lowerAnswer.includes(qw)).length;
  const questionRelevanceRatio =
    questionWords.length > 0 ? relevantWordMatches / questionWords.length : 0.5;

  let relevanceScore = Math.round(45 + questionRelevanceRatio * 35 + keywordRatio * 20);
  // Penalty for pure repetition or generic filler statements
  if (wordCount < 15 && keywordRatio === 0) relevanceScore = Math.min(relevanceScore, 30);
  relevanceScore = Math.min(Math.max(relevanceScore, 20), 98);

  // 3. Communication Score (0 - 100)
  let communicationScore = 70;
  if (wordCount >= 30 && wordCount <= 160) communicationScore += 18;
  else if (wordCount < 15) communicationScore -= 25;
  else if (wordCount > 250) communicationScore -= 5; // rambling penalty

  // Sentence capitalization & concluding punctuation
  if (/^[A-Z]/.test(text)) communicationScore += 4;
  if (text.endsWith('.') || text.endsWith('!')) communicationScore += 4;
  communicationScore = Math.min(Math.max(communicationScore, 30), 98);

  // 4. AI Confidence Indicator (0 - 100)
  // Transparently calculated from measurable factors: pace, fillers, certainty markers
  let confidenceScore = 75;
  const fillers = ['um', 'uh', 'like', 'i think', 'maybe', 'not sure', 'i guess', 'basically'];
  let fillerCount = 0;
  fillers.forEach((f) => {
    const matches = lowerAnswer.split(f).length - 1;
    fillerCount += matches;
  });

  confidenceScore -= Math.min(fillerCount * 5, 25);

  const certaintyPhrases = ['i implemented', 'architected', 'specifically', 'the primary reason', 'for example', 'in production'];
  certaintyPhrases.forEach((cp) => {
    if (lowerAnswer.includes(cp)) confidenceScore += 5;
  });

  // Factor in speech duration & speaking pace if available
  if (durationSeconds > 5 && wordCount > 0) {
    const wpm = Math.round((wordCount / durationSeconds) * 60);
    if (wpm >= 110 && wpm <= 160) confidenceScore += 6; // optimal cadence
    else if (wpm < 80 || wpm > 190) confidenceScore -= 8;
  }

  confidenceScore = Math.min(Math.max(confidenceScore, 35), 96);

  // 5. Overall Composite Score (from answered question)
  const overallScore = Math.round(
    technicalScore * 0.45 + relevanceScore * 0.25 + communicationScore * 0.20 + confidenceScore * 0.10
  );

  // 6. Strengths, Weaknesses & Actionable Recommendations
  const strengths = [];
  const weaknesses = [];
  const tips = [];

  if (technicalScore >= 75) {
    strengths.push('Demonstrated solid understanding of technical terminology and expected concepts.');
  } else {
    weaknesses.push('Could incorporate more deep-dive technical mechanisms and concrete trade-offs.');
  }

  if (relevanceScore >= 75) {
    strengths.push('Directly addressed the core of the interview prompt with relevant context.');
  } else {
    weaknesses.push('Answer drifted slightly from the specific question asked.');
  }

  if (fillerCount === 0 && wordCount >= 30) {
    strengths.push('Articulate and assertive verbal communication without noticeable filler words.');
  } else if (fillerCount > 3) {
    weaknesses.push(`Noticeable filler words detected (${fillerCount} instances).`);
  }

  if (missingKeywords.length > 0) {
    tips.push(`Incorporate domain concepts: ${missingKeywords.slice(0, 3).join(', ')}.`);
  }
  if (wordCount < 30) {
    tips.push('Expand your explanation using the STAR method: Situation, Task, Action, Result.');
  } else {
    tips.push('Discussing alternative edge cases or trade-offs demonstrates senior-level maturity.');
  }

  const feedback =
    overallScore >= 80
      ? 'Strong technical answer! You articulated key concepts with clarity and structural depth.'
      : overallScore >= 60
      ? 'Good foundational response. Adding more specific architectural examples and terminology will strengthen your answer.'
      : 'Response lacked sufficient technical depth and specificity for the target role requirements.';

  return {
    score: overallScore,
    technicalScore,
    relevanceScore,
    communicationScore,
    confidenceScore,
    evaluationSource: 'Deterministic Rule Engine',
    aiProviderNotice: process.env.GEMINI_API_KEY ? 'Gemini configured' : 'API credentials not configured (GEMINI_API_KEY). Using transparent deterministic evaluation engine.',
    matchedKeywords,
    missingKeywords,
    feedback,
    strengths,
    weaknesses,
    missingConcepts: missingKeywords,
    improvementSuggestions: tips,
    tips,
    grammarSuggestions: wordCount < 20 ? ['Elaborate with complete sentences and specific code/architecture examples.'] : [],
  };
};

module.exports = {
  ROLE_QUESTION_BANKS,
  generatePersonalizedInterviewQuestions,
  evaluateCandidateAnswer,
};
