import type { CharacterRole } from "@/components/character-table";

export type AchievementDef = {
  id: string;
  titleEn: string;
  titleTa: string;
  descEn: string;
  descTa: string;
  xp: number;
  icon: string;
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "first_sow",
    titleEn: "First Sowing",
    titleTa: "முதல் விதைப்பு",
    descEn: "Complete your first Pallanguzhi match in any mode.",
    descTa: "எந்த வகையிலும் உங்கள் முதல் பல்லாங்குழி ஆட்டத்தை முடிக்கவும்.",
    xp: 40,
    icon: "🌱",
  },
  {
    id: "first_victory",
    titleEn: "Courtyard Victor",
    titleTa: "திண்ணை வெற்றியாளர்",
    descEn: "Win a match against Ammachi or an online opponent.",
    descTa: "அம்மாச்சி அல்லது இணைய எதிராளியை வெல்லுங்கள்.",
    xp: 60,
    icon: "🏆",
  },
  {
    id: "bountiful_harvest",
    titleEn: "Bountiful Harvest",
    titleTa: "வளமான அறுவடை",
    descEn: "Capture 45 or more seeds in a single match.",
    descTa: "ஒரே ஆட்டத்தில் 45 அல்லது அதற்கு மேற்பட்ட விதைகளைப் பிடிக்கவும்.",
    xp: 80,
    icon: "🌾",
  },
  {
    id: "three_streak",
    titleEn: "Golden Streak",
    titleTa: "தங்க வெற்றித் தொடர்",
    descEn: "Win 3 matches in a row.",
    descTa: "தொடர்ந்து 3 ஆட்டங்களில் வெற்றி பெறுங்கள்.",
    xp: 100,
    icon: "✨",
  },
  {
    id: "seed_keeper",
    titleEn: "Manjadi Keeper",
    titleTa: "மஞ்சாடி காப்பாளர்",
    descEn: "Capture 250 lifetime seeds across matches.",
    descTa: "மொத்தமாக 250 விதைகளைப் பிடிக்கவும்.",
    xp: 120,
    icon: "🪔",
  },
  {
    id: "sabai_duelist",
    titleEn: "Sabai Challenger",
    titleTa: "சபை வீரர்",
    descEn: "Complete an online 1v1 or private room match.",
    descTa: "இணைய 1v1 அல்லது தனி அறை ஆட்டத்தை முடிக்கவும்.",
    xp: 90,
    icon: "🤝",
  },
];

export type LeaderboardEntry = {
  id: string;
  name: string;
  character: CharacterRole;
  xp: number;
  wins: number;
  matches: number;
  seedsCaptured: number;
};

export const HERITAGE_LEADERBOARD: LeaderboardEntry[] = [
  { id: "lb-1", name: "Meenakshi Sundaram", character: "ammachi", xp: 1840, wins: 24, matches: 29, seedsCaptured: 1120 },
  { id: "lb-2", name: "Karthikeyan R.", character: "male", xp: 1520, wins: 19, matches: 25, seedsCaptured: 940 },
  { id: "lb-3", name: "Anitha Devi", character: "female", xp: 1290, wins: 17, matches: 22, seedsCaptured: 845 },
  { id: "lb-4", name: "Senthil Nathan", character: "male", xp: 980, wins: 13, matches: 19, seedsCaptured: 690 },
  { id: "lb-5", name: "Kavitha Mani", character: "female", xp: 760, wins: 10, matches: 15, seedsCaptured: 515 },
  { id: "lb-6", name: "Paati Lakshmi", character: "ammachi", xp: 620, wins: 8, matches: 12, seedsCaptured: 420 },
];

export function computeLevel(xp: number): { level: number; current: number; needed: number; title: string } {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 80)) + 1;
  const baseXp = Math.pow(level - 1, 2) * 80;
  const nextXp = Math.pow(level, 2) * 80;
  const titles = [
    "Village Novice",
    "Courtyard Sower",
    "Manjadi Keeper",
    "Pasu Strategist",
    "Teakwood Master",
    "Sangam Champion",
  ];
  const title = titles[Math.min(titles.length - 1, Math.floor((level - 1) / 2))];
  return { level, current: xp - baseXp, needed: Math.max(80, nextXp - baseXp), title };
}

export const TOURNAMENTS = [
  {
    id: "sangam-weekend",
    titleEn: "Margazhi Heritage Cup",
    titleTa: "மார்கழி பாரம்பரிய கோப்பை",
    formatEn: "8-Player Single Elimination · Traditional 5-Seed",
    formatTa: "8-வீரர் நேரடி போட்டி · 5-விதை விதி",
    status: "Open (Free Entry)",
    prizeEn: "Sangam Champion Badge + 250 XP",
    prizeTa: "சங்கம் சாம்பியன் பட்டம் + 250 XP",
  },
  {
    id: "ammachi-gauntlet",
    titleEn: "Ammachi's Courtyard Trial",
    titleTa: "அம்மாச்சி சவால்",
    formatEn: "Solo Ranked · Defeat Hard & Expert AI",
    formatTa: "தனிநபர் சவால் · கடின மற்றும் நிபுணர் நிலை",
    status: "Active Weekly",
    prizeEn: "Teakwood Master Badge + 150 XP",
    prizeTa: "தேக்குமர நிபுணர் பட்டம் + 150 XP",
  },
];
