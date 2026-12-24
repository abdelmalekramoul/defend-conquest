/** What the headquarters says over the loudspeaker. The key is the message of the simulation, some with a name after a colon. */
export const CALLS: Record<string, string> = {
  start: 'Battle control is online. Good luck, Commander.', busy: 'Construction already in progress.', 'Our base is under attack': 'Our base is under attack!', 'Ore hauler under attack': 'Ore hauler under attack.', 'Unit promoted': 'Unit promoted.', 'Unit lost': 'Unit lost.', 'Building destroyed': 'Structure lost.', 'Low power': 'Low power.', 'Radar online': 'Radar online.', 'Radar offline': 'Radar offline.',
  'Enemy defeated': 'Enemy army defeated.', 'Mission accomplished': 'Mission accomplished!', 'Mission failed': 'Mission failed.', Building: 'Building.', Training: 'Training.', 'On hold': 'On hold.', Canceled: 'Canceled.', 'Insufficient funds': 'Insufficient funds.', 'Construction complete': 'Construction complete.', 'Soldier ready': 'Soldier ready.', 'Unit ready': 'Unit ready.',
  'Building lost to an engineer': 'An engineer has taken one of our buildings.', 'Building captured': 'Building captured.', 'Building repaired': 'Building repaired.', 'Unit repaired': 'Repairs finished.', 'New superweapon': 'Superweapon installed. Countdown started.', 'Warning, enemy superweapon': 'Warning! The enemy has a superweapon.', 'Warning, enemy superweapon:Missile Silo': 'Warning! The enemy has built a nuclear silo.', 'Warning, enemy superweapon:Orbital Lance': 'Warning! The enemy controls an orbital lance.',
  'Satellite online': 'Satellite link established.', 'No more ore': 'A hauler finds no more ore.', 'Cannot deploy here': 'Cannot deploy here.', 'Enemy wave approaching': 'Enemy wave approaching. Thirty seconds.', Wave: 'The attack has begun.', Crate: 'Supplies found.', 'New objective': 'New objective.', 'Objective complete': 'Objective complete.', Reinforcements: 'Reinforcements have arrived.',
  ready_nuke: 'Nuclear missile ready.', ready_lance: 'Orbital lance ready.', ready_gate: 'Phase gate ready.', ready_veil: 'Iron veil ready.', ready_drop: 'Paratroopers ready.', launch_nuke: 'Warning! Nuclear missile launched.', launch_lance: 'Warning! Orbital lance is firing.', launch_gate: 'Phase gate activated.', launch_veil: 'Iron veil activated.', launch_drop: 'Transport plane on its way.',
  'Unit taken over': 'Warning. They control one of our units.', 'Building infiltrated': 'An enemy spy is in our base.', 'Infiltration successful': 'Infiltration successful.',
};

