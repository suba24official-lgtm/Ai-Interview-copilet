/**
 * Speech Analysis Service
 * Evaluates speech transcripts for filler words, speaking pace (WPM),
 * confidence scores, and clarity indicators.
 */

const FILLER_WORDS = [
  'um',
  'uh',
  'er',
  'ah',
  'like',
  'you know',
  'actually',
  'basically',
  'literally',
  'sort of',
  'kind of',
  'i mean',
  'right',
  'honestly',
  'so yeah',
];

const analyzeSpeech = (transcript, durationSeconds = 60) => {
  if (!transcript || typeof transcript !== 'string') {
    return {
      wordCount: 0,
      speakingSpeedWpm: 0,
      fillerWordsCount: 0,
      fillerWordsList: [],
      confidenceScore: 70,
      clarityScore: 70,
      paceRating: 'Normal',
      summary: 'No speech audio or transcript was detected.',
    };
  }

  const cleanText = transcript.trim();
  const words = cleanText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // Calculate words per minute (WPM)
  const durationMinutes = Math.max(durationSeconds / 60, 0.2); // avoid divide by zero
  const rawWpm = Math.round(wordCount / durationMinutes);
  const speakingSpeedWpm = Math.min(Math.max(rawWpm, 0), 250);

  // Evaluate Pace
  let paceRating = 'Optimal (120-160 WPM)';
  let paceScore = 90;
  if (speakingSpeedWpm < 100) {
    paceRating = 'Slightly Slow (< 100 WPM)';
    paceScore = 75;
  } else if (speakingSpeedWpm > 170) {
    paceRating = 'Fast (> 170 WPM)';
    paceScore = 80;
  }

  // Detect filler words
  const lowerText = cleanText.toLowerCase();
  const detectedFillers = [];
  let fillerCount = 0;

  FILLER_WORDS.forEach((filler) => {
    // Regex for whole word/phrase match
    const regex = new RegExp(`\\b${filler}\\b`, 'gi');
    const matches = lowerText.match(regex);
    if (matches && matches.length > 0) {
      fillerCount += matches.length;
      detectedFillers.push({
        word: filler,
        count: matches.length,
      });
    }
  });

  // Calculate Filler Ratio (fillers per 100 words)
  const fillerRatio = wordCount > 0 ? (fillerCount / wordCount) * 100 : 0;

  // Calculate Confidence Score (0-100)
  // Higher fillers reduce confidence; optimal pace increases confidence; length also affects confidence
  let confidenceScore = 88;
  if (fillerRatio > 10) confidenceScore -= 30;
  else if (fillerRatio > 5) confidenceScore -= 18;
  else if (fillerRatio > 2) confidenceScore -= 8;

  if (wordCount < 15) confidenceScore -= 20; // Too brief
  if (speakingSpeedWpm < 80) confidenceScore -= 10;

  confidenceScore = Math.min(Math.max(Math.round(confidenceScore), 35), 98);

  // Clarity score based on average sentence length and fillers
  const sentences = cleanText.split(/[.!?]+/).filter(Boolean);
  const avgSentenceLength = sentences.length > 0 ? wordCount / sentences.length : wordCount;
  let clarityScore = 85;
  if (avgSentenceLength > 35) clarityScore -= 15; // Run-on sentences
  if (fillerCount > 5) clarityScore -= 12;
  clarityScore = Math.min(Math.max(Math.round(clarityScore), 40), 96);

  // Suggestions
  const tips = [];
  if (fillerCount > 3) {
    tips.push(`Reduce filler words such as "${detectedFillers.slice(0, 2).map((f) => f.word).join('", "')}". Take brief 1-second pauses instead.`);
  }
  if (speakingSpeedWpm > 165) {
    tips.push('Pace yourself slightly slower so interviewers can follow complex technical explanations.');
  } else if (speakingSpeedWpm < 100 && wordCount > 20) {
    tips.push('Try to maintain an energetic cadence around 130-150 words per minute.');
  }
  if (wordCount < 25) {
    tips.push('Expand your explanation using the STAR method (Situation, Task, Action, Result) with specific real-world examples.');
  }

  return {
    wordCount,
    speakingSpeedWpm,
    fillerWordsCount: fillerCount,
    fillerWordsList: detectedFillers,
    confidenceScore,
    clarityScore,
    paceRating,
    improvementTips: tips,
  };
};

module.exports = {
  analyzeSpeech,
  FILLER_WORDS,
};
