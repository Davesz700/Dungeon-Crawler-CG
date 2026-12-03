import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { EquipmentSlot, ItemView } from '../../contracts/equipment';
import type { PlayerClass } from '../../contracts/game';
import type { UIActions, UIState } from '../types';
import { ItemSlot } from './ItemSlot';

const LABELS: Record<EquipmentSlot, string> = {
  head: 'Cabeça', chest: 'Tronco', legs: 'Calça', boots: 'Botas',
  weapon: 'Arma', shield: 'Escudo', ring: 'Anel', necklace: 'Colar',
};
const SLOTS: Record<PlayerClass, readonly EquipmentSlot[]> = {
  warrior: ['head', 'chest', 'legs', 'boots', 'weapon', 'shield', 'ring'],
  mage: ['head', 'chest', 'boots', 'weapon', 'necklace', 'ring'],
};
const POSITIONS: Record<EquipmentSlot, { gridColumn: number; gridRow: number }> = {
  head: { gridColumn: 2, gridRow: 1 }, chest: { gridColumn: 2, gridRow: 2 },
  legs: { gridColumn: 2, gridRow: 3 }, boots: { gridColumn: 2, gridRow: 4 },
  weapon: { gridColumn: 1, gridRow: 2 }, shield: { gridColumn: 3, gridRow: 2 },
  ring: { gridColumn: 3, gridRow: 3 }, necklace: { gridColumn: 3, gridRow: 1 },
};

function ComparisonItem({ item, label, playerClass, slot }: {
  item?: ItemView | null; label: string; playerClass: PlayerClass; slot?: EquipmentSlot;
}) {
  return <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center', p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1.5, bgcolor: '#101c1780' }}>
    <Typography variant="caption" sx={{ color: 'text.secondary' }}>{label}</Typography>
    <ItemSlot item={item} slot={slot} playerClass={playerClass} label={label} />
    <Typography variant="body2" sx={{ fontWeight: 600 }}>{item?.definition.name ?? 'Espaço vazio'}</Typography>
  </Stack>;
}

export function InventoryPanel({ state, actions }: { state: UIState; actions: UIActions }) {
  const inv = state.inventory, overlay = state.overlay;
  if (!inv || !overlay.mode) return null;
  const emit = actions.inventory;
  const repair = overlay.mode === 'repair';
  const candidateSlot = overlay.candidate?.definition.slot;
  const title = overlay.mode === 'compare' ? 'Comparar equipamento' : repair ? 'Reparar equipamento' : overlay.mode === 'drop' ? 'Deixar pilha no chão?' : 'Inventário';
  const droppedItem = inv.consumables[overlay.dropIndex ?? -1];

  return <Dialog open onClose={() => emit({ kind: 'cancel' })} maxWidth="sm" fullWidth aria-labelledby="inventory-title"
    slotProps={{ paper: { sx: { p: { xs: 2, sm: 3 }, m: { xs: 1.5, sm: 4 }, width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' }, maxHeight: '92vh', overflowY: 'auto', borderTop: '3px solid', borderColor: 'primary.main', backgroundImage: 'radial-gradient(circle at 50% 0%, rgba(227,173,99,.06), transparent 32%), linear-gradient(180deg, #1c2d25, #111b18)' } } }}>
    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: .5 }}>
      <Typography id="inventory-title" variant="h2" sx={{ fontSize: { xs: 23, sm: 27 } }}>{title}</Typography>
      <Button size="small" data-action="inventory-close" onClick={() => emit({ kind: 'cancel' })} sx={{ whiteSpace: 'nowrap', px: 1 }}>
        {repair || overlay.mode === 'drop' ? 'Cancelar' : 'Fechar · I'}
      </Button>
    </Stack>
    <Typography variant="caption" sx={{ color: 'text.secondary', mb: 2 }}>Partida pausada · {inv.playerClass === 'mage' ? 'Mago' : 'Guerreiro'}</Typography>
    {overlay.mode === 'drop' ? <Stack spacing={2}>
      <ComparisonItem item={droppedItem} label={`Consumível ${(overlay.dropIndex ?? 0) + 1}`} playerClass={inv.playerClass} />
      <Typography variant="body2">A pilha inteira ficará no chão e liberará este espaço.</Typography>
      <Button variant="contained" data-action="inventory-confirm" onClick={() => emit({ kind: 'confirm' })}>Confirmar descarte</Button>
    </Stack> : overlay.mode === 'compare' ? <Stack spacing={2}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>Passe o mouse ou foque os ícones para comparar os atributos.</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
        <ComparisonItem item={candidateSlot ? inv.equipment[candidateSlot] : null} slot={candidateSlot} label="Equipado" playerClass={inv.playerClass} />
        <ComparisonItem item={overlay.candidate} slot={candidateSlot} label="Encontrado" playerClass={inv.playerClass} />
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>A peça atual ficará no chão com sua durabilidade e recarga preservadas.</Typography>
      <Button variant="contained" data-action="inventory-confirm" onClick={() => emit({ kind: 'confirm' })}>Confirmar troca</Button>
    </Stack> : <>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mb: 2, py: 1.25, borderBlock: '1px solid', borderColor: 'divider', textAlign: 'center' }}>
        {[
          ['Proteção', `${(inv.stats.protection * 100).toFixed(1)}%`],
          ['Crítico', `${(inv.stats.precision * 100).toFixed(1)}%`],
          ['Dano', (inv.stats.weapon.damage * inv.stats.damage).toFixed(1)],
        ].map(([label, value]) => <Box key={label}>
          <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>{label}</Typography>
          <Typography sx={{ fontWeight: 700, color: 'primary.light' }}>{value}</Typography>
        </Box>)}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 140px' }, gap: 2.5 }}>
        <Box>
          <Typography variant="overline" sx={{ color: 'text.secondary', letterSpacing: 1.5 }}>Equipamentos</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px 6px', maxWidth: 310, mx: 'auto', mt: 1 }}>
            {SLOTS[inv.playerClass].map(slot => {
              const item = inv.equipment[slot];
              const repairable = !!item && item.durability !== null && item.durability < (item.definition.durability ?? 0);
              const position = { ...POSITIONS[slot] };
              if (inv.playerClass === 'mage') {
                if (slot === 'boots') position.gridRow = 3;
                if (slot === 'ring') position.gridRow = 2;
              }
              const hint = repair ? repairable ? 'Clique para reparar a 100%.' : !item ? 'Nenhum item equipado.' : item.durability === null ? 'Este item não sofre desgaste.' : 'Durabilidade cheia.' : undefined;
              return <Stack key={slot} spacing={.5} sx={{ ...position, alignItems: 'center' }}>
                <ItemSlot item={item} slot={slot} playerClass={inv.playerClass} label={LABELS[slot]} hint={hint}
                  data-equipment-slot={slot} data-repair-slot={repair ? slot : undefined} unavailable={repair && !repairable}
                  onClick={repair ? () => emit({ kind: 'repair', slot }) : undefined} />
                <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 11 }}>{LABELS[slot]}</Typography>
              </Stack>;
            })}
          </Box>
        </Box>
        {repair ? <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', pt: 1 }}>
          <ItemSlot item={inv.consumables[overlay.repairIndex ?? -1]} playerClass={inv.playerClass} label="Kit de reparo" />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>Selecione uma peça desgastada para restaurar 100% da durabilidade.</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>O kit só é consumido após um reparo válido.</Typography>
        </Stack> : <Box>
          <Typography variant="overline" sx={{ color: 'text.secondary', letterSpacing: 1.5 }}>Consumíveis</Typography>
          <Box sx={{ display: 'flex', flexDirection: { xs: 'row', sm: 'column' }, gap: 2, mt: 1 }}>
            {inv.consumables.map((item, index) => <Stack key={index} spacing={.5} sx={{ alignItems: 'center', flex: 1 }}>
              <ItemSlot item={item} playerClass={inv.playerClass} label={`Consumível ${index + 1}`} shortcut={`${index + 1}`} />
              <Button size="small" disabled={!item} data-use-slot={index} onClick={() => emit({ kind: 'use', index })} sx={{ p: '3px 8px', fontSize: 12 }}>Usar · {index + 1}</Button>
              <Button size="small" disabled={!item} data-drop-slot={index} onClick={() => emit({ kind: 'drop', index })} sx={{ p: '2px 6px', fontSize: 11, color: 'text.secondary' }}>Deixar no chão</Button>
            </Stack>)}
          </Box>
        </Box>}
      </Box>
      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 2, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
        Passe o mouse ou use Tab nos ícones para ver os atributos. No toque, mantenha pressionado.
      </Typography>
    </>}
  </Dialog>;
}

