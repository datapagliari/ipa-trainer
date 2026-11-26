import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {loadProgress,progressKey,practicePool,withExample,recordAnswer,chooseWeighted,symbolOptions,nextSessionStreak,unlockedIds} from '../web/core.mjs';
const root=new URL('../',import.meta.url);
const sounds=JSON.parse(readFileSync(new URL('dataset/targets.json',root),'utf8'));
const manifest=JSON.parse(readFileSync(new URL('dataset/audio_manifest.json',root),'utf8'));
let p={};
for(let i=0;i<3;i++) p=recordAnswer(p,'target',true);
assert.equal(p.target.streak,3);
p=recordAnswer(p,'target',true);assert.equal(p.target.streak,3);
p=recordAnswer(p,'target',false);assert.equal(p.target.streak,0);assert.equal(p.target.correct,4);assert.equal(p.target.wrong,1);
const pool=[{id:'learned'},{id:'new'}];
assert.equal(chooseWeighted(pool,{learned:{streak:3}},()=>0.24).id,'learned');
assert.equal(chooseWeighted(pool,{learned:{streak:3}},()=>0.26).id,'new');
const examples=JSON.parse(readFileSync(new URL('dataset/examples.json',root),'utf8'));
for(const s of sounds){const options=symbolOptions(s);assert.equal(options.length,4);assert.ok(options.includes(s.symbol));assert.equal(new Set(options).size,4);}
for(const example of examples){const [start,end,label]=example.segment;assert.ok(start>=0&&end>start&&end<=example.example_word.length&&label);}
const highlight=id=>{const e=examples.find(e=>e.id===id);return e.example_word.slice(...e.segment.slice(0,2));};
assert.equal(highlight('en_esh_ship'),'sh');
assert.equal(highlight('en_ih_ship'),'i');
const recordings=Object.fromEntries(Object.entries(manifest).filter(([,m])=>m.available!==false));
for(const m of Object.values(recordings)){assert.ok(existsSync(new URL(m.audio,root)));assert.equal(readFileSync(new URL(m.audio,root)).subarray(0,4).toString(),'OggS');assert.ok(m.source_url&&m.license&&m.author);}
console.log('OK: streaks, mistakes, weighting, word segments, distractors, and audio files.');

// Interleaved answers advance the session while preserving per-target streaks.
let mixed={}, session=0;
for(const id of ['a','b','a']){mixed=recordAnswer(mixed,id,true);session=nextSessionStreak(session,true);}
assert.equal(session,3);assert.equal(mixed.a.streak,2);assert.equal(mixed.b.streak,1);
mixed=recordAnswer(mixed,'b',false);session=nextSessionStreak(session,false);
assert.equal(session,0);assert.equal(mixed.b.streak,0);assert.equal(mixed.a.streak,2);
console.log('OK: session streak across interleaved targets and reset on error.');

const config=JSON.parse(readFileSync(new URL('dataset/config.json',root),'utf8'));
let fresh={};assert.equal(unlockedIds(sounds,fresh,config).size,config.initial_active_count);
const first=config.unlock_order[0];for(let i=0;i<3;i++)fresh=recordAnswer(fresh,first,true);
assert.equal(unlockedIds(sounds,fresh,config).size,config.initial_active_count+1);
fresh=recordAnswer(fresh,first,false);assert.equal(unlockedIds(sounds,fresh,config).size,config.initial_active_count+1);
for(let i=0;i<3;i++)fresh=recordAnswer(fresh,first,true);
assert.equal(unlockedIds(sounds,fresh,config).size,config.initial_active_count+1);
const legacy={...fresh,[config.unlock_order.at(-1)]:{streak:1,correct:1,wrong:0}};
assert.ok(unlockedIds(sounds,legacy,config).has(config.unlock_order.at(-1)));
assert.equal(unlockedIds(sounds,legacy,config).size,config.initial_active_count+2);
const symbols=JSON.parse(readFileSync(new URL('dataset/symbol_audio.json',root),'utf8'));
for(const m of Object.values(symbols)){assert.equal(readFileSync(new URL(m.audio,root)).subarray(0,4).toString(),'OggS');assert.ok(m.license&&m.source_url);}
console.log('OK: configured initial targets, permanent unlocks, unique rewards, legacy progress, and symbol audio.');

