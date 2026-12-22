// The achievement that unlocks each theme (all but the original): its name and what to do. The
// checks are in server/src/achievements.ts; the words are here so the app can always say how to
// unlock a theme, even when it can't reach the server.
export const THEME_UNLOCKS: Record<string, { name: string; description: string }> = {
  circus: { name: 'Go big', description: 'Find 25 words on a 5×5 board.' },
  groovy: { name: 'Far out', description: 'Score 40 points on a 5×5 board.' },
  deco: { name: 'High society', description: 'Find four words of 6+ letters on a 5×5 board.' },
  manuscript: { name: 'Illuminated', description: 'Find a word of 8+ letters on a 5×5 board.' },
  silent: { name: 'Not a word wrong', description: 'Find 20 words on a 5×5 board without a single wrong try.' },
  synthwave: { name: 'Outrun the clock', description: 'Find 15 words on a 1:30 board.' },
  arcade: { name: 'Insert coin', description: 'Score 20 points on a 1:30 board.' },
  western: { name: 'High noon', description: 'Find four words in the first 15 seconds of a 1:30 board.' },
  steampunk: { name: 'Clockwork', description: 'Never go 15 seconds without a new word on a 1:30 board.' },
  chalk: { name: 'Pop quiz', description: 'Find five words of 5+ letters on a 1:30 board.' },
  terminal: { name: 'No bugs', description: 'Find 12 words on a 1:30 board without a single wrong try.' },
  tiki: { name: 'Island time', description: 'Find 60 words on a 5×5 board. Any timer, even none.' },
  retropc: { name: 'No error messages', description: 'Find 30 words with no wrong tries. Any timer, even none.' },
  pocket: { name: 'Batteries not included', description: 'Find 10 or more words on 50 random boards with a timer.' },
  scrapbook: { name: 'Bits and pieces', description: 'Find 12 words in all four: 4×4 and 5×5, each at 1:30 and 3:00.' },
  comic: { name: 'KAPOW!', description: 'Find six words within 10 seconds.' },
  diner: { name: 'The full menu', description: 'Find five words each of 3, 4 and 5 letters on one board.' },
  haunted: { name: 'Thirteenth floor', description: 'Find a spooky word, like GHOST or BAT, on 13 boards.' },
  airmail: { name: 'Rain or shine', description: 'Play the daily board 14 days in a row.' },
};
