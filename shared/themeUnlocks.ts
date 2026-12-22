// The achievement that unlocks each theme (all but the original): its name and what to do. The
// checks are in server/src/achievements.ts; the words are here so the app can always say how to
// unlock a theme, even when it can't reach the server.
export const THEME_UNLOCKS: Record<string, { name: string; description: string }> = {
  circus: { name: 'Go big', description: 'Find 25 words on a 5×5 board.' },
  groovy: { name: 'Far out', description: 'Score 40 points on one board.' },
  deco: { name: 'High society', description: 'Find 7 words on one board, all of them 5+ letters.' },
  manuscript: { name: 'Illuminated', description: 'Find a word of 8+ letters. Any board, any timer, even none.' },
  silent: { name: 'Seen and not heard', description: 'Find a word with a silent letter, like KNEE or LAMB, on 5 boards.' },
  synthwave: { name: 'Outrun the clock', description: 'Find 15 words on a 1:30 board.' },
  arcade: { name: 'Insert coin', description: 'Score 2,500 points in all.' },
  western: { name: 'High noon', description: 'Find four words in the first 15 seconds, 5 times.' },
  steampunk: { name: 'Clockwork', description: 'Find the same number of words (4+) in all 3 minutes.' },
  chalk: { name: 'Pop quiz', description: 'Find a word of 7+ letters on 5 boards.' },
  terminal: { name: 'Hacked it', description: "Find 50% of a board's words in a 3:00 game." },
  tiki: { name: 'Island time', description: 'Find 60 words on a 5×5 board. Any timer, even none.' },
  retropc: { name: 'No error messages', description: 'Find 30 words, no wrong tries, 3 times. Any timer or none.' },
  pocket: { name: 'Batteries not included', description: 'Find 10 or more words on 50 random boards with a timer.' },
  scrapbook: { name: 'Bits and pieces', description: 'Find 10 words on one board, no two starting with the same letter.' },
  comic: { name: 'KAPOW!', description: 'Find 15 words on one board, all of them 3 letters long.' },
  diner: { name: 'The full menu', description: 'Find a food or drink, like PIE or TEA, on 20 boards.' },
  haunted: { name: 'Thirteenth floor', description: 'Find a spooky word, like GHOST or BAT, on 13 boards.' },
  airmail: { name: 'Rain or shine', description: 'Play the daily board 14 days in a row.' },
};
