import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../src/core/EventBus.ts';
import { Inventory } from '../src/items/Inventory.ts';
import { CATALOG } from '../src/items/catalog.ts';
const setup=(kind='warrior')=>{const events=new EventBus(),inv=new Inventory(events);inv.start(kind,42);return {inv,events};};
test('catálogo imutável e equipamento inicial das duas classes',()=>{
 assert.ok(Object.isFrozen(CATALOG));
 for(const kind of ['warrior','mage']){const {inv}=setup(kind),s=inv.snapshot();assert.equal(s.consumables[0].quantity,2);assert.equal(s.consumables[1].definitionId,kind==='mage'?'potion-mana':'repair-kit');assert.ok(!s.equipment.ring&&!s.equipment.necklace);for(const item of Object.values(s.equipment))assert.equal(item.durability,item.definition.durability);}
});
test('pilhas de cinco, coleta parcial e restrição de classe',()=>{
 const {inv}=setup();assert.equal(inv.collect(inv.create('potion-heal',8)),3);assert.equal(inv.snapshot().consumables[0].quantity,5);
 assert.equal(inv.collect(inv.create('potion-mana',1)),0);
 inv.takeStack(1);assert.equal(inv.collect(inv.create('potion-heal',8)),5);assert.deepEqual(inv.snapshot().consumables.map(i=>i.quantity),[5,5]);
});
test('sem efeito não consome; cura aceita e mana exclusiva do Mago',()=>{
 const {inv}=setup();assert.equal(inv.use(0,()=>0,()=>0),false);assert.equal(inv.snapshot().consumables[0].quantity,2);
 assert.equal(inv.use(0,n=>n,()=>0),true);assert.equal(inv.snapshot().consumables[0].quantity,1);
 const mage=setup('mage').inv;assert.equal(mage.use(1,()=>0,n=>n),true);assert.equal(mage.snapshot().consumables[1].quantity,1);
});
test('arma quebra sem desgaste acumulativo de atributos e reparo completo preserva recarga',()=>{
 const {inv}=setup(),id=inv.snapshot().equipment.weapon.id;
 for(let i=0;i<40;i++)inv.wearWeapon(id);
 let b=inv.bonuses();assert.equal(b.damage,.5);assert.equal(b.attackSpeed,.5);assert.equal(b.precision,.05);assert.equal(b.weapon.cost,15);
 inv.wearWeapon(id);assert.equal(inv.snapshot().equipment.weapon.durability,0);assert.equal(inv.bonuses().damage,.5);
 assert.equal(inv.repair(1,'weapon'),true);assert.equal(inv.snapshot().equipment.weapon.durability,40);assert.equal(inv.snapshot().consumables[1],null);assert.equal(inv.bonuses().damage,1);
});
test('kit em alvo cheio ou inválido não é consumido',()=>{const {inv}=setup();assert.equal(inv.repair(1,'weapon'),false);assert.equal(inv.repair(1,'ring'),false);assert.equal(inv.snapshot().consumables[1].quantity,1);});
test('proteção multiplicativa e desgaste alternado, sem cobrar duas peças por bloqueio',()=>{
 const {inv}=setup();assert.ok(Math.abs(inv.bonuses().protection-.2770272)<1e-9);
 inv.wearProtection(false);let s=inv.snapshot();assert.equal(s.equipment.head.durability,11);assert.equal(s.equipment.chest.durability,12);
 inv.wearProtection(false);s=inv.snapshot();assert.equal(s.equipment.chest.durability,11);
 inv.wearProtection(true);s=inv.snapshot();assert.equal(s.equipment.shield.durability,29);assert.equal(s.equipment.legs.durability,12);
});
test('colares: último uso íntegro, recarga por habilidade/exemplar, quebra e ativo persistente',()=>{
 const {inv}=setup('mage');const necklace=inv.create('necklace-wind');necklace.durability=1;inv.equip(necklace);
 assert.equal(inv.activate(),true);assert.equal(inv.snapshot().equipment.necklace.durability,0);assert.equal(inv.bonuses().movement,1.5);assert.equal(inv.bonuses().resource,1.1);
 const old=inv.equip(inv.create('necklace-wind'));assert.equal(old.cooldown,30);assert.equal(inv.activate(),false,'outra cópia não contorna recarga');
 inv.update(5);assert.equal(inv.bonuses().movement,1);inv.update(25);assert.equal(inv.activate(),true);
 inv.start('mage',42);assert.equal(inv.snapshot().abilityRemaining,0);assert.ok(!inv.snapshot().equipment.necklace);
});
test('troca preserva estado, snapshots não permitem mutar o inventário e bônus não acumulam',()=>{
 const {inv}=setup();const first=inv.create('ring-accuracy');inv.equip(first);assert.ok(Math.abs(inv.bonuses().precision-.13)<1e-9);
 inv.equip(inv.create('ring-accuracy'));assert.ok(Math.abs(inv.bonuses().precision-.13)<1e-9);
 const s=inv.snapshot();s.equipment.weapon.durability=0;assert.equal(inv.snapshot().equipment.weapon.durability,40);
 const replacement=inv.create('sword-short');replacement.durability=2;replacement.cooldown=7;
 const old=inv.equip(replacement);assert.equal(old.definitionId,'sword-basic');const out=inv.equip(old);assert.equal(out.durability,2);assert.equal(out.cooldown,7);
});
test('sorteios de crítico são reproduzíveis e chance final é relativa',()=>{
 const a=setup().inv,b=setup().inv;assert.deepEqual(Array.from({length:100},()=>a.critical(.1)),Array.from({length:100},()=>b.critical(.1)));
});