export function InventoryHotbar({ state, actions }: { state: UIState; actions: UIActions }) {
  const inv = state.inventory;
  if (!inv) return null;
  const necklace = inv.equipment.necklace;
  return <Stack direction="row" spacing={1} sx={{ position: 'absolute', bottom: 20, left: '50%', transform: 'translateX(-50%)', bgcolor: 'rgba(19,30,38,.94)', p: 1, borderRadius: 1.5, pointerEvents: 'auto', alignItems: 'center', border: '1px solid', borderColor: 'divider' }}>
    <Button size="small" data-action="inventory-open" onClick={() => actions.inventory({ kind: 'toggle' })} sx={{ px: 1, minWidth: 0 }}>Inventário · I</Button>
    {inv.consumables.map((item, index) => <ItemSlot key={index} compact item={item} playerClass={inv.playerClass} label={`Consumível ${index + 1}`} shortcut={`${index + 1}`}
      hint={item ? `Usar · ${index + 1}` : undefined} unavailable={!item} data-quick-slot={index} onClick={() => actions.inventory({ kind: 'use', index })} />)}
    {inv.equipment.weapon && <ItemSlot compact item={inv.equipment.weapon} slot="weapon" playerClass={inv.playerClass} label="Arma equipada" />}
    {necklace && <Stack sx={{ alignItems: 'center' }}>
      <ItemSlot compact item={necklace} slot="necklace" playerClass={inv.playerClass} label="Habilidade do colar" shortcut="F"
        unavailable={inv.abilityCooldown > 0} hint={inv.abilityCooldown > 0 ? `Disponível em ${inv.abilityCooldown.toFixed(1)} s` : 'Ativar habilidade · F'}
        onClick={() => actions.inventory({ kind: 'activate' })} />
      {(inv.abilityCooldown > 0 || inv.abilityRemaining > 0) && <Typography variant="caption" sx={{ fontSize: 10, color: inv.abilityRemaining > 0 ? 'success.main' : 'text.secondary' }}>
        {inv.abilityRemaining > 0 ? `Ativo ${inv.abilityRemaining.toFixed(1)}s` : `${inv.abilityCooldown.toFixed(1)}s`}
      </Typography>}
    </Stack>}
    {(inv.speedRemaining ?? 0) > 0 && <Typography variant="caption" data-speed-buff sx={{ fontSize: 11, color: 'success.main', fontWeight: 700, px: .5 }}>
      Velocidade {inv.speedRemaining?.toFixed(1)}s
    </Typography>}
  </Stack>;
}
