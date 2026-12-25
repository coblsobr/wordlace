// Groups of related words for achievements like "find 100 animals". Only the
// words in the game's word list matter; anything else here is simply never matched.

const list = (s: string) => new Set(s.trim().split(/\s+/));

/** Adds plain plurals, so CATS counts as an animal too. */
const plural = (s: string) => {
  const out = list(s);
  for (const w of [...out]) out.add(/(s|x|z|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);
  return out;
};

export const THEMES = {
  animals: plural(`ant ape asp ass bat bear beaver bee beetle bird bison boa boar bug bull bunny calf camel cat cattle chick
    chimp clam cobra cod colt cow coyote crab crane crow cub deer doe dog donkey dove duck eagle eel elk emu ewe falcon fawn
    ferret finch fish flea fly foal fox frog gator gecko gerbil gnat gnu goat goose gorilla gull hamster hare hawk hen heron hog
    hornet horse hound hyena ibex jackal jay kangaroo kid kitten koala lamb lark lemur leopard lion lizard llama lobster loon
    louse lynx mare mink mite mole monkey moose moth mouse mule newt ocelot octopus orca oriole oryx osprey ostrich otter owl ox
    oyster panda panther parrot perch pig pigeon pike pony poodle porpoise possum prawn puma pup puppy python quail rabbit
    raccoon ram rat raven rhino robin rodent rooster salmon sardine seal serpent shark sheep shrew shrimp skunk sloth slug snail
    snake sow sparrow spider squid squirrel stag stallion starling stoat stork swan swine tern terrier tick tiger toad tortoise
    trout tuna turkey turtle viper vole vulture walrus wasp weasel whale wolf wombat worm wren yak zebra mice geese oxen`),
  food: plural(`almond apple apricot bacon bagel banana bean beef beet berry biscuit bread brie broth bun burger butter cake candy
    caramel carrot cereal cheese cherry chili chip chocolate cocoa cookie corn crab cracker cream crepe crust curry custard date
    dessert dip donut dough egg feta fig fish fries fruit fudge garlic grape gravy ham honey hotdog jam jelly kale kebab lamb
    leek lemon lentil lime loaf lobster mango maple mayo meal meat melon mint muffin mustard mutton nacho noodle nut oat olive
    omelet onion orange pancake pasta pastry pate pea peach pear pecan pepper pickle pie pita pizza plum popcorn pork potato
    pretzel prune pudding radish raisin ravioli relish rib rice roast roll salad salami salmon salsa salt sauce sausage scone
    snack soda soup spice spinach steak stew sugar sushi syrup taco tart tea toast toffee tomato treat tuna turnip veal waffle
    walnut wheat yam yogurt ale beer cider rum wine milk juice coffee cola latte`),
  colors: list(`red blue green gold golden silver tan teal pink black white gray grey brown orange yellow purple violet indigo
    maroon crimson scarlet rose ruby olive lime navy aqua cyan magenta beige cream ivory amber coral peach plum lilac lavender
    mauve rust sepia ochre umber jade emerald azure cobalt bronze copper khaki salmon turquoise ebony tawny hazel`),
  sea: plural(`sea ocean sail sailor oar port tide ship boat mast reef shore sand wave hull keel bay cove anchor helm crew net
    buoy raft canoe kayak ferry barge yacht dock pier deck stern bow captain pirate surf beach coast coral shell whale seal
    shark island isle lagoon fleet navy rudder rope knot marina harbor salt eel tuna cod crab squid brine liner cruise oarsman
    strait sound swell foam spray submarine lighthouse mermaid starfish`),
  money: list(`cash coin coins dime dimes cent cents mint loan loans rent rents bill bills debt debts tax taxes fee fees pay
    pays paid gold toll tolls price prices priced cost costs sale sales sell sells buy buys lend lends owe owes owed bank banks
    banker save saves saved spend spends spent rich poor deal deals trade trades trader store stores money penny pennies nickel
    dollar dollars euro euros peso pesos pound pounds yen salary wage wages earn earns earned profit budget wealth lease leases
    refund tip tips tipped bid bids ante bet bets invest interest credit debit worth value wallet purse`),
  space: plural(`star sun moon mars earth venus saturn pluto comet orbit nova lunar solar planet galaxy meteor asteroid alien
    rocket crater ring space cosmos eclipse astronaut titan stellar astral nebula universe satellite probe lander rover shuttle
    telescope lens dust light ray void sky`),
  tales: plural(`king queen knight lord lady prince princess dragon elf ogre troll witch castle sword moat crown throne gnome fairy
    giant lair lore tale hero quest myth spell wand gold hoard maid page lance steed armor arrow axe baron bard beast bow cape
    cave cloak curse demon den dwarf fable fang fey forest ghoul goblin grail hag helm imp inn jewel jester legend mage magic
    maiden medal mead noble oracle orc peasant potion raven realm riddle ring robe rogue royal rune saint scroll shield siren
    squire staff stone tower treasure unicorn villain wizard wolf elves sire tiara`),
  spooky: plural(`bat ghost witch tomb bone grave skull rat dead die doom fear scare eerie moan wail fog evil fiend gore coffin
    crypt mummy web hex owl gory slain demon devil dread haunt scream blood monster vampire zombie ghoul goblin raven spider
    death dark night curse creep creepy horror terror corpse shroud spirit specter omen lair fang claw slime spook reaper
    scythe slay slayer morgue decay rot shriek howl beast toad cauldron potion mask candy treat trick pumpkin cat moon ash`),
} as const;

/** Words you'd rather your gran didn't hear. */
export const RUDE = list(`ass asses arse arses shit shits shitty crap craps crappy damn damns damned hell piss pissed pisses tit tits
  fuck fucks fucked fucker bitch bitches bitchy dick dicks cock cocks prick pricks bastard bastards turd turds fart farts farted
  bum bums butt butts poo poos poop poops pee pees balls bollocks wank wanker slut sluts whore whores boob boobs snot bugger
  bloody screw screwed`);

const PAIRS = `hot/cold hot/ice wet/dry big/small big/little old/new old/young sad/glad sad/happy rise/set rise/fall gain/loss lost/won
  lose/win loss/win near/far top/bottom day/night sun/moon sea/land east/west north/south man/woman men/women son/daughter cat/dog
  cats/dogs war/peace salt/pepper love/hate life/death live/die alive/dead ask/tell buy/sell push/pull give/take start/stop start/end
  first/last least/most less/more high/low tall/short rich/poor hard/soft hard/easy late/early late/soon open/shut open/close
  clean/dirty neat/messy mean/nice real/fake true/false lead/trail head/tail heads/tails heel/toe heads/toes sit/stand rest/work rest/toil
  ascend/descend earn/spend earn/lose save/spend lend/owe boy/girl king/queen sire/dame dad/mom dads/moms father/mother uncle/aunt nephew/niece
  add/subtract melt/freeze wake/sleep laugh/cry smile/frown heal/harm heal/hurt help/harm hero/villain host/guest ice/fire
  air/land inner/outer inside/outside left/right light/dark light/heavy lit/dark lean/fat thin/fat thin/thick slim/fat loud/quiet
  many/few male/female mend/tear mend/break past/future past/present raise/lower send/receive in/out sink/swim sink/rise sin/virtue
  sink/float slow/fast sour/sweet tame/wild tense/loose tight/loose then/now there/here teach/learn trap/free town/city plain/fancy
  rain/shine rain/sun sane/mad sane/insane single/double solid/liquid stale/fresh all/none ally/enemy ally/foe pal/foe foe/friend
  bad/good best/worst good/evil angel/devil lamb/lion hare/tortoise gold/silver hit/miss home/away master/slave cop/robber
  tea/coffee read/write real/unreal tie/untie seal/unseal seat/unseat do/undo able/unable rare/common raw/cooked naked/dressed
  even/odd dull/sharp dull/bright dim/bright dim/lit short/long deep/shallow wide/narrow arid/wet arid/damp stone/paper`;

export const OPPOSITES: [string, string][] = PAIRS.trim().split(/\s+/).map((p) => p.split('/') as [string, string]);
