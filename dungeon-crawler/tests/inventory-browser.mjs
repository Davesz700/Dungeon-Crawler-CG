import '../src/style.css';
import { Vector3 } from 'three';
import { Game } from '../src/core/game.ts';
import { composeApp } from '../src/ui/composeApp.ts';
const result=document.querySelector('#result'),ui=document.querySelector('#ui');
const assert=(value,message)=>{if(!value)throw new Error(message);};
const frame=()=>new Promise(r=>requestAnimationFrame(r));
async function wait(fn,message){for(let i=0;i<180;i++){if(fn())return;await frame();}throw new Error(message);}
async function click(selector){await wait(()=>document.querySelector(selector),selector);document.querySelector(selector).click();await frame();await frame();}
async function inspectSlot(selector,definitionId,expected){
 const slot=document.querySelector(selector);assert(slot?.tagName==='BUTTON','ícone acessível pelo teclado');
 slot.focus();await wait(()=>document.querySelector(`[role="tooltip"] [data-item-tooltip="${definitionId}"]`),'tooltip do item ao focar');
 const tooltip=document.querySelector(`[data-item-tooltip="${definitionId}"]`);
 for(const text of expected)assert(tooltip.textContent.includes(text),`tooltip contém ${text}`);
 slot.blur();await wait(()=>!document.querySelector('[role="tooltip"]'),'tooltip fecha ao sair do foco');
}
let callback,clock=0,modules,services,game;
const scheduler={request:cb=>{callback=cb;return 1;},cancel:()=>{callback=null;}};
const step=()=>{const cb=callback;assert(cb,'loop agendado');callback=null;cb(clock+=100);};
const key=async code=>{window.dispatchEvent(new KeyboardEvent('keydown',{code}));step();window.dispatchEvent(new KeyboardEvent('keyup',{code}));await frame();};
async function target(object){
 const point=object.position.clone().add(new Vector3(0,.4,0));
 modules.player.setPosition(object.position.clone().add(new Vector3(0,0,.8)).setY(0));
 const direction=point.clone().sub(services.camera.position).normalize();
 const yaw=Math.atan2(-direction.x,-direction.z),pitch=Math.asin(direction.y);
 const dx=(services.camera.rotation.y-yaw)/.0022,dy=(services.camera.rotation.x-pitch)/.0022;
 const pieces=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/200));
 for(let i=0;i<pieces;i++)document.dispatchEvent(new MouseEvent('mousemove',{movementX:dx/pieces,movementY:dy/pieces}));
 step();await frame();
}
try {
 game=new Game(document.querySelector('.viewport'),context=>{
  services=context;let locked=null;
  Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>locked});
  context.renderer.domElement.requestPointerLock=()=>{locked=context.renderer.domElement;document.dispatchEvent(new Event('pointerlockchange'));return Promise.resolve();};
  document.exitPointerLock=()=>{locked=null;document.dispatchEvent(new Event('pointerlockchange'));};
  modules=composeApp(ui)(context);return modules;
 },scheduler);
 game.start();step();
 await click('[data-action="view-settings"]');
 const volumeSlider=document.querySelector('[data-action="music-volume"] input[type="range"]');
 assert(volumeSlider,'configuração de volume da música no menu');
 volumeSlider.focus();volumeSlider.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 await wait(()=>document.body.textContent.includes('36%'),'controle atualiza o volume');
 assert(game.sound.getMusicVolume()===.36&&localStorage.getItem('dungeon-crawler.music-volume')==='0.36','volume aplicado e salvo');
 await click('[data-action="back"]');await click('[data-action="play"]');await click('[data-action="confirm"]');
 const inv=modules.inventory;
 assert(inv.snapshot().consumables[0].quantity===2&&inv.snapshot().consumables[1].definitionId==='repair-kit','inventário inicial Guerreiro');
 services.events.emit('ui:pause',undefined);await frame();await click('[data-action="pause-settings"]');
 assert(document.querySelector('[data-action="music-volume"]'),'configuração de volume disponível durante a pausa');
 await click('[data-action="pause-settings-back"]');await click('[data-action="resume"]');
 await key('KeyI');assert(game.state==='paused','I pausa');await wait(()=>document.querySelector('[data-equipment-slot="weapon"]'),'painel de inventário');
 assert(document.querySelector('[data-equipment-slot="head"] [data-item-icon="head"]'),'ícone de elmo do Guerreiro');
 assert(document.querySelector('[data-equipment-slot="chest"] [data-item-icon="chest"]'),'ícone de peitoral do Guerreiro');
 assert(!document.querySelector('[role="dialog"]').textContent.includes('Intervalo de ataque'),'atributos ficam no tooltip');
 await inspectSlot('[data-equipment-slot="weapon"]','sword-basic',['Espada básica','Dano','25','Durabilidade','40 / 40']);
 await inspectSlot('[data-equipment-slot="ring"]','empty',['Anel','Espaço vazio']);
 const before=modules.enemies.getTargets().map(e=>e.getPosition());for(let i=0;i<5;i++)step();assert(modules.enemies.getTargets().every((e,i)=>e.getPosition().equals(before[i])),'inventário congela IA');
 await click('[data-action="inventory-close"]');assert(game.state==='playing','fecha e retoma');
 services.events.emit('ui:pause',undefined);await frame();services.events.emit('ui:inventory-action',{kind:'toggle'});await frame();await click('[data-action="inventory-close"]');assert(game.state==='paused','abrir sobre pausa não retoma ao fechar');services.events.emit('ui:resume',undefined);await frame();
 const root=services.scene.getObjectByName('items'),potion=root.children.find(o=>o.name==='potion');await target(potion);await key('KeyE');assert(inv.snapshot().consumables[0].quantity===3,'E mirando coleta com HP cheio');assert(potion.parent===null,'remove somente após coleta');
 modules.player.takeDamage(40);const injured=modules.player.hp;await key('Digit1');assert(Math.abs(modules.player.hp-Math.min(120,injured+25))<1e-6,'1 usa cura');
 const weaponId=inv.snapshot().equipment.weapon.id;inv.wearWeapon(weaponId);
 await key('Digit2');assert(game.state==='paused','kit abre seleção pausada');await wait(()=>document.querySelector('[data-repair-slot="weapon"]'),'alvo de reparo');
 assert(document.querySelector('[data-repair-slot="shield"]').getAttribute('aria-disabled')==='true','peça inteira não permite reparo');
 await inspectSlot('[data-repair-slot="weapon"]','sword-basic',['39 / 40','Clique para reparar']);
 await click('[data-action="inventory-close"]');assert(inv.snapshot().consumables[1].quantity===1,'cancelar reparo preserva kit');
 await click('[data-use-slot="1"]');await click('[data-repair-slot="weapon"]');assert(inv.snapshot().equipment.weapon.durability===40&&inv.snapshot().consumables[1]===null,'kit repara e consome uma unidade');await click('[data-action="inventory-close"]');
 const sword=root.children.find(o=>o.name==='sword-short');await target(sword);await key('KeyE');assert(game.state==='paused','comparação pausa');await click('[data-action="inventory-confirm"]');assert(inv.snapshot().equipment.weapon.definitionId==='sword-short','equipa arma nova');assert(root.children.some(o=>o.name==='sword-basic'),'devolve arma anterior ao chão');
 await key('KeyI');await click('[data-drop-slot="0"]');await click('[data-action="inventory-confirm"]');assert(inv.snapshot().consumables[0]===null,'descarte confirmado libera espaço');await click('[data-action="inventory-close"]');
 // Crítico real compartilhado pelos alvos; fixa apenas a fonte de aleatoriedade.
 inv.critical=()=>true;
 const origin=modules.player.getPosition(),targets=modules.enemies.getTargets().slice(0,2);
 // Usa a própria posição da sala inicial e alvos sobrepostos; personagens não bloqueiam entre si.
 modules.player.setPosition(modules.world.getMap().getSpawnPoint());
 const spawn=modules.player.getPosition();
 // A câmera ainda mira para baixo; o melee usa a frente horizontal, como no jogo.
 const direction=services.camera.getWorldDirection(new Vector3()).setY(0).normalize();
 for(const e of targets)e.setPosition(spawn.clone().addScaledVector(direction,.7));
 const hp=targets.map(e=>e.hp);const hits=[];services.events.on('combat:hit',e=>{if(e.attackerId==='player')hits.push(e);});
 document.dispatchEvent(new MouseEvent('mousedown',{button:0}));step();document.dispatchEvent(new MouseEvent('mouseup',{button:0}));await frame();
 assert(hits.length>=2&&hits.slice(-2).every(e=>e.hit.critical),'crítico identificado em todos os alvos do golpe');
 assert(targets.every((e,i)=>Math.abs(hp[i]-e.hp-Math.min(hp[i],36))<1e-6),'crítico dobra dano da espada curta');
 assert(inv.snapshot().equipment.weapon.durability===31,'golpe em múltiplos alvos desgasta uma vez');
 // Transição preserva inventário; reinício descarta o loot.
 modules.player.setPosition(modules.world.getMap().getExitPoint());step();await frame();assert(inv.snapshot().equipment.weapon.definitionId==='sword-short','arma persiste no andar seguinte');await click('[data-action="continue-floor"]');
 services.events.emit('ui:restart',undefined);await frame();assert(inv.snapshot().equipment.weapon.definitionId==='sword-basic'&&inv.snapshot().equipment.weapon.durability===40,'reinício restaura equipamento inicial');
 services.events.emit('ui:main-menu',undefined);await frame();await click('[data-action="play"]');await click('[data-select-class="mage"]');await click('[data-action="confirm"]');
 assert(inv.snapshot().consumables[1].definitionId==='potion-mana'&&inv.snapshot().consumables[1].quantity===2,'Mago começa com duas poções de mana');
 inv.equip(inv.create('necklace-wind'));await key('KeyF');assert(inv.snapshot().abilityRemaining>0,'F ativa colar');
 const remaining=inv.snapshot().abilityRemaining;await key('KeyI');for(let i=0;i<10;i++)step();assert(inv.snapshot().abilityRemaining===remaining,'pausa congela habilidade');await click('[data-action="inventory-close"]');
 await key('KeyI');
 assert(document.querySelector('[data-equipment-slot="head"] [data-item-icon="hat"]'),'ícone de chapéu do Mago');
 assert(document.querySelector('[data-equipment-slot="chest"] [data-item-icon="robe"]'),'ícone de túnica do Mago');
 assert(document.querySelector('[data-equipment-slot="weapon"] [data-item-icon="staff"]'),'ícone de cajado do Mago');
 await inspectSlot('[data-equipment-slot="necklace"]','necklace-wind',['Mana máxima','F · +50%','Durabilidade']);
 await click('[data-action="inventory-close"]');
 const manaBefore=modules.player.getHUDData().resource;
 // Disparo real aplica custo e desgaste mesmo quando não acerta.
 document.dispatchEvent(new MouseEvent('mousedown',{button:0}));step();document.dispatchEvent(new MouseEvent('mouseup',{button:0}));
 const manaAfter=modules.player.getHUDData().resource;assert(manaAfter<manaBefore,'Mago gasta mana');await key('Digit2');assert(modules.player.getHUDData().resource>manaAfter&&inv.snapshot().consumables[1].quantity===1,'2 usa poção de mana');
 inv.takeStack(1);inv.collect(inv.create('potion-speed',1));await frame();
 assert(document.querySelector('[data-quick-slot="1"] [data-item-icon="speed"]'),'ícone de poção de velocidade na barra');
 await inspectSlot('[data-quick-slot="1"]','potion-speed',['Poção de velocidade','+50%','10 s']);
 await key('Digit2');assert(inv.snapshot().abilityRemaining>0&&Math.abs(inv.bonuses().movement-2)<1e-6&&inv.snapshot().speedRemaining>9,'2 ativa poção de velocidade');
 await wait(()=>document.querySelector('[data-speed-buff]'),'indicador de bônus de velocidade na barra');
 game.dispose();assert(!callback,'dispose encerra loop');result.textContent='PASS: ícones de Guerreiro/Mago, tooltips acessíveis, inventário pausado, E/1/2/F, coleta, troca, pilhas, reparo/cancelamento, críticos, desgaste, persistência, reinício, mana, velocidade e colar';result.dataset.status='passed';
}catch(error){game?.dispose();result.textContent=`FAIL: ${error.stack}`;result.dataset.status='failed';console.error(error);}
