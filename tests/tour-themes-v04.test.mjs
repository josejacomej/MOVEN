import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaultSettings, normalizeSettings, PALETTES, resolveTheme } from '../src/preferences.js';
import { createTourController, registerTour, TOUR_STEPS } from '../src/tour.js';
import { registerSettings } from '../src/settings.js';

const fixture=({persists=true,completed=false}={})=>{
  let settings={...defaultSettings(),tourCompleted:completed};
  const calls={show:[],explore:[],close:0,home:0,complete:0};
  const tour=createTourController({getSettings:()=>settings,show:(...args)=>calls.show.push(args),explore:index=>calls.explore.push(index),close:()=>calls.close++,returnHome:()=>calls.home++,complete:async()=>{calls.complete++;if(persists)settings={...settings,tourCompleted:true};return persists;}});
  return {tour,calls,get settings(){return settings;}};
};

test('v03 sin colores ni tutorial conserva modo y recibe valores seguros; los cuatro colores persisten',()=>{
  const prior={theme:'dark',language:'en',notifications:{capture:true,captureTime:'16:30'}};
  const next=normalizeSettings(prior);
  assert.equal(next.theme,'dark');assert.equal(next.palette,'teal');assert.equal(next.tourCompleted,false);
  assert.equal(next.notifications.captureTime,'16:30');
  assert.deepEqual(prior,{theme:'dark',language:'en',notifications:{capture:true,captureTime:'16:30'}});
  for(const palette of PALETTES){
    const settings=normalizeSettings({...next,palette,tourCompleted:true});
    assert.equal(settings.palette,palette);assert.equal(settings.tourCompleted,true);
    assert.equal(resolveTheme({...settings,theme:'system'},true),'dark');
  }
  assert.equal(normalizeSettings({palette:'unknown',tourCompleted:'true'}).palette,'teal');
  assert.equal(normalizeSettings({tourCompleted:'true'}).tourCompleted,false);
});

test('primer inicio ocurre una vez por sesión y explorar nunca marca el tutorial como terminado',()=>{
  const h=fixture();assert.equal(h.tour.maybeStart(),true);assert.equal(h.tour.maybeStart(),false);
  h.tour.next();h.tour.explore();assert.deepEqual(h.calls.explore,[1]);
  h.tour.resume();assert.equal(h.calls.show.at(-1)[0],1);
  assert.equal(h.settings.tourCompleted,false);assert.equal(h.calls.complete,0);
  h.tour.previous();assert.equal(h.tour.state().index,0);
  h.tour.previous();assert.equal(h.tour.state().index,0);
  assert.equal(fixture({completed:true}).tour.maybeStart(),false);
});

test('finalizar y omitir guardan solo el ajuste de tutorial; puede reabrirse después',async()=>{
  const h=fixture();h.tour.start();
  for(let index=0;index<TOUR_STEPS.length-1;index++)h.tour.next();
  assert.equal(h.calls.complete,0);assert.equal(await h.tour.next(),true);
  assert.equal(h.calls.home,1);assert.equal(h.calls.close,1);assert.equal(h.settings.tourCompleted,true);
  assert.equal(h.tour.state().active,false);
  h.tour.start();assert.equal(h.tour.state().index,0);await h.tour.skip();
  assert.equal(h.calls.complete,2);assert.equal(h.calls.home,1);
});

test('fallo de persistencia mantiene activo el tour y no afirma que se haya guardado',async()=>{
  const h=fixture({persists:false});h.tour.start();h.tour.next();
  assert.equal(await h.tour.skip(),false);assert.equal(h.tour.state().active,true);
  assert.equal(h.settings.tourCompleted,false);assert.equal(h.calls.close,0);
  assert.equal(h.calls.show.at(-1)[0],1);assert.equal(h.calls.show.at(-1)[1].error,true);
});

test('doble pulsación durante un guardado pendiente no duplica la finalización',async()=>{
  let finish,commits=0;
  const tour=createTourController({getSettings:()=>({}),show:()=>{},explore:()=>{},close:()=>{},returnHome:()=>{},complete:()=>{commits++;return new Promise(resolve=>finish=resolve);}});
  tour.start();const pending=tour.skip();assert.equal(await tour.skip(),false);
  assert.equal(tour.start(),false);assert.equal(commits,1);finish(true);assert.equal(await pending,true);
});

