export interface DailyQuestion {
  id: number;
  question: string;
  category: string;
}

export const DAILY_QUESTIONS: DailyQuestion[] = [
  { id: 1, question: "What is your favorite memory of us together?", category: "Romance" },
  { id: 2, question: "What was the exact moment you knew you loved me?", category: "Romance" },
  { id: 3, question: "If we could teleport anywhere in the world right now, where would we go?", category: "Dreams" },
  { id: 4, question: "What small thing do I do that always makes you smile?", category: "Sweet" },
  { id: 5, question: "What is your favorite song that reminds you of us?", category: "Memories" },
  { id: 6, question: "What are you most looking forward to when we reunite?", category: "Future" },
  { id: 7, question: "What is a funny habit of mine that you secretly adore?", category: "Playful" },
  { id: 8, question: "What is one dream you want us to accomplish together in the next 5 years?", category: "Future" },
  { id: 9, question: "If we had an entire weekend with no phones or distractions, how would we spend it?", category: "Intimacy" },
  { id: 10, question: "What was your very first impression of me?", category: "Memories" },
  { id: 11, question: "What comfort food would you make for me right now if you could?", category: "Sweet" },
  { id: 12, question: "What is the best piece of advice anyone ever gave you about love?", category: "Wisdom" },
  { id: 13, question: "What is something new you'd love for us to try together?", category: "Adventure" },
  { id: 14, question: "How do you feel most loved by me?", category: "Love Language" },
  { id: 15, question: "What movie or show best represents our love story?", category: "Fun" },
  { id: 16, question: "What is a scent, sound, or place that immediately makes you think of me?", category: "Memories" },
  { id: 17, question: "If you could tell me one secret you haven't told me yet, what would it be?", category: "Intimacy" },
  { id: 18, question: "What is your favorite physical feature of mine?", category: "Playful" },
  { id: 19, question: "What has being long distance taught you about our relationship?", category: "Growth" },
  { id: 20, question: "What are three words that perfectly describe our bond?", category: "Romance" },
];

export function getTodayDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodaysQuestion(): DailyQuestion {
  const d = new Date();
  const dayOfYear = Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24));
  const index = dayOfYear % DAILY_QUESTIONS.length;
  return DAILY_QUESTIONS[index];
}
