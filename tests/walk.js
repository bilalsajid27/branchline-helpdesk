// usage: node tests/walk.js [filterRegexOnTitleOrId]
const fs=require('fs'),vm=require('vm');const D=process.env.HD||require('path').join(__dirname,'..')+'/';
const files=['engine','engine2','engine3','engine4','files','directory','linux','infra','cloud','d365','d365b','netx','ios','netsim','iosshow','itdocs','dc','scenarios','scenarios-l1','scenarios-l2','scenarios-l3','scenarios-ops','scenarios-net','scenarios-cloud','scenarios-d365','scenarios-d365b','scenarios-rs','scenarios-dc','people','explain'];
const store={};const win={localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v}};
const ctx={window:win,console,setTimeout,clearTimeout,localStorage:win.localStorage,navigator:{},document:{addEventListener(){},querySelector(){return null},getElementById(){return null},createElement(){return{style:{}}}}};
win.window=win;vm.createContext(ctx);Object.assign(ctx,{});
for(const f of files){ try{ vm.runInContext(fs.readFileSync(D+f+'.js','utf8').replace(/window\./g,'window.'),ctx,{filename:f}); }catch(e){console.log('LOAD',f,e.message);} }
const S=win.SIM,SC=win.SCENARIOS,PEOPLE=win.PEOPLE;
const filt=process.argv[2]?new RegExp(process.argv[2],'i'):null;let bad=0,n=0;
for(const sc of SC){ if(filt&&!filt.test(sc.title+' '+sc.id+' '+sc.branch))continue; n++;
  const env=S.newEnv(); try{sc.setup(env);}catch(e){console.log('SETUP',sc.id,e.message);bad++;continue;} env.cur=env.home=sc.start; let err=[];
  for(const st of sc.solve||[]){ try{
    if(st==='?')continue;
    if(st[0]==='#'){const t=sc.chat.topics[+st.slice(1)]; if(!t){err.push('no topic '+st);continue;} if(t.act)t.act(env); if(typeof t.a==='function')t.a(env); }
    else if(st[0]==='!'){const [p,o,nw]=st.slice(1).split('|'); const m=env.machines[env.cur]; const k=S.findFile(m,p)||p; if(m.files&&m.files[k]!=null&&m.files[k].includes(o)) m.files[k]=m.files[k].split(o).join(nw); else if(S.editFile) S.editFile(env,p,o,nw); else err.push('edit fail '+st); }
    else if(st[0]==='@'){const r=S.gui(env,st.slice(1)); if(r&&/unknown/.test(r))err.push(st+' => '+r);}
    else if(st[0]==='='){}
    else { const r=S.run(env,st,sc); }
    if(sc.tick)sc.tick(env);
  }catch(e){err.push(st+' THREW '+e.message);} }
  let ok=false;try{ok=sc.solved(env);}catch(e){err.push('solved threw '+e.message);}
  if(!ok||err.length){bad++;console.log('FAIL',sc.id,sc.title,'|',err.join('; '), ok?'':'(not solved)', sc.lasting.filter(x=>!x.ok(env)).map(x=>x.msg).join(' / '));}
}
console.log('checked',n,'failed',bad);