let journey={};for(let i=0;i<3;i++)journey=recordAnswer(journey,first,true);
journey=recordAnswer(journey,config.unlock_order[config.initial_active_count],true);
assert.equal(unlockedIds(sounds,journey,config).size,config.initial_active_count+1,'Practicing a newly unlocked target does not unlock another');
for(let i=0;i<2;i++)journey=recordAnswer(journey,config.unlock_order[config.initial_active_count],true);
assert.equal(unlockedIds(sounds,journey,config).size,config.initial_active_count+2);
console.log('OK: unlocking requires learning, not just practicing.');

// A learned target has one third of an active target's weight.
const learnedState={learned:{streak:3,correct:3,wrong:0}};
const sampled={learned:0,new:0};
for(let i=0;i<400;i++)sampled[chooseWeighted(pool,learnedState,()=>(i+.5)/400).id]++;
assert.deepEqual(sampled,{learned:100,new:300});
const restored=recordAnswer(learnedState,'learned',false);
assert.equal(chooseWeighted(pool,restored,()=>.49).id,'learned');
assert.equal(chooseWeighted(pool,restored,()=>.51).id,'new');
assert.equal(chooseWeighted(pool,{},()=>.49).id,'learned');
assert.equal(chooseWeighted(pool,{},()=>.51).id,'new');
assert.equal(chooseWeighted(pool,learnedState,()=>.49,1).id,'learned');
assert.equal(chooseWeighted(pool,learnedState,()=>.51,1).id,'new');
assert.equal(config.approved_weight_multiplier,1/3);
console.log('OK: equal initial weights, one-third review weight, reset on error, and configurable reduction.');

const mapping=JSON.parse(readFileSync(new URL('dataset/legacy_targets.json',root),'utf8'));
const oldSave={
 en_esh_ship:{correct:4,wrong:1,streak:0,everApproved:true,unlockVersion:1},
 de_ts_zeit:{correct:1,wrong:0,streak:1},
 fr_y_tu:{correct:3,wrong:0,streak:3}
};
const storage=new Map([['ipa-lab-progress-v1',JSON.stringify(oldSave)]]);
const browserStorage={getItem:key=>storage.get(key)??null};
const migrated=loadProgress(browserStorage,mapping);
assert.equal(migrated.esh.everApproved,true);
assert.equal(migrated.esh.streak,0);
assert.equal(migrated['ts-affricate'].legacyUnlocked,true);
const originalTargets=Object.values(mapping).map(id=>({id}));
const oldConfig={...config,initial_active_count:14,unlock_order:config.unlock_order.filter(id=>Object.values(mapping).includes(id))};
const beforeExpansion=unlockedIds(originalTargets,migrated,oldConfig);
const afterExpansion=unlockedIds(sounds,migrated,config);
for(const id of beforeExpansion)assert.ok(afterExpansion.has(id));
assert.equal(migrated.esh.everApproved,true);
storage.set(progressKey,'{}');
assert.deepEqual(loadProgress(browserStorage,mapping),{});
assert.deepEqual(JSON.parse(storage.get('ipa-lab-progress-v1')),oldSave);

const available=unlockedIds(sounds,{},config);
const visual=practicePool(sounds,examples,available,'all',recordings,'visual');
const original=practicePool(sounds,examples.filter(e=>e.id!=='en_esh_shoe'),available,'all',recordings,'visual');
assert.equal(visual.length,config.initial_active_count);
for(let i=0;i<100;i++)assert.equal(chooseWeighted(visual,migrated,()=>i/100).id,chooseWeighted(original,migrated,()=>i/100).id);
const sh=visual.find(s=>s.id==='esh');
const ship=withExample(sh,()=>0),shoe=withExample(sh,()=>(sh.examples.findIndex(e=>e.example_word==='shoe')+.5)/sh.examples.length);
assert.equal(ship.example_word,'ship');assert.equal(shoe.example_word,'shoe');
let practice={};
for(const item of [ship,shoe,ship,shoe])practice=recordAnswer(practice,item.id,true);
assert.equal(practice.esh.streak,3);assert.equal(unlockedIds(sounds,practice,config).size,config.initial_active_count+1);
for(const mode of ['listen','sound']){
 const german=practicePool(sounds,examples,available,'de',recordings,mode);
 assert.ok(german.length>=2);
 for(const item of german)assert.ok(recordings[withExample(item).recording_id]);
}
console.log('OK: v1 backup, v2 precedence, unlock migration, multiple examples and filtered audio modes.');

