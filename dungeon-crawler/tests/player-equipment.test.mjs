import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera} from 'three';
import {EventBus} from '../src/core/EventBus.ts';
import {Inventory} from '../src/items/Inventory.ts';
import {Player} from '../src/player/Player.ts';
function fixture(){const events=new EventBus(),inventory=new Inventory(events);const player=new Player({inventory,events,scene:new Group(),camera:new PerspectiveCamera(),input:{isKeyDown:()=>false,wasKeyPressed:()=>false},collision:{canOccupy:()=>true},pointerElement:{ownerDocument:{pointerLockElement:null}}});player.setPlayerClass('warrior');return {events,inventory,player};}
test('armadura aplica redução sem sinalizar bloqueio e desgasta só uma peça',()=>{
 const {inventory,player}=fixture();const result=player.takeDamage(100);
 assert.ok(Math.abs(result.applied-72.29728)<1e-6);assert.ok(!result.blocked);
 assert.equal(inventory.snapshot().equipment.head.durability,11);assert.equal(inventory.snapshot().equipment.chest.durability,12);player.dispose();
});
test('equipar e retirar vida máxima não cura nem permite acumular HP',()=>{
 const {inventory,player}=fixture();player.takeDamage(40);const hp=player.hp;
 inventory.equip(inventory.create('ring-vitality'));assert.equal(player.getHUDData().maxHp,138);assert.equal(player.hp,hp);
 player.heal(200);assert.equal(player.hp,138);inventory.equip(inventory.create('ring-strength'));player.getHUDData();assert.equal(player.hp,120);
 inventory.equip(inventory.create('ring-vitality'));player.getHUDData();assert.equal(player.hp,120);player.dispose();
});