/** Answers of the units: when selected, when sent, and when told to attack. */
export interface Voice { select: string[]; move: string[]; attack: string[] }
export const VOICES: Record<string, Voice> = {
  ranger: { select: ['Ranger here.', 'What is the plan?', 'Boots on the ground.'], move: ['Moving.', 'We are on it.', 'Double time!'], attack: ['Contact!', 'Light them up!', 'Taking the shot.'] },
  trooper: { select: ['Trooper listening.', 'For the Dominion!', 'What do we break?'], move: ['Marching.', 'Forward, brothers!', 'It will be done.'], attack: ['No mercy!', 'They will fall.', 'Charge!'] },
  engineer: { select: ['Toolbox is ready.', 'What is broken?'], move: ['Mind the wires.', 'Heading over.'], attack: ['This one will be ours.', 'Let me at the control panel.'] },
  flak: { select: ['Eyes on the sky.', 'Flak loaded.'], move: ['Changing position.', 'Carrying the big one.'], attack: ['Fill the air with iron!', 'Going loud!'] },
  shock: { select: ['Fully charged.', 'Ten thousand volts.'], move: ['The current flows.', 'Stay off the metal.'], attack: ['Feel the storm!', 'Burn out!'] },
  sky: { select: ['Thrusters are hot.', 'Nice view from here.'], move: ['Flying over.', 'Up and away.'], attack: ['Death from above!', 'Diving in.'] },
  agent: { select: ['Vesper. I am all ears.', 'I was getting bored.', 'Whisper it to me.'], move: ['Nobody will see me.', 'Quiet steps.', 'On my way, darling.'], attack: ['One shot is enough.', 'Say good night.', 'This will be loud.'] },
  major: { select: ['Rurik is here.', 'Who needs breaking?', 'Speak. I am listening.'], move: ['I walk. They run.', 'Out of my way!', 'Good. Finally.'], attack: ['Watch and learn!', 'Ha! Too easy.', 'Come here, little one!'] },
  lynx: { select: ['Crew ready.', 'Engine is warm.', 'Tank standing by.'], move: ['Rolling.', 'Full throttle.', 'Taking the road.'], attack: ['Gun loaded.', 'Target locked.', 'Fire on my mark!'] },
  bison: { select: ['Armor listening.', 'Steel and thunder.', 'Crew is awake.'], move: ['Tracks moving.', 'We crush the road.', 'Heavy metal coming.'], attack: ['Shell in the chamber!', 'Flatten them!', 'Break their line!'] },
  helios: { select: ['Mirrors aligned.', 'Lens is clean.'], move: ['Careful with the glass.', 'Repositioning.'], attack: ['Focus the beam!', 'Bring the light.'] },
  behemoth: { select: ['The giant is awake.', 'Both barrels ready.'], move: ['Make room.', 'The earth will shake.'], attack: ['Crush everything!', 'Two shells, one grave.'] },
  hauler: { select: ['Hauler here.', 'Where is the gold?'], move: ['On the road.', 'Back to work.'], attack: ['I dig, I do not fight. Well, fine.', 'Get off my ore!'] },
  hq: { select: ['Headquarters on wheels.', 'We need a good spot.'], move: ['Slow and steady.', 'Careful with the antenna.'], attack: ['We are not armed for this.'] },
  jet: { select: ['Kestrel flight, ready.', 'Clear skies.'], move: ['Changing course.', 'New heading set.'], attack: ['Bombs armed.', 'Attack run!'] },
  airship: { select: ['Titan is listening.', 'The sky belongs to us.'], move: ['Slow, but certain.', 'Drifting there.'], attack: ['Open the bomb doors!', 'Let it rain!'] },
  ship: { select: ['Bridge here.', 'Captain on deck.'], move: ['Setting course.', 'Full ahead.'], attack: ['Battle stations!', 'Guns on target.'] },
  sub: { select: ['Running silent.', 'Periscope up.'], move: ['Diving.', 'Quiet as the deep.'], attack: ['Torpedoes ready!', 'Flood the tubes.'] },
  medic: { select: ['Medic here.', 'Who is hurt?'], move: ['Hold on, I am coming.', 'Stay with me.'], attack: ['I heal people. Mostly.', 'Not my job.'] },
  pyro: { select: ['It is getting warm.', 'Got a light?'], move: ['Tanks are full.', 'Walking hot.'], attack: ['Burn it all!', 'Who wants it well done?'] },
  psion: { select: ['I heard you before you spoke.', 'Your mind is loud.'], move: ['As you think.', 'The path is clear to me.'], attack: ['You are mine now.', 'Obey me!'] },
  marksman: { select: ['I see everything.', 'Wind is good.'], move: ['Finding a better view.', 'Slow and low.'], attack: ['Exhale.', 'One round.', 'He never heard it.'] },
  spy: { select: ['I was never here.', 'Which face today?'], move: ['Like a shadow.', 'They will not notice.'], attack: ['Let us read their mail.', 'I will let myself in.'] },
  phaser: { select: ['Phase core stable.', 'Here, and there.'], move: ['Jumping.', 'Folding space.'], attack: ['You were never born.', 'Erasing.'] },
  gunship: { select: ['Rotors turning.', 'Gunship on station.'], move: ['Staying low.', 'Banking.'], attack: ['Rockets hot!', 'Coming around!'] },
  rig: { select: ['Wrench in hand.', 'What did you do to it?'], move: ['On my way with the parts.', 'Hold it together.'], attack: ['With what, a hammer?'] },
  demo: { select: ['Please, no sudden moves.', 'Careful with the horn.'], move: ['Driving very gently.', 'Avoiding the bumps.'], attack: ['One way trip!', 'Remember me!'] },
};
/** Who speaks for which unit. Animals and machines without a crew only make noise. */
export const SPEAKER: Record<string, string> = {
  ranger: 'ranger', trooper: 'trooper', medic: 'medic', pyro: 'pyro', psion: 'psion', marksman: 'marksman', spy: 'spy', phaser: 'phaser', wasp: 'gunship', vulture: 'gunship', mender: 'rig', demo: 'demo', rail: 'lynx', tempest: 'shock', hover: 'ship', hydra: 'ship', carrier: 'ship', engineer: 'engineer', flaktrooper: 'flak', shock: 'shock', skyranger: 'sky', agent: 'agent', major: 'major', lynx: 'lynx', falcon: 'lynx', phantom: 'lynx', helios: 'helios', bison: 'bison', flaktrack: 'bison', thunder: 'bison', behemoth: 'behemoth', c_hauler: 'hauler', d_hauler: 'hauler', c_mhq: 'hq', d_mhq: 'hq', kestrel: 'jet', airship: 'airship', destroyer: 'ship', cruiser: 'ship', sub: 'sub', dread: 'sub',
};
