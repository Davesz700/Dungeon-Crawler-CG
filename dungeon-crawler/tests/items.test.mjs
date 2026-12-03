import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3,Group,Mesh,Vector3 } from 'three';
import { EventBus } from '../src/core/EventBus.ts';
import { Inventory } from '../src/items/Inventory.ts';
import { ItemsManager } from '../src/items/ItemsManager.ts';
function map(){return {width:12,height:12,cellSize:2,exitRadius:.8,isWalkable:(x,z)=>x>=0&&z>=0&&x<12&&z<12,canOccupy:()=>true,sweepSphere:()=>null,getSpawnPoint:()=>new Vector3(1,0,1),getExitPoint:()=>new Vector3(23,0,23)};}
function setup(kind='warrior',seed=42){const scene=new Group(),events=new EventBus(),inventory=new Inventory(events);inventory.start(kind,42);const position=new Vector3(1,0,1);const world=map();const manager=new ItemsManager({scene,events,inventory,playerId:'player',getCollectorPosition:()=>position,getRay:()=>({origin:position.clone().setY(1.6),direction:new Vector3(0,0,-1)}),seedForFloor:()=>seed});manager.initialize();manager.populate(world,1);return {scene,events,inventory,position,world,manager,root:scene.getObjectByName('items')};}
const rayTo=p=>({origin:p.position.clone().add(new Vector3(0,1.5,.5)),direction:new Vector3(0,-1.1,-.5).normalize()});
test('garantias por classe, posições livres e seed reproduzível',()=>{
 for(const kind of ['warrior','mage']){const a=setup(kind),b=setup(kind);assert.equal(a.root.children.length,kind==='mage'?7:5);assert.deepEqual(a.root.children.map(p=>p.position.toArray()),b.root.children.map(p=>p.position.toArray()));for(const p of a.root.children){assert.ok(a.world.canOccupy(p.position,.25));assert.ok(p.position.distanceTo(a.world.getSpawnPoint())>4);}a.manager.dispose();b.manager.dispose();}
});
test('proximidade sozinha não coleta; E aceita coleta parcial com HP cheio',()=>{
 const {root,position,inventory,manager}=setup();const p=root.children.find(p=>p.name==='potion');position.copy(p.position);manager.update(.1);assert.equal(root.children.length,5);
 assert.ok(manager.interact(rayTo(p)));assert.equal(inventory.snapshot().consumables[0].quantity,3);assert.equal(root.children.length,4);manager.dispose();
});
test('mira bloqueada e item distante não podem ser coletados',()=>{
 const s=setup();const p=s.root.children[0];assert.equal(s.manager.interact({origin:new Vector3(0,5,0),direction:new Vector3(0,-1,0)}),null);
 s.world.sweepSphere=()=>({distance:.1,position:new Vector3()});assert.equal(s.manager.interact(rayTo(p)),null);assert.equal(s.root.children.length,5);s.manager.dispose();
});
test('troca exige confirmação e devolve equipamento anterior com estado preservado',()=>{
 const s=setup();const p=s.root.children.find(p=>p.name.startsWith('sword-'));const before=s.inventory.snapshot().equipment.weapon;s.inventory.wearWeapon(before.id);
 const interaction=s.manager.interact(rayTo(p));assert.equal(interaction.equipment,true);assert.equal(s.inventory.snapshot().equipment.weapon.definitionId,'sword-basic');
 assert.equal(s.manager.confirmSwap(interaction.item.id),true);assert.equal(s.inventory.snapshot().equipment.weapon.definitionId,'sword-short');
 assert.equal(s.root.children.length,5);const old=s.root.children.find(p=>p.name==='sword-basic');const result=s.manager.interact(rayTo(old));assert.equal(result.item.durability,39);s.manager.dispose();
});
test('descartar pilha preserva quantidade e limpeza não elimina inventário',()=>{
 const s=setup();assert.equal(s.manager.dropStack(0),true);assert.equal(s.inventory.snapshot().consumables[0],null);const p=s.root.children.at(-1);const result=s.manager.interact(rayTo(p));assert.equal(result.item.quantity,2);
 s.manager.populate(s.world,2);assert.equal(s.inventory.snapshot().consumables[0].quantity,2);s.manager.reset();assert.equal(s.root.children.length,0);s.manager.dispose();assert.equal(s.root.parent,null);
});
test('loot não duplica por evento e respeita autoria, teto e reinício do andar',()=>{
 const s=setup();const defeat=(id,killerId='player')=>s.events.emit('enemy:defeated',{entityId:id,killerId,floor:1,kind:'zombie',points:25,position:new Vector3(8,0,8)});
 for(let n=0;n<200;n++){defeat('enemy'+n);defeat('enemy'+n);}
 assert.equal(s.root.children.length,11);const count=s.root.children.length;defeat('foreign','other');assert.equal(s.root.children.length,count);s.manager.dispose();
});
test('andares do Guerreiro oferecem espada curta, pesada, lança e machado',()=>{
 const s=setup();
 for (const [floor, id] of [[1,'sword-short'],[2,'sword-heavy'],[3,'spear'],[4,'axe-battle']]) {
  s.manager.populate(s.world,floor);
  assert.ok(s.root.children.some(p=>p.name===id), `${id} no andar ${floor}`);
 }
 s.manager.dispose();
});
test('mira considera o topo visível do cajado e mantém o bloqueio por parede',()=>{
 const s=setup('mage');s.manager.populate(s.world,2);
 const staff=s.root.children.find(p=>p.name==='staff-impact');
 const bounds=new Box3().setFromObject(staff);
 const ray={origin:new Vector3(staff.position.x,bounds.max.y-.02,staff.position.z+.8),direction:new Vector3(0,0,-1)};
 assert.equal(s.manager.interact(ray)?.item.definitionId,'staff-impact');
 s.world.sweepSphere=()=>({distance:.1,position:new Vector3()});
 assert.equal(s.manager.interact(ray),null);s.manager.dispose();
});
test('coletar e limpar o andar libera os recursos próprios dos modelos uma única vez',()=>{
 const s=setup(),potion=s.root.children.find(p=>p.name==='potion');
 const counts=new Map();
 const track=root=>root.traverse(part=>{if(part instanceof Mesh)for(const resource of [part.geometry,...[part.material].flat()])if(!counts.has(resource)){counts.set(resource,0);resource.addEventListener('dispose',()=>counts.set(resource,counts.get(resource)+1));}});
 track(potion);s.manager.interact(rayTo(potion));
 assert.ok([...counts.values()].every(n=>n===1),'coleta libera o modelo removido');
 const before=new Set(counts.keys());track(s.root);s.manager.reset();s.manager.dispose();
 assert.ok([...counts.values()].every(n=>n===1),'reset/dispose não descartam duas vezes');
 assert.ok(counts.size>before.size);
});
test('poção de velocidade surge naturalmente no andar para ambas as classes e não cai de inimigos',()=>{
 for(const kind of ['warrior','mage']){
  const s=setup(kind,123);
  const speed=s.root.children.find(p=>p.children[0]?.name==='potion-speed-model');
  assert.ok(speed,'andar inclui poção de velocidade');
  s.inventory.takeStack(1);
  const picked=s.manager.interact(rayTo(speed));
  assert.equal(picked?.item.definitionId,'potion-speed');
  assert.equal(s.inventory.snapshot().consumables[1].definitionId,'potion-speed');
  const before=s.root.children.length;
  for(let n=0;n<60;n++)s.events.emit('enemy:defeated',{entityId:'speed'+n,killerId:'player',floor:1,kind:'slime',points:10,position:new Vector3(8,0,8)});
  assert.ok(s.root.children.length>before,'inimigos ainda derrubam consumíveis');
  assert.equal(s.root.children.slice(before).some(p=>p.children[0]?.name==='potion-speed-model'),false,'poção de velocidade não cai de inimigos');
  s.manager.dispose();
 }
});
