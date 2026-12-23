import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
function setup(search){
 const stored=new Map();
 const context={window:search?{FrameRateAuth:{client:{functions:{invoke:async(_,q)=>({data:{results:search(q.body.query)}})}}}}:{},localStorage:{getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value)},console};
 vm.createContext(context);
 for(const name of ['review-analyzer','profile-builder','recommender'])vm.runInContext(read('js/taste-lab/'+name+'.js'),context);
 return context.window;
}
const movie=(id,title,year,more={})=>({id,title,release_date:year+'-01-01',genre_ids:[18],vote_average:7.6,vote_count:1000,...more});
test('Unicode title keys preserve Arabic, Japanese and Latin accents',()=>{
 const {TasteRecommender:r}=setup();
 assert.equal(r.normalizeTitle('فيلم عربي'),'فيلم عربي');
 assert.notEqual(r.normalizeTitle('فيلم عربي'),r.normalizeTitle('الفيلم الآخر'));
 assert.equal(r.normalizeTitle('千と千尋の神隠し'),'千と千尋の神隠し');
 assert.equal(r.normalizeTitle('Été – Ａ'),'ete a');
});
test('recommendations exclude known title/year and ID, not remakes or unrelated Arabic titles',()=>{
 const {TasteRecommender:r}=setup();
 const picks=r.rank([movie(1,'المنزل',2020),movie(2,'البحر',2020),movie(3,'المنزل',2025),movie(4,'New name',2024),movie(5,'Other',2023),movie(6,'Another',2024,{original_title:'قديم'})],{library:[{title:'المنزل',year:'2020'},{title:'قديم',year:'2024'}],watchlist:[{id:'tmdb:4',title:'Old translated title',year:'2024'}],feedback:[{id:5,title:'Other',year:'2023',action:'not-for-me'}]});
 assert.deepEqual(Array.from(picks,m=>m.id).sort(),[2,3]);
});
test('genre enrichment never treats a known other release year as the same film',async()=>{
 const {TasteProfileBuilder:p}=setup(title=>title==='البحر'?[movie(10,'البحر',1980,{genre_ids:[27]}),movie(11,'البحر',2020,{genre_ids:[18]})]:[movie(12,title,1990,{genre_ids:[35]})]);
 const profile=await p.build([{title:'البحر',year:'2020',rating:5},{title:'Same name',year:'2025',rating:5}],{force:true});
 assert.ok(profile.genreWeights['18']);
 assert.equal(profile.genreWeights['27'],undefined);
 assert.equal(profile.genreWeights['35'],undefined);
});
test('special-character and non-Latin tags are literal, not regex metacharacters',async()=>{
 const {TasteProfileBuilder:p,TasteRecommender:r}=setup();
 const profile=await p.build([{title:'A',year:'2020',rating:5,tags:['C++','a.b','البحر']}],{force:true});
 assert.ok(profile.tagWeights['c++']);assert.ok(profile.tagWeights['a.b']);
 const ranked=r.rank([movie(1,'A title',2023,{overview:'C++ and a.b and البحر'}),movie(2,'Another',2023,{overview:'C and acb والبحرية'})],{profile});
 const byId=new Map(ranked.map(m=>[m.id,m]));
 assert.ok(byId.get(1)._scoreParts.tags>.5);
 assert.equal(byId.get(2)._scoreParts.tags,.5);
});
test('untrained and watched-only profiles do not output fake personal fit; real feedback personalizes',()=>{
 const {TasteRecommender:r}=setup();
 const candidates=[movie(1,'A',2023),movie(2,'B',2024,{vote_count:2000,vote_average:8.8})];
 for(const profile of [{},{libraryCount:100,ratedCount:0}]){
  const ranked=r.rank(candidates,{profile});
  assert.equal(ranked[0].id,2);
  assert.ok(ranked.every(m=>m._tasteFit===null&&!m._tastePersonalized));
 }
 assert.ok(r.rank(candidates,{feedback:[{title:'Previous',action:'more-like-this',genre_ids:[18]}]}).every(m=>m._tastePersonalized&&Number.isFinite(m._tasteFit)));
});
test('starter ratings build a genre profile without network lookup',async()=>{
 const {TasteProfileBuilder:p,TasteRecommender:r}=setup();
 const profile=await p.build([{title:'Starter',year:'2000',rating:5,starter:true,genre_ids:[18]},{title:'Another',year:'2001',rating:1,starter:true,genre_ids:[27]}],{force:true});
 assert.equal(profile.ratedCount,2);assert.equal(profile.genreWeights['18'].score,1);assert.equal(profile.genreWeights['27'].score,-1);
 assert.ok(r.hasTasteSignals(profile,[]));
});
test('privacy and reset UX describe sync and explicitly optional AI',()=>{
 const html=read('taste-lab.html'),js=read('js/taste-lab/taste-lab.js');
 assert.match(html,/review and history data.*sync.*Supabase/);
 assert.match(html,/only when you press the AI button/);
 assert.doesNotMatch(html,/Review text stays in this browser unless/);
 assert.match(js,/resetSyncedCollection\(FEEDBACK_KEY\)/);
 assert.match(js,/fr_taste_starter_ratings_v1/);
});
test('a profile rebuild from an obsolete account cannot cache old tastes under the new profile',async()=>{
 const writes=[];
 let current=true,release;
 const pending=new Promise(resolve=>{release=resolve;});
 const context={window:{FrameRateAuth:{client:{functions:{invoke:()=>pending}}}},localStorage:{getItem:()=>null,setItem:(key,value)=>writes.push([key,value])},console};
 vm.createContext(context);
 for(const name of ['review-analyzer','profile-builder'])vm.runInContext(read('js/taste-lab/'+name+'.js'),context);
 const rebuild=context.window.TasteProfileBuilder.build([{title:'Private old film',year:'2020',rating:5}],{force:true,isCurrent:()=>current});
 current=false;release({data:{results:[movie(5,'Private old film',2020)]}});
 await rebuild;
 assert.equal(writes.length,0);
});