test('recarga de ataque pertence ao exemplar e acompanha uma troca',()=>{
 const {inv}=setup();const id=inv.snapshot().equipment.weapon.id;inv.markAttack(id,.6);
 const old=inv.equip(inv.create('sword-short'));assert.equal(old.cooldown,.6);
 inv.update(.2);assert.equal(inv.snapshot().equipment.weapon.cooldown,0);
 inv.equip(old);assert.equal(inv.snapshot().equipment.weapon.cooldown,.6);inv.update(.1);assert.equal(inv.snapshot().equipment.weapon.cooldown,.5);
});

test('trocar colar preserva efeitos distintos já iniciados até sua duração original',()=>{
 const {inv}=setup('mage');inv.equip(inv.create('necklace-wind'));assert.equal(inv.activate(),true);
 inv.equip(inv.create('necklace-power'));assert.equal(inv.activate(),true);
 assert.equal(inv.bonuses().movement,1.5);assert.equal(inv.bonuses().damage,1.6);
 inv.update(4);assert.equal(inv.bonuses().damage,1.2);assert.equal(inv.bonuses().movement,1.5);
 inv.update(1);assert.equal(inv.bonuses().movement,1);
});

test('poção de velocidade aplica +30% por 10 s, evita consumo redundante e soma com colar',()=>{
 for(const kind of ['warrior','mage']){
  const {inv}=setup(kind);
  inv.takeStack(1);
  assert.equal(inv.collect(inv.create('potion-speed',2)),2);
  assert.equal(inv.use(1,()=>0,()=>0),true);
  assert.equal(inv.snapshot().consumables[1].quantity,1);
  assert.ok(Math.abs(inv.bonuses().movement-1.3)<1e-9);
  assert.ok(inv.snapshot().speedRemaining>9.9);
  assert.equal(inv.use(1,()=>0,()=>0),false,'não consome enquanto o efeito da poção está ativo');
  assert.equal(inv.snapshot().consumables[1].quantity,1);
  if(kind==='mage'){
   inv.equip(inv.create('necklace-wind'));
   assert.equal(inv.activate(),true);
   assert.ok(Math.abs(inv.bonuses().movement-1.8)<1e-9);
   inv.update(5);
   assert.ok(Math.abs(inv.bonuses().movement-1.3)<1e-9);
  }
  inv.update(10);
  assert.equal(inv.bonuses().movement,1);
  assert.equal(inv.snapshot().speedRemaining,0);
  assert.equal(inv.use(1,()=>0,()=>0),true);
  assert.equal(inv.snapshot().consumables[1],null);
 }
});
