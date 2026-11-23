import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import type { EquipmentSlot, ItemView } from '../../contracts/equipment';
import type { UIActions, UIState } from '../types';
const LABELS: Record<EquipmentSlot, string> = { head: 'Cabeça', chest: 'Tronco', legs: 'Calça', boots: 'Botas', weapon: 'Arma', shield: 'Escudo', ring: 'Anel', necklace: 'Colar' };
const SLOTS: Record<'warrior' | 'mage', EquipmentSlot[]> = { warrior: ['head', 'chest', 'legs', 'boots', 'weapon', 'shield', 'ring'], mage: ['head', 'chest', 'boots', 'weapon', 'necklace', 'ring'] };
function Details({ item }: {
  item: ItemView | null | undefined;
}) {
  if (!item)
    return <Typography color="text.secondary">Vazio</Typography>;
  const d = item.definition, w = d.weapon, broken = item.durability === 0;
  return <>
  <Typography sx={{ fontWeight: 700, color: broken ? 'error.main' : 'primary.main' }}>{d.name}{broken ? ' — QUEBRADO' : ''}</Typography>
  {w && <Typography variant="body2">Dano {w.damage * (broken ? .5 : 1)} · Intervalo {w.interval * (broken ? 2 : 1)} s · Custo {w.cost} · Precisão {w.precision * 100 * (broken ? .5 : 1)}%</Typography>}
  {d.protection !== undefined && <Typography variant="body2">Proteção {(d.protection * 100 * (broken ? .5 : 1)).toFixed(1)}%</Typography>}
  {d.block !== undefined && <Typography variant="body2">Bloqueio {d.block * 100 * (broken ? .5 : 1)}%</Typography>}
  {d.bonuses && <Typography variant="body2">{Object.entries(d.bonuses).map(([k, v]) => `${({ damage: 'Dano', health: 'Vida máxima', resource: 'Mana máxima', movement: 'Movimento', attackSpeed: 'Velocidade de ataque', precision: 'Precisão' })[k]} +${(v * 100 * (broken ? .5 : 1)).toFixed(0)}%`).join(' · ')}</Typography>}
  {d.ability && <Typography variant="body2">F: +{d.ability.bonus * 100 * (broken ? .5 : 1)}% {d.ability.stat === 'damage' ? 'dano' : 'movimento'} por {d.ability.duration}s · Recarga {d.ability.cooldown}s</Typography>}
  {item.durability !== null && <Typography variant="caption">Durabilidade {item.durability}/{d.durability}{(d.weapon || d.ability) && ` · Recarga ${item.cooldown.toFixed(1)}s`}</Typography>}
  {d.effect && <Typography variant="body2">{d.effect === 'heal' ? '+25 HP' : d.effect === 'mana' ? '+40 mana' : 'Repara um equipamento a 100%'} · Quantidade {item.quantity}/5</Typography>}
 </>;
}
export function InventoryPanel({ state, actions }: {
  state: UIState;
  actions: UIActions;
}) {
  const inv = state.inventory, o = state.overlay;
  if (!inv || !o.mode)
    return null;
  const emit = actions.inventory;
  return <Dialog open onClose={() => emit({ kind: 'cancel' })} maxWidth="md" fullWidth slotProps={{ paper: { sx: { p: 3, maxHeight: '90vh' } } }}>
  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
   <Typography variant="h2" sx={{ fontSize: 25 }}>{o.mode === 'compare' ? 'Comparar equipamento' : o.mode === 'repair' ? 'Escolha o equipamento para reparar' : o.mode === 'drop' ? 'Deixar pilha no chão?' : 'Inventário'}</Typography>
   <Button data-action="inventory-close" onClick={() => emit({ kind: 'cancel' })}>{o.mode === 'repair' || o.mode === 'drop' ? 'Cancelar' : 'Fechar · I'}</Button>
  </Stack>
  <Typography variant="caption" sx={{ mb: 2 }}>Partida pausada · {inv.playerClass === 'mage' ? 'Mago' : 'Guerreiro'} · Sem mochila de equipamentos extras</Typography>
  <Typography variant="body2" sx={{ mb: 2 }}>Proteção passiva {(inv.stats.protection * 100).toFixed(1)}% · Precisão {(inv.stats.precision * 100).toFixed(1)}% · Dano da arma {(inv.stats.weapon.damage * inv.stats.damage).toFixed(1)}</Typography>
  {o.mode === 'drop' ? <><Details item={inv.consumables[o.dropIndex ?? -1]}/><Button data-action="inventory-confirm" onClick={() => emit({ kind: 'confirm' })}>Confirmar: deixar a pilha inteira no chão</Button></> :
      o.mode === 'compare' ? <>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2 }}>
     <Box><Typography>Equipado</Typography><Details item={o.candidate?.definition.slot ? inv.equipment[o.candidate.definition.slot] : null}/></Box>
     <Box><Typography>Encontrado</Typography><Details item={o.candidate}/></Box>
    </Box>
    <Typography variant="body2">A peça atual ficará no chão com sua durabilidade e recarga preservadas.</Typography>
    <Button variant="contained" data-action="inventory-confirm" onClick={() => emit({ kind: 'confirm' })}>Confirmar troca</Button>
   </> : <>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1 }}>
     {SLOTS[inv.playerClass].map(slot => {
          const item = inv.equipment[slot], repairable = !!item && item.durability !== null && item.durability < (item.definition.durability ?? 0);
          return <Box key={slot} data-equipment-slot={slot} sx={{ border: '1px solid', borderColor: 'divider', p: 1.5, borderRadius: 1 }}>
       <Typography variant="caption">{LABELS[slot]}</Typography><Details item={item}/>
       {o.mode === 'repair' && <Button disabled={!repairable} data-repair-slot={slot} onClick={() => emit({ kind: 'repair', slot })}>Reparar a 100%</Button>}
      </Box>;
        })}
    </Box>
    {o.mode !== 'repair' && <Stack sx={{ mt: 2 }} spacing={1}>
     {inv.consumables.map((item, index) => <Box key={index} sx={{ border: '1px solid', borderColor: 'divider', p: 1.5, borderRadius: 1 }}>
      <Typography>Consumível {index + 1}</Typography><Details item={item}/>
      <Button disabled={!item} data-use-slot={index} onClick={() => emit({ kind: 'use', index })}>Usar</Button>
      <Button disabled={!item} data-drop-slot={index} onClick={() => emit({ kind: 'drop', index })}>Deixar pilha no chão</Button>
     </Box>)}
    </Stack>}
   </>}
 </Dialog>;
}
export function InventoryHotbar({ state, actions }: {
  state: UIState;
  actions: UIActions;
}) {
  const inv = state.inventory;
  if (!inv)
    return null;
  return <Box sx={{ position: 'absolute', bottom: 20, left: '50%', transform: 'translateX(-50%)', bgcolor: 'rgba(19,30,38,.94)', p: 1, borderRadius: 1, pointerEvents: 'auto', maxWidth: '40vw' }}>
  <Button size="small" data-action="inventory-open" onClick={() => actions.inventory({ kind: 'toggle' })}>Inventário · I</Button>
  <Stack direction="row">{inv.consumables.map((i, index) => <Button key={index} size="small" disabled={!i} data-quick-slot={index} onClick={() => actions.inventory({ kind: 'use', index })}>{index + 1} · {i ? `${i.definition.name} ×${i.quantity}` : 'Vazio'}</Button>)}</Stack>
  {inv.equipment.weapon && <Typography variant="caption" sx={{ display: 'block' }}>Arma: {inv.equipment.weapon.durability}/{inv.equipment.weapon.definition.durability}{inv.equipment.weapon.durability === 0 ? ' — QUEBRADA' : ''}</Typography>}
  {inv.equipment.necklace && <Button size="small" onClick={() => actions.inventory({ kind: 'activate' })}>F · {inv.abilityCooldown > 0 ? `${inv.abilityCooldown.toFixed(1)}s` : 'Ativar colar'} {inv.abilityRemaining > 0 ? `· ativo ${inv.abilityRemaining.toFixed(1)}s` : ''}</Button>}
 </Box>;
}