const {freshTargets}=await import('../web/core.mjs');
for(const mode of ['visual','listen','sound']){
 const pool=practicePool(sounds,examples,available,'all',recordings,mode);
 assert.ok(pool.length>10);
 const history=[];
 for(let i=0;i<200;i++){
  const next=chooseWeighted(freshTargets(pool,history),{},()=>0.5);
  assert.ok(next && !history.slice(-10).includes(next.symbol));
  history.push(next.symbol);
 }
}
assert.deepEqual(freshTargets([{symbol:'a'}],['a']),[]);
console.log('OK: ten intervening targets in each mode and strict exhaustion for small pools.');

const {comparisonPartners}=await import('../web/core.mjs');
const listening=practicePool(sounds,examples,available,'all',recordings,'listen');
let pairCount=0;
for(const target of listening){
 for(const example of target.examples){
  const word={...example,...target};
  for(const same of [true,false]){
   for(const partner of comparisonPartners(word,listening,same)){
    assert.equal(partner.symbol===word.symbol,same);
    assert.equal(partner.language,word.language);
    assert.notEqual(partner.example_word,word.example_word);
    assert.notEqual(partner.recording_id,word.recording_id);
    pairCount++;
   }
  }
 }
}
assert.ok(pairCount>0);
console.log('OK: comparison pairs use distinct words and recordings in the same language.');

assert.equal(new Set(sounds.map(t=>t.symbol)).size,sounds.length);
assert.ok(sounds.length>=40);
const notes=JSON.parse(readFileSync(new URL('dataset/option_notes.json',root),'utf8'));
for(const target of sounds)for(const option of target.confusers)assert.ok(sounds.some(t=>t.symbol===option)||notes[option]);
console.log('OK: expanded catalog preserves earned availability and covers every answer option.');

const {classificationPool}=await import('../web/core.mjs');
const recent=['ʃ','θ','ɪ'];
const sorting=classificationPool(listening,recent);
assert.ok(sorting.length);
for(const target of sorting){
 assert.ok(!recent.includes(target.symbol));
 for(const example of target.examples){
  assert.ok(comparisonPartners({...example,...target},listening,false).length);
 }
}
assert.deepEqual(classificationPool([],recent),[]);
console.log('OK: sorting uses recorded examples with an eligible contrasting sound and respects recent targets.');

const {intruderPairs,intruderPool}=await import('../web/core.mjs');
let intruderHistory=[];
for(let turn=0;turn<200;turn++){
 const candidates=intruderPool(listening,intruderHistory);
 assert.ok(candidates.length,'An unrestricted initial pool should keep supplying trios');
 const odd=withExample(chooseWeighted(candidates,{},()=>.43),()=>.37);
 assert.ok(!intruderHistory.slice(-10).includes(odd.symbol));
 const pairs=intruderPairs(odd,listening);
 assert.ok(pairs.length);
 for(const [first,second] of pairs){
  assert.equal(first.symbol,second.symbol);
  assert.notEqual(first.symbol,odd.symbol);
  assert.equal(new Set([odd,first,second].map(word=>word.example_word)).size,3);
  assert.equal(new Set([odd,first,second].map(word=>word.recording_id)).size,3);
  assert.equal(first.language,odd.language);
  assert.equal(second.language,odd.language);
 }
 intruderHistory.push(odd.symbol);
}
assert.deepEqual(intruderPool([],[]),[]);
assert.deepEqual(intruderPool([listening[0]],[]),[]);
console.log('OK: 200 intruder rounds with distinct words/recordings, one odd sound and ten-turn exclusion.');

const guides=JSON.parse(readFileSync(new URL('dataset/pronunciation_guides.json',root),'utf8')).guides;
for(const target of sounds.filter(target=>target.kind==='vowel')){
 const guide=guides[target.symbol];
 assert.ok(guide.instruction && guide.contrast && guide.compare.length);
 for(const symbol of guide.compare)assert.ok(sounds.some(sound=>sound.symbol===symbol));
 for(const example of examples.filter(example=>example.target_id===target.id)){
  assert.ok(example.note.includes(guide.instruction));
 }
}
console.log('OK: every vowel has articulation instructions and contrasts with known targets.');
