// Groups of related words for the "find three animals on one board" achievements. Only the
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
  body: plural(`ankle arm artery back beard belly bone brain breast brow calf cheek chest chin ear elbow eye eyelid eyebrow face
    finger fist foot forehead gland groin gum gut hair hand head heart heel hip jaw joint kidney knee knuckle leg limb lip liver
    lung mouth muscle nail navel neck nerve nose nostril palm pore rib scalp shin shoulder skin skull spine spleen stomach sole
    temple tendon thigh throat thumb toe toenail tongue tooth torso trunk vein waist wrist feet teeth ass arse butt bum`),
  colors: list(`red blue green gold golden silver tan teal pink black white gray grey brown orange yellow purple violet indigo
    maroon crimson scarlet rose ruby olive lime navy aqua cyan magenta beige cream ivory amber coral peach plum lilac lavender
    mauve rust sepia ochre umber jade emerald azure cobalt bronze copper khaki salmon turquoise ebony tawny hazel`),
  family: plural(`aunt baby bride brother child cousin dad daddy daughter father gran grandma grandpa granny groom heir husband
    kin mama mom mommy mother mum nana nephew niece papa parent pop sibling sis sister sire son spouse twin uncle wife kid
    children wives clan`),
  weather: list(`rain rains rainy rained hail hails sleet snow snows snowy sun sunny suns wind winds windy storm storms stormy
    mist mists misty fog foggy ice icy gale gales gust gusts gusty cloud clouds cloudy thunder lightning tornado drizzle
    downpour frost frosty freeze heat hot cold cool warm humid dew damp wet dry arid breeze breezy season monsoon sunset
    sunrise rainbow tide flood drought chill chilly haze hazy`),
  sea: plural(`sea ocean sail sailor oar port tide ship boat mast reef shore sand wave hull keel bay cove anchor helm crew net
    buoy raft canoe kayak ferry barge yacht dock pier deck stern bow captain pirate surf beach coast coral shell whale seal
    shark island isle lagoon fleet navy rudder rope knot marina harbor salt eel tuna cod crab squid brine liner cruise oarsman
    strait sound swell foam spray submarine lighthouse mermaid starfish`),
  clothes: plural(`apron belt bib blouse bonnet boot bow bra brief cap cape cloak clog coat collar corset denim dress gown glove
    hat heel helmet hood hose jacket jean jersey kilt lace loafer mitten pant parka pocket polo robe sandal sari sash scarf shawl
    shirt shoe short skirt sleeve slip slipper sneaker sock stocking suit sweater tie tights toga top trousers trunk tunic
    turban tux tuxedo veil vest visor wig ring tiara button zipper hem cuff lapel seam`),
  money: list(`cash coin coins dime dimes cent cents mint loan loans rent rents bill bills debt debts tax taxes fee fees pay
    pays paid gold toll tolls price prices priced cost costs sale sales sell sells buy buys lend lends owe owes owed bank banks
    banker save saves saved spend spends spent rich poor deal deals trade trades trader store stores money penny pennies nickel
    dollar dollars euro euros peso pesos pound pounds yen salary wage wages earn earns earned profit budget wealth lease leases
    refund tip tips tipped bid bids ante bet bets invest interest credit debit worth value wallet purse`),
  music: plural(`note tune song band drum horn lute lyre harp sing singer tone rap beat bass alto tenor solo duet trio chord
    piano opera hymn carol choir cello viola violin flute oboe organ guitar banjo bugle tuba trumpet trombone clarinet fiddle
    bell gong chant chorus rhythm melody lyric ballad blues jazz soul rock metal punk disco dance tango waltz polka aria sonata
    concert record radio stereo sheet scale key sharp flat major minor pitch tempo bar rest encore anthem ditty croon hum`),
  home: plural(`attic bath bed bedroom bench blind bowl broom carpet ceiling cellar chair chimney closet couch counter cup
    curtain cushion den desk dish door drain drape drawer dresser faucet fence floor foyer fork freezer garage garden gate hall
    heater home house hut iron key kitchen knife lamp latch lid light linen lock mat mattress mirror mop oven pan pantry patio
    pillow plate pool porch pot quilt railing roof room rug seat shed sheet shelf shower shutter sink sofa spoon stair step
    stool stove table tap tile toaster toilet towel tray tub vase vent wall window crib stereo`),
  tools: plural(`awl axe bit blade bolt chisel clamp crane crowbar drill file gear glue hammer hoe jack ladder lathe lever mallet
    nail nut paint pick plane pliers pump punch rake ratchet rivet rope rule ruler sander saw screw screwdriver shears shovel
    sickle sledge spade spanner staple stapler tape tool trowel vise wedge wheel winch wire wrench tongs needle pin tack level
    lens`),
  space: plural(`star sun moon mars earth venus saturn pluto comet orbit nova lunar solar planet galaxy meteor asteroid alien
    rocket crater ring space cosmos eclipse astronaut titan stellar astral nebula universe satellite probe lander rover shuttle
    telescope lens dust light ray void sky`),
  time: plural(`day hour year noon night week date time month era eon age late soon then now minute second dawn dusk morning evening
    today tonight decade century season spring summer autumn winter clock alarm past future early instant moment once later
    midnight sunrise sunset yearly daily annual after before since until tardy timer eve morn`),
  numbers: list(`one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty sixty ninety hundred
    thousand million dozen half quarter third tenth ninth eighth seventh sixth fifth fourth first second zero single double
    triple pair trio tens ones twos sixes nines fives score nil`),
  plants: plural(`acorn aloe alder ash aspen aster azalea bark bean berry birch bloom blossom branch briar bud bulb bush cactus
    cane cedar clover corn crop daisy elm fern fir flora flower forest garden grain grass grove hay hedge herb holly ivy kelp
    lawn leaf lichen lilac lily linden lotus maple meadow mint moss nettle oak oat orchid palm pansy peony petal pine plant pod
    poplar poppy reed root rose rye sap sapling seed shoot shrub sod sprout stalk stem stump teak thistle thorn tree trunk tulip
    turnip twig vine violet weed wheat willow wood wort leaves nut`),
  tales: plural(`king queen knight lord lady prince princess dragon elf ogre troll witch castle sword moat crown throne gnome fairy
    giant lair lore tale hero quest myth spell wand gold hoard maid page lance steed armor arrow axe baron bard beast bow cape
    cave cloak curse demon den dwarf fable fang fey forest ghoul goblin grail hag helm imp inn jewel jester legend mage magic
    maiden medal mead noble oracle orc peasant potion raven realm riddle ring robe rogue royal rune saint scroll shield siren
    squire staff stone tower treasure unicorn villain wizard wolf elves sire tiara`),
  spooky: plural(`bat ghost witch tomb bone grave skull rat dead die doom fear scare eerie moan wail fog evil fiend gore coffin
    crypt mummy web hex owl gory slain demon devil dread haunt scream blood monster vampire zombie ghoul goblin raven spider
    death dark night curse creep creepy horror terror corpse shroud spirit specter omen lair fang claw slime spook reaper
    scythe slay slayer morgue decay rot shriek howl beast toad cauldron potion mask candy treat trick pumpkin cat moon ash`),
  sport: plural(`ball bat goal net race run team score serve golf tennis ski sled row sail dive swim pitch punt tackle pass catch
    throw kick hit base plate mitt glove hoop dunk shot match game win loss lose tie coach player ref referee umpire field court
    rink track lane lap relay medal trophy cup title league season draft rookie sprint hurdle vault jump hockey soccer
    football baseball boxer boxing ring rugby polo cricket paddle puck racket surf skate bike rider jockey rein arena stadium
    fan cheer bout spar feint parry fencer archer arrow target tee putt putter par birdie eagle iron rally volley ace foul
    inning steal slide homer safe out down blitz sack snap huddle quarter half`),
  jobs: plural(`actor actress agent artist author baker banker barber baron boss brewer broker butcher butler buyer captain
    carpenter cashier chef clerk coach cook cop dancer dealer dentist diver doctor driver editor engineer farmer fireman grocer
    guard guide hunter janitor jester judge lawyer librarian maid mason mayor medic miner model monk nun nurse officer painter
    pastor pilot plumber poet porter priest ranger reporter rider roofer sailor seller senator server sheriff singer smith
    soldier spy steward surgeon tailor tanner teacher teller tiler trader trainer tutor usher vet vicar waiter warden weaver
    welder writer`),
  feelings: list(`happy sad glad mad angry anger rage love loves loved lover hate hates hated hater fear fears joy joyful jealous
    envy proud pride shame shy calm bored tired eager lonely hope hopes hoped hurt grief guilt lust moody mood merry misery
    upset scared scare afraid nervous tense tender bitter cheer cheery elated ecstasy delight dread disgust excited fond
    gleeful glee gloom gloomy horror irate ire livid mean nice panic pity regret relief sorrow sore stress surprise terror
    trust wrath zeal desire care cares cared adore smile smiles laugh tear tears weep crying cry cries sob sobs`),
  school: plural(`school class teacher test pen pencil paper book desk read reader write learn lesson math science history art gym
    recess lunch bell bus note essay exam quiz grade student pupil tutor study spell spelling word letter page text ruler eraser
    chalk board locker notebook poem poet poetry noun verb story tale theme topic title atlas globe scholar degree college
    course dean professor lecture lab term ink`),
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