function uiFixture(){
  class Node{
    constructor(tag){this.tag=tag;this.listeners={};this.hidden=false;this.open=false;this.returnValue='';this.isConnected=true;}
    setAttribute(){} addEventListener(name,fn){this.listeners[name]=fn;}
    showModal(){this.open=true;}
    close(value=''){this.returnValue=value;this.open=false;this.listeners.close?.();}
  }
  const nodes=[],actions=new Map(),navigations=[];let capture=0,commits=0;
  const state={settings:defaultSettings(),notes:[{id:'n',title:'Conservar'}]};
  const document={createElement:tag=>new Node(tag),body:{append:(...items)=>nodes.push(...items)}};
  const app={state,get settings(){return this.state.settings;},t:(es)=>es,esc:value=>String(value??''),icon:()=>'',action:(name,fn)=>actions.set(name,fn),go:(...args)=>navigations.push(args),openCapture:()=>capture++,commitState:async(next)=>{commits++;app.state=next;return true;}};
  registerTour(app,document);
  return {app,nodes,actions,navigations,get capture(){return capture;},get commits(){return commits;}};
}

test('tour UI abre captura sin registrar datos; cierre y Escape persisten omitir sin perder registros',async()=>{
  const h=uiFixture(),notes=structuredClone(h.app.state.notes);
  h.app.maybeStartTour();assert.equal(h.nodes[0].open,true);assert.match(h.nodes[0].innerHTML,/Tu día, en un vistazo/);
  await h.actions.get('tour-next')();await h.actions.get('tour-explore')();
  assert.equal(h.capture,1);assert.equal(h.nodes[0].open,false);assert.equal(h.nodes[1].hidden,false);assert.equal(h.commits,0);
  await h.actions.get('tour-resume')();assert.equal(h.nodes[0].open,true);assert.equal(h.nodes[1].hidden,true);
  h.nodes[0].close();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.app.settings.tourCompleted,true);assert.deepEqual(h.app.state.notes,notes);
  const escape=uiFixture();escape.app.startTour();let prevented=false;
  escape.nodes[0].listeners.cancel({preventDefault:()=>prevented=true});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(prevented,true);assert.equal(escape.app.settings.tourCompleted,true);
});

test('configuración ofrece paletas y tutorial; guardar otra preferencia conserva el progreso del tour',async()=>{
  const routes=new Map(),forms=new Map();
  const app={state:{settings:{...defaultSettings(),palette:'violet',tourCompleted:true}},get settings(){return this.state.settings;},t:es=>es,esc:String,icon:()=>'',nav:route=>`data-route="${route}"`,page:({body})=>body,register:(name,fn)=>routes.set(name,fn),action:()=>{},form:(name,fn)=>forms.set(name,fn),toast:()=>{},commitState:async next=>{app.state=next;return true;}};
  registerSettings(app);const html=routes.get('settings')();
  for(const palette of PALETTES)assert.match(html,new RegExp(`name="palette" value="${palette}"`));
  assert.match(html,/data-action="tour-start"/);
  const values=new FormData();for(const [key,value] of Object.entries({theme:'light',palette:'ocean',language:'es',currency:'USD',monthStartsOn:'1',weekStartsOn:'1',calendarView:'month',calendarSort:'time'}))values.set(key,value);
  await forms.get('settings-save')(values,{querySelector:()=>null,querySelectorAll:()=>[],isConnected:true});
  assert.equal(app.settings.palette,'ocean');assert.equal(app.settings.tourCompleted,true);
});

test('colores de botones primarios mantienen contraste de texto en claro y oscuro',async()=>{
  const css=await readFile(new URL('../src/palettes.css',import.meta.url),'utf8');
  const luminance=hex=>{const c=hex.slice(1).match(/../g).map(value=>parseInt(value,16)/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
  const ratio=(a,b)=>{const values=[luminance(a),luminance(b)].sort((x,y)=>y-x);return(values[0]+.05)/(values[1]+.05);};
  for(const [background,text] of [['#086052','#ffffff'],['#8de0bd','#092b23'],['#175da1','#ffffff'],['#93ccff','#0c2b49'],['#6b3db5','#ffffff'],['#d4b5ff','#352049'],['#9c471f','#ffffff'],['#ffbd93','#482512']])assert.ok(ratio(background,text)>=4.5,`${background} / ${text}`);
  for(const palette of PALETTES.slice(1))for(const theme of ['light','dark'])assert.ok(css.includes(`[data-palette="${palette}"][data-theme="${theme}"]`));
  assert.match(css,/\.sheet-option:is\(:hover,:focus,:focus-visible,:active\).*color:var\(--text\)/);
});
